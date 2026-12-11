import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MyTickets } from '../pages/agent/MyTickets';
import { agentService } from '../services/support.service';

vi.mock('../services/support.service', () => ({
  agentService: {
    tickets: vi.fn(),
  },
}));

function renderMyTickets() {
  return render(
    <MemoryRouter>
      <MyTickets />
    </MemoryRouter>,
  );
}

describe('agent assigned ticket filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    agentService.tickets.mockResolvedValue([]);
  });

  it('requests assigned tickets filtered by status', async () => {
    renderMyTickets();
    await waitFor(() => {
      expect(agentService.tickets).toHaveBeenCalledWith({ page: 1, limit: 100 });
    });
    agentService.tickets.mockClear();

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Filter tickets by status' }))
        .getByRole('button', { name: 'Open' }),
    );

    await waitFor(() => {
      expect(agentService.tickets).toHaveBeenCalledWith({
        page: 1,
        limit: 100,
        status: 'open',
      });
    });
  });

  it('requests the selected custom date range including its end date', async () => {
    renderMyTickets();
    await waitFor(() => {
      expect(agentService.tickets).toHaveBeenCalledOnce();
    });
    agentService.tickets.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Filter assigned tickets by date' }));
    fireEvent.change(screen.getByLabelText('Start date'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.change(screen.getByLabelText('End date'), {
      target: { value: '2026-12-03' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply date range' }));

    await waitFor(() => {
      expect(agentService.tickets).toHaveBeenCalledWith({
        page: 1,
        limit: 100,
        startDate: new Date(2026, 11, 1).toISOString(),
        endDate: new Date(2026, 11, 4).toISOString(),
      });
    });
  });

  it('offers today and yesterday date presets', async () => {
    renderMyTickets();
    await waitFor(() => {
      expect(agentService.tickets).toHaveBeenCalledOnce();
    });
    agentService.tickets.mockClear();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    fireEvent.click(screen.getByRole('button', { name: 'Filter assigned tickets by date' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yesterday' }));

    await waitFor(() => {
      expect(agentService.tickets).toHaveBeenCalledWith({
        page: 1,
        limit: 100,
        startDate: yesterdayStart.toISOString(),
        endDate: todayStart.toISOString(),
      });
    });
  });
});
