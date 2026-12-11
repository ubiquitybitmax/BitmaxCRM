"use strict";

const { z } = require("zod");

const statusSchema = z.object({
  status: z.enum(["available", "busy", "offline"]),
}).strict();
const ticketStatusSchema = z.object({
  status: z.enum(["new", "open", "pending", "resolved", "closed"]),
}).strict();
const ticketPrioritySchema = z.object({
  priority: z.enum(["low", "medium", "high", "urgent"]),
}).strict();

function validateAgentStatus(req, res, next) {
  const result = statusSchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: result.error.issues[0]?.message || "Invalid availability status",
    });
    return;
  }
  req.body = result.data;
  next();
}

exports.validateAgentStatus = validateAgentStatus;

function validateTicketStatus(req, res, next) {
  const result = ticketStatusSchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({ success: false, message: "Invalid ticket status" });
    return;
  }
  req.body = result.data;
  next();
}

function validateTicketPriority(req, res, next) {
  const result = ticketPrioritySchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({ success: false, message: "Invalid ticket priority" });
    return;
  }
  req.body = result.data;
  next();
}

exports.validateTicketStatus = validateTicketStatus;
exports.validateTicketPriority = validateTicketPriority;
