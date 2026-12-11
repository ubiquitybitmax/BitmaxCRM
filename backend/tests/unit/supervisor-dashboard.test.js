import { afterEach, describe, expect, it, vi } from "vitest";

const { Team } = require("../../src/modules/teams/team.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const { User } = require("../../src/modules/users/user.model.js");
const controller = require("../../src/modules/users/supervisor.controller.js");
const assignmentService = require("../../src/modules/routing/assignment.service.js");

afterEach(() => {
  vi.restoreAllMocks();
});

function queryResult(value) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

function makeResponse() {
  let resolveResponse;
  const responsePromise = new Promise((resolve) => {
    resolveResponse = resolve;
  });
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(resolveResponse),
  };
  return { res, responsePromise };
}

describe("supervisor dashboard endpoints", () => {
  const req = { tenantId: "tenant-1", userId: "supervisor-1" };
  const teams = [
    { _id: "team-1", agentIds: ["agent-1", "agent-2"] },
    { _id: "team-2", agentIds: ["agent-1"] },
  ];

  it("builds ticket filters without allowing status or date filters to escape team scope", () => {
    const filter = controller.buildSupervisorTicketFilter(
      {
        status: "open",
        startDate: "2026-12-09T00:00:00.000Z",
        endDate: "2026-12-10T00:00:00.000Z",
      },
      "tenant-1",
      {
        tenantId: "tenant-1",
        $or: [{ assignedAgentId: { $in: ["agent-1"] } }],
      },
    );

    expect(filter).toEqual({
      tenantId: "tenant-1",
      $or: [{ assignedAgentId: { $in: ["agent-1"] } }],
      status: "open",
      createdAt: {
        $gte: new Date("2026-12-09T00:00:00.000Z"),
        $lt: new Date("2026-12-10T00:00:00.000Z"),
      },
    });
    expect(() => controller.buildSupervisorTicketFilter(
      { status: "unknown" },
      "tenant-1",
      { tenantId: "tenant-1" },
    )).toThrow(/Invalid ticket status filter/);
  });

  it("does not return a ticket outside the supervisor's team", async () => {
    vi.spyOn(Team, "find").mockReturnValue(queryResult(teams));
    vi.spyOn(Ticket, "findOne").mockReturnValue(queryResult(null));
    const req = { tenantId: "tenant-1", userId: "supervisor-1", params: { id: "ticket-3" } };
    const error = await new Promise((resolve) => {
      controller.getTicket(req, { status: vi.fn(), json: vi.fn() }, resolve);
    });

    expect(Ticket.findOne).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      $or: [
        { assignedTeamId: { $in: ["team-1", "team-2"] } },
        {
          assignedAgentId: { $in: ["agent-1", "agent-2"] },
          assignedTeamId: null,
        },
      ],
      _id: "ticket-3",
    });
    expect(error.statusCode).toBe(404);
  });

  it("allows the supervisor to view an unassigned ticket in the tenant queue", async () => {
    const ticket = { _id: "ticket-4", tenantId: "tenant-1", assignedAgentId: null, conversationId: null };
    vi.spyOn(Team, "find").mockReturnValue(queryResult(teams));
    vi.spyOn(Ticket, "findOne")
      .mockReturnValueOnce(queryResult(null))
      .mockReturnValueOnce(queryResult(ticket));

    const { res, responsePromise } = makeResponse();
    controller.getTicket(
      { tenantId: "tenant-1", userId: "supervisor-1", params: { id: "ticket-4" } },
      res,
      vi.fn(),
    );
    const response = await responsePromise;

    expect(Ticket.findOne).toHaveBeenNthCalledWith(2, {
      _id: "ticket-4",
      tenantId: "tenant-1",
      assignedAgentId: null,
      status: { $in: ["new", "open", "pending"] },
    });
    expect(response.ticket).toBe(ticket);
  });

  it("assigns only to an available member of the supervisor's team", async () => {
    const agentId = "507f1f77bcf86cd799439011";
    const ticketId = "507f1f77bcf86cd799439012";
    const team = { _id: "507f1f77bcf86cd799439013" };
    const agent = { _id: agentId, name: "Available Agent" };
    const ticket = { _id: ticketId, assignedAgentId: null };
    vi.spyOn(User, "findOne").mockReturnValue(queryResult(agent));
    vi.spyOn(Team, "findOne").mockReturnValue(queryResult(team));
    vi.spyOn(Team, "find").mockReturnValue(queryResult([
      { _id: team._id, agentIds: [agentId] },
    ]));
    vi.spyOn(Ticket, "findOne").mockReturnValue(queryResult(ticket));
    vi.spyOn(assignmentService, "manuallyAssignTicket").mockResolvedValue({
      ticket,
      conversation: null,
      assigned: true,
    });

    const { res, responsePromise } = makeResponse();
    controller.assignTicket({
      tenantId: "tenant-1",
      userId: "supervisor-1",
      params: { id: ticketId },
      body: { agentId },
    }, res, vi.fn());
    const response = await responsePromise;

    expect(assignmentService.manuallyAssignTicket).toHaveBeenCalledWith(
      ticketId,
      agentId,
      "tenant-1",
      { team, expectedAssignedAgentId: null },
    );
    expect(response.ticket).toBe(ticket);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("rejects manual assignment to agents outside the supervisor's teams", async () => {
    const agentId = "507f1f77bcf86cd799439011";
    const ticketId = "507f1f77bcf86cd799439012";
    vi.spyOn(User, "findOne").mockReturnValue(queryResult({ _id: agentId }));
    vi.spyOn(Team, "findOne").mockReturnValue(queryResult(null));
    vi.spyOn(Ticket, "findOne");
    vi.spyOn(assignmentService, "manuallyAssignTicket");
    const error = await new Promise((resolve) => {
      controller.assignTicket({
        tenantId: "tenant-1",
        userId: "supervisor-1",
        params: { id: ticketId },
        body: { agentId },
      }, { status: vi.fn(), json: vi.fn() }, resolve);
    });

    expect(error.statusCode).toBe(403);
    expect(Ticket.findOne).not.toHaveBeenCalled();
    expect(assignmentService.manuallyAssignTicket).not.toHaveBeenCalled();
  });

  it("returns counts limited to the supervisor's active teams and tenant", async () => {
    vi.spyOn(Team, "find").mockReturnValue(queryResult(teams));
    vi.spyOn(User, "find").mockReturnValue(queryResult([
      { _id: "agent-1", status: "available" },
      { _id: "agent-2", status: "busy" },
    ]));
    vi.spyOn(Ticket, "countDocuments").mockImplementation(async (filter) => {
      if (filter.assignedAgentId === null) return 4;
      if (filter.status === "open") return 3;
      if (filter.status === "pending") return 2;
      if (Array.isArray(filter.status?.$in)) return 1;
      return 0;
    });

    const { res, responsePromise } = makeResponse();
    controller.getDashboardStats(req, res, vi.fn());
    const response = await responsePromise;

    expect(Team.find).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      supervisorId: "supervisor-1",
      isActive: true,
    });
    expect(User.find).toHaveBeenCalledWith({
      _id: { $in: ["agent-1", "agent-2"] },
      tenantId: "tenant-1",
      role: "agent",
      isActive: true,
    });
    expect(response.stats).toEqual({
      totalAgents: 2,
      availableAgents: 1,
      busyAgents: 1,
      offlineAgents: 0,
      totalTickets: 0,
      unassignedTickets: 4,
      openTickets: 3,
      pendingTickets: 2,
      resolvedTickets: 1,
    });
  });

  it("returns workload only for active agents on the supervisor's teams", async () => {
    vi.spyOn(Team, "find").mockReturnValue(queryResult(teams));
    vi.spyOn(User, "find").mockReturnValue(queryResult([
      {
        _id: "agent-1",
        name: "Team Agent",
        email: "agent@example.test",
        status: "available",
        toJSON() {
          return { id: "agent-1", name: "Team Agent", email: "agent@example.test", status: "available" };
        },
      },
    ]));
    vi.spyOn(Ticket, "countDocuments").mockResolvedValue(5);

    const { res, responsePromise } = makeResponse();
    controller.listTeamMembers(req, res, vi.fn());
    const response = await responsePromise;

    expect(response.members).toEqual([
      {
        id: "agent-1",
        name: "Team Agent",
        email: "agent@example.test",
        status: "available",
        activeTickets: 5,
      },
    ]);
    expect(Ticket.countDocuments).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      assignedAgentId: "agent-1",
      status: { $in: ["new", "open", "pending"] },
      $or: [
        { assignedTeamId: { $in: ["team-1", "team-2"] } },
        { assignedTeamId: null },
      ],
    });
  });
});
