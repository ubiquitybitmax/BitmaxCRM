"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

const express = require("express");
const { authenticate } = require("../../middleware/auth.middleware");
const { authorize } = require("../../middleware/role.middleware");
const { enforceTenantIsolation } = require("../../middleware/tenant.middleware");
const { requireTenantFeature } = require("../../middleware/tenant-feature.middleware");
const controller = require("./supervisor.controller");
const ticketValidation = require("../tickets/ticket.validation");
const { z } = require("zod");

const router = express.Router();
const assignmentSchema = z.object({
  agentId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid agent ID"),
}).strict();

function validateAssignment(req, res, next) {
  const result = assignmentSchema.safeParse(req.body ?? {});
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: result.error.issues[0]?.message || "Invalid assignment",
    });
    return;
  }
  req.body = result.data;
  next();
}

router.use(authenticate, authorize("supervisor"), enforceTenantIsolation);
router.get(
  "/dashboard/stats",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("reportsAnalytics"),
  controller.getDashboardStats,
);
router.get("/teams", requireTenantFeature("ticketManagement"), controller.listTeams);
router.get("/teams/:id", requireTenantFeature("ticketManagement"), controller.getTeam);
router.get("/team-members", requireTenantFeature("ticketManagement"), controller.listTeamMembers);
router.get("/tickets", requireTenantFeature("ticketManagement"), controller.listTickets);
router.get("/unassigned", requireTenantFeature("ticketManagement"), controller.listUnassignedTickets);
router.get(
  "/performance",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("reportsAnalytics"),
  controller.getPerformance,
);
router.get(
  "/monitoring",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("customerLiveChat"),
  controller.getMonitoring,
);
router.get(
  "/tickets/:id/messages",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("customerLiveChat"),
  ticketValidation.validateTicketId,
  controller.getTicketMessages,
);
router.get(
  "/tickets/:id",
  requireTenantFeature("ticketManagement"),
  ticketValidation.validateTicketId,
  controller.getTicket,
);
router.put(
  "/tickets/:id/assign",
  requireTenantFeature("ticketManagement"),
  ticketValidation.validateTicketId,
  validateAssignment,
  controller.assignTicket,
);
router.put(
  "/tickets/:id/reassign",
  requireTenantFeature("ticketManagement"),
  ticketValidation.validateTicketId,
  validateAssignment,
  controller.reassignTicket,
);

exports.default = router;
