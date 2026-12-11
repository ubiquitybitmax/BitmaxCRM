import { afterEach, describe, expect, it, vi } from "vitest";

const mongoose = require("mongoose");
const { Conversation } = require("../../src/modules/conversations/conversation.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const {
  updateCustomerTicketStatus,
} = require("../../src/modules/tickets/ticket.service.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customer ticket status updates", () => {
  it("updates the owned ticket and conversation together", async () => {
    const ticket = {
      _id: "507f1f77bcf86cd799439011",
      tenantId: "507f1f77bcf86cd799439012",
      customerId: "507f1f77bcf86cd799439013",
      conversationId: "507f1f77bcf86cd799439014",
      status: "open",
      updatedAt: new Date("2026-12-09T10:00:00.000Z"),
    };
    const conversation = {
      _id: ticket.conversationId,
      tenantId: ticket.tenantId,
      ticketId: ticket._id,
      customerId: ticket.customerId,
      status: "open",
    };
    const updatedTicket = { ...ticket, status: "resolved" };
    const session = {
      active: false,
      startTransaction() { this.active = true; },
      inTransaction() { return this.active; },
      async commitTransaction() { this.active = false; },
      async abortTransaction() { this.active = false; },
      async endSession() {},
    };

    vi.spyOn(mongoose, "startSession").mockResolvedValue(session);
    vi.spyOn(Ticket, "findOne").mockResolvedValue(ticket);
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    vi.spyOn(Ticket, "findOneAndUpdate").mockResolvedValue(updatedTicket);
    vi.spyOn(Conversation, "findOneAndUpdate").mockResolvedValue({ ...conversation, status: "resolved" });

    const result = await updateCustomerTicketStatus(
      ticket._id,
      ticket.customerId,
      ticket.tenantId,
      "resolved",
    );

    expect(result.status).toBe("resolved");
    expect(Ticket.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: ticket.customerId, tenantId: ticket.tenantId }),
      expect.objectContaining({ $set: expect.objectContaining({ status: "resolved" }) }),
      expect.objectContaining({ session }),
    );
    expect(Conversation.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: ticket.customerId, ticketId: ticket._id }),
      expect.objectContaining({ $set: expect.objectContaining({ status: "resolved" }) }),
      expect.objectContaining({ session }),
    );
  });
});
