import { afterEach, describe, expect, it, vi } from "vitest";

const { User } = require("../../src/modules/users/user.model.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const { EmailNotification } = require("../../src/modules/notifications/email-notification.model.js");
const {
  enqueueCustomerNotification,
} = require("../../src/modules/notifications/email-notification.service.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customer email notification recipient", () => {
  it("uses the customer's registered user email address", async () => {
    const ticketId = "507f1f77bcf86cd799439011";
    const tenantId = "507f1f77bcf86cd799439012";
    const customerId = "507f1f77bcf86cd799439013";
    vi.spyOn(Ticket, "findById").mockResolvedValue({
      _id: ticketId,
      tenantId,
      customerId,
      conversationId: "507f1f77bcf86cd799439014",
      ticketNumber: "TKT-123",
      subject: "Cannot sign in",
    });
    vi.spyOn(User, "findOne").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: customerId,
        name: "Registered Customer",
        email: "registered@example.test",
      }),
    });
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ name: "Example Support" }),
    });
    const findOneAndUpdate = vi.spyOn(EmailNotification, "findOneAndUpdate")
      .mockResolvedValue({ status: "pending" });

    await enqueueCustomerNotification({
      ticketId,
      type: "ticket_created",
      eventKey: "created",
    });

    const [, update] = findOneAndUpdate.mock.calls[0];
    expect(update.$setOnInsert.recipientEmail).toBe("registered@example.test");
    expect(update.$setOnInsert.recipientId).toBe(customerId);
    expect(update.$setOnInsert.body).toContain("/customer/chat?ticketId=");
    expect(update.$setOnInsert.html).toContain("/customer/chat?ticketId=");
    expect(update.$setOnInsert.html).not.toContain("Sign in to open your CRM conversation");
  });

  it("includes each public agent reply in the customer email notification", async () => {
    const ticketId = "507f1f77bcf86cd799439011";
    const tenantId = "507f1f77bcf86cd799439012";
    const customerId = "507f1f77bcf86cd799439013";
    vi.spyOn(Ticket, "findById").mockResolvedValue({
      _id: ticketId,
      tenantId,
      customerId,
      conversationId: "507f1f77bcf86cd799439014",
      ticketNumber: "TKT-124",
      subject: "API issue",
    });
    vi.spyOn(User, "findOne").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: customerId,
        name: "Registered Customer",
        email: "registered@example.test",
      }),
    });
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ name: "Example Support" }),
    });
    const findOneAndUpdate = vi.spyOn(EmailNotification, "findOneAndUpdate")
      .mockResolvedValue({ status: "pending" });

    await enqueueCustomerNotification({
      ticketId,
      type: "agent_replied",
      eventKey: "message-124",
      messageContent: "Please try <restarting> the service.",
    });

    const [filter, update] = findOneAndUpdate.mock.calls[0];
    expect(update.$setOnInsert.recipientEmail).toBe("registered@example.test");
    expect(update.$setOnInsert.body).toContain("Please try <restarting> the service.");
    expect(update.$setOnInsert.html).toContain("Please try &lt;restarting&gt; the service.");
    expect(filter.dedupeKey).toBe("agent_replied:" + ticketId + ":message-124");
  });
});
