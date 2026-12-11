import { afterEach, describe, expect, it, vi } from "vitest";

const { CustomerContact } = require("../../src/modules/customers/customer-contact.model.js");
const { syncCustomerContact } = require("../../src/modules/customers/customer-contact.service.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customer contact synchronization", () => {
  it("upserts by tenant and normalized email to reuse existing contacts", async () => {
    const contact = { _id: "contact-1" };
    const findOneAndUpdate = vi.spyOn(CustomerContact, "findOneAndUpdate")
      .mockResolvedValue(contact);

    await expect(syncCustomerContact({
      _id: "customer-1",
      tenantId: "tenant-1",
      name: "Jane Doe",
      email: "Jane@Acme.com",
    })).resolves.toBe(contact);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { tenantId: "tenant-1", email: "jane@acme.com" },
      {
        $set: {
          tenantId: "tenant-1",
          userId: "customer-1",
          name: "Jane Doe",
          email: "jane@acme.com",
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  });
});
