import { afterEach, describe, expect, it, vi } from "vitest";

const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const controller = require("../../src/modules/users/agent.controller.js");
const { buildAssignedTicketFilter } = controller;

afterEach(() => {
  vi.restoreAllMocks();
});

function queryResult(value) {
  return {
    populate: vi.fn().mockReturnThis(),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

describe("agent REST conversation authorization", () => {
  const req = {
    params: { id: "ticket-2" },
    tenantId: "tenant-1",
    userId: "agent-1",
    query: {},
  };

  it("builds status and date filters without weakening tenant or agent scope", () => {
    const filter = buildAssignedTicketFilter(
      {
        status: "open",
        startDate: "2026-12-09T00:00:00.000Z",
        endDate: "2026-12-10T00:00:00.000Z",
      },
      "tenant-1",
      "agent-1",
    );

    expect(filter).toEqual({
      tenantId: "tenant-1",
      assignedAgentId: "agent-1",
      status: "open",
      createdAt: {
        $gte: new Date("2026-12-09T00:00:00.000Z"),
        $lt: new Date("2026-12-10T00:00:00.000Z"),
      },
    });
  });

  it("rejects invalid statuses and incomplete or reversed date ranges", () => {
    expect(() => buildAssignedTicketFilter(
      { status: "any" },
      "tenant-1",
      "agent-1",
    )).toThrow(/Invalid ticket status filter/);
    expect(() => buildAssignedTicketFilter(
      { startDate: "2026-12-09T00:00:00.000Z" },
      "tenant-1",
      "agent-1",
    )).toThrow(/Both startDate and endDate are required/);
    expect(() => buildAssignedTicketFilter(
      {
        startDate: "2026-12-10T00:00:00.000Z",
        endDate: "2026-12-09T00:00:00.000Z",
      },
      "tenant-1",
      "agent-1",
    )).toThrow(/Invalid ticket date range/);
  });

  it("does not return another agent's ticket or message history", async () => {
    vi.spyOn(Ticket, "findOne").mockReturnValue(queryResult(null));
    const next = vi.fn();

    await new Promise((resolve) => {
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      controller.getTicketMessages(req, res, (error) => {
        next(error);
        resolve();
      });
    });

    expect(Ticket.findOne).toHaveBeenCalledWith({
      _id: "ticket-2",
      tenantId: "tenant-1",
      assignedAgentId: "agent-1",
    });
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
  });

  it("returns ticket details for the agent to whom it is assigned", async () => {
    const ticket = {
      _id: "ticket-2",
      tenantId: "tenant-1",
      assignedAgentId: "agent-1",
      conversationId: null,
    };
    vi.spyOn(Ticket, "findOne").mockReturnValue(queryResult(ticket));

    const response = await new Promise((resolve, reject) => {
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(resolve),
      };
      controller.getAssignedTicket(req, res, reject);
    });

    expect(response.ticket).toBe(ticket);
    expect(Ticket.findOne).toHaveBeenCalledWith({
      _id: "ticket-2",
      tenantId: "tenant-1",
      assignedAgentId: "agent-1",
    });
  });
});
