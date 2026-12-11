import {
  FiActivity,
  FiBarChart2,
  FiBriefcase,
  FiClipboard,
  FiEye,
  FiFileText,
  FiGrid,
  FiHeadphones,
  FiMail,
  FiMessageSquare,
  FiRefreshCw,
  FiSettings,
  FiShield,
  FiTag,
  FiUser,
  FiUserCheck,
  FiUsers,
} from 'react-icons/fi';

export const SIDEBAR_CONFIG = {
  super_admin: [
    { path: '/super-admin/dashboard', label: 'Dashboard', icon: FiGrid, exact: true },
    { path: '/super-admin/companies', label: 'Companies', icon: FiBriefcase },
    { path: '/super-admin/company-details', label: 'Company Details', icon: FiFileText },
    { path: '/super-admin/users', label: 'User Management', icon: FiUsers },
    { path: '/super-admin/reports', label: 'Platform Reports', icon: FiBarChart2 },
    { path: '/super-admin/activity-logs', label: 'Activity Logs', icon: FiActivity },
    { path: '/super-admin/settings', label: 'Platform Settings', icon: FiSettings },
  ],
  tenant_admin: [
    { path: '/tenant-admin/dashboard', label: 'Dashboard', icon: FiGrid, exact: true },
    { path: '/tenant-admin/customers', label: 'Customers', icon: FiUser },
    { path: '/tenant-admin/agents', label: 'Agents', icon: FiHeadphones },
    { path: '/tenant-admin/supervisors', label: 'Supervisors', icon: FiUserCheck },
    { path: '/tenant-admin/tickets', label: 'All Tickets', icon: FiTag },
    { path: '/tenant-admin/settings', label: 'Tenant Profile', icon: FiSettings },
  ],
  supervisor: [
    { path: '/supervisor/dashboard', label: 'Dashboard', icon: FiGrid, exact: true },
    { path: '/supervisor/team', label: 'Team Overview', icon: FiUsers },
    { path: '/supervisor/tickets', label: 'All Team Tickets', icon: FiTag },
    { path: '/supervisor/unassigned', label: 'Unassigned Tickets', icon: FiClipboard },
    { path: '/supervisor/assignments', label: 'Ticket Assignments', icon: FiRefreshCw },
    { path: '/supervisor/agents', label: 'Agent Management', icon: FiHeadphones },
    { path: '/supervisor/conversations', label: 'Customer Conversations', icon: FiMessageSquare },
    { path: '/supervisor/monitoring', label: 'Live Chat Monitoring', icon: FiEye },
    { path: '/supervisor/performance', label: 'Performance Reports', icon: FiBarChart2 },
  ],
  agent: [
    { path: '/agent/dashboard', label: 'Dashboard', icon: FiGrid, exact: true },
    { path: '/agent/my-tickets', label: 'My Tickets', icon: FiTag },
    { path: '/agent/unassigned', label: 'Unassigned Tickets', icon: FiClipboard },
    { path: '/agent/conversations', label: 'Customer Conversations', icon: FiMessageSquare },
  ],
  customer: [
    { path: '/customer/dashboard', label: 'Dashboard', icon: FiGrid, exact: true },
    { path: '/customer/new-conversation', label: 'Start New Conversation', icon: FiMail },
    { path: '/customer/chat', label: 'Chat with Support', icon: FiMessageSquare },
    { path: '/customer/profile', label: 'My Profile', icon: FiUser },
  ],
};

export function getSidebarItems(role) {
  return SIDEBAR_CONFIG[role] || [];
}
