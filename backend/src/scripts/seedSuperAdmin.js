"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const db_1 = require("../config/db");
const user_model_1 = require("../modules/users/user.model");
const password_1 = require("../utils/password");
dotenv_1.default.config();
async function seedSuperAdmin() {
    let exitCode = 0;
    try {
        const name = process.env.SUPER_ADMIN_NAME?.trim();
        const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
        const password = process.env.SUPER_ADMIN_PASSWORD;
        if (!name || !email || !password) {
            console.error('Error: SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, and SUPER_ADMIN_PASSWORD must be set in .env');
            process.exitCode = 1;
            return;
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) {
            console.error('Error: SUPER_ADMIN_EMAIL must be a valid email address');
            process.exitCode = 1;
            return;
        }
        if (password.length < 8) {
            console.error('Error: SUPER_ADMIN_PASSWORD must be at least 8 characters long');
            process.exitCode = 1;
            return;
        }
        await (0, db_1.connectDB)();
        const existing = await user_model_1.User.findOne({ email, tenantId: null });
        if (existing) {
            console.log(`Super Admin already exists (${email}). Skipping.`);
            return;
        }
        const hashedPassword = await (0, password_1.hashPassword)(password);
        const superAdmin = await user_model_1.User.create({
            name,
            email,
            password: hashedPassword,
            role: user_model_1.UserRole.SUPER_ADMIN,
            tenantId: null,
            isActive: true,
        });
        console.log('Super Admin created successfully:');
        console.log(`  ID:    ${superAdmin._id.toString()}`);
        console.log(`  Email: ${superAdmin.email}`);
        console.log(`  Role:  ${superAdmin.role}`);
    }
    catch (error) {
        console.error('Failed to seed Super Admin:', error);
        exitCode = 1;
    }
    finally {
        await (0, db_1.disconnectDB)();
        if (exitCode !== 0) {
            process.exit(exitCode);
        }
    }
}
void seedSuperAdmin();
//# sourceMappingURL=seedSuperAdmin.js.map