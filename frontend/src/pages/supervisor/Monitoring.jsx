import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { formatDate, getItems } from '../../features/support/support.utils';
import { supervisorService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Monitoring() {
  const revision = useWorkspaceRevision('crm:supervisor-ticket-updated');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshedAt, setRefreshedAt] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    let requestPending = false;
    const load = async (initial = false) => {
      if (requestPending) return;
      requestPending = true;
      try {
        const response = await supervisorService.monitoring();
        if (active) {
          setTickets(getItems(response));
          setRefreshedAt(new Date());
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message || 'Unable to load live team conversations.');
      } finally {
        requestPending = false;
        if (active && initial) setLoading(false);
      }
    };
    void load(true);
    const timer = window.setInterval(() => { void load(); }, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [revision]);

  if (loading) return <Loading message="Loading live conversations…" />;
  return (
    <div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {refreshedAt && (
        <div className="monitoring-refresh">
          Last refreshed: {formatDate(refreshedAt)}
        </div>
      )}
      <section className="section">
        {!tickets.length ? <EmptyState title="No active conversations" message="Active team conversations will appear here." /> : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead><tr><th>Ticket</th><th>Customer</th><th>Agent</th><th>Status</th><th>Latest message</th><th>Updated</th><th>Action</th></tr></thead>
              <tbody>
                {tickets.map((ticket) => {
                  const customer = ticket.customerId;
                  const agent = ticket.assignedAgent || ticket.assignedAgentId;
                  return (
                    <tr key={ticket.id || ticket._id}>
                      <td>{ticket.ticketNumber || '—'}</td>
                      <td>{customer?.name || customer?.email || 'Customer'}</td>
                      <td>{typeof agent === 'object' ? agent?.name || agent?.email || 'Unassigned' : 'Unassigned'}</td>
                      <td><span className={`status-pill status-${ticket.status}`}>{ticket.status || 'unknown'}</span></td>
                      <td>{ticket.lastMessage?.content || 'No messages yet'}</td>
                      <td>{formatDate(ticket.updatedAt)}</td>
                      <td>
                        <button
                          className="btn-secondary"
                          type="button"
                          onClick={() => navigate(`/supervisor/conversations?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
                        >
                          View chat
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
