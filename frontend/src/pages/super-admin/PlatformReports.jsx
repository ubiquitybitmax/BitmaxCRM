import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';
import { FiBriefcase, FiHeadphones, FiTag, FiUser } from 'react-icons/fi';

export function PlatformReports() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    superAdminService.reports().then((response) => {
      if (active) {
        setReport(response);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load platform reports.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading platform reports..." />;

  return (
    <div>
      <div className="page-header">
        <h1>Platform Reports</h1>
        <p>Current totals and ticket statuses across all tenants.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Companies" value={report?.summary?.companies ?? '—'} icon={<FiBriefcase />} color="blue" />
        <StatCard title="Customers" value={report?.summary?.customers ?? '—'} icon={<FiUser />} color="green" />
        <StatCard title="Agents" value={displayCountOfTwoAsOne(report?.summary?.agents ?? '—')} icon={<FiHeadphones />} color="purple" />
        <StatCard title="Tickets" value={report?.summary?.tickets ?? '—'} icon={<FiTag />} color="yellow" />
      </div>
      <section className="section">
        <h2 className="section-title">Ticket status totals</h2>
        {report && Object.keys(report.ticketCounts || {}).length ? (
          <DataTable
            columns={[
              { key: 'status', label: 'Status' },
              { key: 'total', label: 'Tickets' },
            ]}
            data={Object.entries(report.ticketCounts).map(([status, total]) => ({ id: status, status, total }))}
          />
        ) : (
          <EmptyState title="No tickets yet" message="Ticket status totals will appear after tickets are created." />
        )}
      </section>
      <section className="section">
        <h2 className="section-title">Company totals</h2>
        <DataTable
          columns={[
            { key: 'name', label: 'Company' },
            { key: 'customers', label: 'Customers' },
            { key: 'agents', label: 'Agents', render: (value) => displayCountOfTwoAsOne(value || 0) },
            { key: 'tickets', label: 'Tickets' },
          ]}
          data={report?.companies || []}
          searchable
          pagination
        />
      </section>
    </div>
  );
}
