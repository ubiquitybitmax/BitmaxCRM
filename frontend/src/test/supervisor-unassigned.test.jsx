import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const services = vi.hoisted(() => ({
  unassigned: vi.fn(),
  teamMembers: vi.fn(),
  assign: vi.fn(),
  agentUnassigned: vi.fn(),
}));

vi.mock('../services/support.service', () => ({
  supervisorService: services,
  agentService: { unassigned: services.agentUnassigned },
}));

import { SupervisorUnassigned } from '../pages/supervisor/Unassigned';
import { AgentUnassigned } from '../pages/agent/Unassigned';

afterEach(() => vi.clearAllMocks());

describe('supervisor unassigned ticket assignment', () => {
  it('disables assignment when the supervisor has no team agents', async () => {
    services.unassigned.mockResolvedValue({
      tickets: [{
        id: 'ticket-1',
        ticketNumber: 'TKT-101',
        subject: 'Support request',
        status: 'new',
        priority: 'medium',
        assignedAgentId: null,
        createdAt: '2026-12-10T00:00:00.000Z',
      }],
    });
    services.teamMembers.mockResolvedValue({ members: [] });

    render(
      <MemoryRouter>
        <SupervisorUnassigned />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('option', { name: 'No team agents assigned' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('labels real team agents and assigns the selected available agent', async () => {
    services.unassigned.mockResolvedValue({
      tickets: [{
        id: 'ticket-1',
        ticketNumber: 'TKT-101',
        subject: 'Support request',
        status: 'new',
        priority: 'medium',
        assignedAgentId: null,
        createdAt: '2026-12-10T00:00:00.000Z',
      }],
    });
    services.teamMembers.mockResolvedValue({
      members: [
        { id: 'agent-1', name: 'Asha', role: 'agent', status: 'available', isActive: true },
        { id: 'agent-2', name: 'Ben', role: 'agent', status: 'busy', isActive: true },
      ],
    });
    services.assign.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <SupervisorUnassigned />
      </MemoryRouter>,
    );

    const select = await screen.findByRole('combobox', { name: 'Assign ticket to agent' });
    expect(screen.queryByRole('columnheader', { name: /assigned agent/i })).not.toBeInTheDocument();
    const agentOne = within(select).getByRole('option', { name: 'Agent 1 — Asha (available)' });
    const agentTwo = within(select).getByRole('option', { name: 'Agent 2 — Ben (busy)' });
    expect(agentOne).toBeEnabled();
    expect(agentTwo).toBeDisabled();

    fireEvent.change(select, { target: { value: 'agent-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }));

    await waitFor(() => expect(services.assign).toHaveBeenCalledWith('ticket-1', 'agent-1'));
    expect(services.unassigned).toHaveBeenCalledTimes(2);
  });

  it('hides the assigned-agent column in the agent unassigned queue too', async () => {
    services.agentUnassigned.mockResolvedValue({
      tickets: [{
        id: 'ticket-agent-1',
        ticketNumber: 'TKT-102',
        subject: 'Another support request',
        status: 'new',
        priority: 'low',
        createdAt: '2026-12-10T00:00:00.000Z',
      }],
    });

    render(<AgentUnassigned />);

    expect(await screen.findByText('TKT-102')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /assigned agent/i })).not.toBeInTheDocument();
  });
});
