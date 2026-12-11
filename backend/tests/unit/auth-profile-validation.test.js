import { describe, expect, it, vi } from "vitest";

const validation = require("../../src/modules/auth/auth.validation.js");

function validate(middleware, body) {
  const req = { body };
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };
  const next = vi.fn();
  middleware(req, res, next);
  return { req, res, next };
}

describe("customer profile validation", () => {
  it("trims and accepts a valid profile name", () => {
    const result = validate(validation.validateCustomerProfile, { name: "  Taylor Customer  " });

    expect(result.req.body).toEqual({ name: "Taylor Customer" });
    expect(result.next).toHaveBeenCalledOnce();
    expect(result.res.status).not.toHaveBeenCalled();
  });

  it("rejects empty names, unexpected fields, and invalid password changes", () => {
    const emptyName = validate(validation.validateCustomerProfile, { name: "   " });
    expect(emptyName.res.status).toHaveBeenCalledWith(400);

    const unexpectedField = validate(validation.validateCustomerProfile, {
      name: "Taylor",
      role: "super_admin",
    });
    expect(unexpectedField.res.status).toHaveBeenCalledWith(400);

    const samePassword = validate(validation.validateCustomerPassword, {
      currentPassword: "samepass",
      newPassword: "samepass",
    });
    expect(samePassword.res.status).toHaveBeenCalledWith(400);
    expect(samePassword.next).not.toHaveBeenCalled();
  });
});
