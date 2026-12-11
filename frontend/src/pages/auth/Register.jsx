import { useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AuthApiError, authService } from '../../services/auth.service';
import { getDashboardRoute } from '../../utils/roleRoutes';

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export function CustomerRegister() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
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
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardRoute(user.role)} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      await authService.registerCustomer({ name, email, password });
      navigate('/login', { replace: true });
    } catch (requestError) {
      setError(requestError instanceof AuthApiError
        ? requestError.message
        : 'Unable to complete registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="register-heading">
        <div className="auth-header">
          <span className="brand-badge">Customer Portal</span>
          <h1 id="register-heading">Create customer account</h1>
          <p className="auth-subtitle">Register with your company email to access its support portal</p>
        </div>
        {error && <div className="alert-error" role="alert">{error}</div>}
        <form onSubmit={(event) => void handleSubmit(event)} className="auth-form" noValidate>
          <div className="form-group">
            <label htmlFor="reg-name">Full name</label>
            <input
              id="reg-name"
              type="text"
              placeholder="Jane Doe"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="reg-email">Email address</label>
            <input
              id="reg-email"
              type="email"
              placeholder="jane@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="reg-password">Password</label>
            <div className="password-input-wrapper">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={submitting}
                required
              />
              <button
                type="button"
                className="password-visibility-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-controls="reg-password"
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
            {submitting ? 'Creating account...' : 'Create Customer Account'}
          </button>
        </form>
        <div className="auth-footer">
          <p className="register-prompt">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
