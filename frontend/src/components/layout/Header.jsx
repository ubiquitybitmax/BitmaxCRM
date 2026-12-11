import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiLogOut, FiMenu, FiX } from 'react-icons/fi';
import { ROLE_LABELS } from '../../utils/roleRoutes';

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
  const accountRef = useRef(null);
  const roleBase = `/${(user?.role || '').replaceAll('_', '-')}`;
  const pageTitle = location.pathname === `${roleBase}/dashboard`
    ? 'Dashboard'
    : location.pathname
      .split('/')
      .filter(Boolean)
      .at(-1)
      ?.replaceAll('-', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Workspace';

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
          <span className="header-eyebrow">CUSTOMER SUPPORT</span>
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
