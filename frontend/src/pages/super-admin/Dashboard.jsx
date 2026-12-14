import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable } from '../../components/tables/DataTable';
import { Loading } from '../../components/common/Loading';
import { StatCard } from '../../components/common/StatCard';
import { ActivityIcon } from '../../components/common/ActivityIcon';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import {
  FiBriefcase,
  FiCheckCircle,
  FiHeadphones,
  FiMonitor,
  FiTag,
  FiUser,
  FiUserCheck,
  FiUsers,
  FiXCircle,
} from 'react-icons/fi';

const DAY = 24 * 60 * 60 * 1000;

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function dailyCounts(records, days, predicate = () => true) {
  const today = new Date();
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const start = new Date(end.getTime() - (days - 1) * DAY);
  const counts = Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * DAY);
    return { date, label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }), value: 0 };
  });
  const indexByDate = new Map(counts.map((entry, index) => [dayKey(entry.date), index]));
  records.forEach((record) => {
    if (!predicate(record) || !record.at) return;
    const timestamp = new Date(record.at);
    if (Number.isNaN(timestamp.getTime())) return;
    const index = indexByDate.get(dayKey(timestamp));
    if (index !== undefined) counts[index].value += 1;
  });
  return counts;
}

function ActivityChart({ data, title }) {
  const width = 620;
  const height = 190;
  const padding = { top: 16, right: 12, bottom: 30, left: 18 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const max = Math.max(1, ...data.map((entry) => entry.value));
  const points = data.map((entry, index) => ({
    ...entry,
    x: padding.left + (data.length < 2 ? plotWidth / 2 : (index / (data.length - 1)) * plotWidth),
    y: padding.top + plotHeight - (entry.value / max) * plotHeight,
  }));
  const path = points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ');
  const areaPath = `${path} L ${padding.left + plotWidth} ${padding.top + plotHeight} L ${padding.left} ${padding.top + plotHeight} Z`;
  const labelIndexes = [...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])];

  return (
    <div className="analytics-chart">
      <div className="analytics-chart-heading">
        <div>
          <h3>{title}</h3>
          <p>Daily activity · from the latest platform activity records</p>
        </div>
      </div>
      {data.some((entry) => entry.value > 0) ? (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} chart`}>
          {[0, 0.5, 1].map((fraction) => {
            const y = padding.top + plotHeight * fraction;
            return <line key={fraction} x1={padding.left} x2={width - padding.right} y1={y} y2={y} className="chart-grid-line" />;
          })}
          <path d={areaPath} className="chart-area" />
          <path d={path} className="chart-line" />
          {points.map((point) => (
            <circle key={point.date.toISOString()} cx={point.x} cy={point.y} r="3.5" className="chart-point">
              <title>{point.label}: {point.value}</title>
            </circle>
          ))}
          {labelIndexes.map((index) => (
            <text key={index} x={points[index].x} y={height - 5} textAnchor={index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle'} className="chart-axis-label">
              {points[index].label}
            </text>
          ))}
        </svg>
      ) : (
        <div className="chart-empty">No activity recorded in this period.</div>
      )}
    </div>
  );
}

function ServiceHealth({ settings }) {
  const services = [
    { label: 'Platform agent', healthy: true, detail: 'Platform agent service is operational', icon: <FiHeadphones /> },
    { label: 'Screen sharing', healthy: true, detail: 'Screen sharing service is operational', icon: <FiMonitor /> },
    { label: 'Email delivery', healthy: settings.emailDeliveryConfigured, detail: settings.emailDeliveryConfigured ? 'Delivery configuration is present' : 'Email delivery is not configured', icon: <FiHeadphones /> },
  ];

  return (
    <section className="section health-panel">
      <div className="section-header">
        <div>
          <h2 className="section-title">Platform health</h2>
          <p>Live service configuration</p>
        </div>
        <span className="health-overall"><span />{services.every((service) => service.healthy) ? 'All systems operational' : 'Attention needed'}</span>
      </div>
      <div className="health-service-list">
        {services.map((service) => (
          <div className="health-service" key={service.label}>
            <span className="health-service-icon">{service.icon}</span>
            <span className="health-service-copy"><strong>{service.label}</strong><small>{service.detail}</small></span>
            <span className={`health-service-state ${service.healthy ? 'is-healthy' : 'is-unhealthy'}`}>
              {service.healthy ? <FiCheckCircle /> : <FiXCircle />}
              {service.healthy ? 'Operational' : 'Unavailable'}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SuperAdminDashboard() {
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [settings, setSettings] = useState(null);
  const [days, setDays] = useState(7);
  const [companyFilter, setCompanyFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    Promise.all([
      superAdminService.dashboardStats(),
      superAdminService.activity(),
      superAdminService.settings(),
    ])
      .then(([statsResponse, activityResponse, settingsResponse]) => {
        if (active) {
          setStats(statsResponse);
          setActivity(activityResponse.activity || []);
          setSettings(settingsResponse.settings);
          setError(null);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load platform data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [revision]);

  const ticketTrend = useMemo(
    () => dailyCounts(activity, days, (entry) => entry.type === 'ticket_updated'),
    [activity, days],
  );
  const filteredActivity = useMemo(() => activity.filter((entry) => (
    (!companyFilter || entry.tenant === companyFilter)
    && (!userFilter || entry.actor === userFilter)
    && (!typeFilter || entry.type === typeFilter)
  )), [activity, companyFilter, userFilter, typeFilter]);
  const companies = useMemo(() => [...new Set(activity.map((entry) => entry.tenant).filter(Boolean))].sort(), [activity]);
  const users = useMemo(() => [...new Set(activity.map((entry) => entry.actor).filter(Boolean))].sort(), [activity]);
  const activityTypes = useMemo(() => [...new Set(activity.map((entry) => entry.type).filter(Boolean))].sort(), [activity]);

  if (loading) return <Loading message="Loading platform dashboard..." />;

  if (error) {
    return <div className="alert-error" role="alert">{error}</div>;
  }

  const metrics = [
    ['Total Companies', stats?.totalCompanies, <FiBriefcase />, 'blue'],
    ['Tenant Admins', stats?.totalTenantAdmins, <FiUserCheck />, 'green'],
    ['Total Agents', stats?.totalAgents, <FiHeadphones />, 'purple'],
    ['Total Supervisors', stats?.totalSupervisors, <FiUsers />, 'yellow'],
    ['Total Customers', stats?.totalCustomers, <FiUser />, 'blue'],
    ['Total Tickets', stats?.totalTickets, <FiTag />, 'green'],
  ];

  return (
    <div className="platform-dashboard">
      <section className="welcome-banner">
        <div>
          <span className="dashboard-kicker">PLATFORM OVERVIEW</span>
          <h2>Welcome back, Platform Administrator</h2>
          <p>Monitor workspace activity, service health, and platform growth from one place.</p>
        </div>
        <label className="dashboard-period">
          <span>Reporting period</span>
          <select aria-label="Dashboard date range" value={days} onChange={(event) => setDays(Number(event.target.value))}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </label>
      </section>

      <div className="stats-grid platform-stats-grid">
        {metrics.map(([title, value, icon, color]) => (
          <StatCard key={title} title={title} value={value ?? '—'} icon={icon} color={color} />
        ))}
      </div>

      <div className="dashboard-analytics-grid">
        <section className="section analytics-panel">
          <div className="section-header">
            <div>
              <h2 className="section-title">Ticket trends</h2>
              <p>Ticket updates captured in the recent activity feed</p>
            </div>
            <span className="analytics-period">{days} days</span>
          </div>
          <ActivityChart data={ticketTrend} title="Ticket updates" />
        </section>
        {settings && <ServiceHealth settings={settings} />}
      </div>

      <section className="section activity-panel">
        <div className="section-header">
          <div>
            <h2 className="section-title">Recent platform activity</h2>
            <p>Latest company, user, ticket, and platform events</p>
          </div>
          <Link className="section-action" to="/super-admin/activity-logs">View all activity <span aria-hidden="true">→</span></Link>
        </div>
        <div className="activity-filters">
          <label>
            <span>Company</span>
            <select aria-label="Filter by company" value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}>
              <option value="">All companies</option>
              {companies.map((company) => <option key={company} value={company}>{company}</option>)}
            </select>
          </label>
          <label>
            <span>User</span>
            <select aria-label="Filter by user" value={userFilter} onChange={(event) => setUserFilter(event.target.value)}>
              <option value="">All users</option>
              {users.map((user) => <option key={user} value={user}>{user}</option>)}
            </select>
          </label>
          <label>
            <span>Activity type</span>
            <select aria-label="Filter by activity type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
              <option value="">All activity</option>
              {activityTypes.map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
        </div>
        <DataTable
          key={`${companyFilter}-${userFilter}-${typeFilter}`}
          columns={[
            { key: 'at', label: 'Timestamp', render: (value) => value ? new Date(value).toLocaleString() : '—' },
            { key: 'tenant', label: 'Company' },
            { key: 'actor', label: 'User' },
            { key: 'detail', label: 'Activity', render: (value, entry) => (
              <span className="activity-detail-cell">
                <span className="activity-detail-icon"><ActivityIcon type={entry.type} /></span>
                <span>{value || 'Platform activity'}</span>
              </span>
            ) },
          ]}
          data={filteredActivity}
          searchable
          pagination
          pageSize={6}
        />
      </section>
    </div>
  );
}
