"use strict";

const crypto = require("crypto");

const { env } = require("../../config/env");
const { EmailNotification } = require("./email-notification.model");
const { Tenant } = require("../tenants/tenant.model");
const {
  deliverNotification,
  getEmailConfigurationError,
  getEmailErrorSummary,
  isRetryableEmailError,
} = require("./email-notification.service");

const LOCK_DURATION_MS = 60 * 1000;
const MAX_RETRY_DELAY_MS = 24 * 60 * 60 * 1000;
let workerTimer = null;
let processing = false;
let emailWarningLogged = false;

function getRetryDelayMs(attempts) {
  const exponent = Math.min(Math.max(Number(attempts) - 1, 0), 30);
  return Math.min(env.emailWorker.retryDelayMs * 2 ** exponent, MAX_RETRY_DELAY_MS);
}

async function claimNotification() {
  const now = new Date();
  const lockToken = crypto.randomUUID();
  return EmailNotification.findOneAndUpdate(
    {
      attempts: { $lt: env.emailWorker.maxAttempts },
      $or: [
        { status: "pending", nextRetryAt: { $lte: now } },
        { status: "processing", processingLockExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "processing",
        processingLockToken: lockToken,
        processingLockExpiresAt: new Date(now.getTime() + LOCK_DURATION_MS),
      },
      $inc: { attempts: 1 },
    },
    {
      new: true,
      sort: { nextRetryAt: 1, createdAt: 1 },
    },
  ).select("+html +processingLockToken +processingLockExpiresAt");
}

async function processOneNotification() {
  const notification = await claimNotification();
  if (!notification) {
    return false;
  }

  const owned = {
    _id: notification._id,
    status: "processing",
    processingLockToken: notification.processingLockToken,
  };

  try {
    const tenant = await Tenant.findById(notification.tenantId).select("isActive features");
    if (
      !tenant ||
      tenant.isActive === false ||
      tenant.features?.emailNotifications === false
    ) {
      await EmailNotification.updateOne(owned, {
        $set: {
          status: "cancelled",
          lastError: "Email notifications are disabled for this company",
        },
        $unset: { processingLockToken: 1, processingLockExpiresAt: 1 },
      });
      return true;
    }

    const delivery = await deliverNotification(notification);
    const acceptedAt = new Date();
    await EmailNotification.updateOne(owned, {
      $set: {
        status: "sent",
        sentAt: acceptedAt,
        providerAcceptedAt: acceptedAt,
        lastError: null,
        providerMessageId: delivery?.providerMessageId || null,
      },
      $unset: { processingLockToken: 1, processingLockExpiresAt: 1 },
    });
    console.info("Email notification accepted by SMTP server; mailbox delivery is not confirmed", {
      notificationId: String(notification._id),
      type: notification.type,
      attempt: notification.attempts,
      status: "accepted",
      providerMessageId: delivery?.providerMessageId || null,
    });
  } catch (error) {
    const retry =
      isRetryableEmailError(error) &&
      notification.attempts < env.emailWorker.maxAttempts;
    const nextRetryAt = new Date(Date.now() + getRetryDelayMs(notification.attempts));
    await EmailNotification.updateOne(owned, {
      $set: {
        status: retry ? "pending" : "failed",
        nextRetryAt,
        lastError: String(error?.message || "Email delivery failed").slice(0, 1000),
      },
      $unset: { processingLockToken: 1, processingLockExpiresAt: 1 },
    });
    console.error("Email notification delivery failed", {
      notificationId: String(notification._id),
      type: notification.type,
      attempt: notification.attempts,
      maxAttempts: env.emailWorker.maxAttempts,
      error: getEmailErrorSummary(error),
    });
  }
  return true;
}

async function processPendingNotifications() {
  if (processing) {
    return;
  }
  const configurationError = getEmailConfigurationError();
  if (configurationError) {
    if (!emailWarningLogged) {
      console.warn("Email notification worker paused", { reason: configurationError });
      emailWarningLogged = true;
    }
    return;
  }
  emailWarningLogged = false;
  processing = true;
  try {
    await EmailNotification.updateMany(
      {
        status: "processing",
        processingLockExpiresAt: { $lte: new Date() },
        attempts: { $gte: env.emailWorker.maxAttempts },
      },
      {
        $set: {
          status: "failed",
          lastError: "Processing lease expired after the maximum delivery attempts",
        },
        $unset: { processingLockToken: 1, processingLockExpiresAt: 1 },
      },
    );
    while (await processOneNotification()) {
      // Process the persistent queue in order until no eligible job remains.
    }
  } finally {
    processing = false;
  }
}

function startEmailNotificationWorker() {
  if (workerTimer) {
    return () => clearInterval(workerTimer);
  }
  const configurationError = getEmailConfigurationError();
  if (configurationError) {
    emailWarningLogged = true;
    console.warn("Email notification worker paused", { reason: configurationError });
  } else {
    emailWarningLogged = false;
    console.info("SMTP email configuration loaded", {
      smtpConfigured: true,
      senderConfigured: true,
    });
  }
  void processPendingNotifications().catch((error) => {
    console.error("Email notification worker failed", getEmailErrorSummary(error));
  });
  workerTimer = setInterval(() => {
    void processPendingNotifications().catch((error) => {
      console.error("Email notification worker failed", getEmailErrorSummary(error));
    });
  }, env.emailWorker.intervalMs);
  workerTimer.unref?.();
  return () => {
    clearInterval(workerTimer);
    workerTimer = null;
  };
}

exports.claimNotification = claimNotification;
exports.processOneNotification = processOneNotification;
exports.processPendingNotifications = processPendingNotifications;
exports.getRetryDelayMs = getRetryDelayMs;
exports.startEmailNotificationWorker = startEmailNotificationWorker;
