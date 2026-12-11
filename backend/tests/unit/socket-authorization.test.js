import { afterEach, describe, expect, it, vi } from "vitest";

const { Conversation } = require("../../src/modules/conversations/conversation.model.js");
const { Team } = require("../../src/modules/teams/team.model.js");
const { getAuthorizedConversation } = require("../../src/config/socket.js");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("conversation socket authorization", () => {
  const conversation = {
    _id: "conversation-1",
    tenantId: "tenant-1",
    customerId: "customer-1",
    assignedAgentId: "agent-1",
    assignedTeamId: "team-1",
  };

  it("allows only the owning customer and assigned agent", async () => {
    vi.spyOn(Conversation, "findOne").mockResolvedValue(conversation);
    const findTeam = vi.spyOn(Team, "findOne");

    await expect(getAuthorizedConversation({
      role: "customer",
      userId: "customer-1",
      tenantId: "tenant-1",
    }, "conversation-1")).resolves.toBe(conversation);
    await expect(getAuthorizedConversation({
      role: "customer",
      userId: "customer-2",
      tenantId: "tenant-1",
    }, "conversation-1")).rejects.toThrow(/not authorized/i);
    await expect(getAuthorizedConversation({
      role: "agent",
      userId: "agent-2",
      tenantId: "tenant-1",
    }, "conversation-1")).rejects.toThrow(/not authorized/i);
    await expect(getAuthorizedConversation({
      role: "agent",
      userId: "agent-1",
      tenantId: "tenant-1",
    }, "conversation-1")).resolves.toBe(conversation);
    expect(findTeam).not.toHaveBeenCalled();
  });

  it("restricts conversations by tenant and supervisor team authorization", async () => {
    const findConversation = vi.spyOn(Conversation, "findOne").mockImplementation(({ tenantId }) => (
      Promise.resolve(tenantId === conversation.tenantId ? conversation : null)
    ));
    const findTeam = vi.spyOn(Team, "findOne").mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: "team-1" }),
    });

    await expect(getAuthorizedConversation({
      role: "supervisor",
      userId: "supervisor-1",
      tenantId: "tenant-1",
    }, "conversation-1")).resolves.toBe(conversation);
    expect(findTeam).toHaveBeenCalledWith({
      _id: "team-1",
      tenantId: "tenant-1",
      supervisorId: "supervisor-1",
      isActive: true,
    });

    await expect(getAuthorizedConversation({
      role: "supervisor",
      userId: "supervisor-2",
      tenantId: "tenant-2",
    }, "conversation-1")).rejects.toThrow(/not found/i);
    expect(findConversation).toHaveBeenLastCalledWith({
      _id: "conversation-1",
      tenantId: "tenant-2",
    });
  });
});
