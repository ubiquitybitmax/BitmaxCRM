import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, getItems, getTicketId } from './support.utils';

function label(value) {
  return String(value || 'unknown').replaceAll('_', ' ');
}

export function TicketList({
  tickets,
  loading,
  error,
  title = 'Tickets',
  emptyMessage = 'There are no tickets to display.',
  actionLabel = 'Open',
  onOpen,
  actions,
  showAssignedAgent = true,
}) {
  if (loading) {
    return <div className="support-state" role="status">Loading tickets…</div>;
  }
  if (error) {
    return <div className="alert-error" role="alert">{error}</div>;
  }
  const rows = getItems(tickets);
  if (!rows.length) {
    return <EmptyState icon="🎫" title={title} message={emptyMessage} />;
  }

  return (
    <div className="support-table-wrap">
      <table className="support-table">
        <thead>
          <tr>
            <th>Ticket</th>
            <th>Subject</th>
            <th>Status</th>
            <th>Priority</th>
            {showAssignedAgent && <th>Assigned agent</th>}
            <th>Created</th>
            {(onOpen || actions) && <th>Action</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((ticket) => {
            const id = getTicketId(ticket);
            const agent = ticket.assignedAgent || ticket.assignedAgentId;
            const action = actions?.(ticket);
            return (
              <tr key={id || ticket.ticketNumber}>
                <td>{ticket.ticketNumber || '—'}</td>
                <td>{ticket.subject || '—'}</td>
                <td><span className={`status-pill status-${ticket.status}`}>{label(ticket.status)}</span></td>
                <td>{label(ticket.priority)}</td>
                {showAssignedAgent && (
                  <td>{typeof agent === 'object' ? agent?.name || agent?.email || 'Assigned' : agent ? 'Assigned' : 'Unassigned'}</td>
                )}
                <td>{formatDate(ticket.createdAt)}</td>
                {(onOpen || actions) && (
                  <td className="support-actions">
                    {onOpen && (
                      <button type="button" className="btn-secondary" onClick={() => onOpen(ticket)}>
                        {actionLabel}
                      </button>
                    )}
                    {action}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TicketLink({ ticket, to }) {
  return (
    <Link to={to} className="btn-secondary">
      Open {ticket.ticketNumber || 'ticket'}
    </Link>
  );
}
