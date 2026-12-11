import { describe, expect, it, vi } from "vitest";

const validation = require("../../src/modules/super-admin/super-admin.validation.js");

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

describe("super admin validation", () => {
  it("normalizes tenant identifiers and optional domains", () => {
    const result = validate(validation.validateCreateCompany, {
      name: "  Example Support  ",
      slug: " EXAMPLE-SUPPORT ",
      domain: "",
    });

    expect(result.req.body).toEqual({
      name: "Example Support",
      slug: "example-support",
      status: "active",
    });
    expect(result.next).toHaveBeenCalledOnce();
    expect(result.res.status).not.toHaveBeenCalled();
  });

  it("allows a generated company identifier and validates initial status", () => {
    const valid = validate(validation.validateCreateCompany, {
      name: "Example Company",
      status: "suspended",
    });
    const invalidAdmin = validate(validation.validateCreateCompanyAdmin, {
      name: "Tenant Admin",
      email: "admin@example.com",
      password: "short",
    });
    const invalidFeatures = validate(validation.validateUpdateCompanyFeatures, {
      unsupported: true,
    });
    const validFeatures = validate(validation.validateUpdateCompanyFeatures, {
      agentAssignment: false,
      supervisorCreation: true,
    });
    const clearDomain = validate(validation.validateUpdateCompany, { domain: "" });

    expect(valid.req.body).toEqual({ name: "Example Company", status: "suspended" });
    expect(valid.next).toHaveBeenCalledOnce();
    expect(invalidAdmin.res.status).toHaveBeenCalledWith(400);
    expect(invalidFeatures.res.status).toHaveBeenCalledWith(400);
    expect(validFeatures.req.body).toEqual({ agentAssignment: false, supervisorCreation: true });
    expect(validFeatures.next).toHaveBeenCalledOnce();
    expect(clearDomain.req.body).toEqual({ domain: "" });
  });

  it("requires a reason for tenant status and support access actions", () => {
    const invalidStatus = validate(validation.validateCompanyStatus, {
      isActive: false,
      reason: "short",
    });
    const invalidSupport = validate(validation.validateSupportAccess, { reason: " " });

    expect(invalidStatus.res.status).toHaveBeenCalledWith(400);
    expect(invalidStatus.next).not.toHaveBeenCalled();
    expect(invalidSupport.res.status).toHaveBeenCalledWith(400);
    expect(invalidSupport.next).not.toHaveBeenCalled();
  });

  it("restricts the support-session duration to the safe 5–60 minute range", () => {
    const valid = validate(validation.validatePlatformSettings, {
      supportAccessDurationMinutes: 45,
    });
    const invalid = validate(validation.validatePlatformSettings, {
      supportAccessDurationMinutes: 120,
    });

    expect(valid.next).toHaveBeenCalledOnce();
    expect(invalid.res.status).toHaveBeenCalledWith(400);
    expect(invalid.next).not.toHaveBeenCalled();
  });
});
