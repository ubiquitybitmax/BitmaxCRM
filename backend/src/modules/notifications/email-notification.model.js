"use strict";

const mongoose = require("mongoose");

const emailNotificationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant ID is required"],
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    recipientEmail: {
      type: String,
      required: [true, "Recipient email is required"],
      lowercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: {
        values: [
          "ticket_created",
          "ticket_assigned",
          "customer_message",
          "agent_replied",
          "status_changed",
          "ticket_resolved",
        ],
        message: "{VALUE} is not a valid notification type",
      },
      required: [true, "Notification type is required"],
    },
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: [true, "Ticket ID is required"],
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: [true, "Conversation ID is required"],
    },
    subject: {
      type: String,
      required: [true, "Email subject is required"],
      trim: true,
    },
    body: {
      type: String,
      required: [true, "Email body is required"],
    },
    html: {
      type: String,
      default: undefined,
      select: false,
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "processing", "sent", "failed", "cancelled"],
        message: "{VALUE} is not a valid notification status",
      },
      default: "pending",
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
    },
    lastError: {
      type: String,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    providerAcceptedAt: {
      type: Date,
      default: null,
    },
    providerMessageId: {
      type: String,
      default: null,
    },
    dedupeKey: {
      type: String,
      default: undefined,
    },
    processingLockToken: {
      type: String,
      default: null,
      select: false,
    },
    processingLockExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  { timestamps: true },
);

emailNotificationSchema.index({ tenantId: 1, status: 1 });
emailNotificationSchema.index({ status: 1, nextRetryAt: 1 });
emailNotificationSchema.index({ ticketId: 1, type: 1 });
emailNotificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });
emailNotificationSchema.index({ processingLockExpiresAt: 1 });

const sanitizeTransform = (_doc, ret) => {
  if (ret._id) {
    ret.id = String(ret._id);
  }
  delete ret.__v;
  delete ret.processingLockToken;
  delete ret.processingLockExpiresAt;
  return ret;
};

emailNotificationSchema.set("toJSON", { transform: sanitizeTransform });
emailNotificationSchema.set("toObject", { transform: sanitizeTransform });

exports.EmailNotification =
  mongoose.models.EmailNotification ||
  mongoose.model("EmailNotification", emailNotificationSchema);
