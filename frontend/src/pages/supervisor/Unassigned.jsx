import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TicketList } from '../../features/support/TicketList';
import { supervisorService } from '../../services/support.service';
import { getItems } from '../../features/support/support.utils';

export function Unassigned() {
  return <SupervisorUnassigned />;
}

export function SupervisorUnassigned() {
  const [tickets, setTickets] = useState(null);
  const [members, setMembers] = useState([]);
  const [selectedAgents, setSelectedAgents] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingTicketId, setSavingTicketId] = useState('');
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [ticketResponse, memberResponse] = await Promise.all([
        supervisorService.unassigned({ page: 1, limit: 100 }),
        supervisorService.teamMembers(),
      ]);
      setTickets(ticketResponse);
      setMembers(getItems(memberResponse).filter((member) => (
        (member.role === 'agent' || !member.role) &&
        member.isActive !== false
      )).sort((left, right) => (
        String(left.name || left.email || '').localeCompare(String(right.name || right.email || ''))
      )));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load the unassigned queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const handleTicketUpdate = () => { void load(); };
    window.addEventListener('crm:supervisor-ticket-updated', handleTicketUpdate);
    return () => window.removeEventListener('crm:supervisor-ticket-updated', handleTicketUpdate);
  }, []);

  const assign = async (ticket) => {
    const ticketId = String(ticket.id || ticket._id);
    const agentId = selectedAgents[ticketId];
    if (!agentId) {
      return;
    }
    setSavingTicketId(ticketId);
    setError('');
    try {
      await supervisorService.assign(ticketId, agentId);
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Unable to assign this ticket.');
    } finally {
      setSavingTicketId('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Unassigned Ticket Queue</h1>
        <p>Assign tickets to an agent in your authorized teams. Only available agents can be selected.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        <TicketList
          title="Queue is clear"
          emptyMessage="There are no unassigned tickets for your teams."
          tickets={tickets}
          loading={loading}
          error=""
          showAssignedAgent={false}
          onOpen={(ticket) => navigate(`/supervisor/conversations?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
          actions={(ticket) => {
            const id = String(ticket.id || ticket._id);
            return (
              <span className="assignment-controls">
                <label className="sr-only" htmlFor={`agent-${id}`}>Assign ticket to agent</label>
                <select
                  id={`agent-${id}`}
                  value={selectedAgents[id] || ''}
                  onChange={(event) => setSelectedAgents((current) => ({ ...current, [id]: event.target.value }))}
                >
                  <option value="">
                    {members.length === 0
                      ? 'No team agents assigned'
                      : members.some((member) => member.status === 'available')
                        ? 'Select an agent'
                        : 'No available agents'}
                  </option>
                  {members.map((member, index) => (
                    <option
                      key={member.id || member._id}
                      value={member.id || member._id}
                      disabled={member.status !== 'available'}
                    >
                      {`Agent ${index + 1} — ${member.name || member.email} (${member.status || 'offline'})`}
                    </option>
                  ))}
                </select>
                <button
                  className="btn-primary"
                  type="button"
                  disabled={
                    savingTicketId === id ||
                    !members.some((member) => (
                      String(member.id || member._id) === selectedAgents[id] &&
                      member.status === 'available'
                    ))
                  }
                  onClick={() => void assign(ticket)}
                >
                  {savingTicketId === id ? 'Assigning…' : 'Assign'}
                </button>
              </span>
            );
          }}
        />
      </section>
    </div>
  );
}
