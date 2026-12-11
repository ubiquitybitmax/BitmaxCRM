import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TicketConversation } from '../../features/support/TicketConversation';
import { TicketList } from '../../features/support/TicketList';
import { supervisorService } from '../../services/support.service';

export function Conversations() {
  return <SupervisorConversations />;
}

export function SupervisorConversations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTicketId = searchParams.get('ticketId');
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshTickets = useCallback(async () => {
    try {
      setTickets(await supervisorService.tickets({ page: 1, limit: 100 }));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load authorized conversations.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    supervisorService.tickets({ page: 1, limit: 100 }).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load authorized conversations.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    const handleTicketUpdate = () => { void refreshTickets(); };
    window.addEventListener('crm:supervisor-ticket-updated', handleTicketUpdate);
    return () => {
      active = false;
      window.removeEventListener('crm:supervisor-ticket-updated', handleTicketUpdate);
    };
  }, [refreshTickets]);

  return (
    <div>
      <div className="page-header">
        <h1>Team Conversations</h1>
        <p>Open conversation history for tickets in your authorized teams.</p>
      </div>
      {selectedTicketId ? (
        <TicketConversation ticketId={selectedTicketId} role="supervisor" onClose={() => setSearchParams({})} />
      ) : (
        <section className="section">
          <TicketList
            title="No team conversations"
            tickets={tickets}
            loading={loading}
            error={error}
            onOpen={(ticket) => setSearchParams({ ticketId: String(ticket.id || ticket._id) })}
          />
        </section>
      )}
    </div>
  );
}
