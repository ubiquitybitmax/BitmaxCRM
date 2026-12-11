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

describe("tenant suspension access enforcement", () => {
  it("rejects existing access tokens when the tenant is suspended", async () => {
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => "user-1" },
        role: "agent",
        tenantId: "tenant-1",
        isActive: true,
      }),
    });
    vi.spyOn(Tenant, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ isActive: false }),
    });
    const next = vi.fn();

    await authenticate(request(), {}, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      message: "Your organization account is inactive",
      statusCode: 403,
    }));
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
