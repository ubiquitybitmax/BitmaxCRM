"use strict";

const mongoose = require("mongoose");

const platformAuditSchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", default: null },
  reason: { type: String, default: "", trim: true },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

platformAuditSchema.index({ createdAt: -1 });

exports.PlatformAuditLog = mongoose.models.PlatformAuditLog
  || mongoose.model("PlatformAuditLog", platformAuditSchema);
