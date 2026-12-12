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
    const [error, setError] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    if (isLoading) {
        return (
            <div className="page-center" role="status" aria-live="polite">
                <div className="spinner-card">
                    <div className="spinner" aria-hidden="true" />
                    <p>Checking active session...</p>
                </div>
            </div>
        );
    }

    if (isAuthenticated && user) {
        return <Navigate to={getDashboardRoute(user.role)} replace />;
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
            const authenticatedUser = await login({ email, password });
            navigate(getDashboardRoute(authenticatedUser.role), { replace: true });
        } catch (err) {
            if (err instanceof AuthApiError) {
                setError(err.message);
            } else {
                setError('Unable to sign in right now. Please try again.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="auth-layout">
            <section className="auth-card" aria-labelledby="login-heading">
                <div className="auth-header">
                    <span className="brand-badge">UbiQ</span>
                    <h1 id="login-heading">Sign in to your account</h1>
                    <p className="auth-subtitle">
                        Unified portal for Platform Admins, Tenant Teams, and Customers
                    </p>
                </div>
                {(error || sessionMessage) && (
                    <div className="alert-error" role="alert">
                        {error || sessionMessage}
                    </div>
                )}
                <form onSubmit={handleSubmit} className="auth-form" noValidate>
                    <div className="form-group">
                        <label htmlFor="email">Email address</label>
                        <input
                            id="email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            placeholder="name@company.com"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            disabled={submitting}
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="password">Password</label>
                        <div className="password-input-wrapper">
                            <input
                                id="password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                placeholder="Enter your password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                disabled={submitting}
                                required
                            />
                            <button
                                type="button"
                                className="password-visibility-toggle"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                aria-controls="password"
                                onClick={() => setShowPassword((visible) => !visible)}
                                disabled={submitting}
                            >
                                {showPassword
                                    ? <FiEyeOff aria-hidden="true" />
                                    : <FiEye aria-hidden="true" />}
                            </button>
                        </div>
                    </div>
                    <button type="submit" className="btn-primary" disabled={submitting}>
                        {submitting ? 'Signing in...' : 'Sign In'}
                    </button>
                </form>
                <div className="auth-footer">
                    <p className="register-prompt">
                        New customer? <Link to="/register">Create a customer account</Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
