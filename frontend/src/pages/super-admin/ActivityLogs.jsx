import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function ActivityLogs() {
  const [activity, setActivity] = useState([]);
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

  return (
    <div>
      <div className="page-header">
        <h1>Activity Logs</h1>
        <p>Recent platform administration, audited support access, ticket updates, and customer-visible conversation activity.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {activity.length === 0 && !error ? (
          <EmptyState title="No recent activity" message="Platform administration, support access, ticket, and conversation activity will appear here." />
        ) : (
          <DataTable
            columns={[
              { key: 'at', label: 'Time', render: (value) => value ? new Date(value).toLocaleString() : '—' },
              { key: 'tenant', label: 'Company' },
              { key: 'actor', label: 'User' },
              { key: 'type', label: 'Type', render: (value) => value?.replace(/_/g, ' ') },
              { key: 'detail', label: 'Activity' },
            ]}
            data={activity}
            searchable
            pagination
          />
        )}
      </section>
    </div>
  );
}
