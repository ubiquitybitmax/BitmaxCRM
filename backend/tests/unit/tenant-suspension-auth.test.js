import { afterEach, describe, expect, it, vi } from "vitest";

const { User } = require("../../src/modules/users/user.model.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { signAccessToken } = require("../../src/utils/jwt.js");
const { authenticate } = require("../../src/middleware/auth.middleware.js");

const previousAccessSecret = process.env.JWT_ACCESS_SECRET;

afterEach(() => {
  vi.restoreAllMocks();
  if (previousAccessSecret === undefined) {
    delete process.env.JWT_ACCESS_SECRET;
  } else {
    process.env.JWT_ACCESS_SECRET = previousAccessSecret;
  }
});

function request() {
  process.env.JWT_ACCESS_SECRET = "test-access-secret-for-tenant-suspension";
  return {
    headers: { authorization: `Bearer ${signAccessToken({ userId: "user-1", role: "agent" })}` },
    cookies: {},
  };
}

describe("tenant status does not block seeded user authentication", () => {
  it("allows active users to authenticate when their tenant is inactive", async () => {
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => "user-1" },
        role: "agent",
        tenantId: "tenant-1",
        isActive: true,
      }),
    });
    const findTenant = vi.spyOn(Tenant, "findById");
    const req = request();
    const next = vi.fn();

    await authenticate(req, {}, next);

    expect(findTenant).not.toHaveBeenCalled();
    expect(req.tenantId).toBe("tenant-1");
    expect(next).toHaveBeenCalledWith();
  });

  it("keeps platform administrators independent from tenant status", async () => {
    const req = request();
    req.headers.authorization = `Bearer ${signAccessToken({ userId: "admin-1", role: "super_admin" })}`;
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => "admin-1" },
        role: "super_admin",
        tenantId: null,
        isActive: true,
      }),
    });
    const findTenant = vi.spyOn(Tenant, "findById");
    const next = vi.fn();

    await authenticate(req, {}, next);

    expect(findTenant).not.toHaveBeenCalled();
    expect(req.role).toBe("super_admin");
    expect(next).toHaveBeenCalledWith();
  });
});
