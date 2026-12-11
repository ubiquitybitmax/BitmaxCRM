import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { tenantAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';

export function StaffManager({ role, title, description, noun }) {
  const revision = useWorkspaceRevision('crm:tenant-admin-data-updated');
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [permissionLoading, setPermissionLoading] = useState(true);
  const [permissionError, setPermissionError] = useState('');
  const [canCreateStaff, setCanCreateStaff] = useState(false);
  const creationFeature = role === 'agents' ? 'agentAssignment' : 'supervisorCreation';

  const refreshStaff = useCallback(async () => {
    const response = await tenantAdminService.staff(role);
    setStaff(response.staff || []);
  }, [role]);

  useEffect(() => {
    let active = true;
    tenantAdminService.staff(role).then((response) => {
      if (active) setStaff(response.staff || []);
    }).catch((requestError) => {
      if (active) setError(requestError.message || `Unable to load ${title.toLowerCase()}.`);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision, role, title]);

  useEffect(() => {
    let active = true;
    setPermissionLoading(true);
    setPermissionError('');
    tenantAdminService.profile().then((response) => {
      if (active) setCanCreateStaff(response.tenant?.features?.[creationFeature] !== false);
    }).catch((requestError) => {
      if (active) {
        setCanCreateStaff(false);
        setPermissionError(requestError.message || 'Unable to verify staff creation permissions.');
      }
    }).finally(() => {
      if (active) setPermissionLoading(false);
    });
    return () => { active = false; };
  }, [creationFeature, revision]);

  const createStaff = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await tenantAdminService.createStaff(role, form);
      setForm({ name: '', email: '', password: '' });
      await refreshStaff();
      setNotice(`${noun} created successfully.`);
    } catch (requestError) {
      setError(requestError.message || `Unable to create ${noun.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  };

  const toggleStaffStatus = async (member) => {
    const id = member.id || member._id;
    setUpdatingId(id);
    setError('');
    setNotice('');
    try {
      await tenantAdminService.updateStaffStatus(role, id, !member.isActive);
      await refreshStaff();
      setNotice(`${noun} ${member.isActive ? 'deactivated' : 'reactivated'} successfully.`);
    } catch (requestError) {
      setError(requestError.message || `Unable to update ${noun.toLowerCase()} status.`);
    } finally {
      setUpdatingId('');
    }
  };

  if (loading) return <Loading message={`Loading ${title.toLowerCase()}…`} />;

  return (
    <div>
      <div className="page-header">
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {permissionError && <div className="alert-error" role="alert">{permissionError}</div>}
      {notice && <div className="alert-success" role="status">{notice}</div>}
      <section className="section">
        <h2 className="section-title">Add {noun}</h2>
        {permissionLoading ? (
          <Loading message="Checking staff creation permissions…" />
        ) : permissionError ? (
          <p>Creation is unavailable until permissions can be verified.</p>
        ) : canCreateStaff ? (
          <form className="auth-form tenant-staff-form" onSubmit={(event) => void createStaff(event)}>
            <div className="form-group">
              <label htmlFor={`${role}-name`}>Full name</label>
              <input
                id={`${role}-name`}
                name="name"
                autoComplete="name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                required
                maxLength={120}
              />
            </div>
            <div className="form-group">
              <label htmlFor={`${role}-email`}>Email address</label>
              <input
                id={`${role}-email`}
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor={`${role}-password`}>Temporary password</label>
              <input
                id={`${role}-password`}
                name="password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                minLength={12}
                maxLength={128}
                required
              />
              <small>Use at least 12 characters.</small>
            </div>
            <button className="btn-primary" type="submit" disabled={saving}>
              {saving ? `Adding ${noun.toLowerCase()}…` : `Add ${noun}`}
            </button>
          </form>
        ) : (
          <p>Staff creation is disabled by your platform administrator.</p>
        )}
      </section>
      <section className="section">
        <h2 className="section-title">All {title}</h2>
        {!staff.length ? (
          <EmptyState title={`No ${title.toLowerCase()} found`} message={`Add a ${noun.toLowerCase()} to get started.`} />
        ) : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  {role === 'agents' && <><th>Availability</th><th>Active tickets</th></>}
                  <th>Account</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => {
                  const id = member.id || member._id;
                  return (
                    <tr key={id}>
                      <td>{member.name}</td>
                      <td>{member.email}</td>
                      {role === 'agents' && (
                        <>
                          <td>
                            <span className={`status-pill status-${member.status || 'offline'}`}>
                              {member.status || 'offline'}
                            </span>
                          </td>
                          <td>{displayCountOfTwoAsOne(member.activeTickets ?? 0)}</td>
                        </>
                      )}
                      <td>{member.isActive ? 'Active' : 'Inactive'}</td>
                      <td>
                        <button
                          className="btn-secondary"
                          type="button"
                          disabled={updatingId === id}
                          onClick={() => void toggleStaffStatus(member)}
                        >
                          {updatingId === id ? 'Saving…' : member.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
