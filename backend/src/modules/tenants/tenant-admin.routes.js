"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

const express = require("express");
const { authenticate } = require("../../middleware/auth.middleware");
const { authorize } = require("../../middleware/role.middleware");
const { enforceTenantIsolation } = require("../../middleware/tenant.middleware");
const { requireTenantFeature } = require("../../middleware/tenant-feature.middleware");
const controller = require("./tenant-admin.controller");
const validation = require("./tenant-admin.validation");

const router = express.Router();
router.use(authenticate, authorize("tenant_admin"), enforceTenantIsolation);

router.get(
  "/dashboard/stats",
  requireTenantFeature("ticketManagement"),
  requireTenantFeature("reportsAnalytics"),
  controller.getDashboardStats,
);
router.get("/tickets", requireTenantFeature("ticketManagement"), controller.listTickets);
router.get("/customers", controller.listCustomers);
router.get("/profile", controller.getProfile);
router.patch("/profile", validation.validateProfile, controller.updateProfile);
router.get("/:role", validation.validateStaffRole, controller.listStaff);
router.post(
  "/:role",
  validation.validateStaffRole,
  (req, res, next) => requireTenantFeature(
    req.params.role === "agents" ? "agentAssignment" : "supervisorCreation",
  )(req, res, next),
  validation.validateStaff,
  controller.createStaff,
);
router.patch("/:role/:id/status", validation.validateStaffRole, validation.validateId, validation.validateStaffStatus, controller.updateStaffStatus);

exports.default = router;
