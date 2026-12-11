import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { Loading } from '../../components/common/Loading';
import { EmptyState } from '../../components/common/EmptyState';
import { tenantAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Customers() {
  return <TenantCustomers />;
}

export function TenantCustomers() {
  const revision = useWorkspaceRevision('crm:tenant-admin-data-updated');
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    tenantAdminService.customers().then((response) => {
      if (active) setCustomers(response.customers || []);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Failed to fetch customers');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'email', label: 'Email' },
    { 
      key: 'status', 
      label: 'Status',
      render: (val) => (
        <span className={`badge ${val === 'active' ? 'badge-success' : 'badge-neutral'}`}>
          {val || 'Unknown'}
        </span>
      )
    },
    { key: 'totalTickets', label: 'Total Tickets', render: (val) => val || 0 },
    { key: 'createdAt', label: 'Created At', render: (val) => new Date(val).toLocaleDateString() },
  ];

  if (loading) {
    return <Loading message="Loading customers..." />;
  }

  return (
    <div>
      <div className="page-header">
        <h1>Customers</h1>
        <p>Customers registered in your tenant</p>
      </div>

      <div className="section">
        <div className="section-header">
          <h2 className="section-title">All Customers</h2>
        </div>

        {error && <div className="alert-error" role="alert">{error}</div>}
        {customers.length === 0 ? (
          <EmptyState
            icon="👤"
            title="No customers found"
            message="There are no customers registered yet."
          />
        ) : (
          <DataTable
            columns={columns}
            data={customers}
            searchable={true}
            pagination={true}
          />
        )}
      </div>
    </div>
  );
}
