import { EmptyState } from '../../components/common/EmptyState';

export function Assignment() {
  return (
    <div>
      <div className="page-header">
        <h1>Ticket Assignment</h1>
        <p>Configure ticket assignment rules</p>
      </div>

      <div className="section">
        <EmptyState
          icon="📋"
          title="Ticket Assignment Rules"
          message="Ticket assignment configuration will be available here."
        />
      </div>
    </div>
  );
}
