"use strict";

const { Server } = require("socket.io");
const { env } = require("./env");
const { ACCESS_COOKIE_NAME } = require("../utils/cookies");
const { verifyAccessToken } = require("../utils/jwt");
const { User } = require("../modules/users/user.model");
const { Tenant } = require("../modules/tenants/tenant.model");
const { getAuthorizedConversation } = require("../modules/conversations/conversation-access.service");
const { Message } = require("../modules/conversations/message.model");
const { createMessageOnce } = require("../modules/conversations/chat.service");
const { enqueueCustomerNotification } = require("../modules/notifications/email-notification.service");
const screenShareService = require("../modules/screen-share/screen-share.service");
const { assertTenantFeatureEnabled } = require("../middleware/tenant-feature.middleware");

let socketServer = null;

function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0) {
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
    }
  }
  return cookies;
}

function getToken(socket) {
  const authorization = socket.handshake.headers.authorization;
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice(7).trim();
  }
  if (socket.handshake.auth?.accessToken) {
    return socket.handshake.auth.accessToken;
  }
  return parseCookies(socket.handshake.headers.cookie)[ACCESS_COOKIE_NAME] || null;
}

function emitConversationMessage(conversationId, message, io = socketServer) {
  if (!io) return;
  if (message.isInternal) return;
  io.to(`conversation:${conversationId}`).emit("message:new", {
    conversationId: String(conversationId),
    message: message.toJSON ? message.toJSON() : message,
  });
}

function emitAgentEvent(agentId, eventName, payload, io = socketServer) {
  if (!io) return;
  io.to(`agent:${agentId}`).emit(eventName, payload);
}

function emitWorkspaceEvent(tenantId, eventName, payload, io = socketServer) {
  if (!io) return;
  io.to(`tenant:${tenantId}`).emit(eventName, payload);
  io.to("platform").emit("platform:data-updated", {
    tenantId: String(tenantId),
    eventName,
    payload,
  });
}

async function disconnectTenantSockets(tenantId, io = socketServer) {
  if (!io) return;
  const users = await User.find({ tenantId }).select("_id role").lean();
  const rooms = new Set([`tenant:${tenantId}`]);
  for (const user of users) {
    if (user.role === "agent") rooms.add(`agent:${user._id}`);
    if (user.role === "customer") rooms.add(`customer:${user._id}`);
  }
  for (const room of rooms) {
    io.in(room).disconnectSockets(true);
  }
}

function disconnectUserSockets(userId, io = socketServer) {
  if (!io) return;
  io.in(`user:${userId}`).disconnectSockets(true);
}

function emitCustomerEvent(customerId, eventName, payload, io = socketServer) {
  if (!io) return;
  io.to(`customer:${customerId}`).emit(eventName, payload);
}

function emitConversationEvent(conversationId, eventName, payload, io = socketServer) {
  if (!io) return;
  io.to(`conversation:${conversationId}`).emit(eventName, payload);
}

function screenShareRoom(sessionId) {
  return `screen-share:${sessionId}`;
}

function emitScreenShareEvent(sessionId, eventName, payload, io = socketServer) {
  if (!io) return;
  io.to(screenShareRoom(sessionId)).emit(eventName, payload);
}

function emitScreenShareStatus(session, eventName, payload, io = socketServer) {
  if (!io) return;
  emitScreenShareEvent(session.id, eventName, payload, io);
  io.to(`customer:${session.customerId}`).emit(eventName, payload);
  io.to(`agent:${session.agentId}`).emit(eventName, payload);
}

function scheduleScreenShareExpiry(session, io = socketServer) {
  const delay = Math.max(new Date(session.requestExpiresAt).getTime() - Date.now(), 0);
  const timer = setTimeout(() => {
    void screenShareService.expireRequestIfDue(session.id)
      .then((expired) => {
        if (expired) emitScreenShareStatus(expired.session, "screen-share:ended", expired.session, io);
      })
      .catch((error) => {
        console.error("Could not expire screen-share request:", error);
      });
  }, delay);
  timer.unref?.();
}

function safeAck(ack, payload) {
  if (typeof ack === "function") {
    ack(payload);
  }
}

function normalizeScreenShareSignal(signal) {
  if (!signal || typeof signal !== "object") {
    throw new Error("Invalid screen-share signal");
  }
  const json = JSON.stringify(signal);
  if (json.length > 150000) {
    throw new Error("Screen-share signal is too large");
  }
  if (signal.type === "offer" || signal.type === "answer") {
    const description = signal.description;
    if (
      !description ||
      description.type !== signal.type ||
      typeof description.sdp !== "string" ||
      !description.sdp.length ||
      description.sdp.length > 120000
    ) {
      throw new Error("Invalid WebRTC session description");
    }
    return {
      type: signal.type,
      description: { type: description.type, sdp: description.sdp },
    };
  }
  if (signal.type === "candidate") {
    const candidate = signal.candidate;
    if (
      !candidate ||
      typeof candidate.candidate !== "string" ||
      !candidate.candidate.length ||
      candidate.candidate.length > 4096 ||
      (candidate.sdpMid != null && typeof candidate.sdpMid !== "string") ||
      (candidate.sdpMLineIndex != null && !Number.isInteger(candidate.sdpMLineIndex)) ||
      (candidate.usernameFragment != null && typeof candidate.usernameFragment !== "string")
    ) {
      throw new Error("Invalid ICE candidate");
    }
    return {
      type: "candidate",
      candidate: {
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid ?? null,
        sdpMLineIndex: candidate.sdpMLineIndex ?? null,
        usernameFragment: candidate.usernameFragment,
      },
    };
  }
  throw new Error("Unsupported WebRTC signal type");
}

function attachScreenShareHandlers(socket, io) {
  const user = socket.data.user;
  const sessionIdFrom = (payload) =>
    typeof payload === "string" ? payload : payload?.sessionId;

  socket.on("screen-share:request", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
      const request = await screenShareService.createRequest(user, payload.conversationId);
      await socket.join(screenShareRoom(request.session.id));
      scheduleScreenShareExpiry(request.session, io);
      emitCustomerEvent(
        request.session.customerId,
        "screen-share:requested",
        request.session,
        io,
      );
      safeAck(ack, { success: true, ...request });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Screen-share request failed" });
    }
  });

  socket.on("screen-share:join", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
      const sessionId = sessionIdFrom(payload);
      const current = await screenShareService.getSession(user, sessionId);
      if (["declined", "failed", "ended"].includes(current.session.status)) {
        throw new Error("This screen-share session has ended");
      }
      await socket.join(screenShareRoom(sessionId));
      safeAck(ack, { success: true, ...current });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Could not join screen-share session" });
    }
  });

  for (const [eventName, decision] of [
    ["screen-share:accept", "accepted"],
    ["screen-share:decline", "declined"],
  ]) {
    socket.on(eventName, async (payload = {}, ack) => {
      try {
        await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
        const sessionId = sessionIdFrom(payload);
        const consent = await screenShareService.respondToConsent(user, sessionId, decision);
        if (decision === "accepted") await socket.join(screenShareRoom(sessionId));
        emitScreenShareStatus(consent.session, "screen-share:consent", consent.session, io);
        safeAck(ack, { success: true, ...consent });
      } catch (error) {
        safeAck(ack, { success: false, message: error.message || "Screen-share consent failed" });
      }
    });
  }

  socket.on("screen-share:permission", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
      if (typeof payload.granted !== "boolean") {
        throw new Error("Browser permission result is required");
      }
      const permission = await screenShareService.recordPermission(
        user,
        sessionIdFrom(payload),
        payload.granted,
      );
      const eventName = payload.granted ? "screen-share:consent" : "screen-share:error";
      const update = payload.granted
        ? permission.session
        : { ...permission.session, code: "permission_denied" };
      emitScreenShareStatus(permission.session, eventName, update, io);
      safeAck(ack, { success: true, ...permission });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Browser permission update failed" });
    }
  });

  socket.on("screen-share:signal", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
      const sessionId = sessionIdFrom(payload);
      const session = await screenShareService.assertSignalAllowed(user, sessionId);
      const room = screenShareRoom(sessionId);
      if (!socket.rooms?.has(room)) {
        throw new Error("Join the authorized screen-share session before signaling");
      }
      const signal = normalizeScreenShareSignal(payload.signal);
      if (
        (signal.type === "offer" && user.role !== "customer") ||
        (signal.type === "answer" && user.role !== "agent")
      ) {
        throw new Error("WebRTC offer and answer roles are invalid");
      }
      socket.to(room).emit("screen-share:signal", {
        sessionId: String(sessionId),
        signal,
      });
      safeAck(ack, { success: true });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Screen-share signaling failed" });
    }
  });

  socket.on("screen-share:started", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
      const started = await screenShareService.markStarted(user, sessionIdFrom(payload));
      emitScreenShareStatus(started.session, "screen-share:started", started.session, io);
      safeAck(ack, { success: true, ...started });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Could not start screen sharing" });
    }
  });

  socket.on("screen-share:stop", async (payload = {}, ack) => {
    try {
      const ended = await screenShareService.endSession(
        user,
        sessionIdFrom(payload),
        payload.reason,
      );
      emitScreenShareStatus(ended.session, "screen-share:ended", ended.session, io);
      safeAck(ack, { success: true, ...ended });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Could not end screen sharing" });
    }
  });

  socket.on("screen-share:error", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "screenSharing");
      const failure = await screenShareService.recordFailure(
        user,
        sessionIdFrom(payload),
        payload.code,
      );
      const update = { ...failure.session, code: payload.code };
      emitScreenShareStatus(failure.session, "screen-share:error", update, io);
      safeAck(ack, { success: true, ...failure });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message || "Could not record screen-share error" });
    }
  });

  socket.on("disconnecting", () => {
    const sessionIds = [...(socket.rooms || [])]
      .filter((room) => room.startsWith("screen-share:"))
      .map((room) => room.slice("screen-share:".length));
    for (const sessionId of sessionIds) {
      void screenShareService.endSession(user, sessionId, "participant_disconnected", true)
        .then((ended) => {
          emitScreenShareStatus(ended.session, "screen-share:ended", ended.session, io);
        })
        .catch((error) => {
          if (error?.statusCode !== 409) {
            console.error("Could not end disconnected screen-share session:", error);
          }
        });
    }
  });
}

function attachConversationHandlers(socket, io = socketServer) {
  const user = socket.data.user;
  const conversationIdFrom = (payload) =>
    typeof payload === "string" ? payload : payload?.conversationId;

  socket.on("conversation:join", async (payload, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "ticketManagement");
      await assertTenantFeatureEnabled(user.tenantId, "customerLiveChat");
      const conversationId = conversationIdFrom(payload);
      if (!conversationId) throw new Error("Conversation ID is required");
      await getAuthorizedConversation(user, conversationId);
      await socket.join(`conversation:${conversationId}`);
      safeAck(ack, { success: true });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message });
    }
  });

  socket.on("conversation:leave", async (payload) => {
    const conversationId = conversationIdFrom(payload);
    if (conversationId) {
      await socket.leave(`conversation:${conversationId}`);
    }
  });

  socket.on("message:send", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "ticketManagement");
      await assertTenantFeatureEnabled(user.tenantId, "customerLiveChat");
      const content = typeof payload.content === "string" ? payload.content.trim() : "";
      if (!content || content.length > 10000) {
        throw new Error("Message must contain 1 to 10000 characters");
      }
      if (Array.isArray(payload.attachments) && payload.attachments.length > 0) {
        await assertTenantFeatureEnabled(user.tenantId, "fileAttachments");
        throw new Error("File attachments are not currently supported");
      }
      const conversation = await getAuthorizedConversation(
        user,
        payload.conversationId,
      );
      const isInternal = payload.isInternal === true;
      if (user.role === "customer" && isInternal) {
        throw new Error("Customers cannot send internal notes");
      }
      if (isInternal) {
        await assertTenantFeatureEnabled(user.tenantId, "internalAgentChat");
      }

      const created = await createMessageOnce({
        tenantId: user.tenantId,
        conversationId: conversation._id,
        senderId: user.userId,
        senderRole: user.role,
        senderName: user.name,
        content,
        isInternal,
        clientMessageId: payload.clientMessageId,
      });
      if (created.created) {
        emitConversationMessage(conversation._id, created.message, io);
      }

      if (created.created && user.role === "agent" && !isInternal) {
        emitCustomerEvent(conversation.customerId, "ticket:activity", {
          ticketId: String(conversation.ticketId),
          conversationId: String(conversation._id),
        }, io);
      }

      if (created.created && !isInternal && conversation.assignedTeamId) {
        emitWorkspaceEvent(user.tenantId, "ticket:activity", {
          ticketId: String(conversation.ticketId),
          conversationId: String(conversation._id),
        }, io);
      }

      if (created.created && user.role === "customer" && conversation.assignedAgentId) {
        emitAgentEvent(conversation.assignedAgentId, "ticket:activity", {
          ticketId: String(conversation.ticketId),
          conversationId: String(conversation._id),
        }, io);
      }

      if (created.created && !isInternal && ["customer", "agent"].includes(user.role)) {
        void enqueueCustomerNotification({
          ticketId: conversation.ticketId,
          type: user.role === "customer" ? "customer_message" : "agent_replied",
          eventKey: created.message.clientMessageId || created.message._id,
          messageContent: created.message.content,
        }).catch((error) => {
          console.error("Could not queue chat email notification:", error);
        });
      }

      safeAck(ack, {
        success: true,
        message: created.message.toJSON(),
      });
    } catch (error) {
      safeAck(ack, {
        success: false,
        message: error.message || "Message could not be sent",
      });
    }
  });

  for (const eventName of ["typing:start", "typing:stop"]) {
    socket.on(eventName, async (payload) => {
      try {
        await assertTenantFeatureEnabled(user.tenantId, "ticketManagement");
        await assertTenantFeatureEnabled(user.tenantId, "customerLiveChat");
        const conversationId = conversationIdFrom(payload);
        await getAuthorizedConversation(user, conversationId);
        socket.to(`conversation:${conversationId}`).emit(eventName, {
          conversationId: String(conversationId),
          user: { id: user.userId, name: user.name, role: user.role },
        });
      } catch {
        // Unauthorized typing events are intentionally not broadcast.
      }
    });
  }

  socket.on("message:read", async (payload = {}, ack) => {
    try {
      await assertTenantFeatureEnabled(user.tenantId, "ticketManagement");
      await assertTenantFeatureEnabled(user.tenantId, "customerLiveChat");
      const conversation = await getAuthorizedConversation(user, payload.conversationId);
      const message = await Message.findOne({
        _id: payload.messageId,
        tenantId: user.tenantId,
        conversationId: conversation._id,
        isInternal: false,
      });
      if (!message) throw new Error("Message not found");

      const alreadyRead = message.readBy.some(
        (receipt) => String(receipt.userId) === user.userId,
      );
      if (!alreadyRead) {
        message.readBy.push({ userId: user.userId, readAt: new Date() });
        await message.save();
      }
      const receipt = {
        conversationId: String(conversation._id),
        messageId: String(message._id),
        readBy: { userId: user.userId, readAt: new Date() },
      };
      io.to(`conversation:${conversation._id}`).emit("message:read", receipt);
      safeAck(ack, { success: true });
    } catch (error) {
      safeAck(ack, { success: false, message: error.message });
    }
  });

  attachScreenShareHandlers(socket, io);
}

function createSocketServer(httpServer) {
  socketServer = new Server(httpServer, {
    cors: {
      origin: env.clientUrls,
      credentials: true,
    },
  });

  socketServer.use(async (socket, next) => {
    try {
      const token = getToken(socket);
      if (!token) throw new Error("Authentication required");
      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.userId).select("name role tenantId isActive");
      if (!user || !user.isActive) throw new Error("User account is inactive");
      if (user.role !== "super_admin") {
        const tenant = await Tenant.findById(user.tenantId).select("isActive");
        if (!tenant || !tenant.isActive) throw new Error("Tenant account is inactive");
      }
      socket.data.user = {
        userId: user._id.toString(),
        name: user.name,
        role: user.role,
        tenantId: user.tenantId?.toString() || null,
      };
      if (!socket.data.user.tenantId && socket.data.user.role !== "super_admin") {
        throw new Error("Tenant membership is required");
      }
      next();
    } catch (_error) {
      const authError = new Error("Socket authentication failed");
      authError.data = { code: "UNAUTHORIZED" };
      next(authError);
    }
  });

  socketServer.on("connection", (socket) => {
    const user = socket.data.user;
    void socket.join(`user:${user.userId}`);
    if (user.role === "agent") {
      void socket.join(`agent:${user.userId}`);
    }
    if (user.role === "super_admin") {
      void socket.join("platform");
    }
    if (user.role === "tenant_admin" || user.role === "supervisor") {
      void socket.join(`tenant:${user.tenantId}`);
    }
    if (user.role === "customer") {
      void socket.join(`customer:${user.userId}`);
    }
    attachConversationHandlers(socket, socketServer);
  });

  return socketServer;
}

exports.createSocketServer = createSocketServer;
exports.disconnectTenantSockets = disconnectTenantSockets;
exports.disconnectUserSockets = disconnectUserSockets;
exports.emitConversationMessage = emitConversationMessage;
exports.emitAgentEvent = emitAgentEvent;
exports.emitWorkspaceEvent = emitWorkspaceEvent;
exports.emitCustomerEvent = emitCustomerEvent;
exports.emitConversationEvent = emitConversationEvent;
exports.emitScreenShareEvent = emitScreenShareEvent;
exports.emitScreenShareStatus = emitScreenShareStatus;
exports.scheduleScreenShareExpiry = scheduleScreenShareExpiry;
exports.getAuthorizedConversation = getAuthorizedConversation;
exports.attachConversationHandlers = attachConversationHandlers;
