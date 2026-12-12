import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const { User, UserRole } = require("../../src/modules/users/user.model.js");
const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { RefreshToken } = require("../../src/modules/auth/refresh-token.model.js");
const jwt = require("../../src/utils/jwt.js");
const { hashPassword } = require("../../src/utils/password.js");
const { login } = require("../../src/modules/auth/auth.service.js");

const password = "Valid-test-password";
let passwordHash;

beforeAll(async () => {
  passwordHash = await hashPassword(password);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("common login flow for database roles", () => {
  it.each([
    [UserRole.SUPER_ADMIN, null],
    [UserRole.TENANT_ADMIN, "tenant-1"],
    [UserRole.SUPERVISOR, "tenant-1"],
    [UserRole.AGENT, "tenant-1"],
    [UserRole.CUSTOMER, "tenant-1"],
  ])("authenticates active %s accounts with their stored password hash", async (role, tenantId) => {
    const user = {
      _id: "user-1",
      name: "Test User",
      email: "user@example.test",
      password: passwordHash,
      role,
      tenantId,
      isActive: true,
    };
    const select = vi.fn().mockResolvedValue([user]);
    const findUsers = vi.spyOn(User, "find").mockReturnValue({ select });
    const findTenant = vi.spyOn(Tenant, "findById").mockResolvedValue({ isActive: true });
    vi.spyOn(RefreshToken, "create").mockResolvedValue({});
    vi.spyOn(jwt, "signAccessToken").mockReturnValue("access-token-test");
    vi.spyOn(jwt, "signRefreshToken").mockReturnValue("refresh-token-test");
    vi.spyOn(jwt, "hashToken").mockReturnValue("refresh-token-hash-test");

    const result = await login({
      email: " User@Example.Test ",
      password,
    });

    expect(findUsers).toHaveBeenCalledWith({ email: "user@example.test" });
    expect(select).toHaveBeenCalledWith("+password");
    expect(result.user).toMatchObject({
      id: "user-1",
      role,
      tenantId,
    });
    expect(result.accessToken).toBe("access-token-test");
    expect(result.refreshToken).toBe("refresh-token-test");
    expect(findTenant).toHaveBeenCalledTimes(role === UserRole.SUPER_ADMIN ? 0 : 1);
    expect(RefreshToken.create).toHaveBeenCalledWith(expect.objectContaining({
      userId: user._id,
      tenantId,
      tokenHash: "refresh-token-hash-test",
    }));
  });
});
