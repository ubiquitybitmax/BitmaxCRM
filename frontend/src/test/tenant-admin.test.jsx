import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const services = vi.hoisted(() => ({
  dashboardStats: vi.fn(),
  tickets: vi.fn(),
  customers: vi.fn(),
  staff: vi.fn(),
  createStaff: vi.fn(),
  updateStaffStatus: vi.fn(),
  profile: vi.fn(),
  updateProfile: vi.fn(),
}));

vi.mock('../services/support.service', () => ({
  tenantAdminService: services,
}));

import { getSidebarItems } from '../config/sidebarConfig';
import { TenantTickets } from '../pages/tenant-admin/Tickets';
import { TenantCustomers } from '../pages/tenant-admin/Customers';
import { Agents } from '../pages/tenant-admin/Agents';
import { Supervisors } from '../pages/tenant-admin/Supervisors';
import { Settings } from '../pages/tenant-admin/Settings';

afterEach(() => vi.clearAllMocks());

describe('tenant admin workspace', () => {
  it('keeps core tenant pages while removing unsupported workspace navigation', () => {
    const items = getSidebarItems('tenant_admin');
    const labels = items.map((item) => item.label);

    expect(labels).toContain('All Tickets');
    expect(labels).toContain('Customers');
    expect(labels).toContain('Agents');
    expect(labels).toContain('Supervisors');
    expect(labels).toContain('Tenant Profile');
    expect(labels).not.toContain('Teams');
    expect(labels).not.toContain('Ticket Assignment');
    expect(labels).not.toContain('Reports & Analytics');
    expect(labels).not.toContain('Conversations');
    expect(labels).not.toContain('Live Chat');
    expect(labels).not.toContain('Email Management');
  });

  it('loads tenant tickets and applies server-side status and text filters', async () => {
    services.tickets.mockResolvedValue({
      tickets: [{
        id: 'ticket-1',
        ticketNumber: 'TKT-101',
        subject: 'Routing issue',
        status: 'open',
        priority: 'high',
        customerId: { name: 'Taylor Customer' },
        createdAt: '2026-12-01T10:00:00.000Z',
      }],
      pagination: { page: 1, limit: 20, total: 1, pages: 1 },
    });

    render(<TenantTickets />);

    expect(await screen.findByText('TKT-101')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter tickets by status'), { target: { value: 'pending' } });
    await waitFor(() => expect(services.tickets).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending', page: 1, limit: 20 }),
    ));

    fireEvent.change(screen.getByLabelText('Search tickets'), { target: { value: 'Taylor' } });
    await waitFor(() => expect(services.tickets).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending', search: 'Taylor' }),
    ));
  });

  it('loads customers from the tenant customer API', async () => {
    services.customers.mockResolvedValue({
      customers: [{
        id: 'customer-1',
        name: 'Taylor Customer',
        email: 'taylor@example.test',
        status: 'active',
        totalTickets: 3,
        createdAt: '2026-12-01T10:00:00.000Z',
      }],
    });

    render(<TenantCustomers />);

    expect(await screen.findByText('Taylor Customer')).toBeInTheDocument();
    expect(screen.getByText('taylor@example.test')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(services.customers).toHaveBeenCalledOnce();
  });

  it.each([
    [Agents, 'agents', 'Agent'],
    [Supervisors, 'supervisors', 'Supervisor'],
  ])('allows tenant admins to create and deactivate %s', async (Page, role, noun) => {
    services.profile.mockResolvedValue({
      tenant: { features: { agentAssignment: true, supervisorCreation: true } },
    });
    services.staff.mockResolvedValue({
      staff: [{
        id: `${role}-1`,
        name: `Existing ${noun}`,
        email: 'existing@example.test',
        isActive: true,
        status: 'available',
        activeTickets: 2,
      }],
    });
    services.createStaff.mockResolvedValue({ success: true });
    services.updateStaffStatus.mockResolvedValue({ success: true });

    render(<Page />);

    expect(await screen.findByText(`Existing ${noun}`)).toBeInTheDocument();
    if (role === 'agents') {
      expect(within(screen.getByRole('row', { name: /Existing Agent/ })).getByText('1')).toBeInTheDocument();
    }
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: `New ${noun}` } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'new@example.test' } });
    fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'long-temporary-password' } });
    fireEvent.click(screen.getByRole('button', { name: `Add ${noun}` }));
    await waitFor(() => expect(services.createStaff).toHaveBeenCalledWith(role, {
      name: `New ${noun}`,
      email: 'new@example.test',
      password: 'long-temporary-password',
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(services.updateStaffStatus).toHaveBeenCalledWith(role, `${role}-1`, false));
  });

  it.each([
    [Agents, 'agentAssignment'],
    [Supervisors, 'supervisorCreation'],
  ])('hides %s creation when its tenant feature is disabled', async (Page, feature) => {
    services.profile.mockResolvedValue({
      tenant: { features: { [feature]: false } },
    });
    services.staff.mockResolvedValue({ staff: [] });

    render(<Page />);

    expect(await screen.findByText('Staff creation is disabled by your platform administrator.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    expect(services.createStaff).not.toHaveBeenCalled();
  });

  it('loads and saves the tenant profile', async () => {
    services.profile.mockResolvedValue({
      tenant: { name: 'Bitmax Support', slug: 'bitmax', domain: 'support.example.test' },
    });
    services.updateProfile.mockResolvedValue({
      tenant: { name: 'Updated Support', slug: 'bitmax', domain: 'support.example.test' },
    });

    render(<Settings />);

    expect(await screen.findByDisplayValue('Bitmax Support')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tenant name'), { target: { value: 'Updated Support' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => expect(services.updateProfile).toHaveBeenCalledWith({
      name: 'Updated Support',
      domain: 'support.example.test',
    }));
    expect(await screen.findByRole('status')).toHaveTextContent('Tenant profile saved.');
  });
});
