"use strict";

const mongoose = require("mongoose");
const { asyncHandler } = require("../../utils/asyncHandler");
const { ApiError } = require("../../utils/ApiError");
const { env } = require("../../config/env");
const { User } = require("../users/user.model");
const { Tenant, DEFAULT_TENANT_FEATURES } = require("../tenants/tenant.model");
const { Ticket } = require("../tickets/ticket.model");
const { Message } = require("../conversations/message.model");
const { getEmailConfigurationError } = require("../notifications/email-notification.service");
const { PlatformAuditLog } = require("./platform-audit.model");
const { PlatformSetting } = require("./platform-setting.model");
const { SupportAccess } = require("./support-access.model");
const { disconnectTenantSockets, disconnectUserSockets } = require("../../config/socket");
const { hashPassword } = require("../../utils/password");

const DEFAULT_SUPPORT_ACCESS_DURATION_MINUTES = 30;

async function beginAuditLog({ action, actorId, tenantId = null, reason = "", details = {} }) {
  return PlatformAuditLog.create({ action, actorId, tenantId, reason, details });
}

async function completeAuditLog(entry, { action, tenantId = entry.tenantId, details = entry.details }) {
  entry.action = action;
  entry.tenantId = tenantId;
  entry.details = details;
  await entry.save();
}

function makeSlug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "") || "company";
}

async function getUniqueSlug(name, requestedSlug) {
  const base = makeSlug(requestedSlug || name);
  if (requestedSlug) {
    if (await Tenant.exists({ slug: base })) {
      throw new ApiError("A company with that identifier already exists", 409);
    }
    return base;
  }
  let candidate = base;
  let suffix = 2;
  while (await Tenant.exists({ slug: candidate })) {
    const suffixText = `-${suffix}`;
    candidate = `${base.slice(0, 64 - suffixText.length).replace(/-+$/g, "")}${suffixText}`;
    suffix += 1;
  }
  return candidate;
}

function companyFeatures(features) {
  const configured = typeof features?.toObject === "function"
    ? features.toObject()
    : features || {};
  return { ...DEFAULT_TENANT_FEATURES, ...configured };
}

async function loadCompanies() {
  const [tenants, userCounts, ticketCounts] = await Promise.all([
    Tenant.find().sort({ createdAt: -1 }).lean(),
    User.aggregate([
      { $group: { _id: { tenantId: "$tenantId", role: "$role" }, total: { $sum: 1 } } },
    ]),
    Ticket.aggregate([
      { $group: { _id: "$tenantId", total: { $sum: 1 } } },
    ]),
  ]);
  const usersByTenant = new Map();
  for (const entry of userCounts) {
    const tenantId = String(entry._id.tenantId || "");
    const counts = usersByTenant.get(tenantId) || {};
    counts[entry._id.role] = entry.total;
    usersByTenant.set(tenantId, counts);
  }
  const ticketsByTenant = new Map(ticketCounts.map((entry) => [
    String(entry._id),
    entry.total,
  ]));
  return tenants.map((tenant) => {
    const id = String(tenant._id);
    const users = usersByTenant.get(id) || {};
    return {
      id,
      name: tenant.name,
      slug: tenant.slug,
      identifier: tenant.slug,
      domain: tenant.domain || "",
      status: tenant.isActive ? "active" : "suspended",
      isActive: tenant.isActive,
      createdAt: tenant.createdAt,
      features: companyFeatures(tenant.features),
      tenantAdmins: users.tenant_admin || 0,
      agents: users.agent || 0,
      supervisors: users.supervisor || 0,
      customers: users.customer || 0,
      tickets: ticketsByTenant.get(id) || 0,
    };
  });
}

exports.getDashboardStats = asyncHandler(async (_req, res) => {
  const [
    totalCompanies,
    totalTenantAdmins,
    totalAgents,
    totalSupervisors,
    totalCustomers,
    totalTickets,
  ] = await Promise.all([
    Tenant.countDocuments(),
    User.countDocuments({ role: "tenant_admin" }),
    User.countDocuments({ role: "agent" }),
    User.countDocuments({ role: "supervisor" }),
    User.countDocuments({ role: "customer" }),
    Ticket.countDocuments(),
  ]);
  res.status(200).json({
    success: true,
    totalCompanies,
    totalTenantAdmins,
    totalAgents,
    totalSupervisors,
    totalCustomers,
    totalTickets,
  });
});

exports.listCompanies = asyncHandler(async (_req, res) => {
  res.status(200).json({ success: true, companies: await loadCompanies() });
});

exports.createCompany = asyncHandler(async (req, res) => {
  const slug = await getUniqueSlug(req.body.name, req.body.slug);
  const auditEntry = await beginAuditLog({
    action: "company_creation_requested",
    actorId: req.userId,
    details: { name: req.body.name, slug, status: req.body.status },
  });
  let company;
  try {
    company = await Tenant.create({
      name: req.body.name,
      slug,
      ...(req.body.domain ? { domain: req.body.domain } : {}),
      isActive: req.body.status !== "suspended",
      features: DEFAULT_TENANT_FEATURES,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError("A company with that identifier or domain already exists", 409);
    }
    throw error;
  }
  await completeAuditLog(auditEntry, {
    action: "company_created",
    tenantId: company._id,
    details: { name: company.name, slug: company.slug },
  });
  res.status(201).json({
    success: true,
    company: {
      ...company.toObject(),
      id: String(company._id),
      status: company.isActive ? "active" : "suspended",
      identifier: company.slug,
      features: companyFeatures(company.features),
    },
  });
});

exports.updateCompany = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const updates = {};
  const unset = {};
  for (const field of ["name", "slug"]) {
    if (req.body[field] !== undefined) updates[field] = field === "slug"
      ? makeSlug(req.body[field])
      : req.body[field];
  }
  if (Object.prototype.hasOwnProperty.call(req.body, "domain")) {
    if (req.body.domain) updates.domain = req.body.domain;
    else unset.domain = 1;
  }
  const auditEntry = await beginAuditLog({
    action: "company_update_requested",
    actorId: req.userId,
    tenantId: req.params.id,
    details: { updates },
  });
  let company;
  try {
    company = await Tenant.findByIdAndUpdate(
      req.params.id,
      { $set: updates, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { new: true, runValidators: true },
    ).lean();
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError("A company with that identifier or domain already exists", 409);
    }
    throw error;
  }
  if (!company) throw new ApiError("Company not found", 404);
  await completeAuditLog(auditEntry, {
    action: "company_updated",
    tenantId: company._id,
    details: { updates, unset },
  });
  res.status(200).json({
    success: true,
    company: {
      ...company,
      id: String(company._id),
      identifier: company.slug,
      status: company.isActive ? "active" : "suspended",
      features: companyFeatures(company.features),
    },
  });
});

exports.createCompanyAdmin = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const tenant = await Tenant.findById(req.params.id).select("_id name");
  if (!tenant) throw new ApiError("Company not found", 404);
  const auditEntry = await beginAuditLog({
    action: "company_admin_creation_requested",
    actorId: req.userId,
    tenantId: tenant._id,
    details: { email: req.body.email },
  });
  let admin;
  try {
    admin = await User.create({
      name: req.body.name,
      email: req.body.email,
      password: await hashPassword(req.body.password),
      role: "tenant_admin",
      tenantId: tenant._id,
      isActive: true,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError("A user with that email already exists in this company", 409);
    }
    throw error;
  }
  await completeAuditLog(auditEntry, {
    action: "company_admin_created",
    tenantId: tenant._id,
    details: { adminId: String(admin._id), email: admin.email },
  });
  res.status(201).json({
    success: true,
    admin: {
      id: String(admin._id),
      name: admin.name,
      email: admin.email,
      role: admin.role,
      tenantId: String(tenant._id),
      isActive: admin.isActive,
      createdAt: admin.createdAt,
    },
  });
});

exports.listCompanyUsers = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const tenant = await Tenant.exists({ _id: req.params.id });
  if (!tenant) throw new ApiError("Company not found", 404);
  await PlatformAuditLog.create({
    action: "company_users_viewed",
    actorId: req.userId,
    tenantId: req.params.id,
  });
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const filter = { tenantId: req.params.id };
  if (req.query.role) {
    if (!["tenant_admin", "supervisor", "agent", "customer"].includes(req.query.role)) {
      throw new ApiError("Invalid company user role filter", 400);
    }
    filter.role = req.query.role;
  }
  const [users, total] = await Promise.all([
    User.find(filter)
      .select("name email role tenantId status isActive createdAt")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  const result = users.map((user) => ({
    ...user,
    id: String(user._id),
    tenantId: String(user.tenantId),
  }));
  res.status(200).json({
    success: true,
    users: result,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.updateCompanyUserStatus = asyncHandler(async (req, res) => {
  if (
    !mongoose.Types.ObjectId.isValid(req.params.id)
    || !mongoose.Types.ObjectId.isValid(req.params.userId)
  ) {
    throw new ApiError("Invalid company or user identifier", 400);
  }
  const filter = { _id: req.params.userId, tenantId: req.params.id };
  const user = await User.findOne(filter).select("_id name email role isActive");
  if (!user) throw new ApiError("Company user not found", 404);
  if (user.role === "tenant_admin" && user.isActive && !req.body.isActive) {
    const activeAdmins = await User.countDocuments({
      tenantId: req.params.id,
      role: "tenant_admin",
      isActive: true,
    });
    if (activeAdmins <= 1) {
      throw new ApiError("A company must retain at least one active tenant admin", 409);
    }
  }
  const auditEntry = await beginAuditLog({
    action: req.body.isActive ? "company_user_activation_requested" : "company_user_suspension_requested",
    actorId: req.userId,
    tenantId: req.params.id,
    reason: req.body.reason,
    details: { userId: req.params.userId, role: user.role },
  });
  const updatedUser = await User.findOneAndUpdate(
    filter,
    { $set: { isActive: req.body.isActive } },
    { new: true, runValidators: true },
  ).select("_id name email role isActive");
  if (!updatedUser) throw new ApiError("Company user not found", 404);
  await completeAuditLog(auditEntry, {
    action: req.body.isActive ? "company_user_activated" : "company_user_suspended",
    tenantId: req.params.id,
    details: { userId: String(updatedUser._id), role: updatedUser.role },
  });
  if (!updatedUser.isActive) {
    await disconnectUserSockets(String(updatedUser._id));
  }
  res.status(200).json({
    success: true,
    user: {
      id: String(updatedUser._id),
      name: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
      tenantId: String(req.params.id),
      isActive: updatedUser.isActive,
    },
  });
});

exports.getCompanyFeatures = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const company = await Tenant.findById(req.params.id).select("features");
  if (!company) throw new ApiError("Company not found", 404);
  res.status(200).json({ success: true, features: companyFeatures(company.features) });
});

exports.updateCompanyFeatures = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const setFeatures = Object.fromEntries(
    Object.entries(req.body).map(([feature, enabled]) => [`features.${feature}`, enabled]),
  );
  const existing = await Tenant.findById(req.params.id).select("_id features");
  if (!existing) throw new ApiError("Company not found", 404);
  const requestedFeatures = { ...companyFeatures(existing.features), ...req.body };
  const auditEntry = await beginAuditLog({
    action: "company_features_update_requested",
    actorId: req.userId,
    tenantId: existing._id,
    details: { features: requestedFeatures },
  });
  const company = await Tenant.findByIdAndUpdate(
    req.params.id,
    { $set: setFeatures },
    { new: true, runValidators: true },
  ).select("_id features");
  if (!company) throw new ApiError("Company not found", 404);
  await completeAuditLog(auditEntry, {
    action: "company_features_updated",
    tenantId: company._id,
    details: { features: companyFeatures(company.features) },
  });
  res.status(200).json({ success: true, features: companyFeatures(company.features) });
});

exports.updateCompanyStatus = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const auditEntry = await beginAuditLog({
    action: req.body.isActive ? "company_activation_requested" : "company_suspension_requested",
    actorId: req.userId,
    tenantId: req.params.id,
    reason: req.body.reason,
    details: { requestedIsActive: req.body.isActive },
  });
  const company = await Tenant.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: req.body.isActive } },
    { new: true, runValidators: true },
  ).lean();
  if (!company) throw new ApiError("Company not found", 404);
  await completeAuditLog(auditEntry, {
    action: req.body.isActive ? "company_activated" : "company_suspended",
    tenantId: company._id,
    details: { isActive: company.isActive },
  });
  if (!company.isActive) {
    await disconnectTenantSockets(String(company._id));
  }
  res.status(200).json({
    success: true,
    company: {
      ...company,
      id: String(company._id),
      status: company.isActive ? "active" : "suspended",
    },
  });
});

exports.startSupportAccess = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const company = await Tenant.findById(req.params.id).select("_id name");
  if (!company) throw new ApiError("Company not found", 404);
  const setting = await PlatformSetting.findOne({ key: "global" }).lean();
  const durationMinutes = setting?.supportAccessDurationMinutes
    || DEFAULT_SUPPORT_ACCESS_DURATION_MINUTES;
  const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);
  const session = await SupportAccess.create({
    actorId: req.userId,
    tenantId: company._id,
    reason: req.body.reason,
    expiresAt,
  });
  res.status(201).json({
    success: true,
    supportAccess: {
      id: String(session._id),
      tenantId: String(company._id),
      tenantName: company.name,
      reason: session.reason,
      expiresAt: session.expiresAt,
    },
  });
});

exports.getCompany = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid company identifier", 400);
  }
  const supportAccessId = req.query.supportAccessId;
  let includeRecentTickets = false;
  if (supportAccessId !== undefined) {
    if (typeof supportAccessId !== "string" || !mongoose.Types.ObjectId.isValid(supportAccessId)) {
      throw new ApiError("Support session is invalid, ended, or expired", 403);
    }
    const access = await SupportAccess.findOne({
      _id: supportAccessId,
      actorId: req.userId,
      tenantId: req.params.id,
      endedAt: null,
      expiresAt: { $gt: new Date() },
    }).select("_id");
    if (!access) {
      throw new ApiError("Support session is invalid, ended, or expired", 403);
    }
    includeRecentTickets = true;
  }
  const company = await Tenant.findById(req.params.id).lean();
  if (!company) throw new ApiError("Company not found", 404);
  const id = company._id;
  const [tenantAdmins, agents, supervisors, customers, totalTickets, tickets] = await Promise.all([
    User.countDocuments({ tenantId: id, role: "tenant_admin" }),
    User.countDocuments({ tenantId: id, role: "agent" }),
    User.countDocuments({ tenantId: id, role: "supervisor" }),
    User.countDocuments({ tenantId: id, role: "customer" }),
    Ticket.countDocuments({ tenantId: id }),
    includeRecentTickets ? Ticket.find({ tenantId: id })
      .populate({ path: "customerId", select: "name email" })
      .populate({ path: "assignedAgentId", select: "name email status" })
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean() : Promise.resolve([]),
  ]);
  res.status(200).json({
    success: true,
    company: {
      ...company,
      id: String(company._id),
      tenantId: String(company._id),
      identifier: company.slug,
      status: company.isActive ? "active" : "suspended",
      features: companyFeatures(company.features),
      tenantAdmins,
      agents,
      supervisors,
      customers,
      totalTickets,
      ...(includeRecentTickets ? { recentTickets: tickets } : {}),
    },
  });
});

exports.endSupportAccess = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError("Invalid support session identifier", 400);
  }
  const endedAt = new Date();
  const session = await SupportAccess.findOneAndUpdate(
    { _id: req.params.id, actorId: req.userId, endedAt: null },
    { $set: { endedAt } },
    { new: true },
  );
  if (!session) throw new ApiError("Active support session not found", 404);
  res.status(200).json({ success: true, endedAt });
});

exports.listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const filter = {};
  if (req.query.role) {
    const roles = ["super_admin", "tenant_admin", "supervisor", "agent", "customer"];
    if (!roles.includes(req.query.role)) throw new ApiError("Invalid user role filter", 400);
    filter.role = req.query.role;
  }
  const [users, total] = await Promise.all([
    User.find(filter)
      .select("name email role tenantId status isActive createdAt")
      .populate({ path: "tenantId", select: "name slug" })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    users,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.getReports = asyncHandler(async (_req, res) => {
  const [companies, statusCounts] = await Promise.all([
    loadCompanies(),
    Ticket.aggregate([
      {
        $group: {
          _id: "$status",
          total: { $sum: 1 },
        },
      },
    ]),
  ]);
  const ticketCounts = Object.fromEntries(statusCounts.map(({ _id, total }) => [_id, total]));
  res.status(200).json({
    success: true,
    summary: {
      companies: companies.length,
      customers: companies.reduce((sum, company) => sum + company.customers, 0),
      agents: companies.reduce((sum, company) => sum + company.agents, 0),
      tickets: companies.reduce((sum, company) => sum + company.tickets, 0),
    },
    ticketCounts,
    companies,
  });
});

exports.getActivity = asyncHandler(async (_req, res) => {
  const [tickets, messages, auditLogs, supportSessions] = await Promise.all([
    Ticket.find()
      .populate({ path: "tenantId", select: "name slug" })
      .populate({ path: "customerId", select: "name email" })
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean(),
    Message.find({ isInternal: false, senderRole: { $in: ["customer", "agent", "supervisor"] } })
      .populate({ path: "tenantId", select: "name slug" })
      .populate({ path: "senderId", select: "name role" })
      .populate({
        path: "conversationId",
        select: "ticketId",
        populate: { path: "ticketId", select: "ticketNumber subject" },
      })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    PlatformAuditLog.find()
      .populate({ path: "tenantId", select: "name slug" })
      .populate({ path: "actorId", select: "name email" })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    SupportAccess.find()
      .populate({ path: "tenantId", select: "name slug" })
      .populate({ path: "actorId", select: "name email" })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);
  const activity = [
    ...tickets.map((ticket) => ({
      id: `ticket:${ticket._id}`,
      type: "ticket_updated",
      at: ticket.updatedAt,
      tenant: ticket.tenantId?.name || "Unknown company",
      detail: `${ticket.ticketNumber}: ${ticket.subject} (${ticket.status})`,
      actor: ticket.customerId?.name || "Customer",
    })),
    ...messages.map((message) => ({
      id: `message:${message._id}`,
      type: "conversation_message",
      at: message.createdAt,
      tenant: message.tenantId?.name || "Unknown company",
      detail: `Message on ${message.conversationId?.ticketId?.ticketNumber || "support ticket"}`,
      actor: message.senderId?.name || message.senderName || "System",
    })),
    ...auditLogs.map((entry) => ({
      id: `audit:${entry._id}`,
      type: entry.action,
      at: entry.createdAt,
      tenant: entry.tenantId?.name || "Platform",
      actor: entry.actorId?.name || "Platform administrator",
      detail: [
        entry.action.replace(/_/g, " "),
        entry.reason,
        entry.details?.slug ? `Identifier: ${entry.details.slug}` : "",
      ].filter(Boolean).join(" · "),
    })),
    ...supportSessions.flatMap((session) => {
      const start = {
        id: `support-access-start:${session._id}`,
        type: "support_access_started",
        at: session.createdAt,
        tenant: session.tenantId?.name || "Unknown company",
        actor: session.actorId?.name || "Platform administrator",
        detail: `Read-only support access started · ${session.reason}`,
      };
      if (!session.endedAt) return [start];
      return [
        start,
        {
          id: `support-access-end:${session._id}`,
          type: "support_access_ended",
          at: session.endedAt,
          tenant: session.tenantId?.name || "Unknown company",
          actor: session.actorId?.name || "Platform administrator",
          detail: "Read-only support access ended",
        },
      ];
    }),
  ].sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()).slice(0, 50);
  res.status(200).json({ success: true, activity });
});

exports.getSettings = asyncHandler(async (_req, res) => {
  const setting = mongoose.connection.readyState === 1
    ? await PlatformSetting.findOne({ key: "global" }).lean()
    : null;
  res.status(200).json({
    success: true,
    settings: {
      environment: env.nodeEnv,
      port: env.port,
      databaseConnected: mongoose.connection.readyState === 1,
      emailDeliveryConfigured: !getEmailConfigurationError(),
      uptimeSeconds: Math.floor(process.uptime()),
      supportAccessDurationMinutes: setting?.supportAccessDurationMinutes
        || DEFAULT_SUPPORT_ACCESS_DURATION_MINUTES,
    },
  });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  const previous = await PlatformSetting.findOne({ key: "global" }).lean();
  const auditEntry = await beginAuditLog({
    action: "platform_settings_change_requested",
    actorId: req.userId,
    details: {
      supportAccessDurationMinutes: {
        from: previous?.supportAccessDurationMinutes ?? DEFAULT_SUPPORT_ACCESS_DURATION_MINUTES,
        to: req.body.supportAccessDurationMinutes,
      },
    },
  });
  const settings = await PlatformSetting.findOneAndUpdate(
    { key: "global" },
    { $set: { supportAccessDurationMinutes: req.body.supportAccessDurationMinutes } },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
  ).lean();
  await completeAuditLog(auditEntry, {
    action: "platform_settings_updated",
    details: {
      supportAccessDurationMinutes: {
        from: previous?.supportAccessDurationMinutes ?? DEFAULT_SUPPORT_ACCESS_DURATION_MINUTES,
        to: settings.supportAccessDurationMinutes,
      },
    },
  });
  res.status(200).json({
    success: true,
    settings: { supportAccessDurationMinutes: settings.supportAccessDurationMinutes },
  });
});

