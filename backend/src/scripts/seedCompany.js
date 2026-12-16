"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const db_1 = require("../config/db");
const tenant_model_1 = require("../modules/tenants/tenant.model");
dotenv_1.default.config();
async function seedCompany() {
    let exitCode = 0;
    try {
        const name = process.env.SEED_TENANT_NAME?.trim() || 'Bitmax Support';
        const slug = (process.env.SEED_TENANT_SLUG?.trim() || 'bitmax').toLowerCase();
        await (0, db_1.connectDB)();
        const existing = await tenant_model_1.Tenant.findOne({ slug });
        if (existing) {
            if (!existing.isActive) {
                existing.isActive = true;
                await existing.save();
            }
            console.log('Company tenant already exists:');
            console.log(`  Name:     ${existing.name}`);
            console.log(`  Slug:     ${existing.slug}`);
            console.log(`  TenantID: ${existing._id.toString()}`);
            return;
        }
        const tenant = await tenant_model_1.Tenant.create({
            name,
            slug,
            isActive: true,
        });
        console.log('Company tenant created successfully:');
        console.log(`  Name:     ${tenant.name}`);
        console.log(`  Slug:     ${tenant.slug}`);
        console.log(`  TenantID: ${tenant._id.toString()}`);
    }
    catch (error) {
        console.error('Failed to seed company tenant:', error);
        exitCode = 1;
    }
    finally {
        await (0, db_1.disconnectDB)();
        if (exitCode !== 0) {
            process.exit(exitCode);
        }
    }
}
void seedCompany();
//# sourceMappingURL=seedCompany.js.map