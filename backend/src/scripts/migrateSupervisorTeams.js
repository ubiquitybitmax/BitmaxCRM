"use strict";

const { connectDB, disconnectDB } = require("../config/db");
const { User, UserRole } = require("../modules/users/user.model");
const { Team } = require("../modules/teams/team.model");
const { Ticket } = require("../modules/tickets/ticket.model");
const { Conversation } = require("../modules/conversations/conversation.model");

async function ensureSupervisorTeam(supervisor) {
  let teams = await Team.find({
    tenantId: supervisor.tenantId,
    supervisorId: supervisor._id,
    isActive: true,
  }).sort({ createdAt: 1 });

  const activeSupervisorCount = await User.countDocuments({
    tenantId: supervisor.tenantId,
    role: UserRole.SUPERVISOR,
    isActive: true,
  });
  const agents = await User.find({
    tenantId: supervisor.tenantId,
    role: UserRole.AGENT,
    isActive: true,
  }).select("_id");

  if (!teams.length) {
    if (activeSupervisorCount !== 1) {
      throw new Error("Cannot create a default team when a tenant has multiple active supervisors");
    }

    teams = [await Team.create({
      name: "Support Team",
      tenantId: supervisor.tenantId,
      supervisorId: supervisor._id,
      agentIds: agents.map((agent) => agent._id),
    })];
  } else if (activeSupervisorCount === 1) {
    const assignedAgentIds = new Set(
      teams.flatMap((team) => (team.agentIds || []).map((agentId) => String(agentId))),
    );
    const unassignedAgents = agents.filter((agent) => !assignedAgentIds.has(String(agent._id)));
    if (unassignedAgents.length) {
      const defaultTeam = teams.find((team) => team.name === "Support Team") || teams[0];
      await Team.updateOne(
        {
          _id: defaultTeam._id,
          tenantId: supervisor.tenantId,
          supervisorId: supervisor._id,
          isActive: true,
        },
        { $addToSet: { agentIds: { $each: unassignedAgents.map((agent) => agent._id) } } },
      );
      defaultTeam.agentIds = [
        ...(defaultTeam.agentIds || []),
        ...unassignedAgents.map((agent) => agent._id),
      ];
    }
  }

  const teamByAgent = new Map();
  for (const team of teams) {
    for (const agentId of team.agentIds || []) {
      if (!teamByAgent.has(String(agentId))) {
        teamByAgent.set(String(agentId), team._id);
      }
    }
  }

  const agentIds = [...teamByAgent.keys()];
  const teamIds = teams.map((team) => team._id);
  const tickets = agentIds.length
    ? await Ticket.find({
        tenantId: supervisor.tenantId,
        assignedAgentId: { $in: agentIds },
        $or: [
          { assignedTeamId: null },
          { assignedTeamId: { $in: teamIds } },
        ],
      }).select("_id assignedAgentId assignedTeamId").lean()
    : [];
  const ticketOperations = [];
  const conversationOperations = [];

  for (const ticket of tickets) {
    const teamId = ticket.assignedTeamId || teamByAgent.get(String(ticket.assignedAgentId));
    if (!teamId) continue;

    if (!ticket.assignedTeamId) {
      ticketOperations.push({
        updateOne: {
          filter: {
            _id: ticket._id,
            tenantId: supervisor.tenantId,
            assignedTeamId: null,
          },
          update: { $set: { assignedTeamId: teamId } },
        },
      });
    }
    conversationOperations.push({
      updateOne: {
        filter: {
          tenantId: supervisor.tenantId,
          ticketId: ticket._id,
          assignedTeamId: null,
        },
        update: {
          $set: {
            assignedAgentId: ticket.assignedAgentId,
            assignedTeamId: teamId,
          },
        },
      },
    });
  }

  const [ticketResult, conversationResult] = await Promise.all([
    ticketOperations.length
      ? Ticket.bulkWrite(ticketOperations)
      : Promise.resolve({ modifiedCount: 0 }),
    conversationOperations.length
      ? Conversation.bulkWrite(conversationOperations)
      : Promise.resolve({ modifiedCount: 0 }),
  ]);
  return {
    teams: teams.length,
    agents: agentIds.length,
    tickets: ticketResult.modifiedCount,
    conversations: conversationResult.modifiedCount,
  };
}

async function migrateSupervisorTeams() {
  let exitCode = 0;
  try {
    await connectDB();
    const supervisors = await User.find({
      role: UserRole.SUPERVISOR,
      isActive: true,
      tenantId: { $ne: null },
    }).select("_id tenantId");

    for (const [index, supervisor] of supervisors.entries()) {
      const result = await ensureSupervisorTeam(supervisor);
      console.log(
        `Supervisor ${index + 1}: ${result.teams} active team(s), ${result.agents} member(s), ${result.tickets} ticket(s) and ${result.conversations} conversation(s) linked.`,
      );
    }

    if (!supervisors.length) {
      throw new Error("No active tenant supervisors were found");
    }
  } catch (error) {
    console.error("Supervisor team migration failed:", error.message);
    exitCode = 1;
  } finally {
    await disconnectDB();
    if (exitCode) process.exitCode = exitCode;
  }
}

void migrateSupervisorTeams();
