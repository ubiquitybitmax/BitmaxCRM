import { useEffect, useState } from 'react';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { agentService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { FiCheckCircle, FiClock, FiInbox, FiMessageSquare } from 'react-icons/fi';

export function Performance() {
  return AgentPerformance();
}

export function AgentPerformance() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:agent-ticket-updated');

  useEffect(() => {
    let active = true;
    agentService.stats().then((response) => {
      if (active) {
        setStats(response.stats);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load your ticket metrics.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading your performance..." />;
  return (
    <div>
      <div className="page-header">
        <h1>My Performance</h1>
        <p>Live totals for the tickets currently assigned to you.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Assigned tickets" value={stats?.assignedTickets ?? '—'} icon={<FiInbox />} color="blue" />
        <StatCard title="New tickets" value={stats?.newTickets ?? '—'} icon={<FiMessageSquare />} color="purple" />
        <StatCard title="Open tickets" value={stats?.openTickets ?? '—'} icon={<FiClock />} color="yellow" />
        <StatCard title="Resolved or closed" value={stats?.resolvedTickets ?? '—'} icon={<FiCheckCircle />} color="green" />
      </div>
      {stats?.status && <p className="support-state">Current availability: {stats.status}</p>}
    </div>
  );
}
