import { afterEach, describe, expect, it, vi } from "vitest";

const { Conversation } = require("../../src/modules/conversations/conversation.model.js");
const { Ticket } = require("../../src/modules/tickets/ticket.model.js");
const { ScreenShareSession } = require("../../src/modules/screen-share/screen-share.model.js");
const screenShareService = require("../../src/modules/screen-share/screen-share.service.js");

afterEach(() => {
  vi.restoreAllMocks();
});

const ids = {
  tenant: "507f1f77bcf86cd799439011",
  ticket: "507f1f77bcf86cd799439012",
  conversation: "507f1f77bcf86cd799439013",
  customer: "507f1f77bcf86cd799439014",
  otherCustomer: "507f1f77bcf86cd799439015",
  agent: "507f1f77bcf86cd799439016",
  otherAgent: "507f1f77bcf86cd799439017",
};

function makeConversation(overrides = {}) {
  return {
    _id: ids.conversation,
    tenantId: ids.tenant,
    ticketId: ids.ticket,
    customerId: ids.customer,
    assignedAgentId: ids.agent,
    assignedTeamId: "507f1f77bcf86cd799439018",
    status: "open",
    ...overrides,
  };
}

function makeTicket(overrides = {}) {
  return {
    _id: ids.ticket,
    tenantId: ids.tenant,
    conversationId: ids.conversation,
    customerId: ids.customer,
    assignedAgentId: ids.agent,
    status: "open",
    ...overrides,
  };
}

function makeSession(overrides = {}) {
  return new ScreenShareSession({
    tenantId: ids.tenant,
    ticketId: ids.ticket,
    conversationId: ids.conversation,
    customerId: ids.customer,
    agentId: ids.agent,
    status: "requested",
    requestedAt: new Date(),
    requestExpiresAt: new Date(Date.now() + 60_000),
    auditEvents: [],
    ...overrides,
  });
}

function mockAuthorizedConversation(conversation = makeConversation(), ticket = makeTicket()) {
  vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
  vi.spyOn(Ticket, "findOne").mockResolvedValue(ticket);
}

const agent = { userId: ids.agent, role: "agent", tenantId: ids.tenant };
const customer = { userId: ids.customer, role: "customer", tenantId: ids.tenant };

describe("screen-share session authorization and lifecycle", () => {
  it("creates an audited request for the assigned agent and linked ticket", async () => {
    mockAuthorizedConversation();
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(null);
    let savedSession;
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      savedSession = this;
      return this;
    });

    const result = await screenShareService.createRequest(agent, ids.conversation);

    expect(result.session).toMatchObject({
      tenantId: ids.tenant,
      ticketId: ids.ticket,
      conversationId: ids.conversation,
      customerId: ids.customer,
      agentId: ids.agent,
      status: "requested",
    });
    expect(result.session.requestExpiresAt.getTime()).toBeGreaterThan(Date.now());
    const requestAudit = savedSession.auditEvents[0].toObject();
    expect([
      String(requestAudit.tenantId),
      String(requestAudit.ticketId),
      String(requestAudit.conversationId),
      String(requestAudit.customerId),
      String(requestAudit.agentId),
      String(requestAudit.actorId),
      requestAudit.actorRole,
      requestAudit.event,
    ]).toEqual([
      ids.tenant,
      ids.ticket,
      ids.conversation,
      ids.customer,
      ids.agent,
      ids.agent,
      "agent",
      "request_created",
    ]);
    expect(result.rtcConfiguration.iceServers.length).toBeGreaterThan(0);
  });

  it("rejects an unassigned agent and a ticket with mismatched ownership", async () => {
    vi.spyOn(Conversation, "findOne").mockResolvedValue(makeConversation({
      assignedAgentId: ids.otherAgent,
    }));
    await expect(
      screenShareService.createRequest(agent, ids.conversation),
    ).rejects.toMatchObject({ statusCode: 403 });

    mockAuthorizedConversation(makeConversation(), makeTicket({ customerId: ids.otherCustomer }));
    await expect(
      screenShareService.createRequest(agent, ids.conversation),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("does not let an unrelated customer accept another customer's request", async () => {
    const session = makeSession();
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(session);
    const conversationLookup = vi.spyOn(Conversation, "findOne");

    await expect(
      screenShareService.respondToConsent(
        { ...customer, userId: ids.otherCustomer },
        session.id,
        "accepted",
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(conversationLookup).not.toHaveBeenCalled();
  });

  it("does not expose ICE configuration to a customer before consent", async () => {
    mockAuthorizedConversation();
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(makeSession());

    const result = await screenShareService.getCurrentSession(customer, ids.conversation);

    expect(result.session.status).toBe("requested");
    expect(result).not.toHaveProperty("rtcConfiguration");
  });

  it("accepts or declines only a pending request and records consent audit events", async () => {
    mockAuthorizedConversation();
    const accepted = makeSession();
    vi.spyOn(ScreenShareSession, "findOne")
      .mockResolvedValueOnce(accepted)
      .mockResolvedValueOnce(makeSession());
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      return this;
    });

    const acceptedResult = await screenShareService.respondToConsent(
      customer,
      accepted.id,
      "accepted",
    );
    expect(acceptedResult.session.status).toBe("accepted");
    expect(acceptedResult.session.consentAt).toBeInstanceOf(Date);
    const consentAudit = accepted.auditEvents.at(-1).toObject();
    expect(String(consentAudit.actorId)).toBe(ids.customer);
    expect(consentAudit.actorRole).toBe("customer");
    expect(consentAudit.event).toBe("customer_accepted");

    const declined = await screenShareService.respondToConsent(
      customer,
      "507f1f77bcf86cd799439019",
      "declined",
    );
    expect(declined.session.status).toBe("declined");
    expect(declined.session.endedBy).toBe(ids.customer);
    expect(declined.session.endReason).toBe("customer_declined");
  });

  it("records permission denial as a terminal audited state", async () => {
    mockAuthorizedConversation();
    const session = makeSession({ status: "accepted" });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(session);
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      return this;
    });

    const result = await screenShareService.recordPermission(customer, session.id, false);

    expect(result.session).toMatchObject({
      status: "failed",
      endedBy: ids.customer,
      endReason: "permission_denied",
    });
    const permissionAudit = session.auditEvents.at(-1).toObject();
    expect(String(permissionAudit.actorId)).toBe(ids.customer);
    expect(permissionAudit.event).toBe("browser_permission_denied");
    expect(permissionAudit.reason).toMatch(/permission was denied/i);
  });

  it("requires customer permission before signaling and audits successful start", async () => {
    mockAuthorizedConversation();
    const session = makeSession({ status: "accepted", consentAt: new Date() });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(session);
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      return this;
    });

    await expect(
      screenShareService.assertSignalAllowed(customer, session.id),
    ).rejects.toMatchObject({ statusCode: 409 });

    const permission = await screenShareService.recordPermission(customer, session.id, true);
    expect(permission.session.status).toBe("connecting");
    expect(session.auditEvents.at(-1).event).toBe("browser_permission_granted");

    const started = await screenShareService.markStarted(customer, session.id);
    expect(started.session.status).toBe("active");
    expect(started.session.startedAt).toBeInstanceOf(Date);
    expect(session.auditEvents.at(-1).event).toBe("sharing_started");
  });

  it("rejects signaling from another agent even when the session is active", async () => {
    const session = makeSession({ status: "active", startedAt: new Date() });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(session);
    const conversationLookup = vi.spyOn(Conversation, "findOne");
    await expect(
      screenShareService.assertSignalAllowed(
        { ...agent, userId: ids.otherAgent },
        session.id,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(conversationLookup).not.toHaveBeenCalled();
  });

  it("rejects duplicate active requests and invalid state transitions", async () => {
    mockAuthorizedConversation();
    const existing = makeSession({ status: "active", startedAt: new Date() });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(existing);
    await expect(
      screenShareService.createRequest(agent, ids.conversation),
    ).rejects.toMatchObject({ statusCode: 409 });

    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(existing);
    await expect(
      screenShareService.respondToConsent(customer, existing.id, "accepted"),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects cross-tenant access and supports either participant ending a session", async () => {
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(null);
    await expect(
      screenShareService.getSession(
        { ...customer, tenantId: "507f1f77bcf86cd799439020" },
        "507f1f77bcf86cd799439021",
      ),
    ).rejects.toMatchObject({ statusCode: 404 });

    mockAuthorizedConversation();
    const session = makeSession({ status: "active", startedAt: new Date() });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(session);
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      return this;
    });
    const ended = await screenShareService.endSession(customer, session.id, "customer_stopped");
    expect(ended.session).toMatchObject({
      status: "ended",
      endedBy: ids.customer,
      endReason: "customer_stopped",
    });
    expect(session.auditEvents.at(-1).event).toBe("customer_stopped");

    const agentSession = makeSession({ status: "active", startedAt: new Date() });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(agentSession);
    const endedByAgent = await screenShareService.endSession(agent, agentSession.id, "agent_ended");
    expect(endedByAgent.session).toMatchObject({
      status: "ended",
      endedBy: ids.agent,
      endReason: "agent_ended",
    });
  });

  it("expires unanswered requests with an audit event", async () => {
    const expired = makeSession({
      requestExpiresAt: new Date(Date.now() - 1000),
    });
    vi.spyOn(ScreenShareSession, "findOne").mockResolvedValue(expired);
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      return this;
    });

    const result = await screenShareService.expireRequestIfDue(expired.id);

    expect(result.session.status).toBe("ended");
    expect(result.session.endReason).toBe("request_expired");
    expect(expired.auditEvents.at(-1)).toMatchObject({
      actorRole: "system",
      event: "request_expired",
    });
  });

  it("enforces a single open session per conversation with a partial unique index", () => {
    const index = ScreenShareSession.schema.indexes().find(
      ([fields]) => fields.conversationId === 1,
    );
    expect(index?.[1].unique).toBe(true);
    expect(index?.[1].partialFilterExpression).toEqual({ endedAt: null });
  });

  it("terminates old-agent sessions when ticket assignment changes", async () => {
    const session = makeSession({ status: "active", startedAt: new Date() });
    vi.spyOn(ScreenShareSession, "find").mockResolvedValue([session]);
    vi.spyOn(ScreenShareSession.prototype, "save").mockImplementation(async function save() {
      return this;
    });

    const ended = await screenShareService.endSessionsForAssignmentChange(
      ids.tenant,
      ids.conversation,
      ids.agent,
    );

    expect(ended[0]).toMatchObject({
      status: "ended",
      endReason: "assignment_changed",
    });
    expect(session.auditEvents.at(-1).event).toBe("assignment_changed");
  });
});
