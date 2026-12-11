"use strict";

const { ApiError } = require("../../utils/ApiError");
const { env } = require("../../config/env");
const { getAuthorizedConversation } = require("../conversations/conversation-access.service");
const { Ticket } = require("../tickets/ticket.model");
const { ScreenShareSession } = require("./screen-share.model");

const REQUEST_TTL_MS = 5 * 60 * 1000;
const TERMINAL_STATUSES = ["declined", "failed", "ended"];
const END_REASONS = new Set([
  "agent_ended",
  "customer_stopped",
  "participant_disconnected",
  "page_refreshed",
  "conversation_changed",
]);
const FAILURE_REASONS = {
  permission_denied: {
    event: "browser_permission_denied",
    message: "Customer denied browser screen-capture permission",
  },
  capture_unavailable: {
    event: "browser_permission_denied",
    message: "Browser screen capture is unavailable",
  },
  connection_failed: {
    event: "connection_failed",
    message: "Screen-share connection failed",
  },
  signaling_failed: {
    event: "connection_failed",
    message: "WebRTC signaling failed",
  },
};

function id(value) {
  return value == null ? null : String(value);
}

function publicSession(session) {
  return {
    id: id(session._id),
    tenantId: id(session.tenantId),
    ticketId: id(session.ticketId),
    conversationId: id(session.conversationId),
    customerId: id(session.customerId),
    agentId: id(session.agentId),
    status: session.status,
    requestedAt: session.requestedAt,
    requestExpiresAt: session.requestExpiresAt,
    consentAt: session.consentAt,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    endedBy: id(session.endedBy),
    endReason: session.endReason || "",
  };
}

function rtcConfiguration() {
  const iceServers = [];
  if (env.screenShare.stunUrls.length) {
    iceServers.push({ urls: env.screenShare.stunUrls });
  }
  if (
    env.screenShare.turnUrls.length &&
    env.screenShare.turnUsername &&
    env.screenShare.turnCredential
  ) {
    iceServers.push({
      urls: env.screenShare.turnUrls,
      username: env.screenShare.turnUsername,
      credential: env.screenShare.turnCredential,
    });
  }
  return { iceServers };
}

function auditEvent(session, event, actor, reason = "", timestamp = new Date()) {
  return {
    tenantId: session.tenantId,
    ticketId: session.ticketId,
    conversationId: session.conversationId,
    customerId: session.customerId,
    agentId: session.agentId,
    actorId: actor?.userId || null,
    actorRole: actor?.role || "system",
    event,
    timestamp,
    reason: String(reason).slice(0, 200),
  };
}

function assertParticipantRole(user) {
  if (!user || !["agent", "customer"].includes(user.role)) {
    throw new ApiError("Only the assigned agent or ticket customer may use screen sharing", 403);
  }
}

async function getAuthorizedTicketConversation(user, conversationId) {
  assertParticipantRole(user);
  let conversation;
  try {
    conversation = await getAuthorizedConversation(user, conversationId);
  } catch (error) {
    throw error instanceof ApiError
      ? error
      : new ApiError("You are not authorized to access this conversation", 403);
  }

  const ticket = await Ticket.findOne({
    _id: conversation.ticketId,
    tenantId: user.tenantId,
    conversationId: conversation._id,
    customerId: conversation.customerId,
  });
  if (!ticket) {
    throw new ApiError("Ticket and conversation do not match", 404);
  }
  if (
    String(ticket.customerId) !== String(conversation.customerId) ||
    String(ticket.tenantId) !== String(conversation.tenantId)
  ) {
    throw new ApiError("Ticket and conversation do not match", 403);
  }
  if (user.role === "customer" && String(conversation.customerId) !== String(user.userId)) {
    throw new ApiError("Only the customer associated with this conversation may use screen sharing", 403);
  }
  if (
    user.role === "agent" &&
    (
      String(conversation.assignedAgentId || "") !== String(user.userId) ||
      String(ticket.assignedAgentId || "") !== String(user.userId)
    )
  ) {
    throw new ApiError("Only the assigned agent may use screen sharing", 403);
  }
  return { conversation, ticket };
}

async function getAuthorizedSession(user, sessionId) {
  assertParticipantRole(user);
  const session = await ScreenShareSession.findOne({
    _id: sessionId,
    tenantId: user.tenantId,
  });
  if (!session) throw new ApiError("Screen-share session not found", 404);

  if (
    user.role === "customer" &&
    String(session.customerId) !== String(user.userId)
  ) {
    throw new ApiError("You are not authorized to access this screen-share session", 403);
  }
  if (
    user.role === "agent" &&
    String(session.agentId) !== String(user.userId)
  ) {
    throw new ApiError("You are not authorized to access this screen-share session", 403);
  }

  const { conversation, ticket } = await getAuthorizedTicketConversation(
    user,
    session.conversationId,
  );
  if (
    String(conversation.ticketId) !== String(session.ticketId) ||
    String(conversation.customerId) !== String(session.customerId) ||
    String(ticket._id) !== String(session.ticketId) ||
    String(ticket.assignedAgentId || "") !== String(session.agentId) ||
    String(conversation.assignedAgentId || "") !== String(session.agentId)
  ) {
    throw new ApiError("Screen-share session is no longer authorized", 403);
  }
  return session;
}

async function expirePendingSession(session) {
  if (session.status !== "requested" || session.endedAt || session.requestExpiresAt > new Date()) {
    return false;
  }
  const now = new Date();
  session.status = "ended";
  session.endedAt = now;
  session.endReason = "request_expired";
  session.auditEvents.push(auditEvent(session, "request_expired", null, "Customer approval timed out", now));
  await saveSession(session);
  return true;
}

function result(session, includeRtcConfiguration = true) {
  const response = { session: publicSession(session) };
  if (includeRtcConfiguration) response.rtcConfiguration = rtcConfiguration();
  return response;
}

async function saveSession(session) {
  try {
    await session.save();
    return session;
  } catch (error) {
    if (error?.name === "VersionError") {
      throw new ApiError("Screen-share session changed; refresh and try again", 409);
    }
    throw error;
  }
}

async function createRequest(user, conversationId) {
  if (user?.role !== "agent") {
    throw new ApiError("Only an assigned agent may request screen sharing", 403);
  }
  const { conversation, ticket } = await getAuthorizedTicketConversation(user, conversationId);
  if (["resolved", "closed"].includes(conversation.status) || ["resolved", "closed"].includes(ticket.status)) {
    throw new ApiError("Screen sharing is unavailable for a closed ticket", 409);
  }

  const existing = await ScreenShareSession.findOne({
    tenantId: user.tenantId,
    conversationId: conversation._id,
    endedAt: null,
  });
  if (existing) {
    if (await expirePendingSession(existing)) {
      // The expired record is now terminal and no longer blocks a new request.
    } else {
      throw new ApiError("A screen-share session is already pending or active", 409);
    }
  }

  const now = new Date();
  const session = new ScreenShareSession({
    tenantId: user.tenantId,
    ticketId: ticket._id,
    conversationId: conversation._id,
    customerId: conversation.customerId,
    agentId: user.userId,
    status: "requested",
    requestedAt: now,
    requestExpiresAt: new Date(now.getTime() + REQUEST_TTL_MS),
    auditEvents: [],
  });
  session.auditEvents.push(auditEvent(session, "request_created", user));
  try {
    await saveSession(session);
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError("A screen-share session is already pending or active", 409);
    }
    throw error;
  }
  return result(session);
}

async function getCurrentSession(user, conversationId) {
  const { conversation } = await getAuthorizedTicketConversation(user, conversationId);
  let session = await ScreenShareSession.findOne({
    tenantId: user.tenantId,
    conversationId: conversation._id,
    endedAt: null,
  });
  if (!session) return { session: null };
  if (await expirePendingSession(session)) {
    return { session: null };
  }
  if (
    String(session.customerId) !== String(conversation.customerId) ||
    String(session.agentId) !== String(conversation.assignedAgentId || "")
  ) {
    session.status = "ended";
    session.endedAt = new Date();
    session.endReason = "assignment_changed";
    session.auditEvents.push(auditEvent(session, "assignment_changed", null, "Ticket assignment changed"));
    await saveSession(session);
    return { session: null };
  }
  return result(session, user.role === "agent" && session.status === "requested");
}

async function respondToConsent(user, sessionId, decision) {
  if (user?.role !== "customer") {
    throw new ApiError("Only the customer may accept or decline screen sharing", 403);
  }
  const session = await getAuthorizedSession(user, sessionId);
  if (session.status !== "requested" || session.endedAt) {
    throw new ApiError("This screen-share request is no longer awaiting consent", 409);
  }
  if (await expirePendingSession(session)) {
    throw new ApiError("This screen-share request has expired", 409);
  }
  if (!["accepted", "declined"].includes(decision)) {
    throw new ApiError("Consent decision must be accepted or declined", 400);
  }

  const now = new Date();
  session.status = decision;
  session.consentAt = now;
  if (decision === "declined") {
    session.endedAt = now;
    session.endedBy = user.userId;
    session.endReason = "customer_declined";
  }
  session.auditEvents.push(
    auditEvent(
      session,
      decision === "accepted" ? "customer_accepted" : "customer_declined",
      user,
      decision === "declined" ? "Customer declined screen sharing" : "",
      now,
    ),
  );
  await saveSession(session);
  return result(session, decision === "accepted");
}

async function recordPermission(user, sessionId, granted) {
  if (user?.role !== "customer") {
    throw new ApiError("Only the customer may grant browser screen-capture permission", 403);
  }
  const session = await getAuthorizedSession(user, sessionId);
  if (session.status !== "accepted") {
    throw new ApiError("Screen-share consent is required before requesting browser permission", 409);
  }
  if (granted) {
    session.status = "connecting";
    session.auditEvents.push(auditEvent(session, "browser_permission_granted", user));
  } else {
    session.status = "failed";
    session.endedAt = new Date();
    session.endedBy = user.userId;
    session.endReason = "permission_denied";
    session.auditEvents.push(
      auditEvent(session, "browser_permission_denied", user, "Browser screen-capture permission was denied"),
    );
  }
  await saveSession(session);
  return result(session, false);
}

async function markStarted(user, sessionId) {
  if (user?.role !== "customer") {
    throw new ApiError("Only the customer may start screen sharing", 403);
  }
  const session = await getAuthorizedSession(user, sessionId);
  if (session.status === "active") return result(session, false);
  if (session.status !== "connecting" || session.endedAt) {
    throw new ApiError("The screen-share session cannot be started in its current state", 409);
  }
  const now = new Date();
  session.status = "active";
  session.startedAt = now;
  session.auditEvents.push(auditEvent(session, "sharing_started", user, "", now));
  await saveSession(session);
  return result(session, false);
}

async function recordFailure(user, sessionId, code) {
  const session = await getAuthorizedSession(user, sessionId);
  const failure = FAILURE_REASONS[code];
  if (!failure) throw new ApiError("Unsupported screen-share failure reason", 400);
  if (code === "permission_denied" || code === "capture_unavailable") {
    if (user.role !== "customer") {
      throw new ApiError("Only the customer can report browser permission failures", 403);
    }
    if (session.status !== "accepted") {
      throw new ApiError("Browser permission can only fail after customer consent", 409);
    }
  } else if (!["connecting", "active"].includes(session.status)) {
    throw new ApiError("Connection failures can only be reported during negotiation or sharing", 409);
  }
  if (TERMINAL_STATUSES.includes(session.status) || session.endedAt) {
    throw new ApiError("This screen-share session has already ended", 409);
  }
  const now = new Date();
  session.status = "failed";
  session.endedAt = now;
  session.endedBy = user.userId;
  session.endReason = code;
  session.auditEvents.push(auditEvent(session, failure.event, user, failure.message, now));
  await saveSession(session);
  return result(session, false);
}

async function endSession(user, sessionId, requestedReason, trustedSystemEvent = false) {
  const session = await getAuthorizedSession(user, sessionId);
  if (session.endedAt || TERMINAL_STATUSES.includes(session.status)) {
    throw new ApiError("This screen-share session has already ended", 409);
  }
  const defaultReason = user.role === "agent" ? "agent_ended" : "customer_stopped";
  const reason = requestedReason || defaultReason;
  if (
    !END_REASONS.has(reason) ||
    reason === "assignment_changed" ||
    (reason === "participant_disconnected" && !trustedSystemEvent)
  ) {
    throw new ApiError("Unsupported screen-share end reason", 400);
  }
  if (
    (reason === "agent_ended" && user.role !== "agent") ||
    (reason === "customer_stopped" && user.role !== "customer")
  ) {
    throw new ApiError("End reason does not match the authenticated participant", 403);
  }
  const now = new Date();
  session.status = "ended";
  session.endedAt = now;
  session.endedBy = user.userId;
  session.endReason = reason;
  const event = reason === "customer_stopped"
    ? "customer_stopped"
    : reason === "agent_ended"
      ? "agent_ended"
      : "participant_disconnected";
  session.auditEvents.push(auditEvent(session, event, user, reason, now));
  await saveSession(session);
  return result(session, false);
}

async function getSession(user, sessionId) {
  const session = await getAuthorizedSession(user, sessionId);
  await expirePendingSession(session);
  return result(session, false);
}

async function expireRequestIfDue(sessionId) {
  const session = await ScreenShareSession.findOne({
    _id: sessionId,
    status: "requested",
    endedAt: null,
    requestExpiresAt: { $lte: new Date() },
  });
  if (!session || !(await expirePendingSession(session))) return null;
  return result(session);
}

async function assertSignalAllowed(user, sessionId) {
  const session = await getAuthorizedSession(user, sessionId);
  if (!["connecting", "active"].includes(session.status) || session.endedAt) {
    throw new ApiError("Screen-share signaling is not allowed in the current session state", 409);
  }
  return session;
}

async function endSessionsForAssignmentChange(tenantId, conversationId, previousAgentId) {
  if (!conversationId || !previousAgentId) return [];
  const sessions = await ScreenShareSession.find({
    tenantId,
    conversationId,
    agentId: previousAgentId,
    endedAt: null,
  });
  const ended = [];
  for (const session of sessions) {
    const now = new Date();
    session.status = "ended";
    session.endedAt = now;
    session.endedBy = null;
    session.endReason = "assignment_changed";
    session.auditEvents.push(
      auditEvent(session, "assignment_changed", null, "Ticket assignment changed", now),
    );
    await saveSession(session);
    ended.push(publicSession(session));
  }
  return ended;
}

exports.createRequest = createRequest;
exports.getCurrentSession = getCurrentSession;
exports.respondToConsent = respondToConsent;
exports.recordPermission = recordPermission;
exports.markStarted = markStarted;
exports.recordFailure = recordFailure;
exports.endSession = endSession;
exports.getSession = getSession;
exports.expireRequestIfDue = expireRequestIfDue;
exports.assertSignalAllowed = assertSignalAllowed;
exports.endSessionsForAssignmentChange = endSessionsForAssignmentChange;
exports.publicSession = publicSession;
