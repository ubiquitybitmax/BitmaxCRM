"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

const express = require("express");
const { authenticate } = require("../../middleware/auth.middleware");
const { authorize } = require("../../middleware/role.middleware");
const { enforceTenantIsolation } = require("../../middleware/tenant.middleware");
const { requireTenantFeature } = require("../../middleware/tenant-feature.middleware");
const { updateAvailability } = require("./agent.controller");
const controller = require("./agent.controller");
const validation = require("./agent.validation");
const ticketValidation = require("../tickets/ticket.validation");

const router = express.Router();
router.use(authenticate, authorize("agent"), enforceTenantIsolation);
router.get(
  "/dashboard/stats",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("reportsAnalytics"),
  controller.getDashboardStats,
);
router.get("/customers", requireTenantFeature("ticketManagement"), controller.listCustomers);
router.get("/notifications", requireTenantFeature("ticketManagement"), controller.listNotifications);
router.get(
  "/email",
  requireTenantFeature("emailNotifications"),
  controller.listEmailNotifications,
);
router.get("/tickets", requireTenantFeature("ticketManagement"), controller.listAssignedTickets);
router.get("/unassigned", requireTenantFeature("ticketManagement"), controller.listUnassignedTickets);
router.post(
  "/tickets/:id/messages",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("customerLiveChat"),
  ticketValidation.validateTicketId,
  ticketValidation.validateSendMessage,
  controller.sendTicketMessage,
);
router.put(
  "/tickets/:id/status",
  requireTenantFeature("ticketManagement"),
  ticketValidation.validateTicketId,
  validation.validateTicketStatus,
  controller.updateTicketStatus,
);
router.put(
  "/tickets/:id/priority",
  requireTenantFeature("ticketManagement"),
  ticketValidation.validateTicketId,
  validation.validateTicketPriority,
  controller.updateTicketPriority,
);
router.get(
  "/tickets/:id",
  requireTenantFeature("ticketManagement"),
  ticketValidation.validateTicketId,
  controller.getAssignedTicket,
);
router.get(
  "/tickets/:id/messages",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("customerLiveChat"),
  ticketValidation.validateTicketId,
  controller.getTicketMessages,
);
router.put("/status", validation.validateAgentStatus, updateAvailability);

exports.default = router;
