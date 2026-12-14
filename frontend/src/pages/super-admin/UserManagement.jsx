import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { StatusBadge } from '../../components/common/StatusBadge';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

function userStatus(user) {
  return user.isActive === false ? 'inactive' : 'active';
}

export function UserManagement() {
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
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

  const filteredUsers = users.filter((user) => (
    (!roleFilter || user.role === roleFilter)
    && (!statusFilter || userStatus(user) === statusFilter)
    && (!companyFilter || user.tenantId?.name === companyFilter)
  ));
  const companies = [...new Set(users.map((user) => user.tenantId?.name).filter(Boolean))].sort();

  return (
    <div className="workspace-page">
      <div className="page-header">
        <h1>User Management</h1>
        <p>View users and their tenant membership across the platform.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        <div className="section-header">
          <div>
            <h2 className="section-title">Platform users</h2>
            <p>{filteredUsers.length} {filteredUsers.length === 1 ? 'user' : 'users'} shown</p>
          </div>
        </div>
        <div className="activity-filters user-filters">
          <label>
            <span>Role</span>
            <select aria-label="Filter users by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
              <option value="">All roles</option>
              <option value="super_admin">Platform administrator</option>
              <option value="tenant_admin">Tenant admin</option>
              <option value="supervisor">Supervisor</option>
              <option value="agent">Agent</option>
              <option value="customer">Customer</option>
            </select>
          </label>
          <label>
            <span>Account status</span>
            <select aria-label="Filter users by account status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label>
            <span>Company</span>
            <select aria-label="Filter users by company" value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}>
              <option value="">All companies</option>
              {companies.map((company) => <option key={company} value={company}>{company}</option>)}
            </select>
          </label>
        </div>
        {users.length === 0 && !error ? (
          <EmptyState title="No users found" message="There are no users to display." />
        ) : (
          <DataTable
            key={`${roleFilter}-${statusFilter}-${companyFilter}`}
            columns={[
              {
                key: 'name',
                label: 'Name',
                render: (value, user) => (
                  <span className="user-table-identity">
                    <span className="user-table-avatar" aria-hidden="true">
                      {(value || 'U').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                    </span>
                    <span><strong>{value || 'Unknown user'}</strong></span>
                  </span>
                ),
              },
              { key: 'email', label: 'Email' },
              { key: 'role', label: 'Role', render: (value) => <span className="role-label">{(value || '').replaceAll('_', ' ')}</span> },
              { key: 'tenantId', label: 'Company', render: (tenant) => tenant?.name || 'Platform' },
              { key: 'status', label: 'Status', render: (_value, user) => <StatusBadge>{userStatus(user)}</StatusBadge> },
              { key: 'createdAt', label: 'Joined', render: (value) => value ? new Date(value).toLocaleDateString() : '—' },
            ]}
            data={filteredUsers}
            searchable
            pagination
          />
        )}
      </section>
    </div>
  );
}
