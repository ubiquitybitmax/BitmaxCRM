import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { TicketList } from '../../features/support/TicketList';
import { supervisorService } from '../../services/support.service';
import { getItems, getPayload } from '../../features/support/support.utils';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';
import {
  FiActivity,
  FiCheckCircle,
  FiClock,
  FiHeadphones,
  FiInbox,
  FiMessageSquare,
  FiTag,
} from 'react-icons/fi';

export function SupervisorDashboard() {
  const { availability = 'active' } = useOutletContext() || {};
  const [stats, setStats] = useState(null);
  const [agents, setAgents] = useState([]);
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const refreshDashboard = useCallback(async () => {
    const [statsResult, membersResult, ticketsResult] = await Promise.allSettled([
      supervisorService.stats(),
      supervisorService.teamMembers(),
      supervisorService.tickets({ page: 1, limit: 5 }),
    ]);
    const failures = [];
    if (statsResult.status === 'fulfilled') {
      const statsPayload = getPayload(statsResult.value);
      setStats(statsPayload.stats ?? statsPayload);
    } else {
      failures.push(`KPIs: ${statsResult.reason?.message || 'unable to load'}`);
    }
    if (membersResult.status === 'fulfilled') {
      setAgents(getItems(membersResult.value));
    } else {
      failures.push(`Team: ${membersResult.reason?.message || 'unable to load'}`);
    }
    if (ticketsResult.status === 'fulfilled') {
      setTickets(ticketsResult.value);
    } else {
      failures.push(`Tickets: ${ticketsResult.reason?.message || 'unable to load'}`);
    }
    setError(failures.join(' '));
  }, []);

  useEffect(() => {
    let active = true;
    void refreshDashboard().finally(() => {
      if (active) setLoading(false);
    });
    const handleTicketUpdate = () => { void refreshDashboard(); };
    window.addEventListener('crm:supervisor-ticket-updated', handleTicketUpdate);
    return () => {
      active = false;
      window.removeEventListener('crm:supervisor-ticket-updated', handleTicketUpdate);
    };
  }, [refreshDashboard]);

  if (loading) return <Loading message="Loading supervisor overview…" />;

  return (
    <div className="role-dashboard">
      <div className="page-header dashboard-page-header">
        <div>
          <span className="dashboard-kicker">TEAM OVERVIEW</span>
          <h1>Supervisor Dashboard</h1>
          <p>Monitor your team’s availability, workload, and customer support activity.</p>
        </div>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Team agents" value={displayCountOfTwoAsOne(stats?.totalAgents ?? agents.length)} icon={<FiHeadphones />} color="blue" />
        <StatCard title="Available" value={availability === 'active' ? 1 : 0} icon={<FiCheckCircle />} color="green" />
        <StatCard title="Busy" value={availability === 'busy' ? 1 : 0} icon={<FiActivity />} color="red" />
        <StatCard title="Offline" value={displayCountOfTwoAsOne(stats?.offlineAgents ?? agents.filter((agent) => agent.status === 'offline').length)} icon={<FiClock />} color="purple" />
        <StatCard title="Total tickets" value={stats?.totalTickets ?? 0} icon={<FiTag />} color="purple" />
        <StatCard title="Unassigned tickets" value={stats?.unassignedTickets ?? 0} icon={<FiInbox />} color="yellow" />
        <StatCard title="Open tickets" value={stats?.openTickets ?? 0} icon={<FiMessageSquare />} color="blue" />
        <StatCard title="Pending tickets" value={stats?.pendingTickets ?? 0} icon={<FiClock />} color="purple" />
        <StatCard title="Resolved tickets" value={stats?.resolvedTickets ?? 0} icon={<FiCheckCircle />} color="green" />
      </div>
      <section className="section">
        <h2 className="section-title">Recent team tickets</h2>
        <TicketList
          title="No team tickets"
          emptyMessage="Tickets assigned to your teams will appear here."
          tickets={tickets}
          loading={loading}
          error=""
          actionLabel="View"
          onOpen={(ticket) => navigate(`/supervisor/conversations?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
        />
      </section>
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">Agent availability and workload</h2>
          <Link to="/supervisor/team">View team</Link>
        </div>
        {!agents.length ? <p className="support-state">No team members are available to display.</p> : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead><tr><th>Agent</th><th>Status</th><th>Active workload</th></tr></thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.id || agent._id}>
                    <td>{agent.name || agent.email || 'Agent'}</td>
                    <td>
                      <span className={`status-pill status-${availability === 'active' ? 'available' : 'busy'}`}>
                        {availability === 'active' ? 'Active' : 'Busy'}
                      </span>
                    </td>
                    <td>{availability === 'busy' ? 1 : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
