import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { FiBriefcase, FiDownload, FiHeadphones, FiTag, FiUser, FiUserCheck, FiUsers } from 'react-icons/fi';

function exportCompanies(report) {
  const rows = [
    ['Company', 'Customers', 'Agents', 'Supervisors', 'Tenant admins', 'Tickets', 'Status'],
    ...(report.companies || []).map((company) => [
      company.name,
      company.customers,
      company.agents,
      company.supervisors,
      company.tenantAdmins,
      company.tickets,
      company.status,
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    const text = String(value ?? '');
    const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'ubiq-platform-report.csv';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function PlatformReports() {
  const [report, setReport] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    Promise.all([superAdminService.reports(), superAdminService.dashboardStats()]).then(([reportResponse, statsResponse]) => {
      if (active) {
        setReport(reportResponse);
        setStats(statsResponse);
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
    <div className="workspace-page">
      <div className="page-header">
        <h1>Platform Reports</h1>
        <p>Current totals and ticket statuses across all tenants.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Companies" value={stats?.totalCompanies ?? '—'} icon={<FiBriefcase />} color="blue" />
        <StatCard title="Tenant admins" value={stats?.totalTenantAdmins ?? '—'} icon={<FiUserCheck />} color="green" />
        <StatCard title="Agents" value={stats?.totalAgents ?? '—'} icon={<FiHeadphones />} color="purple" />
        <StatCard title="Supervisors" value={stats?.totalSupervisors ?? '—'} icon={<FiUsers />} color="yellow" />
        <StatCard title="Customers" value={stats?.totalCustomers ?? '—'} icon={<FiUser />} color="blue" />
        <StatCard title="Tickets" value={stats?.totalTickets ?? '—'} icon={<FiTag />} color="green" />
      </div>
      <section className="section">
        <div className="section-header">
          <div>
            <h2 className="section-title">Ticket status overview</h2>
            <p>Current ticket distribution across all companies</p>
          </div>
          {report && (
            <button type="button" className="btn-secondary report-export" onClick={() => exportCompanies(report)}>
              <FiDownload aria-hidden="true" /> Export report
            </button>
          )}
        </div>
        {report && Object.keys(report.ticketCounts || {}).length ? (
          <div className="report-status-list">
            {Object.entries(report.ticketCounts).map(([status, total]) => {
              const allTickets = Object.values(report.ticketCounts).reduce((sum, value) => sum + value, 0);
              const share = allTickets ? (total / allTickets) * 100 : 0;
              return (
                <div className="report-status-item" key={status}>
                  <div className="report-status-label"><span>{status.replaceAll('_', ' ')}</span><strong>{total}</strong></div>
                  <div className="report-status-track"><span style={{ width: `${share}%` }} /></div>
                </div>
              );
            })}
          </div>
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
            { key: 'agents', label: 'Agents' },
            { key: 'supervisors', label: 'Supervisors' },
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
