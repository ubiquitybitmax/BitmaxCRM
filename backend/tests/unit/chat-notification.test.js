import { describe, expect, it } from "vitest";

const {
  escapeHtml,
  getNotificationCopy,
  getEmailConfigurationError,
  validateEmailPayload,
} = require("../../src/modules/notifications/email-notification.service");

describe("customer email content", () => {
  it("provides notification copy for all customer email events", () => {
    for (const type of [
      "ticket_created",
      "customer_message",
      "agent_replied",
      "status_changed",
      "ticket_resolved",
    ]) {
      expect(getNotificationCopy(type, "TKT-123").subject).toContain("TKT-123");
    }
  });

  it("escapes untrusted content when generating email HTML", () => {
    expect(escapeHtml('<img src=x onerror="x">')).toBe(
      "&lt;img src=x onerror=&quot;x&quot;&gt;",
    );
  });

  it("validates SMTP configuration without exposing credentials", () => {
    const email = { provider: "smtp", fromEmail: "support@example.test" };
    const smtp = {
      host: "mail.example.test",
      port: 465,
      user: "support@example.test",
      pass: "test-password",
    };

    expect(getEmailConfigurationError(email, smtp)).toBeNull();
    expect(getEmailConfigurationError(
      { ...email, provider: "api" },
      smtp,
    )).toBe("EMAIL_PROVIDER must be set to smtp");
    expect(getEmailConfigurationError(
      email,
      { ...smtp, host: "" },
    )).toBe("SMTP_HOST is not configured");
    expect(getEmailConfigurationError(
      email,
      { ...smtp, port: 25 },
    )).toBe("SMTP_PORT must be 465 (SSL/TLS) or 587 (STARTTLS)");
    expect(getEmailConfigurationError(
      email,
      { ...smtp, pass: "" },
    )).toBe("SMTP_PASS is not configured");
    expect(getEmailConfigurationError(
      { ...email, fromEmail: "invalid" },
      smtp,
    )).toBe("EMAIL_FROM must be a valid sender email address");
  });

  it("requires a valid recipient, subject, and content", () => {
    const payload = {
      from: "Support <support@example.test>",
      to: "customer@example.test",
      subject: "Ticket update",
      text: "Ticket details",
      html: "<p>Ticket details</p>",
    };
    expect(() => validateEmailPayload(payload)).not.toThrow();
    expect(() => validateEmailPayload({ ...payload, to: "invalid" }))
      .toThrow("Email recipient is not a valid address");
    expect(() => validateEmailPayload({ ...payload, from: "invalid" }))
      .toThrow("EMAIL_FROM is not a valid sender address");
    expect(() => validateEmailPayload({ ...payload, subject: " " }))
      .toThrow("Email subject must contain 1 to 998 characters");
    expect(() => validateEmailPayload({ ...payload, subject: "Ticket\r\nBcc: other@example.test" }))
      .toThrow("Email subject must contain 1 to 998 characters");
    expect(() => validateEmailPayload({ ...payload, from: "Support\r\nBcc: <support@example.test>" }))
      .toThrow("EMAIL_FROM is not a valid sender address");
    expect(() => validateEmailPayload({ ...payload, text: "", html: "" }))
      .toThrow("Email must contain text or HTML content");
  });
});
