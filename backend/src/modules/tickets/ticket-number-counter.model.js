"use strict";

const mongoose = require("mongoose");

const ticketNumberCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    sequence: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { versionKey: false },
);

exports.TicketNumberCounter =
  mongoose.models.TicketNumberCounter ||
  mongoose.model("TicketNumberCounter", ticketNumberCounterSchema);
