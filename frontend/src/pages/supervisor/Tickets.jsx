import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TicketList } from '../../features/support/TicketList';
import { supervisorService } from '../../services/support.service';

export function Tickets() {
  return <SupervisorTickets />;
}

export function SupervisorTickets() {
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const refreshTickets = useCallback(async () => {
    try {
      setTickets(await supervisorService.tickets({ page: 1, limit: 100 }));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load team tickets.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    supervisorService.tickets({ page: 1, limit: 100 }).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load team tickets.');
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
        <h1>Team Tickets</h1>
        <p>Tickets within your authorized teams.</p>
      </div>
      <section className="section">
        <TicketList
          title="No team tickets"
          tickets={tickets}
          loading={loading}
          error={error}
          onOpen={(ticket) => navigate(`/supervisor/conversations?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
        />
      </section>
    </div>
  );
}
