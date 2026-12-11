"use strict";

const crypto = require("crypto");

const { ApiError } = require("../../utils/ApiError");
const { Message } = require("./message.model");

async function createMessageOnce({
  tenantId,
  conversationId,
  senderId = null,
  senderRole,
  senderName = null,
  content,
  messageType = "text",
  isInternal = false,
  clientMessageId,
}) {
  const normalizedContent = String(content || "").trim();
  if (!normalizedContent) {
    throw new ApiError("Message content is required", 400);
  }

  const idempotencyKey = clientMessageId || crypto.randomUUID();
  const uniqueFilter = { tenantId, conversationId, clientMessageId: idempotencyKey };
  const existing = await Message.findOne(uniqueFilter);
  if (existing) {
    return { message: existing, created: false };
  }

  try {
    const message = await Message.create({
      tenantId,
      conversationId,
      senderId,
      senderRole,
      senderName,
      content: normalizedContent,
      messageType,
      isInternal,
      clientMessageId: idempotencyKey,
    });
    return { message, created: true };
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await Message.findOne(uniqueFilter);
      if (duplicate) {
        return { message: duplicate, created: false };
      }
    }
    throw error;
  }
}

exports.createMessageOnce = createMessageOnce;
