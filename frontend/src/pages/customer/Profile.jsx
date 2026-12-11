import { useEffect, useState } from 'react';
import { FiEye, FiEyeOff, FiLock, FiUser } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { Loading } from '../../components/common/Loading';
import { EmptyState } from '../../components/common/EmptyState';
import { authService } from '../../services/auth.service';

export function Profile() {
  return CustomerProfile();
}

export function CustomerProfile() {
  const { user: sessionUser, updateUser } = useAuth();
  const [profile, setProfile] = useState(sessionUser);
  const [name, setName] = useState(sessionUser?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    authService.getMe().then((currentUser) => {
      if (active) {
        setProfile(currentUser);
        setName(currentUser.name || '');
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load your profile.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setError('');
    setNotice('');
    try {
      const response = await authService.updateCustomerProfile({ name });
      if (!response.user) throw new Error('The server did not return your updated profile.');
      setProfile(response.user);
      setName(response.user.name);
      updateUser(response.user);
      setNotice('Your profile was updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (newPassword !== confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const response = await authService.changeCustomerPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(response.message || 'Your password was changed.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to change your password.');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) return <Loading message="Loading your profile..." />;

  return (
    <div>
      <div className="page-header">
        <h1>My Profile</h1>
        <p>Manage your customer account details and password.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {notice && <div className="alert-success" role="status">{notice}</div>}
      {profile ? (
        <div className="customer-profile-layout">
          <section className="section customer-profile-card">
            <header className="customer-profile-identity">
              <span className="customer-profile-avatar" aria-hidden="true">
                {(profile.name || 'C').trim().charAt(0).toUpperCase()}
              </span>
              <div>
                <h2>{profile.name || 'Customer'}</h2>
                <p>{profile.email}</p>
              </div>
              <span className="customer-profile-role"><FiUser aria-hidden="true" /> Customer</span>
            </header>
            <form className="auth-form customer-profile-form" onSubmit={(event) => void saveProfile(event)}>
              <h3>Account information</h3>
              <div className="form-group">
                <label htmlFor="customer-profile-name">Full name</label>
                <input
                  id="customer-profile-name"
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  disabled={savingProfile}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="customer-profile-email">Email address</label>
                <input
                  id="customer-profile-email"
                  value={profile.email || ''}
                  type="email"
                  autoComplete="email"
                  readOnly
                />
                <small className="customer-profile-help">This address is used to sign in and receive ticket emails. Email changes are not currently supported here.</small>
              </div>
              <button className="btn-primary" type="submit" disabled={savingProfile || !name.trim()}>
                {savingProfile ? 'Saving…' : 'Save profile'}
              </button>
            </form>
          </section>

          <section className="section customer-profile-card">
            <div className="customer-profile-section-title">
              <FiLock aria-hidden="true" />
              <div>
                <h2>Change password</h2>
                <p>Enter your current password to set a new one.</p>
              </div>
            </div>
            <form className="auth-form customer-profile-form" onSubmit={(event) => void changePassword(event)}>
              <div className="form-group">
                <label htmlFor="customer-current-password">Current password</label>
                <div className="password-input-wrapper">
                  <input
                    id="customer-current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    disabled={savingPassword}
                    required
                  />
                  <button
                    className="password-visibility-toggle"
                    type="button"
                    aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                    onClick={() => setShowCurrentPassword((visible) => !visible)}
                    disabled={savingPassword}
                  >
                    {showCurrentPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="customer-new-password">New password</label>
                <div className="password-input-wrapper">
                  <input
                    id="customer-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    minLength={6}
                    maxLength={128}
                    disabled={savingPassword}
                    required
                  />
                  <button
                    className="password-visibility-toggle"
                    type="button"
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowNewPassword((visible) => !visible)}
                    disabled={savingPassword}
                  >
                    {showNewPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="customer-confirm-password">Confirm new password</label>
                <input
                  id="customer-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={6}
                  maxLength={128}
                  disabled={savingPassword}
                  required
                />
              </div>
              <button className="btn-primary" type="submit" disabled={savingPassword}>
                {savingPassword ? 'Updating…' : 'Change password'}
              </button>
            </form>
          </section>
        </div>
      ) : !error ? (
        <EmptyState title="Profile unavailable" message="Your account profile was not returned by the server." />
      ) : null}
    </div>
  );
}
