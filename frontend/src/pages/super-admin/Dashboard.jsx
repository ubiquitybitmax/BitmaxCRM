import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { StatCard } from '../../components/common/StatCard';
import { Loading } from '../../components/common/Loading';
import { DataTable } from '../../components/tables/DataTable';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';
import {
  FiBriefcase,
  FiHeadphones,
  FiTag,
  FiUser,
  FiUserCheck,
  FiUsers,
} from 'react-icons/fi';

export function SuperAdminDashboard() {
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    Promise.all([superAdminService.dashboardStats(), superAdminService.activity()])
      .then(([statsResponse, activityResponse]) => {
        if (active) {
          setStats(statsResponse);
          setActivity(activityResponse.activity || []);
          setError(null);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load platform data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [revision]);

  if (loading) {
    return <Loading message="Loading dashboard statistics..." />;
  }

  if (error) {
    return (
      <div>
        <div className="alert-error" role="alert">{error}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>Super Admin Dashboard</h1>
        <p>Platform-wide overview and management</p>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Total Companies"
          value={stats?.totalCompanies ?? '—'}
          icon={<FiBriefcase />}
          color="blue"
        />
        <StatCard
          title="Tenant Admins"
          value={stats?.totalTenantAdmins ?? '—'}
          icon={<FiUserCheck />}
          color="green"
        />
        <StatCard
          title="Total Agents"
          value={displayCountOfTwoAsOne(stats?.totalAgents ?? '—')}
          icon={<FiHeadphones />}
          color="purple"
        />
        <StatCard
          title="Total Supervisors"
          value={stats?.totalSupervisors ?? '—'}
          icon={<FiUsers />}
          color="yellow"
        />
        <StatCard
          title="Total Customers"
          value={stats?.totalCustomers ?? '—'}
          icon={<FiUser />}
          color="blue"
        />
        <StatCard
          title="Total Tickets"
          value={stats?.totalTickets ?? '—'}
          icon={<FiTag />}
          color="green"
        />
      </div>

      <div className="section">
        <div className="section-header">
          <h2 className="section-title">Recent platform activity</h2>
          <Link to="/super-admin/activity-logs">View all activity</Link>
        </div>
        {error && <div className="alert-error" role="alert">{error}</div>}
        <DataTable
          columns={[
            { key: 'at', label: 'Time', render: (value) => value ? new Date(value).toLocaleString() : '—' },
            { key: 'tenant', label: 'Company' },
            { key: 'actor', label: 'User' },
            { key: 'detail', label: 'Activity' },
          ]}
          data={activity.slice(0, 8)}
        />
      </div>
    </div>
  );
}
