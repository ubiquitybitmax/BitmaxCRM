import { useEffect, useState } from 'react';
import { TicketList } from '../../features/support/TicketList';
import { agentService } from '../../services/support.service';

export function Unassigned() {
  return <AgentUnassigned />;
}

export function AgentUnassigned() {
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    agentService.unassigned({ page: 1, limit: 100 }).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load eligible unassigned tickets.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Eligible Unassigned Tickets</h1>
        <p>Tickets you are authorized to view are listed here.</p>
      </div>
      <section className="section">
        <TicketList
          title="No eligible tickets"
          emptyMessage="There are no unassigned tickets available to you."
          tickets={tickets}
          loading={loading}
          error={error}
          showAssignedAgent={false}
        />
      </section>
    </div>
  );
}
