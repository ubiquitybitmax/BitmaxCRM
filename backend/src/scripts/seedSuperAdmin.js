"use strict";

class SeedConfigurationError extends Error {}

function getSeedCredentials(envPrefix, environment = process.env) {
  const name = environment[`${envPrefix}_NAME`]?.trim();
  const email = environment[`${envPrefix}_EMAIL`]?.trim().toLowerCase();
  const password = environment[`${envPrefix}_PASSWORD`];

  if (!name || !email || !password) {
    throw new SeedConfigurationError(
      `${envPrefix}_NAME, ${envPrefix}_EMAIL, and ${envPrefix}_PASSWORD must be set`,
    );
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    throw new SeedConfigurationError(`${envPrefix}_EMAIL must be a valid email address`);
  }
  if (password.length < 8) {
    throw new SeedConfigurationError(`${envPrefix}_PASSWORD must be at least 8 characters long`);
  }

  return { name, email, password };
}

async function createOrUpdateSuperAdmin({
  name,
  email,
  password,
  User,
  UserRole,
  hashPassword,
}) {
  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();
  const query = {
    email: normalizedEmail,
    role: UserRole.SUPER_ADMIN,
    tenantId: null,
  };
  const hashedPassword = await hashPassword(password);
  const existing = await User.findOne(query);

  if (existing) {
    existing.name = normalizedName;
    existing.password = hashedPassword;
    await existing.save();
    console.log(`Super Admin updated successfully (${normalizedEmail}).`);
    return "updated";
  }

  try {
    await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password: hashedPassword,
      role: UserRole.SUPER_ADMIN,
      tenantId: null,
      isActive: true,
    });
    console.log(`Super Admin created successfully (${normalizedEmail}).`);
    return "created";
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    const concurrentlyCreated = await User.findOne(query);
    if (!concurrentlyCreated) {
      throw error;
    }

    concurrentlyCreated.name = normalizedName;
    concurrentlyCreated.password = hashedPassword;
    await concurrentlyCreated.save();
    console.log(`Super Admin updated successfully (${normalizedEmail}).`);
    return "updated";
  }
}

async function seedSuperAdmin(envPrefix = "SUPER_ADMIN") {
  require("dotenv").config();

  const { connectDB, disconnectDB } = require("../config/db");
  const { User, UserRole } = require("../modules/users/user.model");
  const { hashPassword } = require("../utils/password");
  let exitCode = 0;
  let databaseConnected = false;
  const adminLabel = envPrefix === "PLATFORM_ADMIN" ? "Platform Admin" : "Super Admin";

  try {
    const { name, email, password } = getSeedCredentials(envPrefix);

    await connectDB();
    databaseConnected = true;
    await createOrUpdateSuperAdmin({
      name,
      email,
      password,
      User,
      UserRole,
      hashPassword,
    });
  } catch (error) {
    if (error instanceof SeedConfigurationError) {
      console.error(error.message);
    } else {
      const errorType = error instanceof Error ? error.name : "Unknown error";
      console.error(`Failed to seed ${adminLabel} (${errorType}).`);
    }
    exitCode = 1;
  } finally {
    if (databaseConnected) {
      await disconnectDB();
    }
    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
  }
}

module.exports = { createOrUpdateSuperAdmin, getSeedCredentials, seedSuperAdmin };

if (require.main === module) {
  void seedSuperAdmin();
}
