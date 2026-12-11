import { afterEach, describe, expect, it, vi } from "vitest";

const { Tenant } = require("../../src/modules/tenants/tenant.model.js");
const { User } = require("../../src/modules/users/user.model.js");
const { CustomerContact } = require("../../src/modules/customers/customer-contact.model.js");
const { registerCustomer } = require("../../src/modules/auth/auth.service.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customer registration tenant lookup", () => {
  it("assigns the customer to the active tenant configured for their email domain", async () => {
    const tenant = { _id: "tenant-1", isActive: true };
    const customer = {
      _id: "customer-1",
      name: "Jane Doe",
      email: "jane@acme.com",
      role: "customer",
      tenantId: tenant._id,
      isActive: true,
    };
    const findTenant = vi.spyOn(Tenant, "findOne").mockResolvedValue(tenant);
    vi.spyOn(User, "findOne").mockResolvedValue(null);
    const createUser = vi.spyOn(User, "create").mockResolvedValue(customer);
    vi.spyOn(CustomerContact, "findOneAndUpdate").mockResolvedValue({});

    await expect(registerCustomer({
      name: " Jane Doe ",
      email: "Jane@Acme.com",
      password: "secret123",
    })).resolves.toMatchObject({ tenantId: tenant._id, email: "jane@acme.com" });

    expect(findTenant).toHaveBeenCalledWith({ domain: "acme.com", isActive: true });
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ tenantId: tenant._id }));
  });

  it("rejects registration when no active tenant matches the email domain", async () => {
    vi.spyOn(Tenant, "findOne").mockResolvedValue(null);
    const createUser = vi.spyOn(User, "create");

    await expect(registerCustomer({
      name: "Jane Doe",
      email: "jane@unknown.com",
      password: "secret123",
    })).rejects.toThrow(/registration is unavailable/i);

    expect(createUser).not.toHaveBeenCalled();
  });

  it("uses the seeded default tenant when the email domain has no tenant mapping", async () => {
    const tenant = { _id: "tenant-1", isActive: true };
    const customer = {
      _id: "customer-1",
      name: "Jane Doe",
      email: "jane@gmail.com",
      role: "customer",
      tenantId: tenant._id,
      isActive: true,
    };
    const findTenant = vi.spyOn(Tenant, "findOne").mockImplementation((query) => (
      Promise.resolve(query.slug === "bitmax" ? tenant : null)
    ));
    vi.spyOn(User, "findOne").mockResolvedValue(null);
    vi.spyOn(User, "create").mockResolvedValue(customer);
    vi.spyOn(CustomerContact, "findOneAndUpdate").mockResolvedValue({});

    await expect(registerCustomer({
      name: "Jane Doe",
      email: "jane@gmail.com",
      password: "secret123",
    })).resolves.toMatchObject({ tenantId: tenant._id });

    expect(findTenant).toHaveBeenNthCalledWith(1, { domain: "gmail.com", isActive: true });
    expect(findTenant).toHaveBeenNthCalledWith(2, { slug: "bitmax", isActive: true });
  });
});
