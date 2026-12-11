"use strict";

const mongoose = require("mongoose");

const readReceiptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    readAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant ID is required"],
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: [true, "Conversation ID is required"],
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    senderRole: {
      type: String,
      enum: {
        values: ["customer", "agent", "supervisor", "tenant_admin", "system"],
        message: "{VALUE} is not a valid message sender role",
      },
      required: [true, "Sender role is required"],
    },
    senderName: {
      type: String,
      trim: true,
      default: null,
    },
    clientMessageId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: undefined,
    },
    content: {
      type: String,
      required: [true, "Message content is required"],
      trim: true,
    },
    messageType: {
      type: String,
      enum: {
        values: ["text", "system"],
        message: "{VALUE} is not a valid message type",
      },
      default: "text",
    },
    isInternal: {
      type: Boolean,
      default: false,
    },
    attachments: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    readBy: {
      type: [readReceiptSchema],
      default: [],
    },
  },
  { timestamps: true },
);

messageSchema.index({ tenantId: 1, conversationId: 1, createdAt: 1 });
messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ tenantId: 1, senderId: 1 });
messageSchema.index(
  { tenantId: 1, conversationId: 1, clientMessageId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientMessageId: { $type: "string" } },
  },
);

messageSchema.pre("validate", function validateMessage() {
  if (this.isInternal && this.senderRole === "customer") {
    this.invalidate("isInternal", "Customers cannot send internal notes");
  }
  if (this.messageType === "system" && this.senderRole !== "system") {
    this.invalidate("senderRole", "System messages must use the system sender role");
  }
  if (this.senderRole === "system" && this.messageType !== "system") {
    this.invalidate("messageType", "The system sender role requires a system message");
  }
});

const sanitizeTransform = (_doc, ret) => {
  if (ret._id) {
    ret.id = String(ret._id);
  }
  delete ret.__v;
  return ret;
};

messageSchema.set("toJSON", { transform: sanitizeTransform });
messageSchema.set("toObject", { transform: sanitizeTransform });

exports.Message =
  mongoose.models.Message || mongoose.model("Message", messageSchema);
