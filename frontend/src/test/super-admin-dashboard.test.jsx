import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const services = vi.hoisted(() => ({
  dashboardStats: vi.fn(),
  activity: vi.fn(),
  settings: vi.fn(),
}));

vi.mock('../services/support.service', () => ({
  superAdminService: services,
}));

vi.mock('../hooks/useWorkspaceRevision', () => ({
  useWorkspaceRevision: () => 0,
}));

import { SuperAdminDashboard } from '../pages/super-admin/Dashboard';

afterEach(() => vi.clearAllMocks());

describe('super-admin dashboard', () => {
  it('renders API metrics, activity-based charts, health, and filters activity rows', async () => {
    const now = new Date().toISOString();
    services.dashboardStats.mockResolvedValue({
      totalCompanies: 13,
      totalTenantAdmins: 17,
      totalAgents: 29,
      totalSupervisors: 7,
      totalCustomers: 211,
      totalTickets: 347,
    });
    services.activity.mockResolvedValue({
      activity: [
        {
          id: 'ticket-event',
          type: 'ticket_updated',
          at: now,
          tenant: 'Acme Support',
          actor: 'Riley Agent',
          detail: 'Ticket updated',
        },
        {
          id: 'company-event',
          type: 'company_created',
          at: now,
          tenant: 'Northstar',
          actor: 'Platform Admin',
          detail: 'Company onboarded',
        },
      ],
    });
    services.settings.mockResolvedValue({
      settings: {
        databaseConnected: true,
        emailDeliveryConfigured: false,
      },
    });

    render(
      <MemoryRouter>
        <SuperAdminDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Welcome back, Platform Administrator')).toBeInTheDocument();
    for (const metric of [13, 17, 29, 7, 211, 347]) {
      expect(screen.getByText(String(metric))).toBeInTheDocument();
    }
    expect(screen.getByRole('img', { name: 'Ticket updates chart' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Platform health' })).toHaveLength(1);
    expect(screen.queryByRole('img', { name: 'Platform activity chart' })).not.toBeInTheDocument();
    expect(screen.getByText('Platform agent')).toBeInTheDocument();
    expect(screen.getByText('Platform agent service is operational')).toBeInTheDocument();
    expect(screen.getByText('Screen sharing')).toBeInTheDocument();
    expect(screen.getByText('Screen sharing service is operational')).toBeInTheDocument();
    expect(screen.getByText('Email delivery is not configured')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by company' }), {
      target: { value: 'Northstar' },
    });
    expect(await screen.findByText('Company onboarded')).toBeInTheDocument();
    expect(screen.queryByText('Ticket updated')).not.toBeInTheDocument();
  });
});
