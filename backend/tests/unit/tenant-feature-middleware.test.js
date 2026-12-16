import { afterEach, describe, expect, it, vi } from "vitest";

const {
  DEFAULT_TENANT_FEATURES,
  Tenant,
} = require("../../src/modules/tenants/tenant.model.js");
const { requireTenantFeature } = require("../../src/middleware/tenant-feature.middleware.js");

afterEach(() => vi.restoreAllMocks());

function tenantQuery(tenant) {
  return {
    select: vi.fn().mockResolvedValue(tenant),
  };
}

describe("tenant feature enforcement", () => {
  it("defaults legacy tenant documents to all features enabled", () => {
    const tenant = Tenant.hydrate({
      _id: "507f1f77bcf86cd799439011",
      name: "Existing Bitmax",
      slug: "bitmax",
      isActive: true,
    });

    expect(tenant.features.toObject()).toEqual(DEFAULT_TENANT_FEATURES);
  });

  it("returns a 403 for disabled features", async () => {
    vi.spyOn(Tenant, "findById").mockReturnValue(
      tenantQuery({ isActive: true, features: { screenSharing: false } }),
    );
    const next = vi.fn();

    await requireTenantFeature("screenSharing")(
      { tenantId: "tenant-a", role: "agent" },
      {},
      next,
    );

    expect(next.mock.calls[0][0]).toMatchObject({
      statusCode: 403,
      message: "This feature is disabled for this company",
    });
  });

  it("uses default features when a seeded user has no tenant settings document", async () => {
    vi.spyOn(Tenant, "findById").mockReturnValue(tenantQuery(null));
    const next = vi.fn();

    await requireTenantFeature("ticketManagement")(
      { tenantId: "seeded-tenant", role: "agent" },
      {},
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it.each(["agentAssignment", "supervisorCreation"])(
    "blocks requests when the %s tenant feature is disabled",
    async (feature) => {
      vi.spyOn(Tenant, "findById").mockReturnValue(
        tenantQuery({ isActive: true, features: { [feature]: false } }),
      );
      const next = vi.fn();

      await requireTenantFeature(feature)(
        { tenantId: "tenant-a", role: "tenant_admin" },
        {},
        next,
      );

      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 403,
        message: "This feature is disabled for this company",
      });
    },
  );

  it("preserves enabled behavior for active and inactive tenants", async () => {
    const findTenant = vi.spyOn(Tenant, "findById")
      .mockReturnValueOnce(tenantQuery({ isActive: true, features: {} }))
      .mockReturnValueOnce(tenantQuery({ isActive: false, features: {} }));
    const next = vi.fn();

    await requireTenantFeature("ticketManagement")(
      { tenantId: "legacy-tenant", role: "customer" },
      {},
      next,
    );
    await requireTenantFeature("ticketManagement")(
      { tenantId: "suspended-tenant", role: "customer" },
      {},
      next,
    );

    expect(findTenant).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
  });
});
