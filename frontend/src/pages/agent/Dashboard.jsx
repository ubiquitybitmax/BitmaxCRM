import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { useAuth } from '../../context/AuthContext';
import { agentService } from '../../services/support.service';
import { getPayload } from '../../features/support/support.utils';
import {
  FiActivity,
  FiCheckCircle,
  FiClock,
  FiInbox,
  FiMessageSquare,
  FiTag,
  FiUserCheck,
} from 'react-icons/fi';

const availabilityOptions = ['available', 'busy', 'offline'];

export function AgentDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [availability, setAvailability] = useState(user?.status || 'offline');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');

  const refreshStats = useCallback(async () => {
    try {
      const response = await agentService.stats();
      const values = getPayload(response).stats ?? getPayload(response);
      setStats(values);
      if (values.status) setAvailability(values.status);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load agent statistics.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    agentService.stats().then((response) => {
      if (active) {
        const values = getPayload(response).stats ?? getPayload(response);
        setStats(values);
        if (values.status) setAvailability(values.status);
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load agent statistics.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleAssignmentChange = () => { void refreshStats(); };
    window.addEventListener('crm:agent-ticket-updated', handleAssignmentChange);
    return () => window.removeEventListener('crm:agent-ticket-updated', handleAssignmentChange);
  }, [refreshStats]);

  const changeAvailability = async (value) => {
    setUpdating(true);
    setError('');
    try {
      await agentService.availability(value);
      setAvailability(value);
    } catch (requestError) {
      setError(requestError.message || 'Unable to change availability.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <Loading message="Loading agent workspace…" />;

  return (
    <div className="role-dashboard">
      <div className="page-header dashboard-page-header">
        <div>
          <span className="dashboard-kicker">AGENT WORKSPACE</span>
          <h1>Agent Workspace</h1>
          <p>Welcome back, {user?.name?.split(/\s+/)[0] || 'Agent'}. Here’s your workload and availability at a glance.</p>
        </div>
        <span className={`availability-indicator availability-${availability}`}>
          <FiActivity aria-hidden="true" />
          {availability}
        </span>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <div className="stats-grid">
        <StatCard title="Assigned tickets" value={stats?.assignedTickets ?? 0} icon={<FiTag />} color="blue" />
        <StatCard title="New tickets" value={stats?.newTickets ?? 0} icon={<FiInbox />} color="green" />
        <StatCard title="Open tickets" value={stats?.openTickets ?? 0} icon={<FiMessageSquare />} color="yellow" />
        <StatCard title="Pending tickets" value={stats?.pendingTickets ?? 0} icon={<FiClock />} color="purple" />
        <StatCard title="Resolved tickets" value={stats?.resolvedTickets ?? 0} icon={<FiCheckCircle />} color="green" />
      </div>
      <section className="section availability-card">
        <div>
          <div className="agent-availability-heading">
            <h2 className="section-title"><FiUserCheck aria-hidden="true" /> Availability</h2>
            <span className={`availability-indicator availability-${availability}`}>
              <FiActivity aria-hidden="true" />
              {availability}
            </span>
          </div>
          <p>Agents marked available may receive automatic assignments.</p>
        </div>
        <label className="form-group">
          <span className="sr-only">Availability status</span>
          <select value={availability} disabled={updating} onChange={(event) => void changeAvailability(event.target.value)}>
            {availabilityOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      </section>
      <div className="support-shortcuts">
        <Link className="btn-primary dashboard-action" to="/agent/my-tickets">
          <FiTag aria-hidden="true" /> View assigned tickets
        </Link>
        <Link className="btn-secondary dashboard-action" to="/agent/unassigned">
          <FiInbox aria-hidden="true" /> Check eligible unassigned tickets
        </Link>
      </div>
    </div>
  );
}
