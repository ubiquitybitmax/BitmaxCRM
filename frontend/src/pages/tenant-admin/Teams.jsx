import { EmptyState } from '../../components/common/EmptyState';

export function Teams() {
  return TenantTeams();
}

export function TenantTeams() {
  return (
    <div>
      <div className="page-header">
        <h1>Teams</h1>
        <p>Manage your support teams</p>
      </div>

      <div className="section">
        <div className="section-header">
          <h2 className="section-title">All Teams</h2>
          <div className="section-actions">
            <button className="btn-primary">+ Create Team</button>
          </div>
        </div>
        <EmptyState
          icon="👥"
          title="Team Management"
          message="Team management interface will be implemented here."
        />
      </div>
    </div>
  );
}
