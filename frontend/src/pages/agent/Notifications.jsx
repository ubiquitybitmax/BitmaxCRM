import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { agentService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Notifications() {
  return AgentNotifications();
}

export function AgentNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:agent-ticket-updated');

  useEffect(() => {
    let active = true;
    agentService.notifications().then((response) => {
      if (active) {
        setNotifications(response.notifications || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load notifications.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading notifications..." />;
  return (
    <div>
      <div className="page-header">
        <h1>Notifications</h1>
        <p>Recent assigned-ticket updates, customer messages, and email delivery status.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {notifications.length === 0 && !error ? (
          <EmptyState title="No notifications" message="Updates for your assigned tickets will appear here." />
        ) : (
          <DataTable
            columns={[
              { key: 'at', label: 'Time', render: (value) => value ? new Date(value).toLocaleString() : '—' },
              { key: 'ticketNumber', label: 'Ticket' },
              { key: 'type', label: 'Type', render: (value) => value?.replace(/_/g, ' ') },
              { key: 'detail', label: 'Details' },
            ]}
            data={notifications}
            searchable
            pagination
          />
        )}
      </section>
    </div>
  );
}
