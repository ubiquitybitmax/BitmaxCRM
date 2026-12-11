import { useEffect, useState } from 'react';
import { DataTable } from '../../components/tables/DataTable';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { customerTicketService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Notifications() {
  return CustomerNotifications();
}

export function CustomerNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:customer-ticket-assigned');

  useEffect(() => {
    let active = true;
    customerTicketService.notifications().then((response) => {
      if (active) {
        setNotifications(response.notifications || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load your notifications.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading your notifications..." />;
  return (
    <div>
      <div className="page-header">
        <h1>Notifications</h1>
        <p>Email notifications queued for tickets in your account.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        {notifications.length === 0 && !error ? (
          <EmptyState title="No notifications yet" message="Ticket confirmations, assignments, replies, and status updates will appear here." />
        ) : (
          <DataTable
            columns={[
              { key: 'createdAt', label: 'Date', render: (value) => value ? new Date(value).toLocaleString() : '—' },
              { key: 'ticketId', label: 'Ticket', render: (ticket) => ticket?.ticketNumber || '—' },
              { key: 'subject', label: 'Subject' },
              { key: 'status', label: 'Email status' },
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
