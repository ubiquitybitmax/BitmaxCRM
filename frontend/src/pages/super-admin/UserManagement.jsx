import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    superAdminService.users({ page: 1, limit: 100 }).then((response) => {
      if (active) {
        setUsers(response.users || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load platform users.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading platform users..." />;

  return (
    <div>
      <div className="page-header">
        <h1>User Management</h1>
        <p>View users and their tenant membership across the platform.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {users.length === 0 && !error ? (
          <EmptyState title="No users found" message="There are no users to display." />
        ) : (
          <DataTable
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'email', label: 'Email' },
              { key: 'role', label: 'Role' },
              { key: 'tenantId', label: 'Company', render: (tenant) => tenant?.name || 'Platform' },
              { key: 'status', label: 'Status', render: (value, user) => value || (user.isActive === false ? 'inactive' : 'active') },
              { key: 'createdAt', label: 'Joined', render: (value) => value ? new Date(value).toLocaleDateString() : '—' },
            ]}
            data={users}
            searchable
            pagination
          />
        )}
      </section>
    </div>
  );
}
