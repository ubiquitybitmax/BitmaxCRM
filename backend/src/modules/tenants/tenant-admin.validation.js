"use strict";

const { z } = require("zod");

const staffSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
}).strict();

const staffStatusSchema = z.object({
  isActive: z.boolean(),
}).strict();

const profileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  domain: z.union([
    z.string().trim().toLowerCase().max(253).regex(
      /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
      "Enter a valid domain",
    ),
    z.literal(""),
    z.null(),
  ]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one profile field");

function parseBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      res.status(400).json({
        success: false,
        message: result.error.issues[0]?.message || "Invalid request",
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

function validateStaff(req, res, next) {
  return parseBody(staffSchema)(req, res, next);
}

function validateStaffStatus(req, res, next) {
  return parseBody(staffStatusSchema)(req, res, next);
}

function validateProfile(req, res, next) {
  return parseBody(profileSchema)(req, res, next);
}

function validateStaffRole(req, res, next) {
  if (!["agents", "supervisors"].includes(req.params.role)) {
    res.status(404).json({ success: false, message: "Staff role not found" });
    return;
  }
  next();
}

function validateId(req, res, next) {
  if (!/^[a-fA-F0-9]{24}$/.test(req.params.id || "")) {
    res.status(400).json({ success: false, message: "Invalid identifier" });
    return;
  }
  next();
}

exports.validateStaff = validateStaff;
exports.validateStaffStatus = validateStaffStatus;
exports.validateProfile = validateProfile;
exports.validateStaffRole = validateStaffRole;
exports.validateId = validateId;
