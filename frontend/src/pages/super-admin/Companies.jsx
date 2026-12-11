import { useState } from 'react';
import { Link } from 'react-router-dom';
import { superAdminService } from '../../services/support.service';

export function Companies() {
  const [tenantDraft, setTenantDraft] = useState({
    name: '',
    slug: '',
    domain: '',
    status: 'active',
  });
  const [createdCompany, setCreatedCompany] = useState(null);
  const [savingTenant, setSavingTenant] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');

  const createCompany = async (event) => {
    event.preventDefault();
    setSavingTenant(true);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.createCompany({
        ...tenantDraft,
        ...(tenantDraft.slug.trim() ? {} : { slug: undefined }),
        ...(tenantDraft.domain ? {} : { domain: undefined }),
      });
      setTenantDraft({ name: '', slug: '', domain: '', status: 'active' });
      setCreatedCompany(response.company);
      setNotice(`${response.company.name} created.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to create company.');
    } finally {
      setSavingTenant(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Companies</h1>
        <p>Create an independent tenant workspace. Its first tenant admin can be added in Company Details.</p>
      </div>

      {error && <div className="alert-error" role="alert">{error}</div>}
      {notice && (
        <div className="alert-success" role="status">
          {notice}{' '}
          {createdCompany && (
            <Link to={`/super-admin/company-details?tenantId=${encodeURIComponent(createdCompany.id)}`}>
              Manage company and create its admin
            </Link>
          )}
        </div>
      )}

      <section className="section">
        <div className="section-header">
          <h2 className="section-title">Create company</h2>
          <Link to="/super-admin/company-details">Browse companies</Link>
        </div>
        <form className="auth-form" onSubmit={(event) => void createCompany(event)}>
          <div className="form-group">
            <label htmlFor="company-name">Company name</label>
            <input
              id="company-name"
              value={tenantDraft.name}
              onChange={(event) => setTenantDraft((current) => ({ ...current, name: event.target.value }))}
              maxLength={120}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="company-slug">Company identifier</label>
            <input
              id="company-slug"
              value={tenantDraft.slug}
              onChange={(event) => setTenantDraft((current) => ({ ...current, slug: event.target.value }))}
              pattern="[a-zA-Z0-9-]+"
              maxLength={64}
              placeholder="Generated from company name if blank"
            />
          </div>
          <div className="form-group">
            <label htmlFor="company-status">Initial status</label>
            <select
              id="company-status"
              value={tenantDraft.status}
              onChange={(event) => setTenantDraft((current) => ({ ...current, status: event.target.value }))}
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="company-domain">Domain (optional)</label>
            <input
              id="company-domain"
              value={tenantDraft.domain}
              onChange={(event) => setTenantDraft((current) => ({ ...current, domain: event.target.value }))}
              maxLength={253}
              placeholder="support.example.com"
            />
          </div>
          <button className="btn-primary" type="submit" disabled={savingTenant}>
            {savingTenant ? 'Creating…' : 'Create company'}
          </button>
        </form>
      </section>
    </div>
  );
}
