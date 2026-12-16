"use strict";

const nodemailer = require("nodemailer");
const { env } = require("../../config/env");
const { Tenant } = require("../tenants/tenant.model");
const { Ticket } = require("../tickets/ticket.model");
const { User } = require("../users/user.model");
const { EmailNotification } = require("./email-notification.model");

const EMAIL_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const EMAIL_TIMEOUT_MS = 15000;
let smtpTransport = null;

function escapeHtml(value) {
  return String(value || "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function getAddress(value) {
  const formatted = String(value || "").trim();
  const match = formatted.match(/<\s*([^<>]+)\s*>$/);
  return (match ? match[1] : formatted).trim();
}

function getNotificationCopy(type, ticketNumber) {
  const copy = {
    ticket_created: {
      subject: `We received support ticket ${ticketNumber}`,
      description:
        "Your support request has been created. Our team will respond in your CRM conversation.",
    },
    ticket_assigned: {
      subject: `A support agent was assigned to ticket ${ticketNumber}`,
      description:
        "A support agent has been assigned to your request. Sign in to chat with them in your CRM conversation.",
    },
    customer_message: {
      subject: `Your message on ticket ${ticketNumber}`,
      description: "A customer-visible message was added to your support conversation.",
      messageLabel: "Your message",
    },
    agent_replied: {
      subject: `There is a new reply on ticket ${ticketNumber}`,
      description:
        "A support agent replied to your ticket. Sign in to read the message and continue the conversation.",
      messageLabel: "Latest reply",
    },
    status_changed: {
      subject: `Ticket ${ticketNumber} status updated`,
      description:
        "The status of your support ticket has changed. Sign in to view the latest ticket details.",
    },
    ticket_resolved: {
      subject: `Ticket ${ticketNumber} has been resolved`,
      description:
        "Your support ticket was marked resolved. Sign in to review the conversation or reply if you still need help.",
    },
  };
  return copy[type];
}

function getEmailConfigurationError(email = env.email, smtp = env.smtp) {
  if (email.provider !== "smtp") {
    return "EMAIL_PROVIDER must be set to smtp";
  }
  if (!smtp.host) {
    return "SMTP_HOST is not configured";
  }
  if (![465, 587].includes(Number(smtp.port))) {
    return "SMTP_PORT must be 465 (SSL/TLS) or 587 (STARTTLS)";
  }
  if (!smtp.user) {
    return "SMTP_USER is not configured";
  }
  if (!smtp.pass) {
    return "SMTP_PASS is not configured";
  }
  if (
    /[\r\n]/.test(String(email.fromEmail || "")) ||
    !EMAIL_PATTERN.test(getAddress(email.fromEmail))
  ) {
    return "EMAIL_FROM must be a valid sender email address";
  }
  return null;
}

function safeErrorCode(error) {
  const code = String(error?.code || error?.name || "SMTP_ERROR");
  return /^[a-z0-9_-]{1,64}$/i.test(code) ? code : "SMTP_ERROR";
}

function getErrorStatus(error) {
  const status = Number(error?.responseCode || error?.statusCode || error?.status);
  return Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
}

function isRetryableEmailError(error) {
  if (error?.retryable === false) {
    return false;
  }
  const status = getErrorStatus(error);
  if (status) {
    return status >= 400 && status < 500;
  }
  const code = String(error?.code || "").toUpperCase();
  if (["EAUTH", "EENVELOPE", "EMESSAGE", "EINVALID"].includes(code)) {
    return false;
  }
  return (
    !code ||
    /EDNS|ETIMEDOUT|ECONNECTION|ECONNRESET|ESOCKET|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|EPIPE/.test(code)
  );
}

function normalizeEmailError(error) {
  const statusCode = getErrorStatus(error);
  const code = safeErrorCode(error);
  let message;
  if (statusCode === 535 || code === "EAUTH") {
    message = "SMTP authentication failed: verify SMTP_USER and SMTP_PASS credentials are correct";
  } else if (statusCode) {
    message = `SMTP delivery failed with response ${statusCode}`;
  } else {
    message = "SMTP delivery failed due to a connection or authentication error";
  }
  const normalized = new Error(message);
  normalized.name = "SmtpDeliveryError";
  normalized.statusCode = statusCode;
  normalized.code = code;
  normalized.retryable = isRetryableEmailError(error);
  return normalized;
}

function getEmailErrorSummary(error) {
  return {
    code: safeErrorCode(error),
    statusCode: getErrorStatus(error),
    retryable: isRetryableEmailError(error),
  };
}

function validateEmailPayload({ from, to, subject, text, html }) {
  if (/[\r\n]/.test(String(from || "")) || !EMAIL_PATTERN.test(getAddress(from))) {
    throw createEmailValidationError("EMAIL_FROM is not a valid sender address");
  }
  if (/[\r\n]/.test(String(to || "")) || !EMAIL_PATTERN.test(String(to || "").trim())) {
    throw createEmailValidationError("Email recipient is not a valid address");
  }
  if (
    typeof subject !== "string" ||
    /[\r\n]/.test(subject) ||
    !subject.trim() ||
    subject.length > 998
  ) {
    throw createEmailValidationError("Email subject must contain 1 to 998 characters");
  }
  if (
    (!text || typeof text !== "string" || !text.trim()) &&
    (!html || typeof html !== "string" || !html.trim())
  ) {
    throw createEmailValidationError("Email must contain text or HTML content");
  }
}

function createEmailValidationError(message) {
  const error = new Error(message);
  error.name = "EmailValidationError";
  error.code = "invalid_email_payload";
  error.retryable = false;
  return error;
}

function getSmtpTransport(forceRefresh = false) {
  if (forceRefresh || !smtpTransport) {
    const port = Number(env.smtp.port);
    smtpTransport = nodemailer.createTransport({
      host: env.smtp.host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
      connectionTimeout: EMAIL_TIMEOUT_MS,
      greetingTimeout: EMAIL_TIMEOUT_MS,
      socketTimeout: EMAIL_TIMEOUT_MS,
      tls: {
        minVersion: "TLSv1.2",
        rejectUnauthorized: false,
      },
      debug: false,
      logger: false,
    });
    console.log("SMTP transport configured", {
      host: env.smtp.host,
      port,
      user: env.smtp.user,
      secure: port === 465,
      passLength: env.smtp.pass ? env.smtp.pass.length : 0,
    });
  }
  return smtpTransport;
}

async function enqueueCustomerNotification({
  ticketId,
  type,
  eventKey,
  messageContent,
}) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket?.conversationId) {
    throw new Error("Cannot enqueue notification without a ticket conversation");
  }
  const [customer, tenant] = await Promise.all([
    User.findOne({
      _id: ticket.customerId,
      tenantId: ticket.tenantId,
      role: "customer",
      isActive: true,
    }).select("_id name email"),
    Tenant.findById(ticket.tenantId).select("name isActive features"),
  ]);
  if (!customer?.email) {
    throw new Error("Ticket customer has no deliverable email address");
  }
  if (tenant?.isActive === false || tenant?.features?.emailNotifications === false) {
    return null;
  }
  const copy = getNotificationCopy(type, ticket.ticketNumber);
  if (!copy) {
    throw new Error(`Unsupported email notification type: ${type}`);
  }

  const customerName = customer.name || "Customer";
  const companyName = tenant?.name || "Customer Support";
  const content = ["customer_message", "agent_replied"].includes(type)
    ? String(messageContent || "")
    : "";
  const messageLabel = copy.messageLabel || "";
  const textContent = content
    ? `\n\n${messageLabel}:\n${content}`
    : "";
  const crmLink =
    `${env.clientUrl.replace(/\/$/, "")}/customer/chat?ticketId=` +
    encodeURIComponent(String(ticket._id));
  const body =
    `Hello ${customerName},\n\n${copy.description}${textContent}\n\n` +
    `Ticket: ${ticket.ticketNumber}\nSubject: ${ticket.subject}\n` +
    `Support team: ${companyName}\n` +
    `View your conversation: ${crmLink}\n\n` +
    "This email address does not accept replies.";
  const messageHtml = content
    ? `<p><strong>${escapeHtml(messageLabel)}:</strong><br>${escapeHtml(content).replace(/\r?\n/g, "<br>")}</p>`
    : "";
  const html = [
    '<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#17212b">',
    '<div style="max-width:640px;margin:24px auto;padding:24px;background:#fff;border-radius:12px">',
    `<p>Hello ${escapeHtml(customerName)},</p>`,
    `<p>${escapeHtml(copy.description)}</p>`,
    messageHtml,
    `<p><strong>Ticket:</strong> ${escapeHtml(ticket.ticketNumber)}<br>`,
    `<strong>Subject:</strong> ${escapeHtml(ticket.subject)}<br>`,
    `<strong>Support team:</strong> ${escapeHtml(companyName)}</p>`,
    `<p><a href="${escapeHtml(crmLink)}" style="display:inline-block;padding:12px 18px;background:#2457d6;color:#fff;text-decoration:none;border-radius:6px">View conversation</a></p>`,
    '<p style="color:#667085;font-size:12px">This email address does not accept replies.</p>',
    "</div></body></html>",
  ].join("");
  const dedupeKey = `${type}:${ticket._id}:${eventKey || "ticket"}`;
  const update = {
    $setOnInsert: {
      tenantId: ticket.tenantId,
      recipientId: customer._id,
      recipientEmail: customer.email,
      type,
      ticketId: ticket._id,
      conversationId: ticket.conversationId,
      subject: copy.subject,
      body,
      html,
      status: "pending",
      attempts: 0,
      nextRetryAt: new Date(),
    },
  };

  try {
    return await EmailNotification.findOneAndUpdate(
      { dedupeKey },
      update,
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }
    return EmailNotification.findOne({ dedupeKey });
  }
}

async function deliverNotification(notification) {
  const configurationError = getEmailConfigurationError();
  if (configurationError) {
    throw new Error(configurationError);
  }
  const payload = {
    from: env.email.fromEmail,
    to: notification.recipientEmail,
    subject: notification.subject,
    text: notification.body,
    html: notification.html || undefined,
  };
  validateEmailPayload(payload);

  let response;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await getSmtpTransport(attempt > 0).sendMail(payload);
      break;
    } catch (error) {
      lastError = error;
      const code = String(error?.code || "").toUpperCase();
      if (code === "EAUTH" && attempt === 0) {
        console.error("SMTP authentication failed (attempt 1)", {
          host: env.smtp.host,
          port: env.smtp.port,
          user: env.smtp.user,
          responseCode: error?.responseCode,
          response: error?.response,
        });
        continue;
      }
      console.error("SMTP authentication failed (attempt 2)", {
        responseCode: error?.responseCode,
        response: error?.response,
      });
      throw normalizeEmailError(error);
    }
  }
  const accepted = (response?.accepted || []).some(
    (recipient) => String(recipient).toLowerCase() === payload.to.toLowerCase(),
  );
  if (!accepted) {
    const error = new Error("SMTP server did not accept the recipient");
    error.name = "SmtpRecipientRejectedError";
    error.code = "recipient_rejected";
    error.retryable = false;
    throw error;
  }
  return { providerMessageId: response.messageId || null };
}

exports.enqueueCustomerNotification = enqueueCustomerNotification;
exports.deliverNotification = deliverNotification;
exports.getNotificationCopy = getNotificationCopy;
exports.escapeHtml = escapeHtml;
exports.getEmailConfigurationError = getEmailConfigurationError;
exports.getEmailErrorSummary = getEmailErrorSummary;
exports.isRetryableEmailError = isRetryableEmailError;
exports.validateEmailPayload = validateEmailPayload;
