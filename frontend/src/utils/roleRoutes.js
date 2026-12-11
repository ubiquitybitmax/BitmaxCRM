/**
 * Exact role-to-dashboard route mapping for all five platform roles.
 * Centralized here so route redirects are never duplicated across components.
 */
export const ROLE_ROUTES = {
    super_admin: '/super-admin/dashboard',
    tenant_admin: '/tenant-admin/dashboard',
    supervisor: '/supervisor/dashboard',
    agent: '/agent/dashboard',
    customer: '/customer/dashboard',
};
export const ROLE_LABELS = {
    super_admin: 'Platform Super Admin',
    tenant_admin: 'Tenant Admin',
    supervisor: 'Supervisor',
    agent: 'Support Agent',
    customer: 'Customer',
};
/**
 * Returns the dashboard route for a given user role,
 * falling back to /login if an unknown role is encountered.
 */
export function getDashboardRoute(role) {
    if (!role || !(role in ROLE_ROUTES)) {
        return '/login';
    }
    return ROLE_ROUTES[role];
}
