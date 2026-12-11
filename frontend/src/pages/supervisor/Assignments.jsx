import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TicketList } from '../../features/support/TicketList';
import { supervisorService } from '../../services/support.service';
import { getItems } from '../../features/support/support.utils';

export function Assignments() {
  const [tickets, setTickets] = useState(null);
  const [members, setMembers] = useState([]);
  const [selectedAgents, setSelectedAgents] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const [ticketResponse, memberResponse] = await Promise.all([
        supervisorService.tickets({ page: 1, limit: 100 }),
        supervisorService.teamMembers(),
      ]);
      setTickets(ticketResponse);
      setMembers(getItems(memberResponse).filter((member) => (
        (member.role === 'agent' || !member.role) &&
        member.isActive !== false
      )).sort((left, right) => (
        String(left.name || left.email || '').localeCompare(String(right.name || right.email || ''))
      )));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load team assignments.');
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

  const reassign = async (ticket) => {
    const ticketId = String(ticket.id || ticket._id);
    const agentId = selectedAgents[ticketId];
    if (!agentId) {
      setError('Choose an agent before changing this assignment.');
      return;
    }
    setSavingId(ticketId);
    try {
      await supervisorService.reassign(ticketId, agentId);
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Unable to reassign this ticket.');
    } finally {
      setSavingId('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Ticket Assignments</h1>
        <p>Review and reassign tickets within your authorized teams.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        <TicketList
          title="No team tickets"
          tickets={tickets}
          loading={loading}
          error=""
          onOpen={(ticket) => navigate(`/supervisor/conversations?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
          actions={(ticket) => {
            const id = String(ticket.id || ticket._id);
            if (!ticket.assignedAgentId) return null;
            return (
              <span className="assignment-controls">
                <label className="sr-only" htmlFor={`reassign-${id}`}>Reassign ticket</label>
                <select id={`reassign-${id}`} value={selectedAgents[id] || ''}
                  onChange={(event) => setSelectedAgents((current) => ({ ...current, [id]: event.target.value }))}>
                  <option value="">Choose agent</option>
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
                <button className="btn-secondary" type="button" disabled={savingId === id} onClick={() => void reassign(ticket)}>
                  {savingId === id ? 'Saving…' : 'Reassign'}
                </button>
              </span>
            );
          }}
        />
      </section>
    </div>
  );
}
