"use strict";

const mongoose = require("mongoose");
const { User } = require("../users/user.model");

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Team name is required"],
      trim: true,
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant ID is required"],
    },
    supervisorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Supervisor ID is required"],
    },
    agentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    settings: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true },
);

teamSchema.index({ tenantId: 1 });
teamSchema.index({ supervisorId: 1 });
teamSchema.index({ agentIds: 1 });
teamSchema.index({ tenantId: 1, isActive: 1 });

teamSchema.pre("validate", async function validateTeamMembership() {
  if (!this.tenantId || !this.supervisorId) {
    return;
  }

  const supervisor = await User.findById(this.supervisorId).select("tenantId role isActive");
  if (
    !supervisor ||
    !supervisor.isActive ||
    supervisor.role !== "supervisor" ||
    supervisor.tenantId?.toString() !== this.tenantId.toString()
  ) {
    this.invalidate("supervisorId", "Supervisor must be active and belong to the team tenant");
  }

  if (this.agentIds?.length) {
    const uniqueAgentIds = [...new Set(this.agentIds.map((id) => id.toString()))];
    const agents = await User.find({
      _id: { $in: uniqueAgentIds },
      role: "agent",
      isActive: true,
      tenantId: this.tenantId,
    }).select("_id");

    if (agents.length !== uniqueAgentIds.length) {
      this.invalidate("agentIds", "Agents must be active and belong to the team tenant");
    }
  }
});

const sanitizeTransform = (_doc, ret) => {
  if (ret._id) {
    ret.id = String(ret._id);
  }
  delete ret.__v;
  return ret;
};

teamSchema.set("toJSON", { transform: sanitizeTransform });
teamSchema.set("toObject", { transform: sanitizeTransform });

exports.Team = mongoose.models.Team || mongoose.model("Team", teamSchema);
