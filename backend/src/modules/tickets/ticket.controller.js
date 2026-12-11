"use strict";

const { asyncHandler } = require("../../utils/asyncHandler");
const ticketService = require("./ticket.service");
const { EmailNotification } = require("../notifications/email-notification.model");

exports.createTicketController = asyncHandler(async (req, res) => {
  const result = await ticketService.createTicket(
    req.body,
    req.userId,
    req.tenantId,
  );
  res.status(201).json({
    success: true,
    message: "Ticket created successfully",
    ticket: result.ticket,
    conversation: result.conversation,
    emailNotificationQueued: result.emailNotificationQueued,
  });
});

exports.listTicketsController = asyncHandler(async (req, res) => {
  const result = await ticketService.listCustomerTickets(
    req.userId,
    req.tenantId,
    req.query,
  );
  res.status(200).json({ success: true, ...result });
});

exports.listCustomerNotificationsController = asyncHandler(async (req, res) => {
  const notifications = await EmailNotification.find({
    tenantId: req.tenantId,
    recipientId: req.userId,
  })
    .select("type ticketId subject body status createdAt sentAt")
    .populate({ path: "ticketId", select: "ticketNumber subject" })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.status(200).json({ success: true, notifications });
});

exports.getTicketController = asyncHandler(async (req, res) => {
  const ticket = await ticketService.getCustomerTicket(
    req.params.id,
    req.userId,
    req.tenantId,
  );
  res.status(200).json({ success: true, ticket });
});

exports.updateCustomerTicketStatusController = asyncHandler(async (req, res) => {
  const ticket = await ticketService.updateCustomerTicketStatus(
    req.params.id,
    req.userId,
    req.tenantId,
    req.body.status,
  );
  res.status(200).json({ success: true, ticket });
});

exports.getConversationController = asyncHandler(async (req, res) => {
  const result = await ticketService.getCustomerConversation(
    req.params.id,
    req.userId,
    req.tenantId,
  );
  res.status(200).json({ success: true, ...result });
});

exports.getMessagesController = asyncHandler(async (req, res) => {
  const result = await ticketService.getCustomerMessages(
    req.params.id,
    req.userId,
    req.tenantId,
    req.query,
    req.tenantFeatures,
  );
  res.status(200).json({ success: true, ...result });
});

exports.sendMessageController = asyncHandler(async (req, res) => {
  const message = await ticketService.sendCustomerMessage(
    req.params.id,
    req.userId,
    req.tenantId,
    req.body.content,
    req.body.clientMessageId,
  );
  res.status(201).json({ success: true, ...message });
});
