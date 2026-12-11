"use strict";

const mongoose = require("mongoose");
const { asyncHandler } = require("../../utils/asyncHandler");
const { ApiError } = require("../../utils/ApiError");
const { Team } = require("../teams/team.model");
const { Ticket } = require("../tickets/ticket.model");
const { Conversation } = require("../conversations/conversation.model");
const { Message } = require("../conversations/message.model");
const assignmentService = require("../routing/assignment.service");
const { User } = require("./user.model");

const ACTIVE_TICKET_STATUSES = ["new", "open", "pending"];
const TICKET_STATUSES = new Set([...ACTIVE_TICKET_STATUSES, "resolved", "closed"]);

async function getSupervisorScope(tenantId, supervisorId) {
  const teams = await Team.find({
    tenantId,
    supervisorId,
    isActive: true,
  }).select("_id name agentIds");
  const agentIds = [...new Set(
    teams.flatMap((team) => (team.agentIds || []).map((agentId) => String(agentId))),
  )];
  const teamIds = teams.map((team) => team._id);
  const clauses = [];
  if (teamIds.length) clauses.push({ assignedTeamId: { $in: teamIds } });
  if (agentIds.length) {
    clauses.push({
      assignedAgentId: { $in: agentIds },
      assignedTeamId: null,
    });
  }
  return {
    teams,
    teamIds,
    agentIds,
    ticketFilter: {
      tenantId,
      $or: clauses.length ? clauses : [{ _id: null }],
    },
  };
}

function buildSupervisorTicketFilter(query, tenantId, ticketScope, unassigned = false) {
  const filter = unassigned
    ? {
        tenantId,
        assignedAgentId: null,
        status: { $in: ACTIVE_TICKET_STATUSES },
      }
    : { ...ticketScope };

  if (query.status && query.status !== "all") {
    const allowedStatuses = unassigned
      ? ACTIVE_TICKET_STATUSES
      : [...TICKET_STATUSES];
    if (typeof query.status !== "string" || !allowedStatuses.includes(query.status)) {
      throw new ApiError("Invalid ticket status filter", 400);
    }
    filter.status = query.status;
  }

  const hasStartDate = query.startDate !== undefined && query.startDate !== "";
  const hasEndDate = query.endDate !== undefined && query.endDate !== "";
  if (hasStartDate || hasEndDate) {
    if (
      typeof query.startDate !== "string" ||
      typeof query.endDate !== "string" ||
      !hasStartDate ||
      !hasEndDate
    ) {
      throw new ApiError("Both startDate and endDate are required", 400);
    }
    const startDate = new Date(query.startDate);
    const endDate = new Date(query.endDate);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate >= endDate
    ) {
      throw new ApiError("Invalid ticket date range", 400);
    }
    filter.createdAt = { $gte: startDate, $lt: endDate };
  }
  return filter;
}

function paginationFromQuery(query) {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  return { page, limit };
}

function toObjectId(value) {
  if (!mongoose.Types.ObjectId.isValid(String(value))) {
    throw new ApiError("Invalid identifier", 400);
  }
  return new mongoose.Types.ObjectId(String(value));
}

async function findSupervisorTicket(req, scope) {
  const populateTicket = (query) => query
    .populate({ path: "assignedAgentId", select: "name email status" })
    .populate({ path: "customerId", select: "name email" });
  let ticket = await populateTicket(Ticket.findOne({
    ...scope.ticketFilter,
    _id: req.params.id,
  }));
  if (!ticket) {
    ticket = await populateTicket(Ticket.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      assignedAgentId: null,
      status: { $in: ACTIVE_TICKET_STATUSES },
    }));
  }
  if (!ticket) {
    throw new ApiError("Ticket not found or outside your authorized teams", 404);
  }
  return ticket;
}

async function getActiveTeamAgents(tenantId, agentIds) {
  if (!agentIds.length) return [];
  return User.find({
    _id: { $in: agentIds },
    tenantId,
    role: "agent",
    isActive: true,
  })
    .select("_id name email role status isActive")
    .sort({ name: 1 });
}

exports.getDashboardStats = asyncHandler(async (req, res) => {
  const { agentIds, ticketFilter } = await getSupervisorScope(req.tenantId, req.userId);
  const agents = await getActiveTeamAgents(req.tenantId, agentIds);
  const [
    totalTickets,
    unassignedTickets,
    openTickets,
    pendingTickets,
    resolvedTickets,
  ] = await Promise.all([
    Ticket.countDocuments(ticketFilter),
    Ticket.countDocuments({
      tenantId: req.tenantId,
      assignedAgentId: null,
      status: { $in: ACTIVE_TICKET_STATUSES },
    }),
    Ticket.countDocuments({ ...ticketFilter, status: "open" }),
    Ticket.countDocuments({ ...ticketFilter, status: "pending" }),
    Ticket.countDocuments({ ...ticketFilter, status: { $in: ["resolved", "closed"] } }),
  ]);
  res.status(200).json({
    success: true,
    stats: {
      totalAgents: agents.length,
      availableAgents: agents.filter((agent) => agent.status === "available").length,
      busyAgents: agents.filter((agent) => agent.status === "busy").length,
      offlineAgents: agents.filter((agent) => agent.status === "offline").length,
      totalTickets,
      unassignedTickets,
      openTickets,
      pendingTickets,
      resolvedTickets,
    },
  });
});

exports.listTeams = asyncHandler(async (req, res) => {
  const { teams } = await getSupervisorScope(req.tenantId, req.userId);
  const teamIds = teams.map((team) => team._id);
  const populatedTeams = teamIds.length
    ? await Team.find({
        _id: { $in: teamIds },
        tenantId: req.tenantId,
        supervisorId: req.userId,
        isActive: true,
      })
        .populate({ path: "agentIds", select: "name email status isActive" })
        .sort({ name: 1 })
    : [];
  res.status(200).json({ success: true, teams: populatedTeams });
});

exports.getTeam = asyncHandler(async (req, res) => {
  const teamId = toObjectId(req.params.id);
  const team = await Team.findOne({
    _id: teamId,
    tenantId: req.tenantId,
    supervisorId: req.userId,
    isActive: true,
  }).populate({ path: "agentIds", select: "name email status isActive" });
  if (!team) {
    throw new ApiError("Team not found or not assigned to this supervisor", 404);
  }
  res.status(200).json({ success: true, team });
});

exports.listTeamMembers = asyncHandler(async (req, res) => {
  const { agentIds, teamIds } = await getSupervisorScope(req.tenantId, req.userId);
  const agents = await getActiveTeamAgents(req.tenantId, agentIds);
  const members = await Promise.all(agents.map(async (agent) => ({
    ...agent.toJSON(),
    activeTickets: await Ticket.countDocuments({
      tenantId: req.tenantId,
      assignedAgentId: agent._id,
      status: { $in: ACTIVE_TICKET_STATUSES },
      $or: [
        { assignedTeamId: { $in: teamIds } },
        { assignedTeamId: null },
      ],
    }),
  })));
  res.status(200).json({ success: true, members });
});

exports.listTickets = asyncHandler(async (req, res) => {
  const { ticketFilter } = await getSupervisorScope(req.tenantId, req.userId);
  const { page, limit } = paginationFromQuery(req.query);
  const filter = buildSupervisorTicketFilter(req.query, req.tenantId, ticketFilter);
  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .populate({ path: "assignedAgentId", select: "name email status" })
      .populate({ path: "customerId", select: "name email" })
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Ticket.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    tickets,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.listUnassignedTickets = asyncHandler(async (req, res) => {
  const { page, limit } = paginationFromQuery(req.query);
  const filter = buildSupervisorTicketFilter(req.query, req.tenantId, null, true);
  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .populate({ path: "customerId", select: "name email" })
      .sort({ createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Ticket.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    tickets,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.getTicket = asyncHandler(async (req, res) => {
  const scope = await getSupervisorScope(req.tenantId, req.userId);
  const ticket = await findSupervisorTicket(req, scope);
  const conversation = ticket.conversationId
    ? await Conversation.findOne({
        _id: ticket.conversationId,
        tenantId: req.tenantId,
        ticketId: ticket._id,
      })
    : null;
  res.status(200).json({ success: true, ticket, conversation });
});

exports.getTicketMessages = asyncHandler(async (req, res) => {
  const scope = await getSupervisorScope(req.tenantId, req.userId);
  const ticket = await findSupervisorTicket(req, scope);
  const { page, limit } = paginationFromQuery(req.query);
  const filter = {
    tenantId: req.tenantId,
    conversationId: ticket.conversationId,
    ...(req.tenantFeatures?.internalAgentChat === false ? { isInternal: false } : {}),
  };
  const messagesQuery = Message.find(filter);
  if (req.tenantFeatures?.fileAttachments === false) {
    messagesQuery.select("-attachments");
  }
  const [messages, total] = await Promise.all([
    messagesQuery
      .sort({ createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Message.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    messages,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.getPerformance = asyncHandler(async (req, res) => {
  const { agentIds, teamIds } = await getSupervisorScope(req.tenantId, req.userId);
  const agents = await getActiveTeamAgents(req.tenantId, agentIds);
  const validAgentIds = agents.map((agent) => agent._id);
  const authorizedTicketClauses = [];
  if (teamIds.length) {
    authorizedTicketClauses.push({
      assignedTeamId: { $in: teamIds.map((teamId) => toObjectId(teamId)) },
    });
  }
  if (validAgentIds.length) {
    authorizedTicketClauses.push({
      assignedAgentId: { $in: validAgentIds },
      assignedTeamId: null,
    });
  }
  const metrics = validAgentIds.length
    ? await Ticket.aggregate([
        {
          $match: {
            tenantId: toObjectId(req.tenantId),
            $or: authorizedTicketClauses,
          },
        },
        {
          $group: {
            _id: "$assignedAgentId",
            totalTickets: { $sum: 1 },
            activeTickets: {
              $sum: { $cond: [{ $in: ["$status", ACTIVE_TICKET_STATUSES] }, 1, 0] },
            },
            resolvedTickets: {
              $sum: { $cond: [{ $in: ["$status", ["resolved", "closed"]] }, 1, 0] },
            },
            averageResolutionMs: {
              $avg: {
                $cond: [
                  { $in: ["$status", ["resolved", "closed"]] },
                  { $subtract: [{ $ifNull: ["$resolvedAt", "$closedAt"] }, "$createdAt"] },
                  null,
                ],
              },
            },
          },
        },
      ])
    : [];
  const metricByAgent = new Map(metrics.map((metric) => [String(metric._id), metric]));
  const performance = agents.map((agent) => {
    const metric = metricByAgent.get(String(agent._id)) || {};
    return {
      id: String(agent._id),
      name: agent.name,
      email: agent.email,
      status: agent.status,
      totalTickets: metric.totalTickets || 0,
      activeTickets: metric.activeTickets || 0,
      resolvedTickets: metric.resolvedTickets || 0,
      averageResolutionHours: Number.isFinite(metric.averageResolutionMs)
        ? Math.round((metric.averageResolutionMs / 3_600_000) * 10) / 10
        : null,
    };
  });
  res.status(200).json({
    success: true,
    performance,
    summary: {
      totalAgents: performance.length,
      totalTickets: performance.reduce((sum, agent) => sum + agent.totalTickets, 0),
      activeTickets: performance.reduce((sum, agent) => sum + agent.activeTickets, 0),
      resolvedTickets: performance.reduce((sum, agent) => sum + agent.resolvedTickets, 0),
    },
  });
});

exports.getMonitoring = asyncHandler(async (req, res) => {
  const { ticketFilter } = await getSupervisorScope(req.tenantId, req.userId);
  const filter = { ...ticketFilter, status: { $in: ACTIVE_TICKET_STATUSES } };
  const tickets = await Ticket.find(filter)
    .populate({ path: "assignedAgentId", select: "name email status" })
    .populate({ path: "customerId", select: "name email" })
    .sort({ updatedAt: -1 })
    .limit(100);
  const conversationIds = tickets.map((ticket) => ticket.conversationId).filter(Boolean);
  const lastMessages = conversationIds.length
    ? await Message.aggregate([
        {
          $match: {
            tenantId: toObjectId(req.tenantId),
            conversationId: { $in: conversationIds },
            isInternal: { $ne: true },
          },
        },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: "$conversationId",
            lastMessage: {
              $first: {
                content: "$content",
                senderRole: "$senderRole",
                createdAt: "$createdAt",
              },
            },
          },
        },
      ])
    : [];
  const messageByConversation = new Map(
    lastMessages.map((entry) => [String(entry._id), entry.lastMessage]),
  );
  res.status(200).json({
    success: true,
    tickets: tickets.map((ticket) => ({
      ...ticket.toJSON(),
      lastMessage: messageByConversation.get(String(ticket.conversationId)) || null,
    })),
    refreshedAt: new Date().toISOString(),
  });
});

async function getAssignableAgent(req, agentId) {
  const targetAgentId = toObjectId(agentId);
  const [agent, team] = await Promise.all([
    User.findOne({
      _id: targetAgentId,
      tenantId: req.tenantId,
      role: "agent",
      isActive: true,
      status: "available",
    }).select("_id name status"),
    Team.findOne({
      tenantId: req.tenantId,
      supervisorId: req.userId,
      isActive: true,
      agentIds: targetAgentId,
    }).sort({ createdAt: 1 }),
  ]);
  if (!team) {
    throw new ApiError("Agent is not a member of your active team", 403);
  }
  if (!agent) {
    throw new ApiError("Agent must be active and available", 409);
  }
  return { agent, team };
}

async function assignOrReassign(req, res, reassign) {
  const { agent, team } = await getAssignableAgent(req, req.body.agentId);
  const scope = await getSupervisorScope(req.tenantId, req.userId);
  const ticketFilter = reassign
    ? { ...scope.ticketFilter, _id: req.params.id }
    : {
        _id: req.params.id,
        tenantId: req.tenantId,
        assignedAgentId: null,
        status: { $in: ACTIVE_TICKET_STATUSES },
      };
  const ticket = await Ticket.findOne(ticketFilter).select("_id assignedAgentId");
  if (!ticket) {
    throw new ApiError(
      reassign
        ? "Ticket not found or outside your authorized teams"
        : "Unassigned ticket not found in this tenant",
      404,
    );
  }
  if (reassign && !ticket.assignedAgentId) {
    throw new ApiError("Ticket is not currently assigned", 409);
  }
  if (!reassign && ticket.assignedAgentId) {
    throw new ApiError("Ticket is already assigned", 409);
  }
  const result = await assignmentService.manuallyAssignTicket(
    req.params.id,
    agent._id,
    req.tenantId,
    {
      team,
      expectedAssignedAgentId: ticket.assignedAgentId || null,
    },
  );
  res.status(200).json({
    success: true,
    ticket: result.ticket,
    conversation: result.conversation,
    assigned: result.assigned,
  });
}

exports.assignTicket = asyncHandler(async (req, res) => assignOrReassign(req, res, false));
exports.reassignTicket = asyncHandler(async (req, res) => assignOrReassign(req, res, true));

exports.getSupervisorScope = getSupervisorScope;
exports.buildSupervisorTicketFilter = buildSupervisorTicketFilter;
