"use strict";

const mongoose = require("mongoose");

const auditEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true },
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", required: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorRole: { type: String, enum: ["agent", "customer", "system"], required: true },
    event: {
      type: String,
      enum: [
        "request_created",
        "customer_accepted",
        "customer_declined",
        "browser_permission_granted",
        "browser_permission_denied",
        "sharing_started",
        "customer_stopped",
        "agent_ended",
        "participant_disconnected",
        "request_expired",
        "connection_failed",
        "assignment_changed",
      ],
      required: true,
    },
    timestamp: { type: Date, default: Date.now, required: true },
    reason: { type: String, maxlength: 200, default: "" },
  },
  { _id: false },
);

const screenShareSessionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    agentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["requested", "accepted", "connecting", "active", "declined", "failed", "ended"],
      default: "requested",
      required: true,
    },
    requestedAt: { type: Date, default: Date.now, required: true },
    requestExpiresAt: { type: Date, required: true },
    consentAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    endedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    endReason: { type: String, maxlength: 200, default: "" },
    auditEvents: { type: [auditEventSchema], default: [] },
  },
  { timestamps: true, optimisticConcurrency: true },
);

screenShareSessionSchema.index(
  { conversationId: 1 },
  { unique: true, partialFilterExpression: { endedAt: null } },
);
screenShareSessionSchema.index({ tenantId: 1, ticketId: 1, requestedAt: -1 });
screenShareSessionSchema.index({ tenantId: 1, customerId: 1, status: 1 });
screenShareSessionSchema.index({ tenantId: 1, agentId: 1, status: 1 });

screenShareSessionSchema.set("toJSON", {
  transform: (_doc, ret) => {
    if (ret._id) ret.id = String(ret._id);
    delete ret.__v;
    return ret;
  },
});

exports.ScreenShareSession =
  mongoose.models.ScreenShareSession ||
  mongoose.model("ScreenShareSession", screenShareSessionSchema);
