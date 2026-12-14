import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { ActivityIcon } from '../../components/common/ActivityIcon';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function ActivityLogs() {
  const [activity, setActivity] = useState([]);
  const [companyFilter, setCompanyFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    superAdminService.activity().then((response) => {
      if (active) {
        setActivity(response.activity || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load platform activity.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading platform activity..." />;

  const companies = [...new Set(activity.map((entry) => entry.tenant).filter(Boolean))].sort();
  const users = [...new Set(activity.map((entry) => entry.actor).filter(Boolean))].sort();
  const types = [...new Set(activity.map((entry) => entry.type).filter(Boolean))].sort();
  const filteredActivity = activity.filter((entry) => (
    (!companyFilter || entry.tenant === companyFilter)
    && (!userFilter || entry.actor === userFilter)
    && (!typeFilter || entry.type === typeFilter)
  ));

  return (
    <div className="workspace-page">
      <div className="page-header">
        <h1>Activity Logs</h1>
        <p>Recent platform administration, audited support access, ticket updates, and customer-visible conversation activity.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        <div className="section-header">
          <div>
            <h2 className="section-title">Platform activity</h2>
            <p>{filteredActivity.length} recent {filteredActivity.length === 1 ? 'event' : 'events'}</p>
          </div>
        </div>
        <div className="activity-filters">
          <label>
            <span>Company</span>
            <select aria-label="Filter activity by company" value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}>
              <option value="">All companies</option>
              {companies.map((company) => <option key={company} value={company}>{company}</option>)}
            </select>
          </label>
          <label>
            <span>User</span>
            <select aria-label="Filter activity by user" value={userFilter} onChange={(event) => setUserFilter(event.target.value)}>
              <option value="">All users</option>
              {users.map((user) => <option key={user} value={user}>{user}</option>)}
            </select>
          </label>
          <label>
            <span>Activity type</span>
            <select aria-label="Filter activity by type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
              <option value="">All activity</option>
              {types.map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
        </div>
        {activity.length === 0 && !error ? (
          <EmptyState title="No recent activity" message="Platform administration, support access, ticket, and conversation activity will appear here." />
        ) : (
          <DataTable
            key={`${companyFilter}-${userFilter}-${typeFilter}`}
            columns={[
              { key: 'at', label: 'Time', render: (value) => value ? new Date(value).toLocaleString() : '—' },
              { key: 'tenant', label: 'Company', render: (value) => <span className="company-table-name">{value || 'Platform'}</span> },
              { key: 'actor', label: 'User', render: (value) => <span className="activity-user"><span className="activity-user-avatar">{(value || 'U').slice(0, 1).toUpperCase()}</span>{value || 'Unknown user'}</span> },
              { key: 'type', label: 'Type', render: (value) => (
                <span className="activity-type"><ActivityIcon type={value} />{value?.replace(/_/g, ' ') || 'Activity'}</span>
              ) },
              { key: 'detail', label: 'Activity', render: (value, entry) => (
                <span className="activity-detail-cell">
                  <span className="activity-detail-icon"><ActivityIcon type={entry.type} /></span>
                  <span>{value || 'Platform activity'}</span>
                </span>
              ) },
            ]}
            data={filteredActivity}
            searchable
            pagination
          />
        )}
      </section>
    </div>
  );
}
