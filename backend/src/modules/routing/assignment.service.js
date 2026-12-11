"use strict";

const crypto = require("crypto");

const { ApiError } = require("../../utils/ApiError");
const { getRedisClient } = require("../../config/redis");
const { Team } = require("../teams/team.model");
const { User } = require("../users/user.model");
const { Ticket } = require("../tickets/ticket.model");
const { Conversation } = require("../conversations/conversation.model");
const { Message } = require("../conversations/message.model");
const { createMessageOnce } = require("../conversations/chat.service");
const { enqueueCustomerNotification } = require("../notifications/email-notification.service");
const {
  emitAgentEvent,
  emitWorkspaceEvent,
  emitCustomerEvent,
  emitConversationEvent,
  emitConversationMessage,
  emitScreenShareStatus,
} = require("../../config/socket");
const { endSessionsForAssignmentChange } = require("../screen-share/screen-share.service");

const localLocks = new Map();
const roundRobinCursors = new Map();

// This fallback serializes assignments only inside the current Node.js process.
// Redis is required for cross-process or clustered-worker correctness.
async function withLocalLock(key, operation) {
  const previous = localLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => current);
  localLocks.set(key, tail);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (localLocks.get(key) === tail) {
      localLocks.delete(key);
    }
  }
}

async function withDistributedLock(
  tenantId,
  operation,
  timeoutMs = 3000,
  redisOverride = null,
) {
  const redis = redisOverride || getRedisClient();
  const lockKey = `crm:assignment:${tenantId}`;
  const token = crypto.randomBytes(16).toString("hex");
  let locked = false;
  let redisUnavailable = false;

  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      locked = (await redis.set(lockKey, token, "PX", 30000, "NX")) === "OK";
      if (locked) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  } catch (_error) {
    redisUnavailable = true;
  }

  if (!locked && redisUnavailable) {
    return withLocalLock(tenantId, operation);
  }
  if (!locked) {
    throw new ApiError("Ticket assignment is temporarily busy", 503);
  }

  try {
    return await withLocalLock(tenantId, operation);
  } finally {
    try {
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        1,
        lockKey,
        token,
      );
    } catch (_error) {
      // The lock expires automatically; ticket assignment remains atomic.
    }
  }
}

function selectBestAgent(agents, workloads, tenantId) {
  if (!agents.length) {
    return null;
  }

  const workloadMap = workloads instanceof Map
    ? workloads
    : new Map(workloads.map((entry) => [String(entry.agentId), entry.workload]));

  const candidates = agents
    .map((agent) => ({
      agent,
      workload: Number(workloadMap.get(String(agent._id)) || 0),
    }))
    .sort((a, b) => {
      if (a.workload !== b.workload) {
        return a.workload - b.workload;
      }
      return String(a.agent._id).localeCompare(String(b.agent._id));
    });

  const minimumWorkload = candidates[0].workload;
  const tied = candidates.filter((candidate) => candidate.workload === minimumWorkload);
  const cursor = roundRobinCursors.get(String(tenantId)) || 0;

  const selectedIndex = cursor % tied.length;
  const selected = tied[selectedIndex];
  roundRobinCursors.set(String(tenantId), (cursor + 1) % tied.length);
  return selected.agent;
}

function isTicketAssignable(ticket) {
  return Boolean(
    ticket &&
    ticket.assignedAgentId == null &&
    ["new", "open", "pending"].includes(ticket.status),
  );
}

function isEligibleAgent(agent) {
  return Boolean(
    agent &&
    agent.isActive &&
    agent.role === "agent" &&
    agent.status === "available",
  );
}

async function createAssignmentSystemMessage(ticket, conversation, agent, reassigned = false) {
  const agentName = agent.name || "an available agent";
  const assignedAt = ticket.updatedAt || conversation.updatedAt;
  const clientMessageId = `assignment:${ticket._id}:${agent._id}:${assignedAt ? new Date(assignedAt).getTime() : "initial"}`;
  const result = await createMessageOnce({
    tenantId: ticket.tenantId,
    conversationId: conversation._id,
    senderId: null,
    senderRole: "system",
    senderName: "System",
    content: reassigned
      ? `Your ticket has been reassigned to ${agentName}. You can continue chatting with your support agent.`
      : `Your ticket has been assigned to ${agentName}. You can now chat with your support agent.`,
    messageType: "system",
    isInternal: false,
    clientMessageId,
  });
  return result.message;
}

function emitTicketAssignment(agent, ticket, conversation, message, io) {
  const ticketId = String(ticket._id);
  const conversationId = conversation ? String(conversation._id) : null;
  const agentDetails = { id: String(agent._id), name: agent.name || "Support Agent" };
  const payload = {
    ticketId,
    ticketNumber: ticket.ticketNumber,
    conversationId,
    assignedAgent: agentDetails,
  };

  if (conversation && message) {
    emitConversationMessage(conversation._id, message, io);
    emitConversationEvent(conversation._id, "ticket:assigned", payload, io);
  }
  emitAgentEvent(agent._id, "ticket:assigned", payload, io);
  emitWorkspaceEvent(ticket.tenantId, "ticket:assigned", payload, io);
  emitCustomerEvent(ticket.customerId, "ticket:assigned", payload, io);
}

function queueAssignmentEmail(ticket, message) {
  if (message?.clientMessageId) {
    void enqueueCustomerNotification({
      ticketId: ticket._id,
      type: "ticket_assigned",
      eventKey: message.clientMessageId,
    }).catch((error) => {
      console.error("Could not queue ticket-assignment email notification:", error);
    });
  }
}

async function getAgentTeam(agentId, tenantId) {
  const team = await Team.findOne({
    tenantId,
    isActive: true,
    agentIds: agentId,
  }).sort({ createdAt: 1 });
  return team;
}

async function assignTicket(ticketId) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    throw new ApiError("Ticket not found", 404);
  }
  if (ticket.assignedAgentId) {
    const [assignedTicket, conversation] = await Promise.all([
      Ticket.findById(ticket._id),
      ticket.conversationId ? Conversation.findById(ticket.conversationId) : null,
    ]);
    return { ticket: assignedTicket, conversation };
  }

  return withDistributedLock(ticket.tenantId.toString(), async () => {
    const lockedTicket = await Ticket.findOne({
      _id: ticket._id,
      tenantId: ticket.tenantId,
      assignedAgentId: null,
      status: { $in: ["new", "open", "pending"] },
    });
    if (!lockedTicket) {
      return {
        ticket: await Ticket.findById(ticket._id),
        conversation: ticket.conversationId ? await Conversation.findById(ticket.conversationId) : null,
      };
    }

    const agents = await User.find({
      tenantId: ticket.tenantId,
      role: "agent",
      status: "available",
      isActive: true,
    }).select("_id name");

    if (!agents.length) {
      return {
        ticket: lockedTicket,
        conversation: ticket.conversationId ? await Conversation.findById(ticket.conversationId) : null,
        assigned: false,
      };
    }

    const workloads = await Ticket.aggregate([
      {
        $match: {
          tenantId: ticket.tenantId,
          assignedAgentId: { $in: agents.map((agent) => agent._id) },
          status: { $in: ["new", "open", "pending"] },
        },
      },
      {
        $group: {
          _id: "$assignedAgentId",
          workload: { $sum: 1 },
        },
      },
    ]);

    const workloadMap = new Map(
      workloads.map((entry) => [String(entry._id), entry.workload]),
    );
    const agent = selectBestAgent(agents, workloadMap, ticket.tenantId);
    if (!agent) {
      return { ticket: lockedTicket, conversation: null, assigned: false };
    }

    const team = await getAgentTeam(agent._id, ticket.tenantId);
    const originalTicketState = {
      assignedAgentId: lockedTicket.assignedAgentId,
      assignedTeamId: lockedTicket.assignedTeamId,
      status: lockedTicket.status,
    };
    const update = await Ticket.findOneAndUpdate(
      {
        _id: lockedTicket._id,
        tenantId: ticket.tenantId,
        assignedAgentId: null,
        status: { $in: ["new", "open", "pending"] },
      },
      {
        $set: {
          assignedAgentId: agent._id,
          assignedTeamId: team?._id || null,
          status: "open",
        },
      },
      { new: true },
    );

    if (!update) {
      return {
        ticket: await Ticket.findById(ticket._id),
        conversation: ticket.conversationId ? await Conversation.findById(ticket.conversationId) : null,
        assigned: false,
      };
    }

    const conversation = await Conversation.findOne({
      _id: ticket.conversationId,
      tenantId: ticket.tenantId,
      ticketId: ticket._id,
    });
    if (!conversation) {
      await Ticket.findOneAndUpdate(
        { _id: lockedTicket._id, tenantId: ticket.tenantId },
        { $set: originalTicketState },
      );
      throw new ApiError("Linked conversation not found", 409);
    }

    const originalConversationState = {
      assignedAgentId: conversation.assignedAgentId,
      assignedTeamId: conversation.assignedTeamId,
      status: conversation.status,
    };
    const updatedConversation = await Conversation.findOneAndUpdate(
      { _id: ticket.conversationId, tenantId: ticket.tenantId, ticketId: ticket._id },
      {
        $set: {
          assignedAgentId: agent._id,
          assignedTeamId: team?._id || null,
          status: "open",
        },
      },
      { new: true },
    );
    if (!updatedConversation) {
      await Ticket.findOneAndUpdate(
        { _id: lockedTicket._id, tenantId: ticket.tenantId },
        { $set: originalTicketState },
      );
      throw new ApiError("Could not update the linked conversation", 409);
    }

    let assignmentMessage;
    try {
      assignmentMessage = await createAssignmentSystemMessage(
        update,
        updatedConversation,
        agent,
      );
    } catch (error) {
      await Promise.all([
        Ticket.findOneAndUpdate(
          { _id: lockedTicket._id, tenantId: ticket.tenantId },
          { $set: originalTicketState },
        ),
        Conversation.findOneAndUpdate(
          { _id: updatedConversation._id, tenantId: ticket.tenantId, ticketId: ticket._id },
          { $set: originalConversationState },
        ),
      ]);
      throw error;
    }

    emitTicketAssignment(agent, update, updatedConversation, assignmentMessage);
    queueAssignmentEmail(update, assignmentMessage);
    return { ticket: update, conversation: updatedConversation, assigned: true, agentId: agent._id, teamId: team?._id || null };
  });
}

async function manuallyAssignTicket(ticketId, agentId, tenantId, options = {}) {
  const [ticket, agent] = await Promise.all([
    Ticket.findOne({ _id: ticketId, tenantId }),
    User.findOne({
      _id: agentId,
      tenantId,
      role: "agent",
      isActive: true,
    }),
  ]);

  if (!ticket) {
    throw new ApiError("Ticket not found", 404);
  }
  if (!agent) {
    throw new ApiError("Agent not found in this tenant", 404);
  }
  if (!isEligibleAgent(agent)) {
    throw new ApiError("Agent must be active and available", 409);
  }
  if (
    Object.prototype.hasOwnProperty.call(options, "expectedAssignedAgentId") &&
    String(ticket.assignedAgentId || "") !== String(options.expectedAssignedAgentId || "")
  ) {
    throw new ApiError("Ticket assignment changed; refresh and try again", 409);
  }
  if (!["new", "open", "pending"].includes(ticket.status)) {
    throw new ApiError("Resolved and closed tickets cannot be reassigned", 409);
  }
  if (String(ticket.assignedAgentId || "") === String(agent._id)) {
    const conversation = ticket.conversationId
      ? await Conversation.findOne({
          _id: ticket.conversationId,
          tenantId,
          ticketId: ticket._id,
        })
      : null;
    return { ticket, conversation, assigned: false, agentId: agent._id };
  }

  const team = options.team || await getAgentTeam(agent._id, tenantId);
  if (ticket.assignedAgentId && ticket.conversationId) {
    const endedSessions = await endSessionsForAssignmentChange(
      tenantId,
      ticket.conversationId,
      ticket.assignedAgentId,
    );
    endedSessions.forEach((session) => {
      emitScreenShareStatus(session, "screen-share:ended", session);
    });
  }
  const originalTicketState = {
    assignedAgentId: ticket.assignedAgentId,
    assignedTeamId: ticket.assignedTeamId,
    status: ticket.status,
  };
  const updatedTicket = await Ticket.findOneAndUpdate(
    {
      _id: ticket._id,
      tenantId,
      status: ticket.status,
      assignedAgentId: ticket.assignedAgentId || null,
    },
    {
      $set: {
        assignedAgentId: agent._id,
        assignedTeamId: team?._id || null,
        status: ticket.status === "resolved" || ticket.status === "closed" ? ticket.status : "open",
      },
    },
    { new: true },
  );
  if (!updatedTicket) {
    throw new ApiError("Ticket assignment changed; refresh and try again", 409);
  }

  let conversation = null;
  let assignmentMessage = null;
  let originalConversationState = null;
  try {
    const originalConversation = ticket.conversationId
      ? await Conversation.findOne({
          _id: ticket.conversationId,
          tenantId,
          ticketId: ticket._id,
        })
      : null;
    originalConversationState = originalConversation && {
      assignedAgentId: originalConversation.assignedAgentId,
      assignedTeamId: originalConversation.assignedTeamId,
      status: originalConversation.status,
    };
    conversation = ticket.conversationId
      ? await Conversation.findOneAndUpdate(
          {
            _id: ticket.conversationId,
            tenantId,
            ticketId: ticket._id,
            assignedAgentId: ticket.assignedAgentId || null,
          },
          {
            $set: {
              assignedAgentId: agent._id,
              assignedTeamId: team?._id || null,
              status: "open",
            },
          },
          { new: true },
        )
      : null;

    if (ticket.conversationId && !conversation) {
      throw new ApiError("Could not update the linked conversation", 409);
    }
    if (conversation) {
      assignmentMessage = await createAssignmentSystemMessage(
        updatedTicket,
        conversation,
        agent,
        Boolean(ticket.assignedAgentId && String(ticket.assignedAgentId) !== String(agent._id)),
      );
    }
  } catch (error) {
    const rollbacks = [
      Ticket.findOneAndUpdate(
        {
          _id: ticket._id,
          tenantId,
          assignedAgentId: agent._id,
          status: updatedTicket.status,
        },
        { $set: originalTicketState },
      ),
    ];
    if (originalConversationState) {
      rollbacks.push(Conversation.findOneAndUpdate(
        {
          _id: ticket.conversationId,
          tenantId,
          ticketId: ticket._id,
          assignedAgentId: agent._id,
        },
        { $set: originalConversationState },
      ));
    }
    await Promise.all(rollbacks);
    throw error;
  }

  if (ticket.assignedAgentId && String(ticket.assignedAgentId) !== String(agent._id)) {
    emitAgentEvent(ticket.assignedAgentId, "ticket:unassigned", {
      ticketId: String(ticket._id),
    });
    if (
      ticket.assignedTeamId &&
      String(ticket.assignedTeamId) !== String(updatedTicket.assignedTeamId || "")
    ) {
      emitWorkspaceEvent(tenantId, "ticket:unassigned", {
        ticketId: String(ticket._id),
      });
    }
  }
  emitTicketAssignment(agent, updatedTicket, conversation, assignmentMessage);
  queueAssignmentEmail(updatedTicket, assignmentMessage);
  return { ticket: updatedTicket, conversation, assigned: true, agentId: agent._id };
}

exports.selectBestAgent = selectBestAgent;
exports.assignTicket = assignTicket;
exports.manuallyAssignTicket = manuallyAssignTicket;
exports.isTicketAssignable = isTicketAssignable;
exports.isEligibleAgent = isEligibleAgent;
exports.createAssignmentSystemMessage = createAssignmentSystemMessage;
exports.emitTicketAssignment = emitTicketAssignment;
exports.withLocalLock = withLocalLock;
exports.withDistributedLock = withDistributedLock;
