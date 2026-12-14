import { afterEach, describe, expect, it, vi } from "vitest";

const mongoose = require("mongoose");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { User } = require("../../src/modules/users/user.model.js");
const { PlatformAuditLog } = require("../../src/modules/super-admin/platform-audit.model.js");
const { comparePassword } = require("../../src/utils/password.js");
const controller = require("../../src/modules/super-admin/super-admin.controller.js");

afterEach(() => vi.restoreAllMocks());

function invoke(handler, request) {
  return new Promise((resolve, reject) => {
    let statusCode = 200;
    const response = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode, body });
      },
    };
    handler(request, response, reject);
  });
}

function auditEntry() {
  return { save: vi.fn().mockResolvedValue(undefined) };
}

describe("super-admin company management", () => {
  it("returns platform health settings without an SMTP helper lookup error", async () => {
    const result = await invoke(controller.getSettings, {});

    expect(result.statusCode).toBe(200);
    expect(result.body.settings).toEqual(expect.objectContaining({
      databaseConnected: false,
      emailDeliveryConfigured: expect.any(Boolean),
      supportAccessDurationMinutes: 30,
    }));
  });

  it("creates independent companies with unique generated slugs and requested status", async () => {
    const existingSlugs = new Set();
    vi.spyOn(Tenant, "exists").mockImplementation(async ({ slug }) => (
      existingSlugs.has(slug) ? { _id: new mongoose.Types.ObjectId() } : null
    ));
    vi.spyOn(Tenant, "create").mockImplementation(async (data) => {
      existingSlugs.add(data.slug);
      const tenant = { ...data, _id: new mongoose.Types.ObjectId() };
      return { ...tenant, toObject: () => tenant };
    });
    vi.spyOn(PlatformAuditLog, "create").mockResolvedValue(auditEntry());

    const first = await invoke(controller.createCompany, {
      userId: "platform-admin",
      body: { name: "Example Company", status: "active" },
    });
    const second = await invoke(controller.createCompany, {
      userId: "platform-admin",
      body: { name: "Example Company", status: "suspended" },
    });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(first.body.company.id).not.toBe(second.body.company.id);
    expect(first.body.company.slug).toBe("example-company");
    expect(second.body.company.slug).toBe("example-company-2");
    expect(first.body.company.isActive).toBe(true);
    expect(second.body.company.isActive).toBe(false);
    expect(second.body.company.features.ticketManagement).toBe(true);
  });

  it("creates the first admin with the selected tenant and a bcrypt-hashed password", async () => {
    const tenantId = new mongoose.Types.ObjectId();
    const tenant = { _id: tenantId };
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(tenant),
    });
    vi.spyOn(PlatformAuditLog, "create").mockResolvedValue(auditEntry());
    const createUser = vi.spyOn(User, "create").mockImplementation(async (data) => ({
      ...data,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
    }));

    const result = await invoke(controller.createCompanyAdmin, {
      userId: "platform-admin",
      params: { id: String(tenantId) },
      body: {
        name: "Company Admin",
        email: "admin@example.com",
        password: "temporary-passphrase",
      },
    });

    const persistedUser = createUser.mock.calls[0][0];
    expect(result.statusCode).toBe(201);
    expect(persistedUser.role).toBe("tenant_admin");
    expect(String(persistedUser.tenantId)).toBe(String(tenantId));
    expect(persistedUser.email).toBe("admin@example.com");
    expect(await comparePassword("temporary-passphrase", persistedUser.password)).toBe(true);
    expect(result.body.admin).not.toHaveProperty("password");
  });

  it("prevents deactivating the last active company admin", async () => {
    const tenantId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    vi.spyOn(User, "findOne").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: userId,
        name: "Only Admin",
        role: "tenant_admin",
        isActive: true,
      }),
    });
    vi.spyOn(User, "countDocuments").mockResolvedValue(1);
    const updateUser = vi.spyOn(User, "findOneAndUpdate");

    await expect(invoke(controller.updateCompanyUserStatus, {
      userId: "platform-admin",
      params: { id: String(tenantId), userId: String(userId) },
      body: { isActive: false, reason: "Admin requested deactivation" },
    })).rejects.toMatchObject({
      statusCode: 409,
      message: "A company must retain at least one active tenant admin",
    });

    expect(updateUser).not.toHaveBeenCalled();
  });

  it("preserves disabled flags when reading and partially updating feature settings", async () => {
    const tenantId = new mongoose.Types.ObjectId();
    const existing = new Tenant({
      _id: tenantId,
      name: "Feature Company",
      slug: "feature-company",
      features: { screenSharing: false },
    });
    const updated = new Tenant({
      _id: tenantId,
      name: "Feature Company",
      slug: "feature-company",
      features: { screenSharing: false, reportsAnalytics: false },
    });
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(existing),
    });
    const featuresResponse = await invoke(controller.getCompanyFeatures, {
      params: { id: String(tenantId) },
    });

    vi.spyOn(Tenant, "findByIdAndUpdate").mockReturnValue({
      select: vi.fn().mockResolvedValue(updated),
    });
    vi.spyOn(PlatformAuditLog, "create").mockResolvedValue(auditEntry());
    const updateResponse = await invoke(controller.updateCompanyFeatures, {
      userId: "platform-admin",
      params: { id: String(tenantId) },
      body: { reportsAnalytics: false },
    });

    expect(featuresResponse.body.features.screenSharing).toBe(false);
    expect(featuresResponse.body.features.ticketManagement).toBe(true);
    expect(updateResponse.body.features.screenSharing).toBe(false);
    expect(updateResponse.body.features.reportsAnalytics).toBe(false);
    expect(updateResponse.body.features.ticketManagement).toBe(true);
  });
});
