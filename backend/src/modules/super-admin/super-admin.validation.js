"use strict";

const { z } = require("zod");

const validDomainSchema = z.string().trim().toLowerCase().max(253).regex(
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
  "Enter a valid domain",
);
const domainSchema = z.union([validDomainSchema, z.literal("")])
  .transform((value) => value || undefined);
const editableDomainSchema = z.union([validDomainSchema, z.literal("")]);

const createCompanySchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().toLowerCase().min(1).max(64).regex(
    /^[a-z0-9-]+$/,
    "Identifier can only contain lowercase letters, numbers, and hyphens",
  ).optional(),
  domain: domainSchema.optional(),
  status: z.enum(["active", "suspended"]).default("active"),
}).strict();

const updateCompanySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  slug: z.string().trim().toLowerCase().min(1).max(64).regex(
    /^[a-z0-9-]+$/,
    "Identifier can only contain lowercase letters, numbers, and hyphens",
  ).optional(),
  domain: editableDomainSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one company field");

const createCompanyAdminSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(12).max(128),
}).strict();

const tenantFeatures = [
  "ticketManagement",
  "agentAssignment",
  "supervisorCreation",
  "customerLiveChat",
  "screenSharing",
  "internalAgentChat",
  "emailNotifications",
  "reportsAnalytics",
  "fileAttachments",
];
const updateCompanyFeaturesSchema = z.object(
  Object.fromEntries(tenantFeatures.map((feature) => [feature, z.boolean().optional()])),
).strict().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one feature permission",
);

const companyStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().min(10).max(500),
}).strict();

const supportAccessSchema = z.object({
  reason: z.string().trim().min(10).max(500),
}).strict();

const platformSettingsSchema = z.object({
  supportAccessDurationMinutes: z.number().int().min(5).max(60),
}).strict();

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

exports.validateCreateCompany = parseBody(createCompanySchema);
exports.validateUpdateCompany = parseBody(updateCompanySchema);
exports.validateCreateCompanyAdmin = parseBody(createCompanyAdminSchema);
exports.validateUpdateCompanyFeatures = parseBody(updateCompanyFeaturesSchema);
exports.validateCompanyStatus = parseBody(companyStatusSchema);
exports.validateCompanyUserStatus = exports.validateCompanyStatus;
exports.validateSupportAccess = parseBody(supportAccessSchema);
exports.validatePlatformSettings = parseBody(platformSettingsSchema);
