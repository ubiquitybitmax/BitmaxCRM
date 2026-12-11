import { afterEach, describe, expect, it, vi } from "vitest";

const { TicketNumberCounter } = require("../../src/modules/tickets/ticket-number-counter.model.js");
const {
  createTicketNumber,
  formatTicketNumber,
} = require("../../src/modules/tickets/ticket-number.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customer-facing ticket numbers", () => {
  it("formats sequential ticket numbers", () => {
    expect(formatTicketNumber(101)).toBe("TKT-101");
    expect(formatTicketNumber(102)).toBe("TKT-102");
  });

  it("allocates consecutive numbers atomically per tenant", async () => {
    const tenantId = "507f1f77bcf86cd799439011";
    let sequence = 0;
    const findOneAndUpdate = vi
      .spyOn(TicketNumberCounter, "findOneAndUpdate")
      .mockImplementation((filter) => ({
        lean: async () => ({ _id: filter._id, sequence: ++sequence }),
      }));

    const numbers = await Promise.all(
      Array.from({ length: 5 }, () => createTicketNumber(tenantId)),
    );

    expect(numbers.sort()).toEqual([
      "TKT-101",
      "TKT-102",
      "TKT-103",
      "TKT-104",
      "TKT-105",
    ]);
    expect(findOneAndUpdate).toHaveBeenCalledTimes(5);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: tenantId },
      { $inc: { sequence: 1 } },
      { new: true, upsert: true },
    );
  });

  it("retries an initial counter upsert after a concurrent insert wins", async () => {
    const tenantId = "507f1f77bcf86cd799439011";
    const duplicateKeyError = Object.assign(new Error("Duplicate counter"), { code: 11000 });
    const findOneAndUpdate = vi
      .spyOn(TicketNumberCounter, "findOneAndUpdate")
      .mockImplementationOnce(() => ({
        lean: async () => { throw duplicateKeyError; },
      }))
      .mockImplementationOnce((filter) => ({
        lean: async () => ({ _id: filter._id, sequence: 1 }),
      }));

    await expect(createTicketNumber(tenantId)).resolves.toBe("TKT-101");
    expect(findOneAndUpdate).toHaveBeenNthCalledWith(
      2,
      { _id: tenantId },
      { $inc: { sequence: 1 } },
      { new: true },
    );
  });
});
