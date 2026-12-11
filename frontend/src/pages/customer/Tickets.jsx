import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TicketList } from '../../features/support/TicketList';
import { customerTicketService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Tickets() {
  return <CustomerTickets />;
}

export function CustomerTickets() {
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const revision = useWorkspaceRevision('crm:customer-ticket-assigned');

  useEffect(() => {
    let active = true;
    customerTicketService.list({ page: 1, limit: 100 }).then((result) => {
      if (active) setResponse(result);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load tickets.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  return (
    <div>
      <div className="page-header">
        <h1>My Tickets</h1>
        <p>View your support tickets, status, and assigned agent.</p>
      </div>
      <section className="section">
        <TicketList
          title="No tickets yet"
          emptyMessage="Create a support ticket to start a conversation with our team."
          tickets={response}
          loading={loading}
          error={error}
          onOpen={(ticket) => navigate(`/customer/chat?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
        />
      </section>
    </div>
  );
}
