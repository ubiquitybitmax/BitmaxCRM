import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { agentService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Customers() {
  return AgentCustomers();
}

export function AgentCustomers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:agent-ticket-updated');

  useEffect(() => {
    let active = true;
    agentService.customers().then((response) => {
      if (active) {
        setCustomers(response.customers || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load your customers.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading customers..." />;
  return (
    <div>
      <div className="page-header">
        <h1>Customer Details</h1>
        <p>Customers with tickets currently assigned to you.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {customers.length === 0 && !error ? (
          <EmptyState title="No assigned customers" message="Customers appear here when one of their tickets is assigned to you." />
        ) : (
          <DataTable
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'email', label: 'Email' },
              { key: 'ticketCount', label: 'Assigned tickets' },
              { key: 'lastTicketAt', label: 'Last ticket activity', render: (value) => value ? new Date(value).toLocaleString() : '—' },
            ]}
            data={customers}
            searchable
            pagination
          />
        )}
      </section>
    </div>
  );
}
