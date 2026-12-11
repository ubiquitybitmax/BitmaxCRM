import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'customer-1', name: 'Customer One' } }),
}));

const socketState = vi.hoisted(() => {
  const handlers = {};
  return {
    handlers,
    socket: {
      on: (event, handler) => { handlers[event] = handler; },
      off: (event) => { delete handlers[event]; },
    },
  };
});

vi.mock('../hooks/useSocket', () => ({
  useSocket: () => ({
    socket: socketState.socket,
    connected: false,
    connectionError: 'Reconnecting…',
    sendMessage: vi.fn(),
    startTyping: vi.fn(),
    stopTyping: vi.fn(),
    markRead: vi.fn(),
  }),
}));

vi.mock('../services/support.service', () => ({
  customerTicketService: {
    get: vi.fn(),
    conversation: vi.fn(),
    messages: vi.fn(),
    updateStatus: vi.fn(),
  },
  agentService: {},
  supervisorService: {},
}));

import { TicketConversation } from '../features/support/TicketConversation';
import { customerTicketService } from '../services/support.service';

const initialTicket = {
  id: 'ticket-1',
  subject: 'Unable to sign in',
  description: 'Sign-in fails.',
  ticketNumber: 'TKT-123',
  status: 'open',
  priority: 'medium',
  assignedAgentId: { id: 'agent-1', name: 'Support Agent 2' },
  conversationId: 'conversation-1',
  updatedAt: '2026-12-09T10:00:00.000Z',
};

function renderChat() {
  return render(
    <MemoryRouter initialEntries={['/customer/chat?ticketId=ticket-1']}>
      <TicketConversation role="customer" />
    </MemoryRouter>,
  );
}

describe('customer ticket status prompt', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(socketState.handlers).forEach((key) => delete socketState.handlers[key]);
    customerTicketService.get.mockResolvedValue({ ticket: initialTicket });
    customerTicketService.conversation.mockResolvedValue({
      conversation: { id: 'conversation-1', ticketId: 'ticket-1' },
    });
    customerTicketService.messages.mockResolvedValue({
      messages: [{
        id: 'agent-reply-1',
        senderRole: 'agent',
        senderName: 'Support Agent',
        content: 'Please try signing in again.',
        createdAt: '2026-12-09T10:01:00.000Z',
      }],
    });
  });

  it.each([
    { status: 'pending', button: 'I still need help', feedback: 'remains pending' },
    { status: 'resolved', button: 'Mark resolved', feedback: 'now resolved' },
  ])('lets the customer mark an agent-replied ticket $status', async ({ status, button, feedback }) => {
    customerTicketService.updateStatus.mockResolvedValue({
      ticket: {
        ...initialTicket,
        status,
        updatedAt: '2026-12-09T10:02:00.000Z',
      },
    });
    renderChat();

    await screen.findByRole('heading', { name: 'Did this reply resolve your issue?' });
    fireEvent.click(screen.getByRole('button', { name: button }));

    await waitFor(() => {
      expect(customerTicketService.updateStatus).toHaveBeenCalledWith('ticket-1', status);
    });
    expect(await screen.findByRole('status')).toHaveTextContent(feedback);
    expect(screen.queryByRole('heading', { name: 'Did this reply resolve your issue?' })).toBeNull();
  });

  it('does not show the prompt before an agent replies', async () => {
    customerTicketService.messages.mockResolvedValue({ messages: [] });
    renderChat();

    await screen.findByRole('heading', { name: 'Unable to sign in' });
    expect(screen.queryByRole('heading', { name: 'Did this reply resolve your issue?' })).toBeNull();
  });

  it('shows the assigned agent and hides legacy automated bot replies', async () => {
    customerTicketService.messages.mockResolvedValue({
      messages: [
        {
          id: 'assignment-1',
          senderRole: 'system',
          senderName: 'System',
          content: 'Your ticket has been assigned to Support Agent 2. You can now chat with your support agent.',
          createdAt: '2026-12-09T10:00:30.000Z',
        },
        {
          id: 'old-bot-1',
          senderRole: 'system',
          senderName: 'Bitmax Support Bot',
          content: 'Thanks for contacting support. I can help with account access.',
          createdAt: '2026-12-09T10:00:40.000Z',
        },
      ],
    });
    renderChat();

    expect(await screen.findByText('Assigned support agent: Support Agent 2')).toBeInTheDocument();
    expect(screen.getByText('Your ticket has been assigned to Support Agent 2. You can now chat with your support agent.')).toBeInTheDocument();
    expect(screen.queryByText(/Thanks for contacting support/)).toBeNull();
  });

  it('shows a waiting state while the ticket has no assigned agent', async () => {
    customerTicketService.get.mockResolvedValue({
      ticket: { ...initialTicket, assignedAgentId: null },
    });
    customerTicketService.messages.mockResolvedValue({ messages: [] });
    renderChat();

    expect(await screen.findByText(/Waiting for an available support agent/)).toHaveTextContent(
      'Waiting for an available support agent',
    );
  });

  it('renders agent replies as soon as the conversation socket receives them', async () => {
    customerTicketService.messages.mockResolvedValue({ messages: [] });
    renderChat();

    await screen.findByRole('heading', { name: initialTicket.subject });
    await waitFor(() => expect(socketState.handlers['message:new']).toBeTypeOf('function'));
    act(() => {
      socketState.handlers['message:new']({
        conversationId: 'conversation-1',
        message: {
          id: 'agent-live-1',
          senderId: 'agent-2',
          senderRole: 'agent',
          senderName: 'Support Agent 2',
          content: 'I can help with that now.',
          createdAt: '2026-12-09T10:01:00.000Z',
        },
      });
    });

    expect(await screen.findByText('I can help with that now.')).toBeInTheDocument();
  });

  it('loads every page of the selected conversation history', async () => {
    customerTicketService.messages.mockImplementation(async (_ticketId, { page }) => ({
      messages: [{
        id: `history-${page}`,
        senderRole: 'customer',
        senderId: 'customer-1',
        content: `History page ${page}`,
        createdAt: `2026-12-09T10:0${page}:00.000Z`,
      }],
      pagination: { pages: 2 },
    }));
    renderChat();

    expect(await screen.findByText('History page 1')).toBeInTheDocument();
    expect(await screen.findByText('History page 2')).toBeInTheDocument();
    expect(customerTicketService.messages).toHaveBeenNthCalledWith(
      2,
      'ticket-1',
      { page: 2, limit: 100 },
    );
  });
});
