
require("dotenv").config();

const { connectDB, disconnectDB } = require("../config/db");
const { User, UserRole } = require("../modules/users/user.model");
const { Team } = require("../modules/teams/team.model");
const { Tenant } = require("../modules/tenants/tenant.model");
const { hashPassword } = require("../utils/password");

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
}) {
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

    console.log(`Already exists: ${role} (${normalizedEmail})`);
    return;
  }

  const hashedPassword = await hashPassword(password);

  await User.create({
    name,
    email: normalizedEmail,
    password: hashedPassword,
    role,
    tenantId: tenantId || null,
    isActive: true,
  });

  console.log(`Created: ${role} (${normalizedEmail})`);
}

async function ensureSupervisorTeam(tenantId) {
  const supervisor = await User.findOne({
    email: requiredEnv("SUPERVISOR_EMAIL").toLowerCase().trim(),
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
      if (!tenant.isActive) {
        tenant.isActive = true;
        await tenant.save();
      }
      console.log(`Using existing company: ${tenant.name}`);
    }

    // 1. Global Platform Super Admin.
    await createStaffAccount({
      name: requiredEnv("SUPER_ADMIN_NAME"),
      email: requiredEnv("SUPER_ADMIN_EMAIL"),
      password: requiredEnv("SUPER_ADMIN_PASSWORD"),
      role: UserRole.SUPER_ADMIN,
      tenantId: null,
    });

    // 2. Tenant Admin.
    await createStaffAccount({
      name: requiredEnv("TENANT_ADMIN_NAME"),
      email: requiredEnv("TENANT_ADMIN_EMAIL"),
      password: requiredEnv("TENANT_ADMIN_PASSWORD"),
      role: UserRole.TENANT_ADMIN,
      tenantId: tenant._id,
    });

    // 3. Supervisor.
    await createStaffAccount({
      name: requiredEnv("SUPERVISOR_NAME"),
      email: requiredEnv("SUPERVISOR_EMAIL"),
      password: requiredEnv("SUPERVISOR_PASSWORD"),
      role: UserRole.SUPERVISOR,
      tenantId: tenant._id,
    });

    // 4. Agent.
    await createStaffAccount({
      name: requiredEnv("AGENT_NAME"),
      email: requiredEnv("AGENT_EMAIL"),
      password: requiredEnv("AGENT_PASSWORD"),
      role: UserRole.AGENT,
      tenantId: tenant._id,
    });

    await ensureSupervisorTeam(tenant._id);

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

seedStaffAccounts();
