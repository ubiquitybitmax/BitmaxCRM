import { describe, expect, it } from "vitest";
import { CustomerContact } from "../../src/modules/customers/customer-contact.model.js";
import { Ticket } from "../../src/modules/tickets/ticket.model.js";
import { Team } from "../../src/modules/teams/team.model.js";
import { Conversation } from "../../src/modules/conversations/conversation.model.js";
import { Message } from "../../src/modules/conversations/message.model.js";
import { EmailNotification } from "../../src/modules/notifications/email-notification.model.js";

describe("Stage 1 support CRM models", () => {
  it("defines tenant-scoped uniqueness for customer contacts", () => {
    const index = CustomerContact.schema.indexes().find(
      ([fields]) => fields.tenantId === 1 && fields.userId === 1,
    );
    expect(index?.[1].unique).toBe(true);
  });

  it("defines required ticket tenant and customer fields", () => {
    expect(Ticket.schema.path("tenantId").isRequired).toBe(true);
    expect(Ticket.schema.path("customerId").isRequired).toBe(true);
    expect(Ticket.schema.path("status").enumValues).toEqual([
      "new",
      "open",
      "pending",
      "resolved",
      "closed",
    ]);
  });

  it("defines team membership and tenant indexes", () => {
    expect(Team.schema.path("supervisorId").isRequired).toBe(true);
    expect(Team.schema.indexes().some(([fields]) => fields.agentIds === 1)).toBe(true);
  });

  it("allows only one conversation per ticket", () => {
    const index = Conversation.schema.indexes().find(
      ([fields]) => fields.tenantId === 1 && fields.ticketId === 1,
    );
    expect(index?.[1].unique).toBe(true);
  });

  it("supports internal notes and validates customer internal-note ownership", async () => {
    const internalNote = new Message({
      tenantId: "507f1f77bcf86cd799439011",
      conversationId: "507f1f77bcf86cd799439012",
      senderId: "507f1f77bcf86cd799439013",
      senderRole: "customer",
      content: "private note",
      isInternal: true,
    });

    await expect(internalNote.validate()).rejects.toMatchObject({
      errors: {
        isInternal: expect.anything(),
      },
    });
  });

  it("defines all persistent email notification statuses", () => {
    expect(EmailNotification.schema.path("status").enumValues).toEqual([
      "pending",
      "processing",
      "sent",
      "failed",
      "cancelled",
    ]);
    expect(EmailNotification.schema.path("providerMessageId")).toBeDefined();
    expect(EmailNotification.schema.path("providerAcceptedAt")).toBeDefined();
    expect(EmailNotification.schema.path("type").enumValues).toContain("customer_message");
  });
});
