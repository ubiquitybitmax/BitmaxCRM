"use strict";

const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant ID is required"],
    },
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: [true, "Ticket ID is required"],
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Customer ID is required"],
    },
    assignedAgentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignedTeamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: ["open", "pending", "resolved", "closed"],
        message: "{VALUE} is not a valid conversation status",
      },
      default: "open",
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

conversationSchema.index({ tenantId: 1 });
conversationSchema.index({ tenantId: 1, ticketId: 1 }, { unique: true });
conversationSchema.index({ tenantId: 1, customerId: 1 });
conversationSchema.index({ tenantId: 1, assignedAgentId: 1 });
conversationSchema.index({ tenantId: 1, status: 1 });

const sanitizeTransform = (_doc, ret) => {
  if (ret._id) {
    ret.id = String(ret._id);
  }
  delete ret.__v;
  return ret;
};

conversationSchema.set("toJSON", { transform: sanitizeTransform });
conversationSchema.set("toObject", { transform: sanitizeTransform });

exports.Conversation =
  mongoose.models.Conversation ||
  mongoose.model("Conversation", conversationSchema);
