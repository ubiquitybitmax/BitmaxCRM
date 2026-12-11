import { useEffect, useState } from 'react';
import { FiActivity, FiCheckCircle, FiClock, FiTag } from 'react-icons/fi';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { getItems, getPayload } from '../../features/support/support.utils';
import { supervisorService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';

export function Performance() {
  return <SupervisorPerformance />;
}

export function SupervisorPerformance() {
  const revision = useWorkspaceRevision('crm:supervisor-ticket-updated');
  const [summary, setSummary] = useState(null);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    supervisorService.performance()
      .then((response) => {
        if (!active) return;
        const payload = getPayload(response);
        setSummary(payload.summary || {});
        setAgents(getItems(response, ['performance', 'agents']));
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load team performance.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading team performance…" />;
  return (
    <div>
      <div className="page-header">
        <h1>Performance Reports</h1>
        <p>Ticket volume and resolution metrics for agents in your teams.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Team agents" value={displayCountOfTwoAsOne(summary?.totalAgents ?? agents.length)} icon={<FiActivity />} color="blue" />
        <StatCard title="Total tickets" value={summary?.totalTickets ?? 0} icon={<FiTag />} color="purple" />
        <StatCard title="Active tickets" value={displayCountOfTwoAsOne(summary?.activeTickets ?? 0)} icon={<FiClock />} color="yellow" />
        <StatCard title="Resolved tickets" value={summary?.resolvedTickets ?? 0} icon={<FiCheckCircle />} color="green" />
      </div>
      <section className="section">
        {!agents.length ? <EmptyState title="No performance data" message="Team ticket metrics will appear when agents have assigned tickets." /> : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead><tr><th>Agent</th><th>Status</th><th>Total tickets</th><th>Active</th><th>Resolved</th><th>Average resolution</th></tr></thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.id || agent._id}>
                    <td>{agent.name || agent.email || 'Agent'}</td>
                    <td><span className={`status-pill status-${agent.status || 'offline'}`}>{agent.status || 'offline'}</span></td>
                    <td>{agent.totalTickets ?? 0}</td>
                    <td>{displayCountOfTwoAsOne(agent.activeTickets ?? 0)}</td>
                    <td>{agent.resolvedTickets ?? 0}</td>
                    <td>{agent.averageResolutionHours == null ? '—' : `${agent.averageResolutionHours} hrs`}</td>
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
