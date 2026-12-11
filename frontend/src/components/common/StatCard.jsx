export function StatCard({ title, value, icon, trend, trendValue, color = 'blue' }) {
  const colorClasses = {
    blue: 'stat-card-blue',
    green: 'stat-card-green',
    yellow: 'stat-card-yellow',
    red: 'stat-card-red',
    purple: 'stat-card-purple',
  };

  return (
    <div className={`stat-card ${colorClasses[color] || colorClasses.blue}`}>
      <div className="stat-card-content">
        <div className="stat-card-header">
          <span className="stat-card-title">{title}</span>
          {icon && <span className="stat-card-icon" aria-hidden="true">{icon}</span>}
        </div>
        <div className="stat-card-value">{value}</div>
        {trend && (
          <div className={`stat-card-trend ${trend === 'up' ? 'trend-up' : 'trend-down'}`}>
            {trend === 'up' ? '↑' : '↓'} {trendValue}
          </div>
        )}
      </div>
    </div>
  );
}
