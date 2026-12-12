import { afterEach, describe, expect, it, vi } from "vitest";

const dns = require("node:dns");
const mongoose = require("mongoose");
const { env } = require("../../src/config/env.js");
const { connectDB } = require("../../src/config/db.js");

const originalDnsServers = env.dnsServers;

afterEach(() => {
  env.dnsServers = originalDnsServers;
  vi.restoreAllMocks();
});

describe("MongoDB DNS configuration", () => {
  it("uses configured DNS servers before connecting", async () => {
    env.dnsServers = ["8.8.8.8", "8.8.4.4"];
    const setServers = vi.spyOn(dns, "setServers").mockImplementation(() => {});
    const connect = vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(console, "log").mockImplementation(() => {});

    await connectDB();

    expect(setServers).toHaveBeenCalledWith(["8.8.8.8", "8.8.4.4"]);
    expect(setServers.mock.invocationCallOrder[0]).toBeLessThan(
      connect.mock.invocationCallOrder[0],
    );
  });

  it("keeps the system DNS defaults when no override is configured", async () => {
    env.dnsServers = [];
    const setServers = vi.spyOn(dns, "setServers").mockImplementation(() => {});
    vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(console, "log").mockImplementation(() => {});

    await connectDB();

    expect(setServers).not.toHaveBeenCalled();
  });
});
