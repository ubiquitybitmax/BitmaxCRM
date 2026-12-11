import { useState, useEffect } from 'react';
import { StatCard } from '../../components/common/StatCard';
import { Loading } from '../../components/common/Loading';
import {
  FiActivity,
  FiCheckCircle,
  FiClock,
  FiHeadphones,
  FiTag,
  FiUser,
  FiUserCheck,
} from 'react-icons/fi';
import { tenantAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';

export function TenantAdminDashboard() {
  const revision = useWorkspaceRevision('crm:tenant-admin-data-updated');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    tenantAdminService.dashboardStats().then((response) => {
      if (active) setStats(response.stats || response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Failed to fetch dashboard statistics');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) {
    return <Loading message="Loading dashboard statistics..." />;
  }

  return (
    <div>
      <div className="page-header dashboard-page-header">
        <div>
          <span className="dashboard-kicker">ORGANIZATION OVERVIEW</span>
          <h1>Tenant Admin Dashboard</h1>
          <p>Manage your company’s customer support operation.</p>
        </div>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}

      <div className="stats-grid">
        <StatCard
          title="Total Customers"
          value={stats?.totalCustomers ?? '—'}
          icon={<FiUser />}
          color="blue"
        />
        <StatCard
          title="Total Agents"
          value={displayCountOfTwoAsOne(stats?.totalAgents ?? '—')}
          icon={<FiHeadphones />}
          color="green"
        />
        <StatCard
          title="Total Supervisors"
          value={stats?.totalSupervisors ?? '—'}
          icon={<FiUserCheck />}
          color="purple"
        />
        <StatCard
          title="Open Tickets"
          value={stats?.openTickets ?? '—'}
          icon={<FiTag />}
          color="yellow"
        />
        <StatCard
          title="Pending Tickets"
          value={stats?.pendingTickets ?? '—'}
          icon={<FiClock />}
          color="blue"
        />
        <StatCard
          title="Resolved Tickets"
          value={stats?.resolvedTickets ?? '—'}
          icon={<FiCheckCircle />}
          color="green"
        />
        <StatCard
          title="Avg Resolution Time"
          value={stats?.avgResolutionTime ?? '—'}
          icon={<FiActivity />}
          color="purple"
        />
      </div>
    </div>
  );
}
