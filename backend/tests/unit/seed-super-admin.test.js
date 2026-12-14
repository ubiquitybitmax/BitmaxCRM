import { afterEach, describe, expect, it, vi } from "vitest";

const {
  createOrUpdateSuperAdmin,
  getSeedCredentials,
} = require("../../src/scripts/seedSuperAdmin.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("super-admin seeding", () => {
  it("reports missing platform-admin environment variable names without exposing values", () => {
    expect(() => getSeedCredentials("PLATFORM_ADMIN", {})).toThrow(
      "PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL, and PLATFORM_ADMIN_PASSWORD must be set",
    );
  });

  it("normalizes platform-admin credentials from the configured environment prefix", () => {
    expect(getSeedCredentials("PLATFORM_ADMIN", {
      PLATFORM_ADMIN_NAME: "  Platform Admin 1 ",
      PLATFORM_ADMIN_EMAIL: " PlatformAdmin1@Example.com ",
      PLATFORM_ADMIN_PASSWORD: "safe-test-password",
    })).toEqual({
      name: "Platform Admin 1",
      email: "platformadmin1@example.com",
      password: "safe-test-password",
    });
  });

  it("creates a super-admin with a normalized email and hashed password", async () => {
    const User = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    };
    const hashPassword = vi.fn().mockResolvedValue("test-hash");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(createOrUpdateSuperAdmin({
      name: "  Bitmax Admin  ",
      email: "  Admin@Example.com ",
      password: "test-password",
      User,
      UserRole: { SUPER_ADMIN: "super_admin" },
      hashPassword,
    })).resolves.toBe("created");

    expect(User.findOne).toHaveBeenCalledWith({
      email: "admin@example.com",
      role: "super_admin",
      tenantId: null,
    });
    expect(hashPassword).toHaveBeenCalledWith("test-password");
    expect(User.create).toHaveBeenCalledWith({
      name: "Bitmax Admin",
      email: "admin@example.com",
      password: "test-hash",
      role: "super_admin",
      tenantId: null,
      isActive: true,
    });
    expect(log).toHaveBeenCalledWith(
      "Super Admin created successfully (admin@example.com).",
    );
    expect(log.mock.calls.flat().join(" ")).not.toContain("test-hash");
  });

  it("updates the existing super-admin without creating another account", async () => {
    const existing = {
      name: "Old Admin",
      password: "old-hash",
      save: vi.fn().mockResolvedValue(undefined),
    };
    const User = {
      findOne: vi.fn().mockResolvedValue(existing),
      create: vi.fn(),
    };
    const hashPassword = vi.fn().mockResolvedValue("new-test-hash");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(createOrUpdateSuperAdmin({
      name: "New Admin",
      email: "Admin@Example.com",
      password: "new-password",
      User,
      UserRole: { SUPER_ADMIN: "super_admin" },
      hashPassword,
    })).resolves.toBe("updated");

    expect(existing.name).toBe("New Admin");
    expect(existing.password).toBe("new-test-hash");
    expect(existing.save).toHaveBeenCalledOnce();
    expect(User.create).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      "Super Admin updated successfully (admin@example.com).",
    );
    expect(log.mock.calls.flat().join(" ")).not.toContain("new-test-hash");
  });

  it("updates the winner when a concurrent create hits the unique index", async () => {
    const existing = {
      name: "First Admin",
      password: "old-hash",
      save: vi.fn().mockResolvedValue(undefined),
    };
    const duplicateError = Object.assign(new Error("duplicate key"), { code: 11000 });
    const User = {
      findOne: vi.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existing),
      create: vi.fn().mockRejectedValue(duplicateError),
    };
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(createOrUpdateSuperAdmin({
      name: "Updated Admin",
      email: "admin@example.com",
      password: "test-password",
      User,
      UserRole: { SUPER_ADMIN: "super_admin" },
      hashPassword: vi.fn().mockResolvedValue("test-hash"),
    })).resolves.toBe("updated");

    expect(User.create).toHaveBeenCalledOnce();
    expect(User.findOne).toHaveBeenCalledTimes(2);
    expect(existing.name).toBe("Updated Admin");
    expect(existing.password).toBe("test-hash");
    expect(existing.save).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith(
      "Super Admin updated successfully (admin@example.com).",
    );
  });
});
