import { describe, expect, it } from "vitest";

const controller = require("../../src/modules/tenants/tenant-admin.controller.js");

describe("tenant admin ticket filters", () => {
  it("keeps all filters scoped to the authenticated tenant", () => {
    const filter = controller.buildTenantTicketFilter({
      status: "open",
      startDate: "2026-12-01T00:00:00.000Z",
      endDate: "2026-12-02T00:00:00.000Z",
      search: "TKT.101",
    }, "tenant-1", ["customer-1"]);

    expect(filter.tenantId).toBe("tenant-1");
    expect(filter.status).toBe("open");
    expect(filter.createdAt).toEqual({
      $gte: new Date("2026-12-01T00:00:00.000Z"),
      $lt: new Date("2026-12-02T00:00:00.000Z"),
    });
    expect(filter.$or[0].ticketNumber.test("TKT.101")).toBe(true);
    expect(filter.$or[0].ticketNumber.test("TKT-101")).toBe(false);
    expect(filter.$or[2]).toEqual({ customerId: { $in: ["customer-1"] } });
  });

  it("rejects invalid statuses, partial date ranges, and invalid pagination", () => {
    expect(() => controller.buildTenantTicketFilter({ status: "unknown" }, "tenant-1"))
      .toThrow("Invalid ticket status filter");
    expect(() => controller.buildTenantTicketFilter({ startDate: "2026-12-01T00:00:00.000Z" }, "tenant-1"))
      .toThrow("Both startDate and endDate are required");
    expect(() => controller.buildTenantTicketFilter({
      startDate: "2026-12-02T00:00:00.000Z",
      endDate: "2026-12-01T00:00:00.000Z",
    }, "tenant-1")).toThrow("Invalid ticket date range");
    expect(() => controller.paginationFromQuery({ page: "0", limit: "20" }))
      .toThrow("Invalid pagination values");
  });
});
