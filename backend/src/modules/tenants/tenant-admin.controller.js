"use strict";

const mongoose = require("mongoose");
const { asyncHandler } = require("../../utils/asyncHandler");
const { ApiError } = require("../../utils/ApiError");
const { hashPassword } = require("../../utils/password");
const { Ticket } = require("../tickets/ticket.model");
const { User, UserRole } = require("../users/user.model");
const { Tenant } = require("./tenant.model");
const { emitWorkspaceEvent } = require("../../config/socket");

const TICKET_STATUSES = new Set(["new", "open", "pending", "resolved", "closed"]);
const STAFF_ROLES = {
  agents: UserRole.AGENT,
  supervisors: UserRole.SUPERVISOR,
};

function paginationFromQuery(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1) {
    throw new ApiError("Invalid pagination values", 400);
  }
  return { page, limit: Math.min(limit, 100) };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildTenantTicketFilter(query, tenantId, customerIds = []) {
  const filter = { tenantId };
  if (query.status && query.status !== "all") {
    if (typeof query.status !== "string" || !TICKET_STATUSES.has(query.status)) {
      throw new ApiError("Invalid ticket status filter", 400);
    }
    filter.status = query.status;
  }

  const hasStartDate = query.startDate !== undefined && query.startDate !== "";
  const hasEndDate = query.endDate !== undefined && query.endDate !== "";
  if (hasStartDate || hasEndDate) {
    if (
      typeof query.startDate !== "string" ||
      typeof query.endDate !== "string" ||
      !hasStartDate ||
      !hasEndDate
    ) {
      throw new ApiError("Both startDate and endDate are required", 400);
    }
    const startDate = new Date(query.startDate);
    const endDate = new Date(query.endDate);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate >= endDate
    ) {
      throw new ApiError("Invalid ticket date range", 400);
    }
    filter.createdAt = { $gte: startDate, $lt: endDate };
  }

  if (query.search !== undefined && query.search !== "") {
    if (typeof query.search !== "string" || query.search.trim().length > 100) {
      throw new ApiError("Invalid ticket search", 400);
    }
    const expression = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { ticketNumber: expression },
      { subject: expression },
      { customerId: { $in: customerIds } },
    ];
  }

  return filter;
}

exports.getDashboardStats = asyncHandler(async (req, res) => {
  const tenantId = req.tenantId;
  const [
    totalCustomers,
    totalAgents,
    totalSupervisors,
    openTickets,
    pendingTickets,
    resolvedTickets,
  ] = await Promise.all([
    User.countDocuments({ tenantId, role: UserRole.CUSTOMER }),
    User.countDocuments({ tenantId, role: UserRole.AGENT }),
    User.countDocuments({ tenantId, role: UserRole.SUPERVISOR }),
    Ticket.countDocuments({ tenantId, status: "open" }),
    Ticket.countDocuments({ tenantId, status: "pending" }),
    Ticket.countDocuments({ tenantId, status: { $in: ["resolved", "closed"] } }),
  ]);
  res.status(200).json({
    success: true,
    stats: { totalCustomers, totalAgents, totalSupervisors, openTickets, pendingTickets, resolvedTickets },
  });
});

exports.listTickets = asyncHandler(async (req, res) => {
  const { page, limit } = paginationFromQuery(req.query);
  let customerIds = [];
  if (typeof req.query.search === "string" && req.query.search.trim()) {
    if (req.query.search.trim().length > 100) {
      throw new ApiError("Invalid ticket search", 400);
    }
    const expression = new RegExp(escapeRegex(req.query.search.trim()), "i");
    const customers = await User.find({
      tenantId: req.tenantId,
      role: UserRole.CUSTOMER,
      $or: [{ name: expression }, { email: expression }],
    }).select("_id");
    customerIds = customers.map((customer) => customer._id);
  }
  const filter = buildTenantTicketFilter(req.query, req.tenantId, customerIds);
  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .populate({ path: "customerId", select: "name email" })
      .populate({ path: "assignedAgentId", select: "name email" })
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Ticket.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    tickets,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.listCustomers = asyncHandler(async (req, res) => {
  const tenantObjectId = new mongoose.Types.ObjectId(req.tenantId);
  const [customers, ticketCounts] = await Promise.all([
    User.find({ tenantId: req.tenantId, role: UserRole.CUSTOMER })
      .select("name email isActive createdAt")
      .sort({ createdAt: -1 }),
    Ticket.aggregate([
      { $match: { tenantId: tenantObjectId } },
      { $group: { _id: "$customerId", totalTickets: { $sum: 1 } } },
    ]),
  ]);
  const countsByCustomer = new Map(
    ticketCounts.map((entry) => [String(entry._id), entry.totalTickets]),
  );
  res.status(200).json({
    success: true,
    customers: customers.map((customer) => ({
      ...customer.toJSON(),
      status: customer.isActive ? "active" : "inactive",
      totalTickets: countsByCustomer.get(String(customer._id)) || 0,
    })),
  });
});

exports.listStaff = asyncHandler(async (req, res) => {
  const role = STAFF_ROLES[req.params.role];
  const staff = await User.find({ tenantId: req.tenantId, role })
    .select("name email role isActive status createdAt")
    .sort({ createdAt: -1 });
  const activeTicketCounts = role === UserRole.AGENT
    ? await Ticket.aggregate([
        {
          $match: {
            tenantId: new mongoose.Types.ObjectId(req.tenantId),
            assignedAgentId: { $in: staff.map((user) => user._id) },
            status: { $in: ["new", "open", "pending"] },
          },
        },
        { $group: { _id: "$assignedAgentId", count: { $sum: 1 } } },
      ])
    : [];
  const countByAgent = new Map(activeTicketCounts.map((entry) => [String(entry._id), entry.count]));
  res.status(200).json({
    success: true,
    staff: staff.map((user) => ({
      ...user.toJSON(),
      activeTickets: countByAgent.get(String(user._id)) || 0,
    })),
  });
});

exports.createStaff = asyncHandler(async (req, res) => {
  const role = STAFF_ROLES[req.params.role];
  const email = req.body.email.toLowerCase();
  const existing = await User.findOne({ tenantId: req.tenantId, email });
  if (existing) {
    throw new ApiError("An account with this email already exists in the tenant", 409);
  }
  let user;
  try {
    user = await User.create({
      name: req.body.name,
      email,
      password: await hashPassword(req.body.password),
      role,
      tenantId: req.tenantId,
      isActive: true,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError("An account with this email already exists in the tenant", 409);
    }
    throw error;
  }
  emitWorkspaceEvent(req.tenantId, "tenant:data-updated", {
    kind: "staff_created",
    userId: String(user._id),
    role,
  });
  res.status(201).json({
    success: true,
    message: `${req.params.role === "agents" ? "Agent" : "Supervisor"} created successfully`,
    staff: user,
  });
});

exports.updateStaffStatus = asyncHandler(async (req, res) => {
  const role = STAFF_ROLES[req.params.role];
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.tenantId, role },
    { $set: { isActive: req.body.isActive } },
    { new: true, runValidators: true },
  ).select("name email role isActive status");
  if (!user) {
    throw new ApiError("Staff member not found in this tenant", 404);
  }
  emitWorkspaceEvent(req.tenantId, "tenant:data-updated", {
    kind: "staff_status_changed",
    userId: String(user._id),
    role,
  });
  res.status(200).json({ success: true, staff: user });
});

exports.getProfile = asyncHandler(async (req, res) => {
  const tenant = await Tenant.findById(req.tenantId)
    .select("name slug domain isActive settings features");
  if (!tenant) throw new ApiError("Tenant not found", 404);
  res.status(200).json({ success: true, tenant });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const set = {};
  const unset = {};
  if (req.body.name !== undefined) set.name = req.body.name;
  if (req.body.domain !== undefined) {
    if (req.body.domain) set.domain = req.body.domain;
    else unset.domain = 1;
  }
  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(unset).length) update.$unset = unset;

  let tenant;
  try {
    tenant = await Tenant.findOneAndUpdate(
      { _id: req.tenantId },
      update,
      { new: true, runValidators: true },
    ).select("name slug domain isActive settings");
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.domain) {
      throw new ApiError("That domain is already associated with another tenant", 409);
    }
    throw error;
  }
  if (!tenant) throw new ApiError("Tenant not found", 404);
  emitWorkspaceEvent(req.tenantId, "tenant:data-updated", {
    kind: "tenant_profile_updated",
  });
  res.status(200).json({ success: true, tenant });
});

exports.paginationFromQuery = paginationFromQuery;
exports.buildTenantTicketFilter = buildTenantTicketFilter;
