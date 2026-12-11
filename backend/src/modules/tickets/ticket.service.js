"use strict";

const mongoose = require("mongoose");

const { ApiError } = require("../../utils/ApiError");
const { syncCustomerContact } = require("../customers/customer-contact.service");
const { User } = require("../users/user.model");
const { Conversation } = require("../conversations/conversation.model");
const { Message } = require("../conversations/message.model");
const { Ticket } = require("./ticket.model");
const { createTicketNumber } = require("./ticket-number");
const { createMessageOnce } = require("../conversations/chat.service");
const {
  emitConversationMessage,
  emitConversationEvent,
  emitAgentEvent,
  emitCustomerEvent,
  emitWorkspaceEvent,
} = require("../../config/socket");
const { enqueueCustomerNotification } = require("../notifications/email-notification.service");

async function getCustomerContext(userId, tenantId) {
  if (!tenantId) {
    throw new ApiError("Tenant context missing for authenticated customer", 403);
  }

  const customer = await User.findOne({
    _id: userId,
    tenantId,
    role: "customer",
    isActive: true,
  }).select("_id name email tenantId role");

  if (!customer) {
    throw new ApiError("Authenticated customer account was not found", 403);
  }

  return customer;
}

async function finalizeTicketCreation(result) {
  emitWorkspaceEvent(
    result.ticket.tenantId,
    "ticket:created",
    {
      ticketId: String(result.ticket._id),
      conversationId: String(result.conversation._id),
      status: result.ticket.status,
    },
  );
  emitCustomerEvent(result.ticket.customerId, "ticket:created", {
    ticketId: String(result.ticket._id),
    conversationId: String(result.conversation._id),
  });
  try {
    await enqueueCustomerNotification({
      ticketId: result.ticket._id,
      type: "ticket_created",
      eventKey: "created",
    });
    return { ...result, emailNotificationQueued: true };
  } catch (error) {
    console.error("Ticket created, but its confirmation email could not be queued:", error);
    return { ...result, emailNotificationQueued: false };
  }
}

async function createTicketWithoutTransaction(input, customer, contact) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let ticket = null;
    let conversation = null;
    try {
      ticket = await Ticket.create({
        tenantId: customer.tenantId,
        customerId: customer._id,
        customerContactId: contact._id,
        ticketNumber: await createTicketNumber(customer.tenantId),
        subject: input.subject,
        description: input.description,
        status: "new",
        priority: input.priority || "medium",
        source: "customer_portal",
      });

      conversation = await Conversation.create({
        tenantId: customer.tenantId,
        ticketId: ticket._id,
        customerId: customer._id,
        status: "open",
      });

      ticket.conversationId = conversation._id;
      await ticket.save();
    } catch (error) {
      if (conversation?._id) {
        await Conversation.deleteOne({ _id: conversation._id });
      }
      if (ticket?._id) {
        await Ticket.deleteOne({ _id: ticket._id });
      }
      if (error?.code === 11000) {
        continue;
      }
      throw error;
    }

    return finalizeTicketCreation({ ticket, conversation });
  }
  throw new ApiError("Could not generate a unique ticket number", 409);
}

async function createTicket(input, userId, tenantId) {
  const customer = await getCustomerContext(userId, tenantId);
  const contact = await syncCustomerContact(customer);

  if (!mongoose.connection.readyState) {
    return createTicketWithoutTransaction(input, customer, contact);
  }

  let session = null;
  try {
    session = await mongoose.startSession();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      session.startTransaction();
      try {
        const [ticket] = await Ticket.create(
          [
            {
              tenantId: customer.tenantId,
              customerId: customer._id,
              customerContactId: contact._id,
              ticketNumber: await createTicketNumber(customer.tenantId),
              subject: input.subject,
              description: input.description,
              status: "new",
              priority: input.priority || "medium",
              source: "customer_portal",
            },
          ],
          { session },
        );

        const [conversation] = await Conversation.create(
          [
            {
              tenantId: customer.tenantId,
              ticketId: ticket._id,
              customerId: customer._id,
              status: "open",
            },
          ],
          { session },
        );

        ticket.conversationId = conversation._id;
        await ticket.save({ session });
        await session.commitTransaction();
        return finalizeTicketCreation({ ticket, conversation });
      } catch (error) {
        if (error?.code === 11000) {
          continue;
        }
        throw error;
      } finally {
        if (session.inTransaction()) {
          await session.abortTransaction();
        }
      }
    }
  } catch (error) {
    if (session?.inTransaction()) {
      await session.abortTransaction();
    }
    if (
      error?.codeName === "IllegalOperation" ||
      error?.message?.includes("Transaction numbers") ||
      error?.message?.includes("replica set")
    ) {
      return createTicketWithoutTransaction(input, customer, contact);
    }
    throw error;
  } finally {
    await session?.endSession();
  }

  throw new ApiError("Could not generate a unique ticket number", 409);
}

async function findOwnedTicket(ticketId, userId, tenantId) {
  const ticket = await Ticket.findOne({
    _id: ticketId,
    tenantId,
    customerId: userId,
  });
  if (!ticket) {
    throw new ApiError("Ticket not found", 404);
  }
  return ticket;
}

function isTransactionUnsupported(error) {
  return Boolean(
    error?.codeName === "IllegalOperation" ||
    error?.message?.includes("Transaction numbers") ||
    error?.message?.includes("replica set") ||
    error?.message?.includes("does not support transactions"),
  );
}

function getCustomerStatusFields(status, now) {
  return {
    status,
    resolvedAt: status === "resolved" ? now : null,
    closedAt: null,
  };
}

async function updateCustomerStatusWithoutTransaction({
  ticket,
  conversation,
  userId,
  tenantId,
  status,
  now,
}) {
  const ticketFilter = {
    _id: ticket._id,
    tenantId,
    customerId: userId,
    status: ticket.status,
    ...(ticket.updatedAt ? { updatedAt: ticket.updatedAt } : {}),
  };
  const updatedTicket = await Ticket.findOneAndUpdate(
    ticketFilter,
    { $set: { ...getCustomerStatusFields(status, now), updatedAt: now } },
    { new: true, runValidators: true, timestamps: false },
  );
  if (!updatedTicket) {
    throw new ApiError("Ticket status changed; refresh and try again", 409);
  }

  const conversationFilter = {
    _id: conversation._id,
    tenantId,
    ticketId: ticket._id,
    customerId: userId,
    status: conversation.status,
    ...(conversation.updatedAt ? { updatedAt: conversation.updatedAt } : {}),
  };
  try {
    const updatedConversation = await Conversation.findOneAndUpdate(
      conversationFilter,
      { $set: { ...getCustomerStatusFields(status, now), updatedAt: now } },
      { new: true, runValidators: true, timestamps: false },
    );
    if (!updatedConversation) {
      throw new ApiError("Conversation status changed; refresh and try again", 409);
    }
  } catch (error) {
    try {
      const rollback = await Ticket.updateOne(
        { ...ticketFilter, status, updatedAt: now },
        {
          $set: {
            status: ticket.status,
            resolvedAt: ticket.resolvedAt,
            closedAt: ticket.closedAt,
            updatedAt: ticket.updatedAt,
          },
        },
        { timestamps: false },
      );
      if (rollback.matchedCount !== 1) {
        throw new Error("Ticket status rollback did not match the updated ticket");
      }
    } catch (rollbackError) {
      console.error("Could not roll back customer ticket status update:", rollbackError);
      throw new ApiError("Ticket status update failed and could not be rolled back", 500);
    }
    throw error;
  }
  return updatedTicket;
}

async function updateCustomerTicketStatus(ticketId, userId, tenantId, status) {
  const { ticket, conversation } = await getCustomerConversation(ticketId, userId, tenantId);
  if (!["new", "open", "pending"].includes(ticket.status)) {
    throw new ApiError("Only active tickets can be updated by the customer", 409);
  }

  const now = new Date();
  const ticketFilter = {
    _id: ticket._id,
    tenantId,
    customerId: userId,
    status: ticket.status,
  };
  let updatedTicket;
  let session;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    updatedTicket = await Ticket.findOneAndUpdate(
      ticketFilter,
      { $set: getCustomerStatusFields(status, now) },
      { new: true, runValidators: true, session },
    );
    if (!updatedTicket) {
      throw new ApiError("Ticket status changed; refresh and try again", 409);
    }
    const updatedConversation = await Conversation.findOneAndUpdate(
      {
        _id: conversation._id,
        tenantId,
        ticketId: ticket._id,
        customerId: userId,
        status: conversation.status,
      },
      { $set: getCustomerStatusFields(status, now) },
      { new: true, runValidators: true, session },
    );
    if (!updatedConversation) {
      throw new ApiError("Conversation not found", 404);
    }
    await session.commitTransaction();
  } catch (error) {
    if (session?.inTransaction()) {
      await session.abortTransaction();
    }
    if (!isTransactionUnsupported(error)) {
      throw error;
    }
    updatedTicket = await updateCustomerStatusWithoutTransaction({
      ticket,
      conversation,
      userId,
      tenantId,
      status,
      now,
    });
  } finally {
    await session?.endSession();
  }

  emitConversationEvent(conversation._id, "ticket:status_changed", {
    ticketId: String(ticket._id),
    status,
  });
  void enqueueCustomerNotification({
    ticketId: ticket._id,
    type: status === "resolved" ? "ticket_resolved" : "status_changed",
    eventKey: `customer-status:${ticket.updatedAt?.getTime() || ticket._id}:${status}`,
  }).catch((error) => {
    console.error("Could not queue customer ticket-status email notification:", error);
  });
  if (conversation.assignedTeamId) {
    emitWorkspaceEvent(tenantId, "ticket:activity", {
      ticketId: String(ticket._id),
      conversationId: String(conversation._id),
    });
  }
  return updatedTicket;
}

async function listCustomerTickets(userId, tenantId, query) {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const filter = { tenantId, customerId: userId };
  if (query.status) {
    filter.status = query.status;
  }

  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .populate({ path: "assignedAgentId", select: "name status" })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Ticket.countDocuments(filter),
  ]);

  return { tickets, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function getCustomerTicket(ticketId, userId, tenantId) {
  const ticket = await Ticket.findOne({
    _id: ticketId,
    tenantId,
    customerId: userId,
  }).populate({ path: "assignedAgentId", select: "name status" });
  if (!ticket) {
    throw new ApiError("Ticket not found", 404);
  }
  return ticket;
}

async function getCustomerConversation(ticketId, userId, tenantId) {
  const ticket = await findOwnedTicket(ticketId, userId, tenantId);
  if (!ticket.conversationId) {
    throw new ApiError("Conversation not found", 404);
  }
  const conversation = await Conversation.findOne({
    _id: ticket.conversationId,
    tenantId,
    ticketId: ticket._id,
    customerId: userId,
  });
  if (!conversation) {
    throw new ApiError("Conversation not found", 404);
  }
  return { ticket, conversation };
}

async function getCustomerMessages(ticketId, userId, tenantId, query, tenantFeatures = {}) {
  const { conversation } = await getCustomerConversation(ticketId, userId, tenantId);
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
  const filter = {
    tenantId,
    conversationId: conversation._id,
    isInternal: false,
  };

  const messagesQuery = Message.find(filter);
  if (tenantFeatures.fileAttachments === false) {
    messagesQuery.select("-attachments");
  }
  const [messages, total] = await Promise.all([
    messagesQuery
      .sort({ createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Message.countDocuments(filter),
  ]);

  return {
    conversation,
    messages,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

async function sendCustomerMessage(ticketId, userId, tenantId, content, clientMessageId) {
  const { conversation } = await getCustomerConversation(ticketId, userId, tenantId);
  const customer = await User.findById(userId).select("name");
  const created = await createMessageOnce({
    tenantId,
    conversationId: conversation._id,
    senderId: userId,
    senderRole: "customer",
    senderName: customer?.name || "Customer",
    content,
    messageType: "text",
    isInternal: false,
    clientMessageId,
  });
  if (created.created) {
    emitConversationMessage(conversation._id, created.message);
  }
  if (created.created && conversation.assignedAgentId) {
    emitAgentEvent(conversation.assignedAgentId, "ticket:activity", {
      ticketId: String(conversation.ticketId),
      conversationId: String(conversation._id),
    });
  }
  if (created.created) {
    emitCustomerEvent(userId, "ticket:activity", {
      ticketId: String(conversation.ticketId),
      conversationId: String(conversation._id),
    });
  }
  if (created.created && conversation.assignedTeamId) {
    emitWorkspaceEvent(tenantId, "ticket:activity", {
      ticketId: String(conversation.ticketId),
      conversationId: String(conversation._id),
    });
  }
  if (created.created) {
    void enqueueCustomerNotification({
      ticketId: conversation.ticketId,
      type: "customer_message",
      eventKey: created.message.clientMessageId || created.message._id,
      messageContent: created.message.content,
    }).catch((error) => {
      console.error("Could not queue customer-message email notification:", error);
    });
  }
  return { message: created.message };
}

exports.findOrCreateCustomerContact = syncCustomerContact;
exports.createTicket = createTicket;
exports.listCustomerTickets = listCustomerTickets;
exports.getCustomerTicket = getCustomerTicket;
exports.getCustomerConversation = getCustomerConversation;
exports.getCustomerMessages = getCustomerMessages;
exports.sendCustomerMessage = sendCustomerMessage;
exports.updateCustomerTicketStatus = updateCustomerTicketStatus;
