import { useCallback, useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { TicketConversation } from '../../features/support/TicketConversation';
import { TicketList } from '../../features/support/TicketList';
import { customerTicketService } from '../../services/support.service';

export function Chat() {
  return <CustomerChat />;
}

export function CustomerChat() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTicketId = searchParams.get('ticketId');
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshTickets = useCallback(async () => {
    try {
      setTickets(await customerTicketService.list({ page: 1, limit: 100 }));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load your conversations.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    customerTicketService.list({ page: 1, limit: 100 }).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load your conversations.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleAssignment = () => { void refreshTickets(); };
    window.addEventListener('crm:customer-ticket-assigned', handleAssignment);
    return () => window.removeEventListener('crm:customer-ticket-assigned', handleAssignment);
  }, [refreshTickets]);

  return (
    <div>
      <div className="page-header">
        <h1>Support conversations</h1>
        <p>Communicate with your support team securely in the CRM.</p>
      </div>
      {location.state?.emailNotificationQueued === false && (
        <div className="alert-warning" role="status">
          Your ticket was created, but its confirmation email could not be queued. Your ticket remains available here.
        </div>
      )}
      {selectedTicketId ? (
        <TicketConversation
          ticketId={selectedTicketId}
          role="customer"
          onClose={() => setSearchParams({})}
        />
      ) : (
        <section className="section">
          <TicketList
            title="No conversations yet"
            emptyMessage="Create a ticket to start a conversation."
            actionLabel="Chat"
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
