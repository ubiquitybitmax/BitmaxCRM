"use strict";

const { TicketNumberCounter } = require("./ticket-number-counter.model");

function formatTicketNumber(number) {
  return `TKT-${number}`;
}

async function createTicketNumber(tenantId) {
  if (!tenantId) {
    throw new Error("Cannot generate a ticket number without a tenant ID");
  }
  let counter;
  try {
    counter = await TicketNumberCounter.findOneAndUpdate(
      { _id: tenantId },
      { $inc: { sequence: 1 } },
      { new: true, upsert: true },
    ).lean();
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }
    counter = await TicketNumberCounter.findOneAndUpdate(
      { _id: tenantId },
      { $inc: { sequence: 1 } },
      { new: true },
    ).lean();
  }
  if (!counter) {
    throw new Error("Could not allocate a ticket number");
  }
  return formatTicketNumber(counter.sequence + 100);
}

exports.createTicketNumber = createTicketNumber;
exports.formatTicketNumber = formatTicketNumber;
