import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TicketList } from '../../features/support/TicketList';
import { customerTicketService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function History() {
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const revision = useWorkspaceRevision('crm:customer-ticket-assigned');

  useEffect(() => {
    let active = true;
    customerTicketService.list({ page: 1, limit: 100 }).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load conversation history.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  return (
    <div>
      <div className="page-header">
        <h1>Conversation History</h1>
        <p>Reopen any of your support ticket conversations.</p>
      </div>
      <section className="section">
        <TicketList
          title="No conversation history"
          tickets={tickets}
          loading={loading}
          error={error}
          onOpen={(ticket) => navigate(`/customer/chat?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
        />
      </section>
    </div>
  );
}
