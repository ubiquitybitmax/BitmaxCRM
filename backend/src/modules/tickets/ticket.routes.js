"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

const express = require("express");
const { authenticate } = require("../../middleware/auth.middleware");
const { authorize } = require("../../middleware/role.middleware");
const { enforceTenantIsolation } = require("../../middleware/tenant.middleware");
const { requireTenantFeature } = require("../../middleware/tenant-feature.middleware");
const { apiRateLimiter } = require("../../middleware/rate-limit.middleware");
const controller = require("./ticket.controller");
const validation = require("./ticket.validation");

const router = express.Router();

router.use(authenticate);
router.use(authorize("customer"));
router.use(enforceTenantIsolation);
router.use(requireTenantFeature("ticketManagement"));

router.post(
  "/",
  apiRateLimiter,
  validation.validateCreateTicket,
  controller.createTicketController,
);
router.get("/", controller.listTicketsController);
router.get(
  "/notifications",
  requireTenantFeature("emailNotifications"),
  controller.listCustomerNotificationsController,
);
router.put(
  "/:id/status",
  validation.validateTicketId,
  validation.validateCustomerTicketStatus,
  controller.updateCustomerTicketStatusController,
);
router.get("/:id", validation.validateTicketId, controller.getTicketController);
router.get(
  "/:id/conversation",
  validation.validateTicketId,
  requireTenantFeature("customerLiveChat"),
  controller.getConversationController,
);
router.get(
  "/:id/messages",
  validation.validateTicketId,
  requireTenantFeature("customerLiveChat"),
  controller.getMessagesController,
);
router.post(
  "/:id/messages",
  apiRateLimiter,
  validation.validateTicketId,
  requireTenantFeature("customerLiveChat"),
  validation.validateSendMessage,
  controller.sendMessageController,
);

exports.default = router;
