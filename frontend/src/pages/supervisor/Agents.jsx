import { useEffect, useState } from 'react';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { getItems } from '../../features/support/support.utils';
import { supervisorService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';

export function Agents() {
  return <SupervisorAgents />;
}

export function SupervisorAgents() {
  const revision = useWorkspaceRevision('crm:supervisor-ticket-updated');
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    supervisorService.teamMembers()
      .then((response) => {
        if (active) setAgents(getItems(response));
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load team agents.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading team agents…" />;
  return (
    <div>
      <div className="page-header">
        <h1>Agent Management</h1>
        <p>Agent accounts, availability, and assigned workload for your teams.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {!agents.length ? <EmptyState title="No team agents found" message="Active agents assigned to your teams will appear here." /> : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead><tr><th>Agent</th><th>Email</th><th>Availability</th><th>Active tickets</th></tr></thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.id || agent._id}>
                    <td>{agent.name || 'Agent'}</td>
                    <td>{agent.email || '—'}</td>
                    <td><span className={`status-pill status-${agent.status || 'offline'}`}>{agent.status || 'offline'}</span></td>
                    <td>{displayCountOfTwoAsOne(agent.activeTickets ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
