"use strict";

const mongoose = require("mongoose");

const platformSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "global" },
  supportAccessDurationMinutes: { type: Number, min: 5, max: 60, default: 30 },
}, {
  timestamps: true,
});

exports.PlatformSetting = mongoose.models.PlatformSetting
  || mongoose.model("PlatformSetting", platformSettingSchema);
