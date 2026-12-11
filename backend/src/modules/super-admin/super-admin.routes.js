"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

const express = require("express");
const { authenticate } = require("../../middleware/auth.middleware");
const { authorize } = require("../../middleware/role.middleware");
const controller = require("./super-admin.controller");
const validation = require("./super-admin.validation");

const router = express.Router();
router.use(authenticate, authorize("super_admin"));
router.get("/dashboard/stats", controller.getDashboardStats);
router.get("/companies", controller.listCompanies);
router.post("/companies", validation.validateCreateCompany, controller.createCompany);
router.patch("/companies/:id", validation.validateUpdateCompany, controller.updateCompany);
router.patch("/companies/:id/status", validation.validateCompanyStatus, controller.updateCompanyStatus);
router.post(
  "/companies/:id/admins",
  validation.validateCreateCompanyAdmin,
  controller.createCompanyAdmin,
);
router.get("/companies/:id/users", controller.listCompanyUsers);
router.patch(
  "/companies/:id/users/:userId/status",
  validation.validateCompanyUserStatus,
  controller.updateCompanyUserStatus,
);
router.get("/companies/:id/features", controller.getCompanyFeatures);
router.patch(
  "/companies/:id/features",
  validation.validateUpdateCompanyFeatures,
  controller.updateCompanyFeatures,
);
router.post("/companies/:id/support-access", validation.validateSupportAccess, controller.startSupportAccess);
router.get("/companies/:id", controller.getCompany);
router.patch("/support-access/:id/end", controller.endSupportAccess);
router.get("/users", controller.listUsers);
router.get("/reports", controller.getReports);
router.get("/activity-logs", controller.getActivity);
router.get("/settings", controller.getSettings);
router.patch("/settings", validation.validatePlatformSettings, controller.updateSettings);

exports.default = router;
