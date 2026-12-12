import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { User, UserRole } = require('../../src/modules/users/user.model.js');
const { Tenant } = require('../../src/modules/tenants/tenant.model.js');
const { RefreshToken } = require('../../src/modules/auth/refresh-token.model.js');
const { hashToken } = require('../../src/utils/jwt.js');
const { hashPassword } = require('../../src/utils/password.js');
const { login } = require('../../src/modules/auth/auth.service.js');

const password = 'Valid-test-password';
const jwtEnvKeys = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const originalJwtEnv = Object.fromEntries(jwtEnvKeys.map((key) => [key, process.env[key]]));
let mongoServer;
let passwordHash;

beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-for-auth-role-tests';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-auth-role-tests';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    passwordHash = await hashPassword(password);
}, 60000);

beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}),
        Tenant.deleteMany({}),
        RefreshToken.deleteMany({}),
    ]);
});

afterEach(() => {
    vi.restoreAllMocks();
});

afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
        await mongoServer.stop();
    }
    for (const key of jwtEnvKeys) {
        if (originalJwtEnv[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = originalJwtEnv[key];
        }
    }
});

describe('common login flow for database roles', () => {
    it.each([
        [UserRole.SUPER_ADMIN, null],
        [UserRole.TENANT_ADMIN, 'inactive-tenant'],
        [UserRole.SUPERVISOR, 'missing-tenant'],
        [UserRole.AGENT, 'missing-tenant'],
        [UserRole.CUSTOMER, 'missing-tenant'],
    ])('authenticates active %s accounts using their stored password hash', async (role, tenantStatus) => {
        const tenantId = tenantStatus ? new mongoose.Types.ObjectId() : null;
        if (tenantStatus === 'inactive-tenant') {
            await Tenant.create({
                _id: tenantId,
                name: 'Inactive test tenant',
                slug: 'inactive-test-tenant',
                isActive: false,
            });
        }

        const email = `${role}@example.test`;
        const user = await User.create({
            name: 'Test User',
            email,
            password: passwordHash,
            role,
            tenantId,
            isActive: true,
        });
        const findTenant = vi.spyOn(Tenant, 'findById');

        const result = await login({
            email: ` ${email.toUpperCase()} `,
            password,
        });

        expect(result.user).toMatchObject({
            id: user._id.toString(),
            email,
            role,
            tenantId: tenantId ? tenantId.toString() : null,
            isActive: true,
        });
        expect(result.accessToken).toEqual(expect.any(String));
        expect(result.refreshToken).toEqual(expect.any(String));
        expect(findTenant).not.toHaveBeenCalled();

        const storedRefreshToken = await RefreshToken.findOne({
            tokenHash: hashToken(result.refreshToken),
        });
        expect(storedRefreshToken).toMatchObject({
            userId: user._id,
            tenantId,
        });
    });

    it('continues to reject inactive user accounts', async () => {
        await User.create({
            name: 'Inactive User',
            email: 'inactive@example.test',
            password: passwordHash,
            role: UserRole.AGENT,
            tenantId: new mongoose.Types.ObjectId(),
            isActive: false,
        });

        await expect(login({
            email: 'inactive@example.test',
            password,
        })).rejects.toThrow('Your account has been deactivated');
    });

    it('does not require a company identifier for ambiguous matching accounts', async () => {
        await Promise.all([
            User.create({
                name: 'First Tenant User',
                email: 'shared@example.test',
                password: passwordHash,
                role: UserRole.AGENT,
                tenantId: new mongoose.Types.ObjectId(),
                isActive: true,
            }),
            User.create({
                name: 'Second Tenant User',
                email: 'shared@example.test',
                password: passwordHash,
                role: UserRole.AGENT,
                tenantId: new mongoose.Types.ObjectId(),
                isActive: true,
            }),
        ]);

        await expect(login({
            email: 'shared@example.test',
            password,
        })).rejects.toThrow('Invalid email or password');
        expect(await RefreshToken.countDocuments()).toBe(0);
    });
});
