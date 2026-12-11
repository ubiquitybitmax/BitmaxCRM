"use strict";

const mongoose = require("mongoose");
const { asyncHandler } = require("../../utils/asyncHandler");
const { ApiError } = require("../../utils/ApiError");
const { User } = require("./user.model");
const { Ticket } = require("../tickets/ticket.model");
const { Conversation } = require("../conversations/conversation.model");
const { Message } = require("../conversations/message.model");
const { EmailNotification } = require("../notifications/email-notification.model");
const { createMessageOnce } = require("../conversations/chat.service");
const {
  emitConversationMessage,
  emitConversationEvent,
  emitCustomerEvent,
  emitWorkspaceEvent,
} = require("../../config/socket");
const { enqueueCustomerNotification } = require("../notifications/email-notification.service");

const ASSIGNED_TICKET_STATUSES = new Set(["new", "open", "pending", "resolved", "closed"]);

function buildAssignedTicketFilter(query, tenantId, userId) {
  const filter = { tenantId, assignedAgentId: userId };
  if (query.status) {
    if (typeof query.status !== "string" || !ASSIGNED_TICKET_STATUSES.has(query.status)) {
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

async function findAssignedTicket(req) {
  const ticket = await Ticket.findOne({
    _id: req.params.id,
    tenantId: req.tenantId,
    assignedAgentId: req.userId,
  })
    .populate({ path: "assignedAgentId", select: "name status" })
    .populate({ path: "customerId", select: "name" });
  if (!ticket) {
    throw new ApiError("Ticket not found or not assigned to this agent", 404);
  }
  return ticket;
}

exports.listAssignedTickets = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const filter = buildAssignedTicketFilter(req.query, req.tenantId, req.userId);
  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .populate({ path: "assignedAgentId", select: "name status" })
      .populate({ path: "customerId", select: "name" })
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Ticket.countDocuments(filter),
  ]);
  const conversationIds = tickets.map((ticket) => ticket.conversationId).filter(Boolean);
  const summaries = conversationIds.length
    ? await Message.aggregate([
        {
          $match: {
            tenantId: req.tenantId,
            conversationId: { $in: conversationIds },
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
                isInternal: "$isInternal",
              },
            },
            unreadCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$senderRole", "customer"] },
                      { $eq: ["$isInternal", false] },
                      {
                        $not: [
                          {
                            $in: [
                              new mongoose.Types.ObjectId(req.userId),
                              { $ifNull: ["$readBy.userId", []] },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ])
    : [];
  const summaryByConversation = new Map(
    summaries.map((summary) => [String(summary._id), summary]),
  );
  const ticketSummaries = tickets.map((ticket) => {
    const data = ticket.toJSON();
    const summary = summaryByConversation.get(String(ticket.conversationId));
    return {
      ...data,
      lastMessage: summary?.lastMessage || null,
      unreadCount: summary?.unreadCount || 0,
    };
  });

  res.status(200).json({
    success: true,
    tickets: ticketSummaries,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });

});

exports.buildAssignedTicketFilter = buildAssignedTicketFilter;

exports.listUnassignedTickets = asyncHandler(async (req, res) => {
  const agent = await User.findOne({
    _id: req.userId,
    tenantId: req.tenantId,
    role: "agent",
    isActive: true,
  }).select("status");
  if (agent?.status !== "available") {
    res.status(200).json({ success: true, tickets: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } });
    return;
  }
  const tickets = await Ticket.find({
    tenantId: req.tenantId,
    assignedAgentId: null,
    status: { $in: ["new", "open", "pending"] },
  }).sort({ createdAt: 1 }).limit(100);
  res.status(200).json({
    success: true,
    tickets,
    pagination: { page: 1, limit: tickets.length || 100, total: tickets.length, pages: tickets.length ? 1 : 0 },
  });
});

exports.listCustomers = asyncHandler(async (req, res) => {
  const groupedTickets = await Ticket.aggregate([
    { $match: { tenantId: new mongoose.Types.ObjectId(req.tenantId), assignedAgentId: new mongoose.Types.ObjectId(req.userId) } },
    { $group: { _id: "$customerId", ticketCount: { $sum: 1 }, lastTicketAt: { $max: "$updatedAt" } } },
    { $sort: { lastTicketAt: -1 } },
  ]);
  const customers = groupedTickets.length
    ? await User.find({
        _id: { $in: groupedTickets.map((entry) => entry._id) },
        tenantId: req.tenantId,
        role: "customer",
      })
        .select("name email")
        .lean()
    : [];
  const customerById = new Map(customers.map((customer) => [String(customer._id), customer]));
  res.status(200).json({
    success: true,
    customers: groupedTickets
      .map((entry) => {
        const customer = customerById.get(String(entry._id));
        return customer ? {
          ...customer,
          id: String(customer._id),
          ticketCount: entry.ticketCount,
          lastTicketAt: entry.lastTicketAt,
        } : null;
      })
      .filter(Boolean),
  });
});

exports.listNotifications = asyncHandler(async (req, res) => {
  const assignedTickets = await Ticket.find({
    tenantId: req.tenantId,
    assignedAgentId: req.userId,
  })
    .select("ticketNumber subject status updatedAt conversationId")
    .lean();
  const conversationIds = assignedTickets.map((ticket) => ticket.conversationId).filter(Boolean);
  const [messages, emailNotifications] = await Promise.all([
    conversationIds.length
      ? Message.find({
          tenantId: req.tenantId,
          conversationId: { $in: conversationIds },
          senderRole: "customer",
          isInternal: false,
        })
          .populate({ path: "conversationId", select: "ticketId", populate: { path: "ticketId", select: "ticketNumber subject" } })
          .sort({ createdAt: -1 })
          .limit(30)
          .lean()
      : [],
    assignedTickets.length
      ? EmailNotification.find({
          tenantId: req.tenantId,
          ticketId: { $in: assignedTickets.map((ticket) => ticket._id) },
        })
          .select("type ticketId subject status createdAt sentAt")
          .sort({ createdAt: -1 })
          .limit(30)
          .lean()
      : [],
  ]);
  const assignmentEvents = assignedTickets.map((ticket) => ({
    id: `ticket:${ticket._id}`,
    type: "assigned_ticket_updated",
    at: ticket.updatedAt,
    ticketNumber: ticket.ticketNumber,
    detail: `${ticket.subject} — ${ticket.status}`,
  }));
  const messageEvents = messages.map((message) => ({
    id: `message:${message._id}`,
    type: "customer_message",
    at: message.createdAt,
    ticketNumber: message.conversationId?.ticketId?.ticketNumber || "Support ticket",
    detail: message.content,
  }));
  const emailEvents = emailNotifications.map((notification) => ({
    id: `email:${notification._id}`,
    type: notification.type,
    at: notification.createdAt,
    ticketNumber: String(notification.ticketId),
    detail: `${notification.subject} — email ${notification.status}`,
  }));
  const ticketsById = new Map(assignedTickets.map((ticket) => [String(ticket._id), ticket.ticketNumber]));
  for (const event of emailEvents) {
    const notification = emailNotifications.find((item) => `email:${item._id}` === event.id);
    event.ticketNumber = ticketsById.get(String(notification?.ticketId)) || "Support ticket";
  }
  const notifications = [...assignmentEvents, ...messageEvents, ...emailEvents]
    .sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime())
    .slice(0, 50);
  res.status(200).json({ success: true, notifications });
});

exports.listEmailNotifications = asyncHandler(async (req, res) => {
  const assignedTickets = await Ticket.find({
    tenantId: req.tenantId,
    assignedAgentId: req.userId,
  }).select("_id");
  const notifications = assignedTickets.length
    ? await EmailNotification.find({
        tenantId: req.tenantId,
        ticketId: { $in: assignedTickets.map((ticket) => ticket._id) },
      })
        .select("type ticketId recipientEmail subject status attempts createdAt sentAt providerMessageId")
        .populate({ path: "ticketId", select: "ticketNumber subject" })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
    : [];
  res.status(200).json({ success: true, notifications });
});

exports.getAssignedTicket = asyncHandler(async (req, res) => {
  const ticket = await findAssignedTicket(req);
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
  const ticket = await findAssignedTicket(req);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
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
    messagesQuery.sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit),
    Message.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    messages,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.sendTicketMessage = asyncHandler(async (req, res) => {
  const ticket = await findAssignedTicket(req);
  const conversation = await Conversation.findOne({
    _id: ticket.conversationId,
    tenantId: req.tenantId,
    ticketId: ticket._id,
  });
  if (!conversation) {
    throw new ApiError("Ticket conversation not found", 404);
  }
  const isInternal = req.body.isInternal === true;
  const agent = await User.findById(req.userId).select("name");
  const created = await createMessageOnce({
    tenantId: req.tenantId,
    conversationId: conversation._id,
    senderId: req.userId,
    senderRole: "agent",
    senderName: agent?.name || "Support Agent",
    content: req.body.content,
    isInternal,
    clientMessageId: req.body.clientMessageId,
  });
  if (!isInternal) {
    if (created.created) {
      emitConversationMessage(conversation._id, created.message);
      emitCustomerEvent(conversation.customerId, "ticket:activity", {
        ticketId: String(ticket._id),
        conversationId: String(conversation._id),
      });
      if (conversation.assignedTeamId) {
        emitWorkspaceEvent(req.tenantId, "ticket:activity", {
          ticketId: String(ticket._id),
          conversationId: String(conversation._id),
        });
      }
    }
    if (created.created) {
      void enqueueCustomerNotification({
          ticketId: ticket._id,
          type: "agent_replied",
          eventKey: created.message.clientMessageId || created.message._id,
          messageContent: created.message.content,
      }).catch((error) => {
        console.error("Could not queue agent-reply email notification:", error);
      });
    }
  }
  res.status(201).json({ success: true, message: created.message });
});

exports.updateTicketStatus = asyncHandler(async (req, res) => {
  const ticket = await findAssignedTicket(req);
  const status = req.body.status;
  const now = new Date();
  const updated = await Ticket.findOneAndUpdate(
    { _id: ticket._id, tenantId: req.tenantId, assignedAgentId: req.userId },
    {
      $set: {
        status,
        ...(status === "resolved" ? { resolvedAt: now } : {}),
        ...(status === "closed" ? { closedAt: now } : {}),
      },
    },
    { new: true, runValidators: true },
  );
  const conversationStatus = ["resolved", "closed"].includes(status) ? status : status === "new" ? "open" : status;
  await Conversation.updateOne(
    { _id: ticket.conversationId, tenantId: req.tenantId, ticketId: ticket._id },
    {
      $set: {
        status: conversationStatus,
        ...(status === "resolved" ? { resolvedAt: now } : {}),
        ...(status === "closed" ? { closedAt: now } : {}),
      },
    },
  );
  emitConversationEvent(ticket.conversationId, "ticket:status_changed", {
    ticketId: String(ticket._id),
    status,
  });
  emitCustomerEvent(ticket.customerId, "ticket:activity", {
    ticketId: String(ticket._id),
    conversationId: String(ticket.conversationId),
  });
  if (ticket.assignedTeamId) {
    emitWorkspaceEvent(req.tenantId, "ticket:activity", {
      ticketId: String(ticket._id),
      conversationId: String(ticket.conversationId),
    });
  }

  try {
    await enqueueCustomerNotification({
      ticketId: ticket._id,
      type: status === "resolved" ? "ticket_resolved" : "status_changed",
      eventKey: `status:${ticket.updatedAt?.getTime() || ticket._id}:${status}`,
    });
  } catch (error) {
    console.error("Could not queue ticket-status email notification:", error);
  }
  res.status(200).json({ success: true, ticket: updated });
});

exports.updateTicketPriority = asyncHandler(async (req, res) => {
  const ticket = await findAssignedTicket(req);
  const updatedTicket = await Ticket.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.tenantId, assignedAgentId: req.userId },
    { $set: { priority: req.body.priority } },
    { new: true, runValidators: true },
  );
  if (ticket.assignedTeamId) {
    emitWorkspaceEvent(req.tenantId, "ticket:activity", {
      ticketId: String(ticket._id),
      conversationId: String(ticket.conversationId),
    });
  }
  res.status(200).json({ success: true, ticket: updatedTicket });
});

exports.getDashboardStats = asyncHandler(async (req, res) => {
  const filter = { tenantId: req.tenantId, assignedAgentId: req.userId };
  const [assignedTickets, newTickets, openTickets, pendingTickets, resolvedTickets] = await Promise.all([
    Ticket.countDocuments(filter),
    Ticket.countDocuments({ ...filter, status: "new" }),
    Ticket.countDocuments({ ...filter, status: "open" }),
    Ticket.countDocuments({ ...filter, status: "pending" }),
    Ticket.countDocuments({ ...filter, status: { $in: ["resolved", "closed"] } }),
  ]);
  const agent = await User.findById(req.userId).select("status");
  res.status(200).json({
    success: true,
    stats: { assignedTickets, newTickets, openTickets, pendingTickets, resolvedTickets, status: agent?.status },
  });
});

exports.updateAvailability = asyncHandler(async (req, res) => {
  const agent = await User.findOneAndUpdate(
    {
      _id: req.userId,
      tenantId: req.tenantId,
      role: "agent",
      isActive: true,
    },
    { $set: { status: req.body.status } },
    { new: true, runValidators: true },
  ).select("name email role tenantId status isActive");

  if (!agent) {
    throw new ApiError("Active agent account not found", 404);
  }

  emitWorkspaceEvent(agent.tenantId, "tenant:data-updated", {
    kind: "agent_availability_changed",
    userId: String(agent._id),
  });
  res.status(200).json({
    success: true,
    status: agent.status,
    newAssignments: [],
  });
});
