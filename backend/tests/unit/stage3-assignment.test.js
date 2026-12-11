import { describe, expect, it, vi } from "vitest";

import {
  selectBestAgent,
  isEligibleAgent,
  isTicketAssignable,
  withLocalLock,
  withDistributedLock,
} from "../../src/modules/routing/assignment.service.js";

describe("Stage 3 automatic assignment", () => {
  it("chooses the agent with the lowest active workload", () => {
    const agents = [
      { _id: "agent-a" },
      { _id: "agent-b" },
      { _id: "agent-c" },
    ];
    const workloads = new Map([
      ["agent-a", 2],
      ["agent-b", 1],
      ["agent-c", 3],
    ]);

    expect(selectBestAgent(agents, workloads, "tenant-lowest")?._id).toBe("agent-b");
  });

  it("uses round-robin for tied workloads", () => {
    const agents = [
      { _id: "agent-a" },
      { _id: "agent-b" },
    ];
    const workloads = new Map([
      ["agent-a", 1],
      ["agent-b", 1],
    ]);

    const tenantId = "tenant-tie";
    const first = selectBestAgent(agents, workloads, tenantId)?._id;
    const second = selectBestAgent(agents, workloads, tenantId)?._id;

    expect([first, second]).toEqual(["agent-a", "agent-b"]);
  });

  it("returns no agent when the eligible agent list is empty", () => {
    expect(selectBestAgent([], new Map(), "tenant-empty")).toBeNull();
  });

  it("serializes repeated round-robin assignments for a tenant", () => {
    const agents = [{ _id: "agent-a" }, { _id: "agent-b" }];
    const workloads = new Map([["agent-a", 0], ["agent-b", 0]]);
    const tenantId = "tenant-repeat";
    const selections = Array.from(
      { length: 6 },
      () => selectBestAgent(agents, workloads, tenantId)?._id,
    );
    expect(selections).toEqual([
      "agent-a",
      "agent-b",
      "agent-a",
      "agent-b",
      "agent-a",
      "agent-b",
    ]);
  });

  it("accepts only active available tenant agents for manual assignment", () => {
    expect(isEligibleAgent({
      isActive: true,
      role: "agent",
      status: "available",
    })).toBe(true);
    expect(isEligibleAgent({
      isActive: true,
      role: "agent",
      status: "offline",
    })).toBe(false);
  });

  it("limits automatic assignment to active unassigned ticket statuses", () => {
    expect(isTicketAssignable({ status: "open", assignedAgentId: null })).toBe(true);
    expect(isTicketAssignable({ status: "resolved", assignedAgentId: null })).toBe(false);
    expect(isTicketAssignable({ status: "open", assignedAgentId: "agent-a" })).toBe(false);
  });

  it("serializes local fallback operations within one process", async () => {
    const events = [];
    await Promise.all([
      withLocalLock("local-test", async () => {
        events.push("first-start");
        await Promise.resolve();
        events.push("first-end");
      }),
      withLocalLock("local-test", async () => {
        events.push("second-start");
        await Promise.resolve();
        events.push("second-end");
      }),
    ]);
    expect(events).toEqual([
      "first-start",
      "first-end",
      "second-start",
      "second-end",
    ]);
  });

  it("acquires and releases the Redis distributed lock token", async () => {
    const calls = [];
    const redis = {
      status: "ready",
      set: vi.fn(async (_key, _token, _unit, _ttl, _mode) => {
        calls.push("set");
        return "OK";
      }),
      eval: vi.fn(async () => {
        calls.push("eval");
        return 1;
      }),
    };

    const result = await withDistributedLock(
      "tenant-redis",
      async () => "assigned",
      3000,
      redis,
    );

    expect(result).toBe("assigned");
    expect(calls).toEqual(["set", "eval"]);
  });

  it("uses the local fallback when Redis is unavailable", async () => {
    const redis = {
      status: "ready",
      set: vi.fn(async () => {
        throw new Error("Redis unavailable");
      }),
    };

    const result = await withDistributedLock(
      "tenant-no-redis",
      async () => "fallback",
      3000,
      redis,
    );
    expect(result).toBe("fallback");
  });

  it("does not bypass a lock held by another Redis owner", async () => {
    const redis = {
      status: "ready",
      set: vi.fn(async () => null),
    };

    await expect(
      withDistributedLock(
        "tenant-held",
        async () => "should-not-run",
        40,
        redis,
      ),
    ).rejects.toMatchObject({ statusCode: 503 });
  });
});
