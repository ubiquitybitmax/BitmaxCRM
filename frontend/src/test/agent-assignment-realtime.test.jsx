import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const realtime = vi.hoisted(() => {
  const handlers = {};
  return {
    handlers,
    socket: {
      on: (event, handler) => { handlers[event] = handler; },
      off: (event) => { delete handlers[event]; },
    },
    listTickets: vi.fn(),
    getTicket: vi.fn(),
    getMessages: vi.fn(),
  };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'agent-1', name: 'Support Agent 2', role: 'agent' },
    logout: vi.fn(),
  }),
}));

vi.mock('../hooks/useSocket', () => ({
  useSocket: () => ({
    socket: realtime.socket,
    connected: false,
    connectionError: 'Reconnecting…',
    sendMessage: vi.fn(),
    startTyping: vi.fn(),
    stopTyping: vi.fn(),
    markRead: vi.fn(),
  }),
}));

vi.mock('../services/support.service', () => ({
  customerTicketService: {},
  agentService: {
    tickets: realtime.listTickets,
    ticket: realtime.getTicket,
    messages: realtime.getMessages,
    stats: vi.fn(),
  },
  supervisorService: {},
}));

import { AgentConversations } from '../pages/agent/Conversations';
import { DashboardLayout } from '../layouts/DashboardLayout';

describe('agent assignment real-time updates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(realtime.handlers).forEach((key) => delete realtime.handlers[key]);
    realtime.getTicket.mockImplementation(async (ticketId) => ({
      ticket: {
        id: ticketId,
        ticketNumber: ticketId === 'ticket-1' ? 'TKT-ONE' : 'TKT-TWO',
        subject: ticketId === 'ticket-1' ? 'First issue' : 'Second issue',
        description: 'Customer request',
        status: 'open',
        priority: 'medium',
        assignedAgentId: { id: 'agent-1', name: 'Support Agent 2', status: 'available' },
        customerId: { id: ticketId === 'ticket-1' ? 'customer-1' : 'customer-2', name: ticketId === 'ticket-1' ? 'Customer One' : 'Customer Two' },
        conversationId: ticketId === 'ticket-1' ? 'conversation-1' : 'conversation-2',
      },
    }));
    realtime.getMessages.mockImplementation(async (ticketId) => ({
      messages: [{
        id: `${ticketId}-message`,
        senderId: ticketId === 'ticket-1' ? 'customer-1' : 'customer-2',
        senderRole: 'customer',
        senderName: ticketId === 'ticket-1' ? 'Customer One' : 'Customer Two',
        content: ticketId === 'ticket-1' ? 'First conversation history' : 'Second conversation history',
        createdAt: '2026-12-09T10:00:00.000Z',
      }],
    }));
  });

  it('notifies the assigned agent and refreshes the conversation list from Socket.IO', async () => {
    realtime.listTickets
      .mockResolvedValueOnce({ tickets: [] })
      .mockResolvedValueOnce({
        tickets: [{
          id: 'ticket-2',
          ticketNumber: 'TKT-20261209-ABCD',
          subject: 'Slow display',
          status: 'open',
          priority: 'medium',
          assignedAgentId: { id: 'agent-1', name: 'Support Agent 2' },
          createdAt: '2026-12-09T10:00:00.000Z',
        }],
      });

    render(
      <MemoryRouter initialEntries={['/agent/conversations']}>
        <Routes>
          <Route path="/agent" element={<DashboardLayout sidebarItems={[]} />}>
            <Route path="conversations" element={<AgentConversations />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('No conversations assigned')).toBeInTheDocument();
    await waitFor(() => expect(realtime.handlers['ticket:assigned']).toBeTypeOf('function'));

    act(() => {
      realtime.handlers['ticket:assigned']({
        ticketId: 'ticket-2',
        ticketNumber: 'TKT-20261209-ABCD',
      });
    });

    expect(await screen.findByText('TKT-20261209-ABCD')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('New ticket assigned: TKT-20261209-ABCD');
    expect(realtime.listTickets).toHaveBeenCalledTimes(2);
  });

  it('switches tickets without retaining messages from the previously selected conversation', async () => {
    realtime.listTickets.mockResolvedValue({
      tickets: [
        {
          id: 'ticket-1',
          ticketNumber: 'TKT-ONE',
          subject: 'First issue',
          status: 'open',
          customerId: { name: 'Customer One' },
          lastMessage: { content: 'First preview' },
          unreadCount: 1,
        },
        {
          id: 'ticket-2',
          ticketNumber: 'TKT-TWO',
          subject: 'Second issue',
          status: 'pending',
          customerId: { name: 'Customer Two' },
          lastMessage: { content: 'Second preview' },
          unreadCount: 0,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/agent/conversations']}>
        <Routes>
          <Route path="/agent" element={<DashboardLayout sidebarItems={[]} />}>
            <Route path="conversations" element={<AgentConversations />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const firstTicket = await screen.findByRole('button', { name: /Customer One.*TKT-ONE.*First issue/ });
    expect(firstTicket).toHaveTextContent('First preview');
    expect(firstTicket).toHaveTextContent('1');
    await screen.findByRole('button', { name: /Customer Two.*TKT-TWO.*Second issue/ });
    await act(async () => { firstTicket.click(); });
    expect(await screen.findByText('First conversation history')).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: /Customer Two.*TKT-TWO.*Second issue/ }).click();
    });
    expect(await screen.findByText('Second conversation history')).toBeInTheDocument();
    expect(screen.queryByText('First conversation history')).toBeNull();
    expect(realtime.getMessages).toHaveBeenNthCalledWith(1, 'ticket-1', { page: 1, limit: 100 });
    expect(realtime.getMessages).toHaveBeenNthCalledWith(2, 'ticket-2', { page: 1, limit: 100 });
  });

  it('renders customer messages live on the left and agent messages on the right', async () => {
    realtime.listTickets.mockResolvedValue({
      tickets: [{
        id: 'ticket-1',
        ticketNumber: 'TKT-ONE',
        subject: 'First issue',
        status: 'open',
        customerId: { name: 'Customer One' },
        lastMessage: { content: 'First preview' },
        unreadCount: 1,
      }],
    });

    render(
      <MemoryRouter initialEntries={['/agent/conversations']}>
        <Routes>
          <Route path="/agent" element={<DashboardLayout sidebarItems={[]} />}>
            <Route path="conversations" element={<AgentConversations />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const firstTicket = await screen.findByRole('button', { name: /Customer One.*TKT-ONE/ });
    fireEvent.click(firstTicket);
    await screen.findByText('First conversation history');

    act(() => {
      realtime.handlers['message:new']({
        conversationId: 'conversation-1',
        message: {
          id: 'customer-live-1',
          senderId: 'customer-1',
          senderRole: 'customer',
          senderName: 'Customer One',
          content: 'Live customer question',
          createdAt: '2026-12-09T10:01:00.000Z',
        },
      });
    });
    const customerMessage = await screen.findByText('Live customer question');
    expect(customerMessage.closest('article')).not.toHaveClass('chat-message-own');

    act(() => {
      realtime.handlers['message:new']({
        conversationId: 'conversation-1',
        message: {
          id: 'agent-live-1',
          senderId: 'agent-1',
          senderRole: 'agent',
          senderName: 'Support Agent 2',
          content: 'Live agent reply',
          createdAt: '2026-12-09T10:02:00.000Z',
        },
      });
    });
    const agentMessage = await screen.findByText('Live agent reply');
    expect(agentMessage.closest('article')).toHaveClass('chat-message-own');
  });
});
