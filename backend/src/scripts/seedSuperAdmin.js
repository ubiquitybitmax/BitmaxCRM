"use strict";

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

async function seedSuperAdmin() {
  require("dotenv").config();

  const { connectDB, disconnectDB } = require("../config/db");
  const { User, UserRole } = require("../modules/users/user.model");
  const { hashPassword } = require("../utils/password");
  let exitCode = 0;

  try {
    const name = process.env.SUPER_ADMIN_NAME?.trim();
    const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.SUPER_ADMIN_PASSWORD;

    if (!name || !email || !password) {
      throw new Error(
        "SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, and SUPER_ADMIN_PASSWORD must be set",
      );
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new Error("SUPER_ADMIN_EMAIL must be a valid email address");
    }
    if (password.length < 8) {
      throw new Error("SUPER_ADMIN_PASSWORD must be at least 8 characters long");
    }

    await connectDB();
    await createOrUpdateSuperAdmin({
      name,
      email,
      password,
      User,
      UserRole,
      hashPassword,
    });
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "Unknown error";
    console.error(`Failed to seed Super Admin (${errorType}).`);
    exitCode = 1;
  } finally {
    await disconnectDB();
    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
  }
}

module.exports = { createOrUpdateSuperAdmin, seedSuperAdmin };

if (require.main === module) {
  void seedSuperAdmin();
}
