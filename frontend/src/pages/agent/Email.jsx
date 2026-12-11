import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { agentService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Email() {
  return AgentEmail();
}

export function AgentEmail() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:agent-ticket-updated');

  useEffect(() => {
    let active = true;
    agentService.emailNotifications().then((response) => {
      if (active) {
        setNotifications(response.notifications || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load customer email delivery status.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading email activity..." />;
  return (
    <div>
      <div className="page-header">
        <h1>Customer Email Delivery</h1>
        <p>Delivery records for customer emails related to your assigned tickets. Replies are sent from the CRM conversation.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {notifications.length === 0 && !error ? (
          <EmptyState title="No email activity" message="Customer email notifications for your tickets will appear here." />
        ) : (
          <DataTable
            columns={[
              { key: 'createdAt', label: 'Created', render: (value) => value ? new Date(value).toLocaleString() : '—' },
              { key: 'ticketId', label: 'Ticket', render: (ticket) => ticket?.ticketNumber || '—' },
              { key: 'type', label: 'Notification' },
              { key: 'recipientEmail', label: 'Recipient' },
              { key: 'status', label: 'Delivery status' },
              { key: 'sentAt', label: 'Sent at', render: (value) => value ? new Date(value).toLocaleString() : '—' },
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
