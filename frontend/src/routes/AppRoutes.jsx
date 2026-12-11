import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { CustomerRegister } from '../pages/auth/Register';
import { Login } from '../pages/auth/Login';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { getDashboardRoute } from '../utils/roleRoutes';
import { getSidebarItems } from '../config/sidebarConfig';
import { ProtectedRoute } from './ProtectedRoute';

// Super Admin Pages
import { SuperAdminDashboard } from '../pages/super-admin/Dashboard';
import { Companies } from '../pages/super-admin/Companies';
import { CompanyDetails } from '../pages/super-admin/CompanyDetails';
import { UserManagement } from '../pages/super-admin/UserManagement';
import { PlatformReports } from '../pages/super-admin/PlatformReports';
import { ActivityLogs } from '../pages/super-admin/ActivityLogs';
import { PlatformSettings } from '../pages/super-admin/PlatformSettings';

// Tenant Admin Pages
import { TenantAdminDashboard } from '../pages/tenant-admin/Dashboard';
import { TenantCustomers } from '../pages/tenant-admin/Customers';
import { TenantAgents } from '../pages/tenant-admin/Agents';
import { Supervisors } from '../pages/tenant-admin/Supervisors';
import { TenantTickets } from '../pages/tenant-admin/Tickets';
import { TenantSettings } from '../pages/tenant-admin/Settings';

// Supervisor Pages
import { SupervisorDashboard } from '../pages/supervisor/Dashboard';
import { Team } from '../pages/supervisor/Team';
import { SupervisorTickets } from '../pages/supervisor/Tickets';
import { SupervisorUnassigned } from '../pages/supervisor/Unassigned';
import { Assignments } from '../pages/supervisor/Assignments';
import { SupervisorAgents } from '../pages/supervisor/Agents';
import { SupervisorConversations } from '../pages/supervisor/Conversations';
import { Monitoring } from '../pages/supervisor/Monitoring';
import { SupervisorPerformance } from '../pages/supervisor/Performance';

// Agent Pages
import { AgentDashboard } from '../pages/agent/Dashboard';
import { MyTickets } from '../pages/agent/MyTickets';
import { AgentUnassigned } from '../pages/agent/Unassigned';
import { AgentConversations } from '../pages/agent/Conversations';
import { AgentEmail } from '../pages/agent/Email';
import { AgentCustomers } from '../pages/agent/Customers';
import { AgentNotifications } from '../pages/agent/Notifications';
import { AgentPerformance } from '../pages/agent/Performance';

// Customer Pages
import { CustomerDashboard } from '../pages/customer/Dashboard';
import { NewConversation } from '../pages/customer/NewConversation';
import { CustomerChat } from '../pages/customer/Chat';
import { CustomerTickets } from '../pages/customer/Tickets';
import { History } from '../pages/customer/History';
import { CustomerNotifications } from '../pages/customer/Notifications';
import { CustomerProfile } from '../pages/customer/Profile';

function RootRedirect() {
    const { user, isAuthenticated, isLoading } = useAuth();
    if (isLoading) {
        return (_jsx("div", { className: "page-center", role: "status", "aria-live": "polite", children: _jsxs("div", { className: "spinner-card", children: [_jsx("div", { className: "spinner", "aria-hidden": "true" }), _jsx("p", { children: "Loading workspace..." })] }) }));
    }
    if (isAuthenticated && user) {
        return _jsx(Navigate, { to: getDashboardRoute(user.role), replace: true });
    }
    return _jsx(Navigate, { to: "/login", replace: true });
}

export function AppRoutes() {
    return (_jsxs(Routes, { children: [_jsx(Route, { path: "/", element: _jsx(RootRedirect, {}) }), _jsx(Route, { path: "/login", element: _jsx(Login, {}) }), _jsx(Route, { path: "/register", element: _jsx(CustomerRegister, {}) }), 
        // Super Admin Routes
        _jsx(Route, { element: _jsx(ProtectedRoute, { allowedRoles: ['super_admin'] }), children: _jsxs(Route, { path: "/super-admin/*", element: _jsx(DashboardLayout, { sidebarItems: getSidebarItems('super_admin') }), children: [
            _jsx(Route, { path: "dashboard", element: _jsx(SuperAdminDashboard, {}) }),
            _jsx(Route, { path: "companies", element: _jsx(Companies, {}) }),
            _jsx(Route, { path: "company-details", element: _jsx(CompanyDetails, {}) }),
            _jsx(Route, { path: "users", element: _jsx(UserManagement, {}) }),
            _jsx(Route, { path: "reports", element: _jsx(PlatformReports, {}) }),
            _jsx(Route, { path: "activity-logs", element: _jsx(ActivityLogs, {}) }),
            _jsx(Route, { path: "settings", element: _jsx(PlatformSettings, {}) }),
            _jsx(Route, { path: "", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
        ] }) }),
        
        // Tenant Admin Routes
        _jsx(Route, { element: _jsx(ProtectedRoute, { allowedRoles: ['tenant_admin'] }), children: _jsxs(Route, { path: "/tenant-admin/*", element: _jsx(DashboardLayout, { sidebarItems: getSidebarItems('tenant_admin') }), children: [
            _jsx(Route, { path: "dashboard", element: _jsx(TenantAdminDashboard, {}) }),
            _jsx(Route, { path: "customers", element: _jsx(TenantCustomers, {}) }),
            _jsx(Route, { path: "agents", element: _jsx(TenantAgents, {}) }),
            _jsx(Route, { path: "supervisors", element: _jsx(Supervisors, {}) }),
            _jsx(Route, { path: "tickets", element: _jsx(TenantTickets, {}) }),
            _jsx(Route, { path: "settings", element: _jsx(TenantSettings, {}) }),
            _jsx(Route, { path: "", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
            _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
        ] }) }),
        
        // Supervisor Routes
        _jsx(Route, { element: _jsx(ProtectedRoute, { allowedRoles: ['supervisor'] }), children: _jsxs(Route, { path: "/supervisor/*", element: _jsx(DashboardLayout, { sidebarItems: getSidebarItems('supervisor') }), children: [
            _jsx(Route, { path: "dashboard", element: _jsx(SupervisorDashboard, {}) }),
            _jsx(Route, { path: "team", element: _jsx(Team, {}) }),
            _jsx(Route, { path: "tickets", element: _jsx(SupervisorTickets, {}) }),
            _jsx(Route, { path: "unassigned", element: _jsx(SupervisorUnassigned, {}) }),
            _jsx(Route, { path: "assignments", element: _jsx(Assignments, {}) }),
            _jsx(Route, { path: "agents", element: _jsx(SupervisorAgents, {}) }),
            _jsx(Route, { path: "conversations", element: _jsx(SupervisorConversations, {}) }),
            _jsx(Route, { path: "monitoring", element: _jsx(Monitoring, {}) }),
            _jsx(Route, { path: "performance", element: _jsx(SupervisorPerformance, {}) }),
            _jsx(Route, { path: "", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
        ] }) }),
        
        // Agent Routes
        _jsx(Route, { element: _jsx(ProtectedRoute, { allowedRoles: ['agent'] }), children: _jsxs(Route, { path: "/agent/*", element: _jsx(DashboardLayout, { sidebarItems: getSidebarItems('agent') }), children: [
            _jsx(Route, { path: "dashboard", element: _jsx(AgentDashboard, {}) }),
            _jsx(Route, { path: "my-tickets", element: _jsx(MyTickets, {}) }),
            _jsx(Route, { path: "unassigned", element: _jsx(AgentUnassigned, {}) }),
            _jsx(Route, { path: "conversations", element: _jsx(AgentConversations, {}) }),
            _jsx(Route, { path: "email", element: _jsx(AgentEmail, {}) }),
            _jsx(Route, { path: "customers", element: _jsx(AgentCustomers, {}) }),
            _jsx(Route, { path: "notifications", element: _jsx(AgentNotifications, {}) }),
            _jsx(Route, { path: "performance", element: _jsx(AgentPerformance, {}) }),
            _jsx(Route, { path: "", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
            _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
        ] }) }),
        
        // Customer Routes
        _jsx(Route, { element: _jsx(ProtectedRoute, { allowedRoles: ['customer'] }), children: _jsxs(Route, { path: "/customer/*", element: _jsx(DashboardLayout, { sidebarItems: getSidebarItems('customer') }), children: [
            _jsx(Route, { path: "dashboard", element: _jsx(CustomerDashboard, {}) }),
            _jsx(Route, { path: "new-conversation", element: _jsx(NewConversation, {}) }),
            _jsx(Route, { path: "chat", element: _jsx(CustomerChat, {}) }),
            _jsx(Route, { path: "tickets", element: _jsx(CustomerTickets, {}) }),
            _jsx(Route, { path: "history", element: _jsx(History, {}) }),
            _jsx(Route, { path: "notifications", element: _jsx(CustomerNotifications, {}) }),
            _jsx(Route, { path: "profile", element: _jsx(CustomerProfile, {}) }),
            _jsx(Route, { path: "", element: _jsx(Navigate, { to: "dashboard", replace: true }) }),
        ] }) }),
        
        _jsx(Route, { path: "*", element: _jsx(RootRedirect, {}) })] }));
}
