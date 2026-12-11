import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FiGrid, FiTag } from 'react-icons/fi';

const authState = vi.hoisted(() => ({
  user: { name: 'Demo Agent', role: 'agent' },
  logout: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

import { DashboardLayout } from '../layouts/DashboardLayout';
import { getSidebarItems } from '../config/sidebarConfig';

const sidebarItems = [
  { path: '/agent/dashboard', label: 'Dashboard', icon: FiGrid, exact: true },
  { path: '/agent/my-tickets', label: 'My Tickets', icon: FiTag },
];

function renderDashboard(role = 'agent') {
  authState.user = {
    name: role === 'supervisor' ? 'Demo Supervisor' : 'Demo Agent',
    role,
  };
  return render(
    <MemoryRouter initialEntries={['/agent/dashboard']}>
      <Routes>
        <Route path="/agent" element={<DashboardLayout sidebarItems={sidebarItems} />}>
          <Route path="dashboard" element={<p>Dashboard content</p>} />
        </Route>
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('dashboard sidebar controls', () => {
  it('omits the requested customer and agent navigation items', () => {
    const customerLabels = getSidebarItems('customer').map((item) => item.label);
    const agentLabels = getSidebarItems('agent').map((item) => item.label);

    expect(customerLabels).not.toContain('Conversation History');
    expect(customerLabels).not.toContain('Notifications');
    expect(customerLabels).not.toContain('My Tickets');
    expect(agentLabels).not.toContain('Customer Details');
    expect(agentLabels).not.toContain('Notifications');
    expect(agentLabels).not.toContain('My Performance');
    expect(agentLabels).not.toContain('Live Chat');
  });

  it('collapses to an icon rail and expands back to full navigation', () => {
    renderDashboard();
    const sidebar = screen.getByRole('complementary');
    const collapseButton = screen.getByRole('button', { name: 'Collapse sidebar' });

    fireEvent.click(collapseButton);

    expect(sidebar).toHaveClass('sidebar-collapsed');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'data-tooltip',
      'Dashboard',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(sidebar).not.toHaveClass('sidebar-collapsed');
  });

  it.each(['agent', 'supervisor', 'customer', 'tenant_admin', 'super_admin'])(
    'places the collapse control on the side panel for %s',
    (role) => {
    renderDashboard(role);
    const sidebar = screen.getByRole('complementary');
    const toggle = within(sidebar).getByRole('button', { name: 'Collapse sidebar' });

    expect(sidebar).toContainElement(toggle);
    },
  );

  it.each(['agent', 'supervisor'])('toggles availability between active and busy for %s', (role) => {
    renderDashboard(role);
    const availabilityToggle = screen.getByRole('switch', { name: 'Availability status' });

    expect(availabilityToggle).toHaveAttribute('aria-checked', 'true');
    expect(availabilityToggle).toHaveTextContent('Active');

    fireEvent.click(availabilityToggle);
    expect(availabilityToggle).toHaveAttribute('aria-checked', 'false');
    expect(availabilityToggle).toHaveTextContent('Busy');

    fireEvent.click(availabilityToggle);
    expect(availabilityToggle).toHaveAttribute('aria-checked', 'true');
    expect(availabilityToggle).toHaveTextContent('Active');
  });

  it('shows the sidebar collapse control for customers without showing agent availability', () => {
    renderDashboard('customer');

    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Availability status' })).not.toBeInTheDocument();
  });

  it('opens and closes the mobile navigation drawer', () => {
    renderDashboard();
    const sidebar = screen.getByRole('complementary');

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(sidebar).toHaveClass('sidebar-open');
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Close navigation menu' })
        .find((button) => button.classList.contains('mobile-menu-toggle')),
    );
    expect(sidebar).not.toHaveClass('sidebar-open');
  });

  it('shows account details and sign out only after opening the header avatar menu', async () => {
    authState.logout.mockClear();
    renderDashboard();
    const header = within(screen.getByRole('banner'));

    expect(header.queryByText('Demo Agent')).not.toBeInTheDocument();
    fireEvent.click(header.getByRole('button', { name: 'Open account menu' }));
    expect(header.getByText('Demo Agent')).toBeInTheDocument();
    expect(header.getByText('Support Agent')).toBeInTheDocument();

    fireEvent.click(header.getByRole('button', { name: 'Logout' }));
    expect(authState.logout).toHaveBeenCalledOnce();
    expect(await screen.findByText('Login page')).toBeInTheDocument();
  });
});
