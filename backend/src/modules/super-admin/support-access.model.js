"use strict";

const mongoose = require("mongoose");

const supportAccessSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  expiresAt: { type: Date, required: true },
  endedAt: { type: Date, default: null },
}, {
  timestamps: true,
});

supportAccessSchema.index({ actorId: 1, tenantId: 1, expiresAt: 1 });

exports.SupportAccess = mongoose.models.SupportAccess
  || mongoose.model("SupportAccess", supportAccessSchema);
