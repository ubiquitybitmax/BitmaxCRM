import { Link, NavLink } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiCommand } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';

export function Sidebar({ items, open = false, collapsed = false, onNavigate, onToggleCollapse }) {
  const { user } = useAuth();
  const initials = (user?.name || 'Support User')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <aside className={`sidebar${open ? ' sidebar-open' : ''}${collapsed ? ' sidebar-collapsed' : ''}`}>
      <div className="sidebar-header">
        <Link
          className="sidebar-brand"
          to={items[0]?.path || '/'}
          onClick={onNavigate}
          aria-label="UbiQ support workspace"
          title={collapsed ? 'UbiQ support workspace' : undefined}
        >
          <span className="sidebar-brand-mark"><FiCommand aria-hidden="true" /></span>
          <span className="sidebar-brand-copy">
            <strong>UbiQ</strong>
            <small>SUPPORT WORKSPACE</small>
          </span>
        </Link>
      </div>
      <button
        className="sidebar-collapse-toggle"
        type="button"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        onClick={onToggleCollapse}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed
          ? <FiChevronRight aria-hidden="true" />
          : <FiChevronLeft aria-hidden="true" />}
      </button>
      <nav className="sidebar-nav">
        <p className="sidebar-section-label">Workspace</p>
        <ul className="sidebar-menu">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.path} className="sidebar-menu-item">
                <NavLink
                  to={item.path}
                  className={({ isActive: isNavLinkActive }) => 
                    `sidebar-link ${isNavLinkActive ? 'sidebar-link-active' : ''}`
                  }
                  end={item.exact}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  data-tooltip={collapsed ? item.label : undefined}
                >
                  {Icon && <Icon className="sidebar-icon" aria-hidden="true" />}
                  <span className="sidebar-text">{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="sidebar-user">
        <span className="sidebar-user-avatar">{initials}</span>
        <span className="sidebar-user-copy">
          <strong>{user?.name || 'Support User'}</strong>
          <small>{user?.role?.replaceAll('_', ' ') || 'Workspace member'}</small>
        </span>
      </div>
    </aside>
  );
}
