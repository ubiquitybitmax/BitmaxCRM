import { afterEach, describe, expect, it, vi } from 'vitest';

const { createStaffAccount } = require('../../src/scripts/seedStaffAccounts.js');

afterEach(() => {
    vi.restoreAllMocks();
});

describe('staff account seeding', () => {
    it.each(['supervisor', 'agent'])('creates a new %s with a hashed password', async (role) => {
        const User = {
            findOne: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockResolvedValue({}),
        };
        const hashPassword = vi.fn().mockResolvedValue('stored-hash');
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});

        await expect(createStaffAccount({
            name: '  Test Staff  ',
            email: '  STAFF@EXAMPLE.COM ',
            password: 'configured-test-password',
            role,
            tenantId: 'tenant-1',
            User,
            hashPassword,
        })).resolves.toBe('created');

        expect(User.findOne).toHaveBeenCalledWith({
            email: 'staff@example.com',
            tenantId: 'tenant-1',
        });
        expect(hashPassword).toHaveBeenCalledWith('configured-test-password');
        expect(User.create).toHaveBeenCalledWith({
            name: 'Test Staff',
            email: 'staff@example.com',
            password: 'stored-hash',
            role,
            tenantId: 'tenant-1',
            isActive: true,
        });
        expect(log).toHaveBeenCalledWith(`Created: ${role} (staff@example.com)`);
        expect(log.mock.calls.flat().join(' ')).not.toContain('configured-test-password');
        expect(log.mock.calls.flat().join(' ')).not.toContain('stored-hash');
    });

    it.each(['supervisor', 'agent'])('updates the password for an existing %s', async (role) => {
        const existing = {
            role,
            name: 'Old Name',
            password: 'old-hash',
            isActive: false,
            save: vi.fn().mockResolvedValue(undefined),
        };
        const User = {
            findOne: vi.fn().mockResolvedValue(existing),
            create: vi.fn(),
        };
        const hashPassword = vi.fn().mockResolvedValue('updated-hash');
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});

        await expect(createStaffAccount({
            name: '  Updated Staff  ',
            email: 'STAFF@EXAMPLE.COM',
            password: 'new-configured-password',
            role,
            tenantId: 'tenant-1',
            User,
            hashPassword,
            updateExistingAccount: true,
        })).resolves.toBe('updated');

        expect(existing.name).toBe('Updated Staff');
        expect(existing.password).toBe('updated-hash');
        expect(existing.isActive).toBe(false);
        expect(existing.save).toHaveBeenCalledOnce();
        expect(User.create).not.toHaveBeenCalled();
        expect(log).toHaveBeenCalledWith(`Updated: ${role} (staff@example.com)`);
        expect(log.mock.calls.flat().join(' ')).not.toContain('new-configured-password');
        expect(log.mock.calls.flat().join(' ')).not.toContain('updated-hash');
    });

    it('does not overwrite an existing account assigned to another role', async () => {
        const existing = {
            role: 'tenant_admin',
            save: vi.fn(),
        };
        const User = {
            findOne: vi.fn().mockResolvedValue(existing),
            create: vi.fn(),
        };
        const hashPassword = vi.fn();

        await expect(createStaffAccount({
            name: 'Agent',
            email: 'agent@example.com',
            password: 'configured-test-password',
            role: 'agent',
            tenantId: 'tenant-1',
            User,
            hashPassword,
        })).rejects.toThrow('already exists with a different role');

        expect(hashPassword).not.toHaveBeenCalled();
        expect(existing.save).not.toHaveBeenCalled();
        expect(User.create).not.toHaveBeenCalled();
    });

    it('does not synchronize existing roles outside agent and supervisor by default', async () => {
        const existing = {
            role: 'tenant_admin',
            name: 'Existing Admin',
            password: 'existing-hash',
            save: vi.fn(),
        };
        const User = {
            findOne: vi.fn().mockResolvedValue(existing),
            create: vi.fn(),
        };
        const hashPassword = vi.fn();

        await expect(createStaffAccount({
            name: 'Updated Admin',
            email: 'admin@example.com',
            password: 'configured-test-password',
            role: 'tenant_admin',
            tenantId: 'tenant-1',
            User,
            hashPassword,
        })).resolves.toBe('existing');

        expect(existing.name).toBe('Existing Admin');
        expect(existing.password).toBe('existing-hash');
        expect(existing.save).not.toHaveBeenCalled();
        expect(hashPassword).not.toHaveBeenCalled();
        expect(User.create).not.toHaveBeenCalled();
    });
});
