import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TicketConversation } from '../../features/support/TicketConversation';
import { agentService } from '../../services/support.service';
import { getItems, getTicketId, formatDate } from '../../features/support/support.utils';
import { EmptyState } from '../../components/common/EmptyState';

export function Conversations() {
  return <AgentConversations />;
}

export function AgentConversations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTicketId = searchParams.get('ticketId');
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshTickets = useCallback(async () => {
    try {
      setTickets(await agentService.tickets({ page: 1, limit: 100 }));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load conversations.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    agentService.tickets({ page: 1, limit: 100 }).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load conversations.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleAssignmentChange = () => { void refreshTickets(); };
    window.addEventListener('crm:agent-ticket-updated', handleAssignmentChange);
    return () => window.removeEventListener('crm:agent-ticket-updated', handleAssignmentChange);
  }, [refreshTickets]);

  return (
    <div>
      <div className="page-header">
        <h1>Customer Conversations</h1>
        <p>Choose an assigned ticket to open its private customer conversation.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="agent-conversation-workspace" aria-label="Assigned customer conversations">
        <aside className="agent-conversation-list" aria-label="Assigned tickets">
          <div className="agent-conversation-list-header">
            <h2>Assigned tickets</h2>
            <span>{getItems(tickets).length}</span>
          </div>
          {loading ? (
            <p className="support-state" role="status">Loading assigned tickets…</p>
          ) : !getItems(tickets).length ? (
            <EmptyState title="No conversations assigned" message="New tickets assigned to you will appear here." />
          ) : (
            <ul className="agent-conversation-ticket-list">
              {getItems(tickets).map((ticket) => {
                const id = getTicketId(ticket);
                const customerName = ticket.customerId?.name || ticket.customer?.name || 'Customer';
                const preview = ticket.lastMessage?.content || ticket.description || 'No messages yet';
                const unreadCount = Number(ticket.unreadCount || 0);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className={`agent-conversation-ticket${String(selectedTicketId) === id ? ' is-selected' : ''}`}
                      aria-current={String(selectedTicketId) === id ? 'true' : undefined}
                      onClick={() => setSearchParams({ ticketId: id })}
                    >
                      <span className="agent-conversation-ticket-topline">
                        <strong>{customerName}</strong>
                        {unreadCount > 0 && <span className="agent-ticket-unread" aria-label={`${unreadCount} unread messages`}>{unreadCount}</span>}
                      </span>
                      <span className="agent-conversation-ticket-number">{ticket.ticketNumber || 'Ticket'}</span>
                      <span className="agent-conversation-ticket-subject">{ticket.subject || 'Support request'}</span>
                      <span className="agent-conversation-ticket-preview">{preview}</span>
                      <span className="agent-conversation-ticket-footer">
                        <span className={`status-pill status-${ticket.status}`}>{String(ticket.status || 'new').replaceAll('_', ' ')}</span>
                        <time dateTime={ticket.lastMessage?.createdAt || ticket.updatedAt}>
                          {formatDate(ticket.lastMessage?.createdAt || ticket.updatedAt)}
                        </time>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
        <div className="agent-conversation-panel" aria-label="Selected conversation">
          {selectedTicketId ? (
            <TicketConversation
              key={selectedTicketId}
              ticketId={selectedTicketId}
              role="agent"
              onClose={() => setSearchParams({})}
            />
          ) : (
            <EmptyState title="Select a conversation" message="Select an assigned ticket on the left to view its messages." />
          )}
        </div>
      </section>
    </div>
  );
}
