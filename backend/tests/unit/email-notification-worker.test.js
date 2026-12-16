import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const smtpHarness = { sendMail: vi.fn() };
const nodemailer = require("nodemailer");
nodemailer.createTransport = vi.fn(() => ({ sendMail: smtpHarness.sendMail }));

const { env } = require("../../src/config/env.js");
const { EmailNotification } = require("../../src/modules/notifications/email-notification.model.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const {
  processOneNotification,
  processPendingNotifications,
  getRetryDelayMs,
  startEmailNotificationWorker,
} = require("../../src/modules/notifications/email-notification.worker.js");

const originalEmail = { ...env.email };
const originalSmtp = { ...env.smtp };
const originalEmailWorker = { ...env.emailWorker };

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
  Object.assign(env.emailWorker, {
    maxAttempts: 5,
    retryDelayMs: 1000,
    intervalMs: 5000,
  });
  smtpHarness.sendMail.mockReset().mockResolvedValue({
    messageId: "<smtp-message-1>",
    accepted: ["customer@example.test"],
    rejected: [],
  });
});

afterEach(() => {
  Object.assign(env.email, originalEmail);
  Object.assign(env.smtp, originalSmtp);
  Object.assign(env.emailWorker, originalEmailWorker);
  vi.restoreAllMocks();
});

function mockClaim(notification) {
  vi.spyOn(EmailNotification, "findOneAndUpdate").mockReturnValue({
    select: vi.fn().mockResolvedValue(notification),
  });
}

function mockActiveTenant() {
  vi.spyOn(Tenant, "findById").mockReturnValue({
    select: vi.fn().mockResolvedValue({
      isActive: true,
      features: { emailNotifications: true },
    }),
  });
}

function createNotification(overrides = {}) {
  return {
    _id: "notification-1",
    tenantId: "tenant-1",
    attempts: 1,
    processingLockToken: "lock-1",
    dedupeKey: "agent_replied:ticket-1:message-1",
    type: "agent_replied",
    recipientEmail: "customer@example.test",
    subject: "Ticket update",
    body: "Ticket details",
    html: "<p>Ticket details</p>",
    ...overrides,
  };
}

describe("SMTP email notification worker", () => {
  it("preserves queued notifications and pauses without SMTP configuration", async () => {
    env.smtp.host = "";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const updateMany = vi.spyOn(EmailNotification, "updateMany");
    const findOneAndUpdate = vi.spyOn(EmailNotification, "findOneAndUpdate");

    await processPendingNotifications();

    expect(updateMany).not.toHaveBeenCalled();
    expect(findOneAndUpdate).not.toHaveBeenCalled();
    expect(smtpHarness.sendMail).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(
      "Email notification worker paused",
      { reason: "SMTP_HOST is not configured" },
    );
  });

  it("does not deliver after email notifications are disabled for the tenant", async () => {
    mockClaim(createNotification());
    vi.spyOn(EmailNotification, "updateOne").mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        isActive: true,
        features: { emailNotifications: false },
      }),
    });

    await processOneNotification();

    expect(smtpHarness.sendMail).not.toHaveBeenCalled();
    expect(EmailNotification.updateOne).toHaveBeenCalledWith(
      { _id: "notification-1", status: "processing", processingLockToken: "lock-1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: "cancelled",
          lastError: "Email notifications are disabled for this company",
        }),
      }),
    );
  });

  it("marks accepted SMTP sends sent and stores the SMTP message ID", async () => {
    mockClaim(createNotification());
    mockActiveTenant();
    const updateOne = vi.spyOn(EmailNotification, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(console, "info").mockImplementation(() => {});

    await processOneNotification();

    expect(smtpHarness.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "customer@example.test",
        subject: "Ticket update",
      }),
    );
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: "mail.example.test", port: 465, secure: true }),
    );
    expect(updateOne).toHaveBeenCalledWith(
      { _id: "notification-1", status: "processing", processingLockToken: "lock-1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: "sent",
          providerAcceptedAt: expect.any(Date),
          providerMessageId: "<smtp-message-1>",
        }),
      }),
    );
  });

  it("delivers queued email using default settings when the tenant document is missing", async () => {
    mockClaim(createNotification());
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(null),
    });
    const updateOne = vi.spyOn(EmailNotification, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(console, "info").mockImplementation(() => {});

    await processOneNotification();

    expect(smtpHarness.sendMail).toHaveBeenCalledOnce();
    expect(updateOne.mock.calls[0][1].$set.status).toBe("sent");
  });

  it("retries SMTP DNS failures with exponential backoff", async () => {
    smtpHarness.sendMail.mockRejectedValue({ code: "EDNS" });
    mockClaim(createNotification());
    mockActiveTenant();
    const updateOne = vi.spyOn(EmailNotification, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const before = Date.now();
    await processOneNotification();

    const update = updateOne.mock.calls[0][1].$set;
    expect(update.status).toBe("pending");
    expect(update.nextRetryAt.getTime()).toBeGreaterThanOrEqual(before + 900);
    expect(update.nextRetryAt.getTime()).toBeLessThanOrEqual(Date.now() + 1500);
    expect(update.status).not.toBe("sent");
    expect(getRetryDelayMs(2)).toBe(2000);
  });

  it("marks authentication errors failed and caps exponential retry delay", async () => {
    smtpHarness.sendMail.mockRejectedValue({ code: "EAUTH", responseCode: 535 });
    mockClaim(createNotification());
    mockActiveTenant();
    const updateOne = vi.spyOn(EmailNotification, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await processOneNotification();

    expect(updateOne.mock.calls[0][1].$set.status).toBe("failed");
    expect(getRetryDelayMs(99)).toBe(24 * 60 * 60 * 1000);
  });

  it("does not perform an SMTP connection check during worker startup", () => {
    env.smtp.pass = "";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const stop = startEmailNotificationWorker();

    stop();

    expect(smtpHarness.sendMail).not.toHaveBeenCalled();
  });
});
