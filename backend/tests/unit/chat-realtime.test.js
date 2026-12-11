import { afterEach, describe, expect, it, vi } from "vitest";

const { Conversation } = require("../../src/modules/conversations/conversation.model.js");
const { Message } = require("../../src/modules/conversations/message.model.js");
const { User } = require("../../src/modules/users/user.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const notificationService = require("../../src/modules/notifications/email-notification.service.js");
const enqueueNotification = vi.fn(() => Promise.resolve());
notificationService.enqueueCustomerNotification = enqueueNotification;
const { sendCustomerMessage } = require("../../src/modules/tickets/ticket.service.js");
const {
  createAssignmentSystemMessage,
  emitTicketAssignment,
} = require("../../src/modules/routing/assignment.service.js");

afterEach(() => {
  vi.restoreAllMocks();
  enqueueNotification.mockReset().mockResolvedValue(undefined);
});

describe("real-time customer support chat", () => {
  it("persists only the customer's message instead of auto-replying as a bot", async () => {
    const ticket = {
      _id: "507f1f77bcf86cd799439011",
      tenantId: "507f1f77bcf86cd799439012",
      customerId: "507f1f77bcf86cd799439013",
      conversationId: "507f1f77bcf86cd799439014",
    };
    const conversation = {
      _id: ticket.conversationId,
      tenantId: ticket.tenantId,
      ticketId: ticket._id,
    };
    const customerMessage = {
      _id: "507f1f77bcf86cd799439015",
      senderRole: "customer",
      content: "My screen is slow",
    };
    vi.spyOn(Ticket, "findOne").mockResolvedValue(ticket);
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ name: "Customer One" }),
    });
    vi.spyOn(Message, "findOne").mockResolvedValue(null);
    const createMessage = vi.spyOn(Message, "create").mockResolvedValue(customerMessage);

    const result = await sendCustomerMessage(
      ticket._id,
      ticket.customerId,
      ticket.tenantId,
      customerMessage.content,
      "customer-message-1",
    );

    expect(result).toEqual({ message: customerMessage });
    expect(createMessage).toHaveBeenCalledTimes(1);
    expect(createMessage).toHaveBeenCalledWith(expect.objectContaining({
      senderRole: "customer",
      content: "My screen is slow",
    }));
    expect(enqueueNotification).toHaveBeenCalledWith(expect.objectContaining({
      type: "customer_message",
      ticketId: ticket._id,
      messageContent: "My screen is slow",
    }));
  });

  it("creates a visible system message naming the assigned support agent", async () => {
    const ticket = {
      _id: "ticket-1",
      tenantId: "tenant-1",
      updatedAt: new Date("2026-12-09T10:00:00.000Z"),
    };
    const conversation = { _id: "conversation-1" };
    const agent = { _id: "agent-1", name: "Support Agent 2" };
    const storedMessage = { _id: "assignment-message-1" };
    vi.spyOn(Message, "findOne")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(storedMessage);
    const createMessage = vi.spyOn(Message, "create").mockResolvedValue(storedMessage);

    const first = await createAssignmentSystemMessage(ticket, conversation, agent);
    const second = await createAssignmentSystemMessage(ticket, conversation, agent);

    expect(createMessage).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
    expect(createMessage).toHaveBeenCalledWith(expect.objectContaining({
      senderRole: "system",
      senderName: "System",
      messageType: "system",
      isInternal: false,
      content: "Your ticket has been assigned to Support Agent 2. You can now chat with your support agent.",
      clientMessageId: expect.stringMatching(/^assignment:ticket-1:agent-1:/),
    }));
  });

  it("notifies only the assigned agent, customer, and authorized conversation room", () => {
    const events = [];
    const io = {
      to(room) {
        return {
          emit(eventName, payload) {
            events.push({ room, eventName, payload });
          },
        };
      },
    };
    const agent = { _id: "agent-1", name: "Support Agent 2" };
    const ticket = {
      _id: "ticket-1",
      tenantId: "tenant-1",
      customerId: "customer-1",
      assignedTeamId: "team-1",
      ticketNumber: "TKT-1",
    };
    const conversation = { _id: "conversation-1" };
    const message = {
      clientMessageId: "assignment:ticket-1:agent-1:1",
      isInternal: false,
      toJSON: () => ({ id: "assignment-message" }),
    };

    emitTicketAssignment(agent, ticket, conversation, message, io);

    expect(events.map(({ room, eventName }) => [room, eventName])).toEqual([
      ["conversation:conversation-1", "message:new"],
      ["conversation:conversation-1", "ticket:assigned"],
      ["agent:agent-1", "ticket:assigned"],
      ["tenant:tenant-1", "ticket:assigned"],
      ["platform", "platform:data-updated"],
      ["customer:customer-1", "ticket:assigned"],
    ]);
  });
});
