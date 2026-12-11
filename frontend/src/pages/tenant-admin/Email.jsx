import { EmptyState } from '../../components/common/EmptyState';

export function Email() {
  return TenantEmail();
}

export function TenantEmail() {
  return (
    <div>
      <div className="page-header">
        <h1>Email Management</h1>
        <p>Configure email integration and settings</p>
      </div>

      <div className="section">
        <EmptyState
          icon="📧"
          title="Email Management"
          message="Email integration settings will be available here."
        />
      </div>
    </div>
  );
}
