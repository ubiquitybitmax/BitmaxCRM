import { EmptyState } from '../../components/common/EmptyState';

export function Reports() {
  return TenantReports();
}

export function TenantReports() {
  return (
    <div>
      <div className="page-header">
        <h1>Reports & Analytics</h1>
        <p>View company-level reports and analytics</p>
      </div>

      <div className="section">
        <EmptyState
          icon="📈"
          title="Reports & Analytics"
          message="Company-level analytics and reports will be displayed here."
        />
      </div>
    </div>
  );
}
