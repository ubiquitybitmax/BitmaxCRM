import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const smtpHarness = { sendMail: vi.fn() };
const nodemailer = require("nodemailer");
nodemailer.createTransport = vi.fn(() => ({ sendMail: smtpHarness.sendMail }));

const { env } = require("../../src/config/env.js");
const { User } = require("../../src/modules/users/user.model.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const { EmailNotification } = require("../../src/modules/notifications/email-notification.model.js");
const {
  deliverNotification,
  enqueueCustomerNotification,
  getEmailErrorSummary,
} = require("../../src/modules/notifications/email-notification.service.js");

const originalEmail = { ...env.email };
const originalSmtp = { ...env.smtp };
const originalClientUrl = env.clientUrl;

beforeEach(() => {
  Object.assign(env.email, {
    provider: "smtp",
    fromEmail: "Support <support@example.test>",
  });
  Object.assign(env.smtp, {
    host: "mail.example.test",
    port: 465,
    user: "support@example.test",
    pass: "test-password",
  });
  env.clientUrl = "https://crm.example.test";
  smtpHarness.sendMail.mockReset().mockResolvedValue({
    messageId: "<smtp-message-1>",
    accepted: ["customer@example.test"],
    rejected: [],
  });
});

afterEach(() => {
  Object.assign(env.email, originalEmail);
  Object.assign(env.smtp, originalSmtp);
  env.clientUrl = originalClientUrl;
  vi.restoreAllMocks();
});

function createDelivery(overrides = {}) {
  return {
    _id: "notification-1",
    dedupeKey: "ticket_created:ticket-1:event-1",
    recipientEmail: "customer@example.test",
    subject: "Ticket update",
    body: "Ticket details",
    html: "<p>Ticket details</p>",
    ...overrides,
  };
}

function mockNotificationModels() {
  const ticketId = "507f1f77bcf86cd799439011";
  vi.spyOn(Ticket, "findById").mockResolvedValue({
    _id: ticketId,
    tenantId: "507f1f77bcf86cd799439012",
    customerId: "507f1f77bcf86cd799439013",
    conversationId: "507f1f77bcf86cd799439014",
    ticketNumber: "TKT-123",
    subject: "Cannot sign in",
  });
  vi.spyOn(User, "findOne").mockReturnValue({
    select: vi.fn().mockResolvedValue({
      _id: "507f1f77bcf86cd799439013",
      name: "Registered Customer",
      email: "registered@example.test",
    }),
  });
  vi.spyOn(Tenant, "findById").mockReturnValue({
    select: vi.fn().mockResolvedValue({
      name: "Example Support",
      isActive: true,
      features: { emailNotifications: true },
    }),
  });
  return ticketId;
}

describe("SMTP email service", () => {
  it("sends validated email through the configured SSL/TLS transport", async () => {
    const delivery = await deliverNotification(createDelivery());

    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "mail.example.test",
        port: 465,
        secure: true,
        auth: { user: "support@example.test", pass: "test-password" },
      }),
    );
    expect(smtpHarness.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "Support <support@example.test>",
        to: "customer@example.test",
        subject: "Ticket update",
        text: "Ticket details",
      }),
    );
    expect(delivery).toEqual({ providerMessageId: "<smtp-message-1>" });
  });

  it("reports SMTP authentication failures without leaking provider details", async () => {
    smtpHarness.sendMail.mockRejectedValue({
      code: "EAUTH",
      responseCode: 535,
      message: "private SMTP response",
    });

    let deliveryError;
    try {
      await deliverNotification(createDelivery());
    } catch (error) {
      deliveryError = error;
    }

    expect(deliveryError).toMatchObject({
      statusCode: 535,
      retryable: false,
    });
    expect(getEmailErrorSummary(deliveryError)).toEqual({
      code: "EAUTH",
      statusCode: 535,
      retryable: false,
    });
    expect(JSON.stringify(getEmailErrorSummary(deliveryError)))
      .not.toContain("private SMTP response");
  });

  it("rejects an invalid configured sender before calling SMTP", async () => {
    env.email.fromEmail = "not-a-sender";

    await expect(deliverNotification(createDelivery()))
      .rejects.toThrow("EMAIL_FROM must be a valid sender email address");

    expect(smtpHarness.sendMail).not.toHaveBeenCalled();
  });

  it("does not retry invalid email headers", async () => {
    await expect(deliverNotification(createDelivery({
      subject: "Update\r\nBcc: other@example.test",
    }))).rejects.toMatchObject({ retryable: false });

    expect(smtpHarness.sendMail).not.toHaveBeenCalled();
  });

  it("rejects invalid recipients before calling SMTP", async () => {
    await expect(deliverNotification(createDelivery({ recipientEmail: "invalid" })))
      .rejects.toThrow("Email recipient is not a valid address");

    expect(smtpHarness.sendMail).not.toHaveBeenCalled();
  });

  it("retries temporary SMTP failures but not permanent response codes", async () => {
    const { isRetryableEmailError } = require("../../src/modules/notifications/email-notification.service.js");

    expect(isRetryableEmailError({ responseCode: 421 })).toBe(true);
    expect(isRetryableEmailError({ responseCode: 550 })).toBe(false);
    expect(isRetryableEmailError({ code: "EDNS" })).toBe(true);
    expect(isRetryableEmailError({ code: "ETIMEDOUT" })).toBe(true);
    expect(isRetryableEmailError({ code: "EAUTH" })).toBe(false);
  });

  it("requires SMTP to accept the configured recipient", async () => {
    smtpHarness.sendMail.mockResolvedValue({
      messageId: "<smtp-message-2>",
      accepted: [],
      rejected: ["customer@example.test"],
    });

    await expect(deliverNotification(createDelivery()))
      .rejects.toMatchObject({ retryable: false, code: "recipient_rejected" });
  });

  it("queues ticket, customer message, agent reply, status, and resolution templates", async () => {
    const ticketId = mockNotificationModels();
    const findOneAndUpdate = vi.spyOn(EmailNotification, "findOneAndUpdate")
      .mockResolvedValue({ status: "pending" });
    const types = [
      "ticket_created",
      "customer_message",
      "agent_replied",
      "status_changed",
      "ticket_resolved",
    ];

    for (const type of types) {
      await enqueueCustomerNotification({
        ticketId,
        type,
        eventKey: `event-${type}`,
        messageContent: "<script>alert(1)</script>",
      });
    }

    expect(findOneAndUpdate).toHaveBeenCalledTimes(types.length);
    for (const [filter, update] of findOneAndUpdate.mock.calls) {
      const { type } = update.$setOnInsert;
      expect(filter.dedupeKey).toMatch(/^[a-z_]+:/);
      expect(update.$setOnInsert.body).toContain("TKT-123");
      expect(update.$setOnInsert.body).toContain(
        "https://crm.example.test/customer/chat?ticketId=" + ticketId,
      );
      expect(update.$setOnInsert.html).toContain("View conversation");
      expect(update.$setOnInsert.status).toBe("pending");
      if (["customer_message", "agent_replied"].includes(type)) {
        expect(update.$setOnInsert.html).toContain("&lt;script&gt;");
      } else {
        expect(update.$setOnInsert.html).not.toContain("<script>");
      }
    }
    expect(findOneAndUpdate.mock.calls[1][1].$setOnInsert.type).toBe("customer_message");
    expect(findOneAndUpdate.mock.calls[2][1].$setOnInsert.type).toBe("agent_replied");
  });

  it("uses default notification settings when the ticket tenant is missing", async () => {
    const ticketId = mockNotificationModels();
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(null),
    });
    const findOneAndUpdate = vi.spyOn(EmailNotification, "findOneAndUpdate")
      .mockResolvedValue({ status: "pending" });

    await enqueueCustomerNotification({
      ticketId,
      type: "ticket_assigned",
      eventKey: "assigned",
    });

    expect(findOneAndUpdate).toHaveBeenCalledOnce();
    expect(findOneAndUpdate.mock.calls[0][1].$setOnInsert.body)
      .toContain("Support team: Customer Support");
  });

  it("returns the already queued notification after a duplicate event race", async () => {
    const ticketId = mockNotificationModels();
    const existing = { _id: "existing-notification", status: "pending" };
    vi.spyOn(EmailNotification, "findOneAndUpdate").mockRejectedValue({ code: 11000 });
    const findOne = vi.spyOn(EmailNotification, "findOne").mockResolvedValue(existing);

    const result = await enqueueCustomerNotification({
      ticketId,
      type: "ticket_created",
      eventKey: "created",
    });

    expect(result).toBe(existing);
    expect(findOne).toHaveBeenCalledWith({
      dedupeKey: `ticket_created:${ticketId}:created`,
    });
  });
});
