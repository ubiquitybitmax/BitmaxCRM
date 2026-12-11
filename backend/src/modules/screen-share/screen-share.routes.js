"use strict";

const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../../middleware/auth.middleware");
const { authorize } = require("../../middleware/role.middleware");
const { enforceTenantIsolation } = require("../../middleware/tenant.middleware");
const { requireTenantFeature } = require("../../middleware/tenant-feature.middleware");
const controller = require("./screen-share.controller");

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid ID");
const consentSchema = z.object({
  decision: z.enum(["accepted", "declined"]),
}).strict();
const endSchema = z.object({
  reason: z.enum([
    "agent_ended",
    "customer_stopped",
    "page_refreshed",
    "conversation_changed",
  ]).optional(),
}).strict();
const permissionSchema = z.object({
  granted: z.boolean(),
}).strict();
const failureSchema = z.object({
  code: z.enum([
    "permission_denied",
    "capture_unavailable",
    "connection_failed",
    "signaling_failed",
  ]),
}).strict();

function validateId(req, res, next) {
  const parsed = objectIdSchema.safeParse(req.params.id);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid ID" });
    return;
  }
  next();
}

function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || "Invalid request",
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}

const conversationRouter = express.Router();
conversationRouter.use(
  authenticate,
  enforceTenantIsolation,
  requireTenantFeature("screenSharing"),
);
conversationRouter.post(
  "/:id/screen-share/request",
  authorize("agent"),
  validateId,
  controller.requestScreenShare,
);
conversationRouter.get(
  "/:id/screen-share",
  authorize("agent", "customer"),
  validateId,
  controller.getCurrentSession,
);

const sessionRouter = express.Router();
sessionRouter.use(
  authenticate,
  enforceTenantIsolation,
  requireTenantFeature("screenSharing"),
);
sessionRouter.post(
  "/:id/consent",
  authorize("customer"),
  validateId,
  validateBody(consentSchema),
  controller.respondToConsent,
);
sessionRouter.post(
  "/:id/permission",
  authorize("customer"),
  validateId,
  validateBody(permissionSchema),
  controller.recordPermission,
);
sessionRouter.post(
  "/:id/error",
  authorize("agent", "customer"),
  validateId,
  validateBody(failureSchema),
  controller.recordFailure,
);
sessionRouter.post(
  "/:id/end",
  authorize("agent", "customer"),
  validateId,
  validateBody(endSchema),
  controller.endSession,
);
sessionRouter.get(
  "/:id",
  authorize("agent", "customer"),
  validateId,
  controller.getSession,
);

exports.conversationRouter = conversationRouter;
exports.sessionRouter = sessionRouter;
