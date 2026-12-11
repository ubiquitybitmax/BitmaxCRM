import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS } from '../../utils/roleRoutes';
export function RoleDashboard({ expectedRole, title, description, capabilities, }) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const state = location.state;
    const handleLogout = async () => {
        await logout();
        navigate('/login', { replace: true });
    };
    return (_jsxs("div", { className: "dashboard-layout", children: [_jsxs("header", { className: "dashboard-header", children: [_jsxs("div", { className: "dashboard-brand", children: [_jsx("span", { className: "brand-badge", children: "UbiQ" }), _jsx("span", { className: "role-pill", children: ROLE_LABELS[expectedRole] })] }), _jsxs("div", { className: "dashboard-user-bar", children: [_jsxs("div", { className: "user-meta", children: [_jsx("strong", { children: user?.name }), _jsx("span", { children: user?.email })] }), _jsx("button", { type: "button", className: "btn-secondary", onClick: handleLogout, children: "Logout" })] })] }), _jsxs("main", { className: "dashboard-main", children: [state?.accessDenied && (_jsx("div", { className: "alert-warning", role: "status", children: state.accessDenied })), _jsxs("section", { className: "dashboard-hero", children: [_jsx("h1", { children: title }), _jsx("p", { children: description })] }), _jsxs("section", { className: "dashboard-grid", children: [_jsxs("div", { className: "info-card", children: [_jsx("h2", { children: "Session Context" }), _jsxs("dl", { className: "session-details", children: [_jsxs("div", { children: [_jsx("dt", { children: "User ID" }), _jsx("dd", { children: user?.id })] }), _jsxs("div", { children: [_jsx("dt", { children: "Authenticated Role" }), _jsx("dd", { children: user?.role })] }), _jsxs("div", { children: [_jsx("dt", { children: "Tenant Scope" }), _jsx("dd", { children: user?.tenantId ?? 'Platform-wide (super_admin)' })] }), user?.status && (_jsxs("div", { children: [_jsx("dt", { children: "Availability Status" }), _jsx("dd", { children: user.status })] }))] })] }), _jsxs("div", { className: "info-card", children: [_jsx("h2", { children: "Authorized Module Scope" }), _jsx("ul", { className: "capability-list", children: capabilities.map((item) => (_jsx("li", { children: item }, item))) })] })] })] })] }));
}
