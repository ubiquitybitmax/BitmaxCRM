import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { useState } from 'react';

const services = vi.hoisted(() => ({
  stats: vi.fn(),
  teams: vi.fn(),
  teamMembers: vi.fn(),
  tickets: vi.fn(),
}));

vi.mock('../services/support.service', () => ({
  supervisorService: services,
}));

import { SupervisorDashboard } from '../pages/supervisor/Dashboard';
import { Team } from '../pages/supervisor/Team';

function AvailabilityHarness() {
  const [availability, setAvailability] = useState('active');

  return (
    <>
      <button
        type="button"
        onClick={() => setAvailability((current) => current === 'active' ? 'busy' : 'active')}
      >
        Toggle availability
      </button>
      <Outlet context={{ availability }} />
    </>
  );
}

afterEach(() => vi.clearAllMocks());

describe('Supervisor dashboard', () => {
  it('refreshes dashboard data when a team ticket changes in real time', async () => {
    services.stats.mockResolvedValue({ stats: { totalTickets: 1 } });
    services.teamMembers.mockResolvedValue({ members: [] });
    services.tickets
      .mockResolvedValueOnce({ tickets: [] })
      .mockResolvedValueOnce({ tickets: [{
        id: 'ticket-live',
        ticketNumber: 'TKT-LIVE',
        subject: 'Realtime ticket',
        status: 'open',
      }] });

    render(
      <MemoryRouter initialEntries={['/supervisor']}>
        <Routes>
          <Route path="/supervisor" element={<AvailabilityHarness />}>
            <Route index element={<SupervisorDashboard />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('No team tickets')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new CustomEvent('crm:supervisor-ticket-updated'));
    });

    expect(await screen.findByText('TKT-LIVE')).toBeInTheDocument();
    await waitFor(() => expect(services.stats).toHaveBeenCalledTimes(2));
    expect(services.teamMembers).toHaveBeenCalledTimes(2);
    expect(services.tickets).toHaveBeenCalledTimes(2);
  });

  it('loads dashboard data and reflects active/busy mode in the available KPI', async () => {
    services.stats.mockResolvedValue({
      success: true,
      stats: {
        totalAgents: 1,
        availableAgents: 1,
        busyAgents: 0,
        offlineAgents: 0,
        totalTickets: 10,
        unassignedTickets: 2,
        openTickets: 3,
        pendingTickets: 4,
        resolvedTickets: 1,
      },
    });
    services.teamMembers.mockResolvedValue({
      success: true,
      members: [{ id: 'agent-1', name: 'Team Agent', status: 'available', activeTickets: 2 }],
    });
    services.tickets.mockResolvedValue({
      success: true,
      tickets: [{
        id: 'ticket-1',
        ticketNumber: 'TKT-101',
        subject: 'Customer cannot sign in',
        status: 'open',
        priority: 'high',
        assignedAgentId: { name: 'Team Agent' },
        createdAt: '2026-12-09T10:00:00.000Z',
      }],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });

    render(
      <MemoryRouter initialEntries={['/supervisor']}>
        <Routes>
          <Route path="/supervisor" element={<AvailabilityHarness />}>
            <Route index element={<SupervisorDashboard />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('TKT-101')).toBeTruthy();
    expect(screen.getByText('Customer cannot sign in')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getAllByText('Team Agent')).toHaveLength(2);
    const availableCard = screen.getByText('Available').closest('.stat-card');
    const busyCard = screen.getByText('Busy').closest('.stat-card');
    expect(within(availableCard).getByText('1')).toBeInTheDocument();
    expect(within(busyCard).getByText('0')).toBeInTheDocument();
    const tables = screen.getAllByRole('table');
    const agentRow = within(tables[tables.length - 1]).getByText('Team Agent').closest('tr');
    expect(within(agentRow).getByText('Active')).toBeInTheDocument();
    expect(within(agentRow).getByText('0')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle availability' }));
    expect(within(availableCard).getByText('0')).toBeInTheDocument();
    expect(within(busyCard).getByText('1')).toBeInTheDocument();
    expect(within(agentRow).getByText('Busy')).toBeInTheDocument();
    expect(within(agentRow).getByText('1')).toBeInTheDocument();

    expect(services.tickets).toHaveBeenCalledWith({ page: 1, limit: 5 });
  });

  it('syncs team member availability and workload with the navbar mode', async () => {
    services.teams.mockResolvedValue({ teams: [] });
    services.teamMembers.mockResolvedValue({
      members: [{ id: 'agent-1', name: 'Team Agent', email: 'agent@example.com', status: 'offline', activeTickets: 9 }],
    });

    render(
      <MemoryRouter initialEntries={['/supervisor']}>
        <Routes>
          <Route path="/supervisor" element={<AvailabilityHarness />}>
            <Route index element={<Team />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Active')).toBeInTheDocument();
    const memberRow = screen.getByText('Team Agent').closest('tr');
    expect(within(memberRow).getByText('0')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle availability' }));
    expect(within(memberRow).getByText('Busy')).toBeInTheDocument();
    expect(within(memberRow).getByText('1')).toBeInTheDocument();
  });
});
