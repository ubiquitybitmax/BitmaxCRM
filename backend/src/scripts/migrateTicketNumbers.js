"use strict";

const crypto = require("crypto");
const { connectDB, disconnectDB } = require("../config/db");
const { Ticket } = require("../modules/tickets/ticket.model");
const { TicketNumberCounter } = require("../modules/tickets/ticket-number-counter.model");
const { formatTicketNumber } = require("../modules/tickets/ticket-number");

async function migrateTicketNumbers({ apply = false } = {}) {
  const tickets = await Ticket.find({})
    .select("_id tenantId createdAt")
    .sort({ tenantId: 1, createdAt: 1, _id: 1 })
    .lean();
  const ticketsByTenant = new Map();
  for (const ticket of tickets) {
    if (!ticket.tenantId) {
      throw new Error(`Ticket ${ticket._id} has no tenant ID`);
    }
    const tenantKey = String(ticket.tenantId);
    if (!ticketsByTenant.has(tenantKey)) {
      ticketsByTenant.set(tenantKey, { tenantId: ticket.tenantId, tickets: [] });
    }
    ticketsByTenant.get(tenantKey).tickets.push(ticket);
  }

  if (!apply) {
    return {
      applied: false,
      ticketCount: tickets.length,
      tenantCount: ticketsByTenant.size,
    };
  }

  const migrationToken = crypto.randomBytes(8).toString("hex");
  for (const { tenantId, tickets: tenantTickets } of ticketsByTenant.values()) {
    for (const ticket of tenantTickets) {
      await Ticket.updateOne(
        { _id: ticket._id },
        { $set: { ticketNumber: `__renumber_${migrationToken}_${ticket._id}` } },
      );
    }
    for (let index = 0; index < tenantTickets.length; index += 1) {
      await Ticket.updateOne(
        { _id: tenantTickets[index]._id },
        { $set: { ticketNumber: formatTicketNumber(index + 101) } },
      );
    }
    await TicketNumberCounter.updateOne(
      { _id: tenantId },
      { $set: { sequence: tenantTickets.length } },
      { upsert: true },
    );
  }

  return {
    applied: true,
    ticketCount: tickets.length,
    tenantCount: ticketsByTenant.size,
  };
}

async function main() {
  const apply = process.argv.includes("--apply");
  await connectDB();
  try {
    const result = await migrateTicketNumbers({ apply });
    if (result.applied) {
      console.info(`Renumbered ${result.ticketCount} tickets across ${result.tenantCount} tenants.`);
    } else {
      console.info(
        `Dry run: ${result.ticketCount} tickets across ${result.tenantCount} tenants would be renumbered. Re-run with --apply to update them.`,
      );
    }
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Ticket number migration failed:", error);
    process.exitCode = 1;
  });
}

exports.migrateTicketNumbers = migrateTicketNumbers;
