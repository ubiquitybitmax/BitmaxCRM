import { afterEach, describe, expect, it, vi } from "vitest";

const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { SupportAccess } = require("../../src/modules/super-admin/support-access.model.js");
const { User } = require("../../src/modules/users/user.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const controller = require("../../src/modules/super-admin/super-admin.controller.js");

afterEach(() => {
  vi.restoreAllMocks();
});

function queryResult(value) {
  return {
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnThis(),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

describe("super admin read-only support access", () => {
  it("requires a live support session owned by the administrator and tenant", async () => {
    const tenantId = "507f1f77bcf86cd799439011";
    const supportAccessId = "507f1f77bcf86cd799439012";
    vi.spyOn(SupportAccess, "findOne").mockReturnValue(queryResult(null));
    const findTenant = vi.spyOn(Tenant, "findById");
    const errorPromise = new Promise((resolve) => {
      controller.getCompany({
        params: { id: tenantId },
        query: { supportAccessId },
        userId: "admin-1",
      }, { status: vi.fn(), json: vi.fn() }, resolve);
    });

    const error = await errorPromise;

    expect(SupportAccess.findOne).toHaveBeenCalledWith({
      _id: supportAccessId,
      actorId: "admin-1",
      tenantId,
      endedAt: null,
      expiresAt: { $gt: expect.any(Date) },
    });
    expect(error.statusCode).toBe(403);
    expect(findTenant).not.toHaveBeenCalled();
  });

  it("returns company management data without exposing ticket details outside support access", async () => {
    const companyId = "507f1f77bcf86cd799439011";
    const findAccess = vi.spyOn(SupportAccess, "findOne");
    vi.spyOn(Tenant, "findById").mockReturnValue(queryResult({
      _id: companyId,
      name: "Example Company",
      slug: "example",
      isActive: true,
    }));
    vi.spyOn(User, "countDocuments").mockResolvedValue(0);
    vi.spyOn(Ticket, "countDocuments").mockResolvedValue(0);
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const completion = new Promise((resolve) => {
      response.json.mockImplementation(resolve);
    });
    controller.getCompany({
        params: { id: companyId },
        query: {},
        userId: "admin-1",
      }, response, vi.fn());

    const result = await completion;

    expect(findAccess).not.toHaveBeenCalled();
    expect(result.company.tenantId).toBe(companyId);
    expect(result.company.features.ticketManagement).toBe(true);
    expect(result.company).not.toHaveProperty("recentTickets");
  });

  it("does not include recent ticket data when no audited session exists", async () => {
    const companyId = "507f1f77bcf86cd799439011";
    const findAccess = vi.spyOn(SupportAccess, "findOne");
    const findTenant = vi.spyOn(Tenant, "findById");
    const errorPromise = new Promise((resolve) => {
      controller.getCompany({
        params: { id: companyId },
        query: { supportAccessId: "invalid" },
        userId: "admin-1",
      }, { status: vi.fn(), json: vi.fn() }, resolve);
    });

    const error = await errorPromise;

    expect(error.statusCode).toBe(403);
    expect(findAccess).not.toHaveBeenCalled();
    expect(findTenant).not.toHaveBeenCalled();
  });
});
