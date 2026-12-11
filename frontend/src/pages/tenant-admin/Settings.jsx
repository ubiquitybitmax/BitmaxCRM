import { useEffect, useState } from 'react';
import { Loading } from '../../components/common/Loading';
import { tenantAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

export function Settings() {
  const revision = useWorkspaceRevision('crm:tenant-admin-data-updated');
  const [profile, setProfile] = useState({ name: '', slug: '', domain: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    tenantAdminService.profile().then((response) => {
      if (active) {
        setProfile({
          name: response.tenant?.name || '',
          slug: response.tenant?.slug || '',
          domain: response.tenant?.domain || '',
        });
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load tenant profile.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await tenantAdminService.updateProfile({
        name: profile.name,
        domain: profile.domain,
      });
      setProfile({
        name: response.tenant?.name || profile.name,
        slug: response.tenant?.slug || profile.slug,
        domain: response.tenant?.domain || '',
      });
      setNotice('Tenant profile saved.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to save tenant profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading message="Loading tenant profile…" />;

  return (
    <div>
      <div className="page-header">
        <h1>Tenant Profile</h1>
        <p>Manage your organization’s profile information.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {notice && <div className="alert-success" role="status">{notice}</div>}
      <section className="section tenant-profile-section">
        <form className="auth-form" onSubmit={(event) => void saveProfile(event)}>
          <div className="form-group">
            <label htmlFor="tenant-name">Tenant name</label>
            <input
              id="tenant-name"
              value={profile.name}
              onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
              maxLength={120}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="tenant-slug">Tenant identifier</label>
            <input id="tenant-slug" value={profile.slug} readOnly />
            <small>The identifier used for tenant login cannot be changed here.</small>
          </div>
          <div className="form-group">
            <label htmlFor="tenant-domain">Domain (optional)</label>
            <input
              id="tenant-domain"
              value={profile.domain}
              onChange={(event) => setProfile((current) => ({ ...current, domain: event.target.value }))}
              placeholder="support.example.com"
              maxLength={253}
            />
          </div>
          <button className="btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>
      </section>
    </div>
  );
}

export const TenantSettings = Settings;
