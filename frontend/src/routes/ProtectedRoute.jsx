import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDashboardRoute } from '../utils/roleRoutes';
export function ProtectedRoute({ allowedRoles }) {
    const { user, isAuthenticated, isLoading } = useAuth();
    const location = useLocation();
    if (isLoading) {
        return (_jsx("div", { className: "page-center", role: "status", "aria-live": "polite", children: _jsxs("div", { className: "spinner-card", children: [_jsx("div", { className: "spinner", "aria-hidden": "true" }), _jsx("p", { children: "Verifying your session..." })] }) }));
    }
    if (!isAuthenticated || !user) {
        return _jsx(Navigate, { to: "/login", replace: true, state: { from: location.pathname } });
    }
    if (!allowedRoles.includes(user.role)) {
        return (_jsx(Navigate, { to: getDashboardRoute(user.role), replace: true, state: {
                accessDenied: `Access denied: ${user.role} cannot access ${location.pathname}.`,
            } }));
    }
    return _jsx(Outlet, {});
}
