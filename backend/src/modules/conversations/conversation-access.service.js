"use strict";

const { ApiError } = require("../../utils/ApiError");
const { Team } = require("../teams/team.model");
const { Conversation } = require("./conversation.model");

async function getAuthorizedConversation(user, conversationId) {
  if (!user?.userId || !user?.tenantId) {
    throw new ApiError("Authenticated tenant membership is required", 401);
  }
  const conversation = await Conversation.findOne({
    _id: conversationId,
    tenantId: user.tenantId,
  });
  if (!conversation) {
    throw new ApiError("Conversation not found", 404);
  }

  if (user.role === "customer" && String(conversation.customerId) === String(user.userId)) {
    return conversation;
  }
  if (user.role === "tenant_admin") {
    return conversation;
  }
  if (user.role === "agent" && String(conversation.assignedAgentId || "") === String(user.userId)) {
    return conversation;
  }
  if (user.role === "supervisor" && conversation.assignedTeamId) {
    const team = await Team.findOne({
      _id: conversation.assignedTeamId,
      tenantId: user.tenantId,
      supervisorId: user.userId,
      isActive: true,
    }).select("_id");
    if (team) return conversation;
  }
  throw new ApiError("You are not authorized to access this conversation", 403);
}

exports.getAuthorizedConversation = getAuthorizedConversation;
