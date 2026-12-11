import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { customerTicketService } from '../../services/support.service';
import { getItems } from '../../features/support/support.utils';
import { useAuth } from '../../context/AuthContext';
import { FiCheckCircle, FiClock, FiInbox, FiMessageSquare, FiPlus } from 'react-icons/fi';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function CustomerDashboard() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useWorkspaceRevision('crm:customer-ticket-assigned');

  useEffect(() => {
    let active = true;
    customerTicketService.dashboard().then(({ tickets: response, stats: summary }) => {
      if (active) {
        setTickets(getItems(response));
        setStats(summary);
      }
    }).catch((requestError) => {
      if (active) {
        setError(requestError.message || 'Unable to load your tickets.');
      }
    }).finally(() => {
      if (active) {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [revision]);

  if (loading) {
    return <Loading message="Loading your support tickets…" />;
  }

  return (
    <div className="role-dashboard">
      <div className="page-header dashboard-page-header">
        <div>
          <span className="dashboard-kicker">YOUR SUPPORT CENTER</span>
          <h1>Customer Support Portal</h1>
          <p>Welcome back, {user?.name?.split(/\s+/)[0] || 'there'}. Track requests and pick up where you left off.</p>
        </div>
        <Link className="btn-primary dashboard-action" to="/customer/new-conversation">
          <FiPlus aria-hidden="true" />
          <span>Create a ticket</span>
        </Link>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Total tickets" value={stats?.total ?? '—'} icon={<FiInbox />} color="blue" />
        <StatCard title="Open tickets" value={stats?.open ?? '—'} icon={<FiMessageSquare />} color="yellow" />
        <StatCard title="Pending tickets" value={stats?.pending ?? '—'} icon={<FiClock />} color="purple" />
        <StatCard title="Resolved tickets" value={stats?.resolved ?? '—'} icon={<FiCheckCircle />} color="green" />
      </div>
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">Recent support requests</h2>
          <div className="section-actions">
            <Link className="btn-primary dashboard-action" to="/customer/new-conversation">
              <FiPlus aria-hidden="true" />
              <span>Create a ticket</span>
            </Link>
            <Link to="/customer/tickets">View all tickets</Link>
          </div>
        </div>
        {!tickets.length && !error ? (
          <p className="support-state">You haven’t created a support ticket yet.</p>
        ) : (
          <ul className="recent-ticket-list">
            {tickets.slice(0, 5).map((ticket) => (
              <li key={ticket.id || ticket._id}>
                <span><strong>{ticket.ticketNumber}</strong> — {ticket.subject}</span>
                <span className={`status-pill status-${ticket.status}`}>{ticket.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
