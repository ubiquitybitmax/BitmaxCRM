import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { AppRoutes } from '../routes/AppRoutes';
import { authService } from '../services/auth.service';
vi.mock('../services/auth.service', async () => {
    const actual = await vi.importActual('../services/auth.service');
    return {
        ...actual,
        authService: {
            login: vi.fn(),
            refresh: vi.fn(),
            registerCustomer: vi.fn(),
            getMe: vi.fn(),
            logout: vi.fn(),
        },
    };
});
const mockedAuthService = vi.mocked(authService);
function CurrentPath() {
    const location = useLocation();
    return _jsx('output', { 'data-testid': 'current-path', children: location.pathname });
}
function renderAppAt(initialPath) {
    return render(_jsx(MemoryRouter, { initialEntries: [initialPath], children: _jsx(AuthProvider, { children: _jsxs('div', { children: [_jsx(AppRoutes, {}), _jsx(CurrentPath, {})] }) }) }));
}
describe('Frontend Authentication & Role Routing', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });
    afterEach(() => {
        cleanup();
    });
    it('redirects unauthenticated users from protected dashboard to /login', async () => {
        mockedAuthService.getMe.mockRejectedValueOnce(new Error('Unauthorized'));
        renderAppAt('/superadmin');
        expect(await screen.findByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
    });
    it.each([
        { role: 'super_admin', path: '/super-admin/dashboard' },
        { role: 'tenant_admin', path: '/tenant-admin/dashboard' },
        { role: 'supervisor', path: '/supervisor/dashboard' },
        { role: 'agent', path: '/agent/dashboard' },
        { role: 'customer', path: '/customer/dashboard' },
    ])('logs in $role via common /login form and redirects to role dashboard', async ({ role, path }) => {
        mockedAuthService.getMe.mockRejectedValueOnce(new Error('No session'));
        const userObj = {
            id: 'user-1',
            name: 'Test User',
            email: 'test@example.com',
            role,
            tenantId: role === 'super_admin' ? null : 'tenant-1',
        };
        mockedAuthService.login.mockResolvedValueOnce({
            success: true,
            message: 'Login successful',
            user: userObj,
        });
        const user = userEvent.setup();
        renderAppAt('/login');
        const emailInput = await screen.findByLabelText(/email address/i);
        const passwordInput = screen.getByLabelText(/^password$/i);
        await user.type(emailInput, 'test@example.com');
        await user.type(passwordInput, 'Password123!');
        await user.click(screen.getByRole('button', { name: /sign in/i }));
        await waitFor(() => {
            expect(screen.getByTestId('current-path')).toHaveTextContent(path);
        });
        expect(mockedAuthService.login).toHaveBeenCalledWith({
            email: 'test@example.com',
            password: 'Password123!',
        });
    });
    it.each(['/login', '/register'])('toggles password visibility on %s', async (path) => {
        mockedAuthService.getMe.mockRejectedValueOnce(new Error('No session'));
        const user = userEvent.setup();
        renderAppAt(path);
        const passwordInput = await screen.findByLabelText('Password');
        expect(passwordInput).toHaveAttribute('type', 'password');

        await user.click(screen.getByRole('button', { name: 'Show password' }));
        expect(passwordInput).toHaveAttribute('type', 'text');

        await user.click(screen.getByRole('button', { name: 'Hide password' }));
        expect(passwordInput).toHaveAttribute('type', 'password');
    });
    it('registers customers without asking for a company identifier', async () => {
        mockedAuthService.getMe.mockRejectedValueOnce(new Error('No session'));
        mockedAuthService.registerCustomer.mockResolvedValueOnce({ success: true });
        const user = userEvent.setup();
        renderAppAt('/register');

        await user.type(await screen.findByLabelText(/full name/i), 'Jane Doe');
        await user.type(screen.getByLabelText(/email address/i), 'jane@acme.com');
        await user.type(screen.getByLabelText('Password'), 'secret123');
        expect(screen.queryByLabelText(/company identifier/i)).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /create customer account/i }));

        await waitFor(() => {
            expect(mockedAuthService.registerCustomer).toHaveBeenCalledWith({
                name: 'Jane Doe',
                email: 'jane@acme.com',
                password: 'secret123',
            });
        });
        expect(await screen.findByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
    });
    it('does not ask for a company identifier when logging in', async () => {
        mockedAuthService.getMe.mockRejectedValueOnce(new Error('No session'));
        renderAppAt('/login');

        await screen.findByLabelText(/email address/i);
        expect(screen.queryByLabelText(/company identifier/i)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /belong to multiple companies/i })).not.toBeInTheDocument();
    });
    it('blocks unauthorized role access and redirects agent from /superadmin to /agent', async () => {
        mockedAuthService.getMe.mockResolvedValueOnce({
            id: 'agent-1',
            name: 'Agent One',
            email: 'agent@acme.com',
            role: 'agent',
            tenantId: 'tenant-1',
            status: 'available',
        });
        renderAppAt('/superadmin');
        expect(await screen.findByRole('heading', { name: /agent workspace/i })).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent(/access denied/i);
    });
    it('redirects already authenticated user visiting /login to their dashboard', async () => {
        mockedAuthService.getMe.mockResolvedValueOnce({
            id: 'cust-1',
            name: 'Customer One',
            email: 'cust@acme.com',
            role: 'customer',
            tenantId: 'tenant-1',
        });
        renderAppAt('/login');
        expect(await screen.findByRole('heading', { name: /customer support portal/i })).toBeInTheDocument();
    });
    it('preserves session on refresh and clears session on logout', async () => {
        mockedAuthService.getMe.mockResolvedValueOnce({
            id: 'sup-1',
            name: 'Sup One',
            email: 'sup@acme.com',
            role: 'supervisor',
            tenantId: 'tenant-1',
        });
        mockedAuthService.logout.mockResolvedValueOnce({
            success: true,
            message: 'Logout successful',
        });
        const user = userEvent.setup();
        renderAppAt('/supervisor');
        expect(await screen.findByRole('heading', { name: /supervisor dashboard/i })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /open account menu/i }));
        await user.click(screen.getByRole('button', { name: /logout/i }));
        await waitFor(() => {
            expect(screen.getByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
        });
    });
});
