import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FiBell,
  FiChevronDown,
  FiChevronRight,
  FiHome,
  FiLogOut,
  FiMenu,
  FiSearch,
  FiX,
} from 'react-icons/fi';
import { ROLE_LABELS } from '../../utils/roleRoutes';
import { getSidebarItems } from '../../config/sidebarConfig';

export function Header({
  sidebarOpen = false,
  onToggleSidebar,
  availability = 'active',
  onToggleAvailability,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const accountRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const sidebarItems = getSidebarItems(user?.role);
  const currentItem = sidebarItems.find((item) => location.pathname === item.path)
    || sidebarItems.find((item) => location.pathname.startsWith(`${item.path}/`));
  const pageTitle = currentItem?.label
    || location.pathname.split('/').filter(Boolean).at(-1)?.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
    || 'Workspace';
  const breadcrumbs = location.pathname.split('/').filter(Boolean).slice(1);
  const searchResults = sidebarItems.filter((item) => (
    search.trim() && item.label.toLowerCase().includes(search.trim().toLowerCase())
  ));
  const notificationPath = user?.role === 'super_admin'
    ? '/super-admin/activity-logs'
    : ['agent', 'customer'].includes(user?.role)
      ? `/${user.role}/notifications`
      : null;

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    if (!userMenuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!accountRef.current?.contains(event.target)) setUserMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!searchOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [searchOpen]);

  return (
    <header className="dashboard-header">
      <div className="header-left">
        <button
          className="mobile-menu-toggle"
          type="button"
          aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={onToggleSidebar}
        >
          {sidebarOpen ? <FiX aria-hidden="true" /> : <FiMenu aria-hidden="true" />}
        </button>
        <div>
          <nav className="header-breadcrumbs" aria-label="Breadcrumb">
            <Link to={sidebarItems[0]?.path || '/'} aria-label="Workspace home"><FiHome /></Link>
            {breadcrumbs.map((crumb, index) => (
              <span key={`${crumb}-${index}`} className={index === breadcrumbs.length - 1 ? 'is-current' : ''}>
                <FiChevronRight aria-hidden="true" />
                {index === breadcrumbs.length - 1 ? pageTitle : crumb.replaceAll('-', ' ')}
              </span>
            ))}
          </nav>
          <h1 className="header-title">{pageTitle}</h1>
        </div>
      </div>
      <div className="header-right">
        {['agent', 'supervisor'].includes(user?.role) && (
          <>
            <button
              className={`availability-toggle availability-toggle-${availability}`}
              type="button"
              role="switch"
              aria-label="Availability status"
              aria-checked={availability === 'active'}
              onClick={onToggleAvailability}
              title={`Set status to ${availability === 'active' ? 'busy' : 'active'}`}
            >
              <span className="availability-toggle-thumb" aria-hidden="true" />
              <span>{availability === 'active' ? 'Active' : 'Busy'}</span>
            </button>
          </>
        )}
        <div className="header-search" ref={searchRef} onClick={() => searchInputRef.current?.focus()}>
          <FiSearch aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            aria-label="Search workspace"
            aria-expanded={searchOpen}
            aria-controls="header-search-results"
            placeholder="Search pages..."
            value={search}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => {
              setSearch(event.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && searchResults[0]) {
                navigate(searchResults[0].path);
                setSearch('');
                setSearchOpen(false);
              }
            }}
            onClick={() => setSearchOpen(true)}
          />
          {searchOpen && search.trim() && (
            <div className="header-search-results" id="header-search-results">
              {searchResults.length ? searchResults.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.path} to={item.path} onClick={() => {
                    setSearch('');
                    setSearchOpen(false);
                  }}>
                    {Icon && <Icon aria-hidden="true" />}
                    <span>{item.label}</span>
                    <FiChevronRight aria-hidden="true" />
                  </Link>
                );
              }) : <p>No matching pages</p>}
            </div>
          )}
        </div>
        {notificationPath && (
          <button
            className="header-icon-button"
            type="button"
            aria-label={user?.role === 'super_admin' ? 'View activity logs' : 'View notifications'}
            title={user?.role === 'super_admin' ? 'Activity logs' : 'Notifications'}
            onClick={() => navigate(notificationPath)}
          >
            <FiBell aria-hidden="true" />
          </button>
        )}
        <div className="header-account" ref={accountRef}>
          <button
            type="button"
            className="header-user-trigger"
            aria-label="Open account menu"
            aria-haspopup="true"
            aria-expanded={userMenuOpen}
            aria-controls={userMenuOpen ? 'header-user-menu' : undefined}
            onClick={() => setUserMenuOpen((open) => !open)}
          >
            <span className="header-user-avatar" aria-hidden="true">
              {(user?.name || 'U').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
            </span>
            <FiChevronDown className="header-user-chevron" aria-hidden="true" />
          </button>
          {userMenuOpen && (
            <div className="header-user-menu" id="header-user-menu">
              <div className="header-user-menu-info">
                <strong>{user?.name || 'User'}</strong>
                <span>{user?.role ? ROLE_LABELS[user.role] : ''}</span>
              </div>
              <button
                type="button"
                className="header-user-menu-logout"
                onClick={handleLogout}
              >
                <FiLogOut aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
