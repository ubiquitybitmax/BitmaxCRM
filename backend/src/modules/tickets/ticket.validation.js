"use strict";

const { z } = require("zod");

const objectIdSchema = z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid ID");

const createTicketSchema = z
  .object({
    subject: z.string().trim().min(3).max(200),
    description: z.string().trim().min(3).max(10000),
    priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  })
  .strict();

const sendMessageSchema = z
  .object({
    content: z.string().trim().min(1).max(10000),
    clientMessageId: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

const customerStatusSchema = z
  .object({
    status: z.enum(["pending", "resolved"]),
  })
  .strict();

function validateCreateTicket(req, res, next) {
  const result = createTicketSchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: result.error.issues[0]?.message || "Invalid ticket data",
    });
    return;
  }
  req.body = result.data;
  next();
}

function validateSendMessage(req, res, next) {
  const result = sendMessageSchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: result.error.issues[0]?.message || "Invalid message",
    });
    return;
  }
  req.body = result.data;
  next();
}

function validateTicketId(req, res, next) {
  const result = objectIdSchema.safeParse(req.params.id);
  if (!result.success) {
    res.status(400).json({ success: false, message: "Invalid ticket ID" });
    return;
  }
  next();
}

function validateCustomerTicketStatus(req, res, next) {
  const result = customerStatusSchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: result.error.issues[0]?.message || "Invalid ticket status",
    });
    return;
  }
  req.body = result.data;
  next();
}

exports.validateCreateTicket = validateCreateTicket;
exports.validateSendMessage = validateSendMessage;
exports.validateTicketId = validateTicketId;
exports.validateCustomerTicketStatus = validateCustomerTicketStatus;
