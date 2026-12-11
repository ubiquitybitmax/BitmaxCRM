import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NewConversation } from '../pages/customer/NewConversation';
import { TicketList } from '../features/support/TicketList';
import { customerTicketService } from '../services/support.service';

vi.mock('../services/support.service', () => ({
  customerTicketService: {
    create: vi.fn(),
  },
}));

function LocationOutput() {
  const location = useLocation();
  return <p>Destination: {location.pathname}{location.search}</p>;
}

function renderNewTicketForm() {
  return render(
    <MemoryRouter initialEntries={['/customer/new-conversation']}>
      <Routes>
        <Route path="/customer/new-conversation" element={<NewConversation />} />
        <Route path="/customer/chat" element={<LocationOutput />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Customer ticket creation UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('labels conversation actions as Chat', () => {
    render(
      <TicketList
        tickets={[{
          id: 'ticket-123',
          ticketNumber: 'TKT-123',
          subject: 'Cannot sign in',
          status: 'open',
          priority: 'high',
        }]}
        loading={false}
        error=""
        actionLabel="Chat"
        onOpen={() => {}}
      />,
    );

    expect(screen.getByRole('button', { name: 'Chat' })).toBeInTheDocument();
  });

  it('submits the ticket fields and navigates to its authenticated conversation', async () => {
    customerTicketService.create.mockResolvedValue({
      success: true,
      ticket: { id: 'ticket-123' },
    });
    const user = userEvent.setup();
    renderNewTicketForm();

    await user.type(screen.getByLabelText('Subject'), 'Cannot sign in');
    await user.type(screen.getByLabelText('Description'), 'The password reset link fails.');
    await user.selectOptions(screen.getByLabelText('Priority'), 'high');
    await user.click(screen.getByRole('button', { name: 'Submit ticket' }));

    await screen.findByText('Destination: /customer/chat?ticketId=ticket-123');
    expect(customerTicketService.create).toHaveBeenCalledWith({
      subject: 'Cannot sign in',
      description: 'The password reset link fails.',
      priority: 'high',
    });
  });

  it('shows API errors instead of claiming ticket creation succeeded', async () => {
    customerTicketService.create.mockRejectedValue(new Error('Ticket service unavailable'));
    renderNewTicketForm();

    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'Cannot sign in' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'The password reset link fails.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit ticket' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ticket service unavailable');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Submit ticket' })).toBeEnabled();
    });
  });
});
