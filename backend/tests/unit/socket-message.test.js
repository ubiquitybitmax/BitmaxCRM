import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const socketHarness = vi.hoisted(() => ({
  instance: null,
  events: [],
  order: [],
  enqueueNotification: vi.fn(() => Promise.resolve()),
}));

const { Conversation } = require("../../src/modules/conversations/conversation.model.js");
const { Message } = require("../../src/modules/conversations/message.model.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const notificationService = require("../../src/modules/notifications/email-notification.service.js");
notificationService.enqueueCustomerNotification = socketHarness.enqueueNotification;
const { attachConversationHandlers } = require("../../src/config/socket.js");

afterEach(() => {
  vi.restoreAllMocks();
  socketHarness.events.length = 0;
  socketHarness.order.length = 0;
  socketHarness.instance = null;
  socketHarness.enqueueNotification.mockReset().mockResolvedValue(undefined);
});

beforeEach(() => {
  vi.spyOn(Tenant, "findById").mockReturnValue({
    select: vi.fn().mockResolvedValue({
      isActive: true,
      features: {},
    }),
  });
});

function connectSocket(user) {
  const io = {
    to(room) {
      return {
        emit: (eventName, payload) => {
          socketHarness.events.push({ room, eventName, payload });
          socketHarness.order.push("broadcast");
        },
      };
    },
  };
  const socket = {
    data: { user },
    handlers: {},
    join: vi.fn(async () => {}),
    leave: vi.fn(async () => {}),
    on(eventName, handler) {
      this.handlers[eventName] = handler;
    },
    to(room) {
      return { emit: vi.fn() };
    },
  };
  attachConversationHandlers(socket, io);
  return socket;
}

describe("Socket.IO message delivery", () => {
  it("rejects conversation access when the tenant disables live chat", async () => {
    Tenant.findById.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        isActive: true,
        features: { customerLiveChat: false },
      }),
    });
    const user = {
      userId: "customer-1",
      name: "Customer One",
      role: "customer",
      tenantId: "tenant-1",
    };
    const socket = connectSocket(user);
    const joinAck = vi.fn();
    const messageAck = vi.fn();

    await socket.handlers["conversation:join"]({ conversationId: "conversation-1" }, joinAck);
    await socket.handlers["message:send"]({
      conversationId: "conversation-1",
      content: "Should not be delivered",
    }, messageAck);

    expect(joinAck).toHaveBeenCalledWith({
      success: false,
      message: "This feature is disabled for this company",
    });
    expect(messageAck).toHaveBeenCalledWith({
      success: false,
      message: "This feature is disabled for this company",
    });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it("persists before broadcasting only into the authorized conversation room", async () => {
    const user = {
      userId: "customer-1",
      name: "Customer One",
      role: "customer",
      tenantId: "tenant-1",
    };
    const conversation = {
      _id: "conversation-1",
      tenantId: "tenant-1",
      customerId: user.userId,
      assignedAgentId: "agent-1",
      assignedTeamId: "team-1",
      ticketId: "ticket-1",
    };
    const persistedMessage = {
      _id: "message-1",
      senderId: user.userId,
      senderRole: "customer",
      content: "Need help",
      isInternal: false,
      toJSON() {
        return { id: this._id, senderId: this.senderId, senderRole: this.senderRole };
      },
    };
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    vi.spyOn(Message, "findOne").mockResolvedValue(null);
    vi.spyOn(Message, "create").mockImplementation(async (data) => {
      socketHarness.order.push("persist");
      expect(data.senderId).toBe(user.userId);
      expect(data.senderRole).toBe("customer");
      return persistedMessage;
    });
    const socket = connectSocket(user);
    const ack = vi.fn();
    socketHarness.enqueueNotification.mockRejectedValue(new Error("SMTP is unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await socket.handlers["message:send"]({
      conversationId: conversation._id,
      content: "Need help",
      clientMessageId: "client-1",
      senderId: "spoofed-agent",
      senderRole: "agent",
    }, ack);

    const messageBroadcast = socketHarness.events.find((event) => event.eventName === "message:new");
    expect(socketHarness.order.slice(0, 2)).toEqual(["persist", "broadcast"]);
    expect(messageBroadcast.room).toBe("conversation:conversation-1");
    expect(messageBroadcast.payload.message.senderRole).toBe("customer");
    expect(socketHarness.events.some((event) => event.room === "tenant:tenant-1" && event.eventName === "message:new")).toBe(false);
    expect(socketHarness.events.some((event) => event.room === "agent:agent-1" && event.eventName === "ticket:activity")).toBe(true);
    expect(socketHarness.events.some((event) => event.room === "tenant:tenant-1" && event.eventName === "ticket:activity")).toBe(true);
    expect(socketHarness.events.some((event) => event.room === "platform" && event.eventName === "platform:data-updated")).toBe(true);
    expect(ack).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(socketHarness.enqueueNotification).toHaveBeenCalledWith(expect.objectContaining({
      type: "customer_message",
      ticketId: conversation.ticketId,
      messageContent: "Need help",
    }));
    expect(console.error).toHaveBeenCalled();
  });

  it("keeps agent chat delivery independent from failed email queueing", async () => {
    const user = {
      userId: "agent-1",
      name: "Support Agent",
      role: "agent",
      tenantId: "tenant-1",
    };
    const conversation = {
      _id: "conversation-1",
      tenantId: "tenant-1",
      customerId: "customer-1",
      assignedAgentId: "agent-1",
      ticketId: "ticket-1",
    };
    const message = {
      _id: "message-2",
      clientMessageId: "agent-message-2",
      senderRole: "agent",
      content: "We are looking into this.",
      isInternal: false,
      toJSON: () => ({ id: "message-2", senderRole: "agent" }),
    };
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    vi.spyOn(Message, "findOne").mockResolvedValue(null);
    vi.spyOn(Message, "create").mockResolvedValue(message);
    socketHarness.enqueueNotification.mockRejectedValue(new Error("SMTP is unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const socket = connectSocket(user);
    const ack = vi.fn();

    await socket.handlers["message:send"]({
      conversationId: conversation._id,
      content: message.content,
      clientMessageId: message.clientMessageId,
    }, ack);

    expect(socketHarness.events.some((event) => event.eventName === "message:new")).toBe(true);
    expect(ack).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(socketHarness.enqueueNotification).toHaveBeenCalledWith(expect.objectContaining({
      type: "agent_replied",
      ticketId: "ticket-1",
      messageContent: message.content,
    }));
  });

  it("does not broadcast internal notes or accept customer internal notes", async () => {
    const agent = {
      userId: "agent-1",
      name: "Support Agent",
      role: "agent",
      tenantId: "tenant-1",
    };
    const conversation = {
      _id: "conversation-1",
      tenantId: "tenant-1",
      customerId: "customer-1",
      assignedAgentId: agent.userId,
    };
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    vi.spyOn(Message, "findOne").mockResolvedValue(null);
    const createMessage = vi.spyOn(Message, "create").mockResolvedValue({
      isInternal: true,
      toJSON: () => ({ isInternal: true }),
    });
    const agentSocket = connectSocket(agent);
    const agentAck = vi.fn();

    await agentSocket.handlers["message:send"]({
      conversationId: conversation._id,
      content: "Internal update",
      clientMessageId: "internal-1",
      isInternal: true,
    }, agentAck);

    expect(agentAck).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(socketHarness.events.some((event) => event.eventName === "message:new")).toBe(false);
    expect(socketHarness.enqueueNotification).not.toHaveBeenCalled();

    const customerSocket = connectSocket({
      userId: "customer-1",
      name: "Customer One",
      role: "customer",
      tenantId: "tenant-1",
    });
    const customerAck = vi.fn();
    await customerSocket.handlers["message:send"]({
      conversationId: conversation._id,
      content: "Internal attempt",
      clientMessageId: "customer-internal",
      isInternal: true,
    }, customerAck);
    expect(customerAck).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    expect(createMessage).toHaveBeenCalledTimes(1);
  });

  it("deduplicates retries using the client message identifier", async () => {
    const user = {
      userId: "customer-1",
      name: "Customer One",
      role: "customer",
      tenantId: "tenant-1",
    };
    const conversation = {
      _id: "conversation-1",
      tenantId: "tenant-1",
      customerId: user.userId,
    };
    const message = {
      _id: "message-1",
      senderId: user.userId,
      senderRole: "customer",
      content: "Retry safely",
      isInternal: false,
      toJSON: () => ({ id: "message-1" }),
    };
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    vi.spyOn(Message, "findOne")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(message);
    const createMessage = vi.spyOn(Message, "create").mockResolvedValue(message);
    const socket = connectSocket(user);

    await socket.handlers["message:send"]({
      conversationId: conversation._id,
      content: "Retry safely",
      clientMessageId: "same-message",
    }, vi.fn());
    await socket.handlers["message:send"]({
      conversationId: conversation._id,
      content: "Retry safely",
      clientMessageId: "same-message",
    }, vi.fn());

    expect(createMessage).toHaveBeenCalledTimes(1);
    expect(socketHarness.events.filter((event) => event.eventName === "message:new")).toHaveLength(1);
  });
});
