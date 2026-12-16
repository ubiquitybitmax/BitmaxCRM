import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { Header } from '../components/layout/Header';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../hooks/useSocket';
import { agentService } from '../services/support.service';

function RealtimeAssignmentEvents({ role }) {
  const { socket } = useSocket();
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!socket) return undefined;
    const refreshEvent = {
      agent: 'crm:agent-ticket-updated',
      customer: 'crm:customer-ticket-assigned',
      supervisor: 'crm:supervisor-ticket-updated',
      tenant_admin: 'crm:tenant-admin-data-updated',
      super_admin: 'crm:super-admin-data-updated',
    }[role];
    const handleUpdate = (type, payload) => {
      const detail = { ...payload, eventType: type };
      window.dispatchEvent(new CustomEvent(refreshEvent, { detail }));
      if (type !== 'platform:data-updated') {
        window.dispatchEvent(new CustomEvent('crm:workspace-data-updated', { detail }));
      }
      if (
        type !== 'ticket:assigned' ||
        !['agent', 'customer'].includes(role)
      ) return;
      setNotice({
        ticketId: payload?.ticketId || payload?.ticket?.id || payload?.ticket?._id,
        ticketNumber: payload?.ticketNumber || payload?.ticket?.ticketNumber,
        agentName: payload?.assignedAgent?.name,
      });
    };
    const eventTypes = role === 'super_admin'
      ? ['platform:data-updated']
      : ['ticket:created', 'ticket:assigned', 'ticket:unassigned', 'ticket:activity', 'tenant:data-updated'];
    const handlers = eventTypes.map((type) => {
      const handler = (payload) => handleUpdate(type, payload);
      socket.on(type, handler);
      return [type, handler];
    });
    return () => handlers.forEach(([type, handler]) => socket.off(type, handler));
  }, [role, socket]);

  if (!notice) return null;
  const isAgent = role === 'agent';
  return (
    <aside className="agent-assignment-notice" role="status">
      <span>
        {isAgent ? 'New ticket assigned' : 'Your ticket was assigned'}
        {notice.ticketNumber ? `: ${notice.ticketNumber}` : ''}
        {!isAgent && notice.agentName ? ` to ${notice.agentName}` : ''}
      </span>
      {notice.ticketId && (
        <Link to={`${isAgent ? '/agent/conversations' : '/customer/chat'}?ticketId=${encodeURIComponent(notice.ticketId)}`}>
          Open ticket
        </Link>
      )}
      <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss assignment notice">
        Dismiss
      </button>
    </aside>
  );
}

export function DashboardLayout({ sidebarItems }) {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [availability, setAvailability] = useState(
    user?.status === 'busy' ? 'busy' : user?.status === 'available' ? 'active' : 'active',
  );

  useEffect(() => {
    if (!user) return;
    setAvailability(user.status === 'busy' ? 'busy' : 'active');
  }, [user?.status]);

  const toggleAvailability = async () => {
    const nextAvailability = availability === 'active' ? 'busy' : 'active';
    setAvailability(nextAvailability);
    if (user?.role === 'agent') {
      try {
        await agentService.availability(nextAvailability === 'active' ? 'available' : 'busy');
      } catch {
        setAvailability((current) => current === nextAvailability
          ? (nextAvailability === 'active' ? 'busy' : 'active')
          : current);
      }
    }
  };

  return (
    <div
      className={[
        'dashboard-layout',
        sidebarOpen && 'dashboard-sidebar-open',
        sidebarCollapsed && 'dashboard-sidebar-collapsed',
      ].filter(Boolean).join(' ')}
    >
      {['agent', 'customer', 'supervisor', 'tenant_admin', 'super_admin'].includes(user?.role) && (
        <RealtimeAssignmentEvents role={user.role} />
      )}
      <Sidebar
        items={sidebarItems}
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
        onNavigate={() => setSidebarOpen(false)}
      />
      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <div className="dashboard-content">
        <Header
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
          availability={availability}
          onToggleAvailability={() => { void toggleAvailability(); }}
        />
        <main className="dashboard-main">
          <Outlet context={{ availability }} />
        </main>
      </div>
    </div>
  );
}
