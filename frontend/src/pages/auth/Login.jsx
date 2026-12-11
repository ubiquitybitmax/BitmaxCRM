import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { AuthApiError } from '../../services/auth.service';
import { getDashboardRoute } from '../../utils/roleRoutes';
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
export function Login() {
    const { login, user, isAuthenticated, isLoading, sessionMessage, clearSessionMessage } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [tenantIdentifier, setTenantIdentifier] = useState('');
    const [showTenantField, setShowTenantField] = useState(false);
    const [error, setError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    if (isLoading) {
        return (_jsx("div", { className: "page-center", role: "status", "aria-live": "polite", children: _jsxs("div", { className: "spinner-card", children: [_jsx("div", { className: "spinner", "aria-hidden": "true" }), _jsx("p", { children: "Checking active session..." })] }) }));
    }
    if (isAuthenticated && user) {
        return _jsx(Navigate, { to: getDashboardRoute(user.role), replace: true });
    }
    const validateForm = () => {
        const trimmedEmail = email.trim();
        if (!trimmedEmail) {
            return 'Email address is required.';
        }
        if (!EMAIL_REGEX.test(trimmedEmail)) {
            return 'Please enter a valid email address.';
        }
        if (!password) {
            return 'Password is required.';
        }
        if (password.length < 6) {
            return 'Password must be at least 6 characters long.';
        }
        return null;
    };
    const handleSubmit = async (event) => {
        event.preventDefault();
        clearSessionMessage();
        setError(null);
        const validationError = validateForm();
        if (validationError) {
            setError(validationError);
            return;
        }
        setSubmitting(true);
        try {
            const authenticatedUser = await login({
                email,
                password,
                ...(showTenantField && tenantIdentifier.trim()
                    ? { tenantIdentifier: tenantIdentifier.trim() }
                    : {}),
            });
            navigate(getDashboardRoute(authenticatedUser.role), { replace: true });
        }
        catch (err) {
            if (err instanceof AuthApiError) {
                setError(err.message);
                if (err.status === 400 && err.message.toLowerCase().includes('company identifier')) {
                    setShowTenantField(true);
                }
            }
            else {
                setError('Unable to sign in right now. Please try again.');
            }
        }
        finally {
            setSubmitting(false);
        }
    };
    return (_jsx("main", { className: "auth-layout", children: _jsxs("section", { className: "auth-card", "aria-labelledby": "login-heading", children: [_jsxs("div", { className: "auth-header", children: [_jsx("span", { className: "brand-badge", children: "UbiQ" }), _jsx("h1", { id: "login-heading", children: "Sign in to your account" }), _jsx("p", { className: "auth-subtitle", children: "Unified portal for Platform Admins, Tenant Teams, and Customers" })] }), (error || sessionMessage) && (_jsx("div", { className: "alert-error", role: "alert", children: error || sessionMessage })), _jsxs("form", { onSubmit: handleSubmit, className: "auth-form", noValidate: true, children: [_jsxs("div", { className: "form-group", children: [_jsx("label", { htmlFor: "email", children: "Email address" }), _jsx("input", { id: "email", name: "email", type: "email", autoComplete: "email", placeholder: "name@company.com", value: email, onChange: (e) => setEmail(e.target.value), disabled: submitting, required: true })] }), _jsxs("div", { className: "form-group", children: [_jsx("label", { htmlFor: "password", children: "Password" }), _jsxs("div", { className: "password-input-wrapper", children: [_jsx("input", { id: "password", name: "password", type: showPassword ? "text" : "password", autoComplete: "current-password", placeholder: "Enter your password", value: password, onChange: (e) => setPassword(e.target.value), disabled: submitting, required: true }), _jsx("button", { type: "button", className: "password-visibility-toggle", "aria-label": showPassword ? "Hide password" : "Show password", "aria-controls": "password", onClick: () => setShowPassword((visible) => !visible), disabled: submitting, children: _jsx(showPassword ? FiEyeOff : FiEye, { "aria-hidden": "true" }) })] })] }), showTenantField && (_jsxs("div", { className: "form-group", children: [_jsx("label", { htmlFor: "tenantIdentifier", children: "Company Identifier (optional)" }), _jsx("input", { id: "tenantIdentifier", name: "tenantIdentifier", type: "text", placeholder: "e.g. acme-corp", value: tenantIdentifier, onChange: (e) => setTenantIdentifier(e.target.value), disabled: submitting })] })), _jsx("button", { type: "submit", className: "btn-primary", disabled: submitting, children: submitting ? 'Signing in...' : 'Sign In' })] }), _jsxs("div", { className: "auth-footer", children: [_jsx("button", { type: "button", className: "link-button", onClick: () => setShowTenantField((prev) => !prev), children: showTenantField ? 'Hide company identifier' : 'Belong to multiple companies?' }), _jsxs("p", { className: "register-prompt", children: ["New customer? ", _jsx(Link, { to: "/register", children: "Create a customer account" })] })] })] }) }));
}
