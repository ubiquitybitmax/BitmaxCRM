
"use strict";

function requiredEnv(name) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is missing from backend/.env`);
  }

  return value;
}

async function createStaffAccount({
  name,
  email,
  password,
  role,
  tenantId,
  User,
  hashPassword,
  updateExistingAccount = false,
}) {
  const normalizedName = name.trim();
  const normalizedEmail = email.toLowerCase().trim();

  if (password.length < 12) {
    throw new Error(`${role}: password must be at least 12 characters`);
  }

  const existing = await User.findOne({
    email: normalizedEmail,
    tenantId: tenantId || null,
  });

  if (existing) {
    if (existing.role !== role) {
      throw new Error(
        `${normalizedEmail} already exists with a different role`
      );
    }

    if (!updateExistingAccount) {
      console.log(`Already exists: ${role} (${normalizedEmail})`);
      return "existing";
    }

    existing.name = normalizedName;
    existing.password = await hashPassword(password);
    await existing.save();
    console.log(`Updated: ${role} (${normalizedEmail})`);
    return "updated";
  }

  const hashedPassword = await hashPassword(password);

  await User.create({
    name: normalizedName,
    email: normalizedEmail,
    password: hashedPassword,
    role,
    tenantId: tenantId || null,
    isActive: true,
  });

  console.log(`Created: ${role} (${normalizedEmail})`);
  return "created";
}

async function ensureSupervisorTeam({ tenantId, supervisorEmail, User, Team, UserRole }) {
  const supervisor = await User.findOne({
    email: supervisorEmail.toLowerCase().trim(),
    tenantId,
    role: UserRole.SUPERVISOR,
    isActive: true,
  });
  if (!supervisor) {
    throw new Error("An active tenant supervisor is required to seed the support team");
  }

  const agents = await User.find({
    tenantId,
    role: UserRole.AGENT,
    isActive: true,
  }).select("_id");
  const team = await Team.findOneAndUpdate(
    {
      tenantId,
      supervisorId: supervisor._id,
      name: "Support Team",
    },
    {
      $setOnInsert: {
        name: "Support Team",
        tenantId,
        supervisorId: supervisor._id,
      },
      $set: { isActive: true },
      $addToSet: { agentIds: { $each: agents.map((agent) => agent._id) } },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  console.log(`Ensured supervisor team: ${team.name} (${agents.length} active agents)`);
}

async function seedStaffAccounts() {
  require("dotenv").config();

  const { connectDB, disconnectDB } = require("../config/db");
  const { User, UserRole } = require("../modules/users/user.model");
  const { Team } = require("../modules/teams/team.model");
  const { Tenant } = require("../modules/tenants/tenant.model");
  const { hashPassword } = require("../utils/password");
  let exitCode = 0;

  try {
    await connectDB();

    // Create or find the company.
    const tenantName =
      process.env.SEED_TENANT_NAME || "Bitmax Support";

    const tenantSlug = (
      process.env.SEED_TENANT_SLUG || "bitmax"
    ).toLowerCase().trim();

    let tenant = await Tenant.findOne({ slug: tenantSlug });

    if (!tenant) {
      tenant = await Tenant.create({
        name: tenantName,
        slug: tenantSlug,
        isActive: true,
      });

      console.log(`Created company: ${tenant.name}`);
    } else {
      console.log(`Using existing company: ${tenant.name}`);
    }

    const upsertStaffAccount = (account) =>
      createStaffAccount({
        ...account,
        User,
        hashPassword,
        updateExistingAccount:
          account.role === UserRole.SUPERVISOR || account.role === UserRole.AGENT,
      });

    // 1. Global Platform Super Admin.
    await upsertStaffAccount({
      name: requiredEnv("SUPER_ADMIN_NAME"),
      email: requiredEnv("SUPER_ADMIN_EMAIL"),
      password: requiredEnv("SUPER_ADMIN_PASSWORD"),
      role: UserRole.SUPER_ADMIN,
      tenantId: null,
    });

    // 2. Tenant Admin.
    await upsertStaffAccount({
      name: requiredEnv("TENANT_ADMIN_NAME"),
      email: requiredEnv("TENANT_ADMIN_EMAIL"),
      password: requiredEnv("TENANT_ADMIN_PASSWORD"),
      role: UserRole.TENANT_ADMIN,
      tenantId: tenant._id,
    });

    // 3. Supervisor.
    await upsertStaffAccount({
      name: requiredEnv("SUPERVISOR_NAME"),
      email: requiredEnv("SUPERVISOR_EMAIL"),
      password: requiredEnv("SUPERVISOR_PASSWORD"),
      role: UserRole.SUPERVISOR,
      tenantId: tenant._id,
    });

    // 4. Agent.
    await upsertStaffAccount({
      name: requiredEnv("AGENT_NAME"),
      email: requiredEnv("AGENT_EMAIL"),
      password: requiredEnv("AGENT_PASSWORD"),
      role: UserRole.AGENT,
      tenantId: tenant._id,
    });

    await ensureSupervisorTeam({
      tenantId: tenant._id,
      supervisorEmail: requiredEnv("SUPERVISOR_EMAIL"),
      User,
      Team,
      UserRole,
    });

    console.log("\nStaff account seeding completed.");
  } catch (error) {
    console.error("\nStaff account seeding failed:", error.message);
    exitCode = 1;
  } finally {
    await disconnectDB();

    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
  }
}

module.exports = { createStaffAccount, seedStaffAccounts };

if (require.main === module) {
  void seedStaffAccounts();
}
