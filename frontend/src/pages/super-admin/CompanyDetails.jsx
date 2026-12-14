import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DataTable } from '../../components/tables/DataTable';
import { Loading } from '../../components/common/Loading';
import { EmptyState } from '../../components/common/EmptyState';
import { StatCard } from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ActivityIcon } from '../../components/common/ActivityIcon';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';
import { FiHeadphones, FiTag, FiUser, FiUserCheck, FiUsers } from 'react-icons/fi';

export function CompanyDetails() {
  const [searchParams] = useSearchParams();
  const companyId = searchParams.get('tenantId');
  const [companies, setCompanies] = useState([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [company, setCompany] = useState(null);
  const [companyUsers, setCompanyUsers] = useState([]);
  const [companyActivity, setCompanyActivity] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [selectedTenantAdminId, setSelectedTenantAdminId] = useState('');
  const [activeTab, setActiveTab] = useState('information');
  const [usersLoading, setUsersLoading] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [companyDraft, setCompanyDraft] = useState({ name: '', slug: '', domain: '' });
  const [adminDraft, setAdminDraft] = useState({ name: '', email: '', password: '' });
  const [createdAdminCredentials, setCreatedAdminCredentials] = useState(null);
  const [savingCompany, setSavingCompany] = useState(false);
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [savingFeature, setSavingFeature] = useState('');
  const [loading, setLoading] = useState(false);
  const [updatingCompanyId, setUpdatingCompanyId] = useState('');
  const [statusReasons, setStatusReasons] = useState({});
  const [userStatusReasons, setUserStatusReasons] = useState({});
  const [updatingUserId, setUpdatingUserId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    setCompaniesLoading(true);
    superAdminService.companies().then((response) => {
      if (active) {
        setCompanies(response.companies || []);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load companies.');
    }).finally(() => {
      if (active) setCompaniesLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    setCompany(null);
    setCompanyUsers([]);
    setCompanyActivity([]);
    setUserRoleFilter('all');
    setSelectedTenantAdminId('');
    setActiveTab('information');
    setCreatedAdminCredentials(null);
  }, [companyId]);

  useEffect(() => {
    if (!companyId) {
      setCompany(null);
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    superAdminService.company(companyId).then((response) => {
      if (active) {
        setCompany(response.company);
        setCompanyDraft({
          name: response.company.name || '',
          slug: response.company.slug || '',
          domain: response.company.domain || '',
        });
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load company details.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [companyId, revision]);

  useEffect(() => {
    if (!companyId) return undefined;
    let active = true;
    setUsersLoading(true);
    superAdminService.companyUsers(companyId).then((response) => {
      if (active) setCompanyUsers(response.users || []);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load company users.');
    }).finally(() => {
      if (active) setUsersLoading(false);
    });
    return () => { active = false; };
  }, [companyId, revision]);

  useEffect(() => {
    if (!companyId || !company?.name) return undefined;
    let active = true;
    setActivityLoading(true);
    superAdminService.activity().then((response) => {
      if (active) {
        setCompanyActivity((response.activity || []).filter((entry) => entry.tenant === company.name));
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load company activity.');
    }).finally(() => {
      if (active) setActivityLoading(false);
    });
    return () => { active = false; };
  }, [companyId, company?.name, revision]);

  const updateCompanyStatus = async (event, selectedCompany) => {
    event.preventDefault();
    if (
      selectedCompany.isActive
      && !window.confirm(`Suspend ${selectedCompany.name}? Its users will lose access until it is activated again.`)
    ) return;
    const reasonText = statusReasons[selectedCompany.id]?.trim() || '';
    setUpdatingCompanyId(selectedCompany.id);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.updateCompanyStatus(
        selectedCompany.id,
        !selectedCompany.isActive,
        reasonText,
      );
      setCompanies((current) => current.map((entry) => (
        entry.id === selectedCompany.id
          ? {
              ...entry,
              ...response.company,
              status: response.company.isActive ? 'active' : 'suspended',
            }
          : entry
      )));
      if (company?.id === selectedCompany.id) {
        setCompany((current) => ({
          ...current,
          ...response.company,
          status: response.company.isActive ? 'active' : 'suspended',
        }));
      }
      setStatusReasons((current) => ({ ...current, [selectedCompany.id]: '' }));
      setNotice(`Company ${response.company.isActive ? 'activated' : 'suspended'}.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to update company status.');
    } finally {
      setUpdatingCompanyId('');
    }
  };

  const saveCompany = async (event) => {
    event.preventDefault();
    if (!company) return;
    setSavingCompany(true);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.updateCompany(company.id, {
        name: companyDraft.name,
        slug: companyDraft.slug,
        domain: companyDraft.domain,
      });
      setCompany((current) => ({ ...current, ...response.company }));
      setCompanies((current) => current.map((entry) => (
        entry.id === company.id
          ? { ...entry, ...response.company, identifier: response.company.slug }
          : entry
      )));
      setNotice('Company information updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update company.');
    } finally {
      setSavingCompany(false);
    }
  };

  const createAdmin = async (event) => {
    event.preventDefault();
    if (!company) return;
    setCreatingAdmin(true);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.createCompanyAdmin(company.id, adminDraft);
      setCreatedAdminCredentials({
        email: adminDraft.email,
        password: adminDraft.password,
      });
      setAdminDraft({ name: '', email: '', password: '' });
      setCompanyUsers((current) => [response.admin, ...current]);
      setCompany((current) => ({
        ...current,
        tenantAdmins: (current.tenantAdmins || 0) + 1,
      }));
      setNotice('Company admin created. Share the temporary password securely.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to create company admin.');
    } finally {
      setCreatingAdmin(false);
    }
  };

  const updateFeature = async (feature, enabled) => {
    if (!company) return;
    setSavingFeature(feature);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.updateCompanyFeatures(company.id, {
        [feature]: enabled,
      });
      setCompany((current) => ({ ...current, features: response.features }));
      setCompanies((current) => current.map((entry) => (
        entry.id === company.id ? { ...entry, features: response.features } : entry
      )));
      setNotice('Feature permissions updated.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to update feature permissions.');
    } finally {
      setSavingFeature('');
    }
  };

  const updateCompanyUserStatus = async (event, user) => {
    event.preventDefault();
    const isActive = !user.isActive;
    if (
      !isActive
      && !window.confirm(`Deactivate ${user.name}? They will be signed out of active sessions.`)
    ) return;
    const reasonText = userStatusReasons[user.id]?.trim() || '';
    setUpdatingUserId(user.id);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.updateCompanyUserStatus(
        company.id,
        user.id,
        isActive,
        reasonText,
      );
      setCompanyUsers((current) => current.map((entry) => (
        entry.id === user.id ? { ...entry, ...response.user } : entry
      )));
      setUserStatusReasons((current) => ({ ...current, [user.id]: '' }));
      setNotice(`${user.name} ${isActive ? 'activated' : 'deactivated'}.`);
    } catch (requestError) {
      setError(requestError.message || 'Unable to update company user.');
    } finally {
      setUpdatingUserId('');
    }
  };

  const companyColumns = [
    {
      key: 'name',
      label: 'Company Name',
      render: (value, selectedCompany) => (
        <Link to={`/super-admin/company-details?tenantId=${encodeURIComponent(selectedCompany.id)}`}>
          {value}
        </Link>
      ),
    },
    { key: 'identifier', label: 'Identifier' },
    { key: 'tenantAdmins', label: 'Tenant Admins', render: (value) => value || 0 },
    { key: 'agents', label: 'Agents', render: (value) => displayCountOfTwoAsOne(value || 0) },
    { key: 'tickets', label: 'Tickets', render: (value) => value || 0 },
    {
      key: 'status',
      label: 'Status',
      render: (value) => (
        <StatusBadge>{value || 'Unknown'}</StatusBadge>
      ),
    },
    {
      key: 'createdAt',
      label: 'Created At',
      render: (value) => value ? new Date(value).toLocaleDateString() : '—',
    },
    {
      key: 'actions',
      label: 'Tenant controls',
      render: (_value, selectedCompany) => (
        <details>
          <summary>{selectedCompany.isActive ? 'Suspend' : 'Activate'}</summary>
          <form
            className="auth-form"
            onSubmit={(event) => void updateCompanyStatus(event, selectedCompany)}
          >
            <label htmlFor={`company-reason-${selectedCompany.id}`}>
              Reason (required for audit)
            </label>
            <textarea
              id={`company-reason-${selectedCompany.id}`}
              value={statusReasons[selectedCompany.id] || ''}
              onChange={(event) => setStatusReasons((current) => ({
                ...current,
                [selectedCompany.id]: event.target.value,
              }))}
              minLength={10}
              maxLength={500}
              required
            />
            <button
              className="btn-primary"
              type="submit"
              disabled={updatingCompanyId === selectedCompany.id}
            >
              {updatingCompanyId === selectedCompany.id
                ? 'Saving…'
                : selectedCompany.isActive ? 'Suspend company' : 'Activate company'}
            </button>
          </form>
        </details>
      ),
    },
  ];

  const filteredCompanyUsers = userRoleFilter === 'all'
    ? companyUsers
    : companyUsers.filter((user) => user.role === userRoleFilter);
  const selectedTenantAdmin = companyUsers.find((user) => (
    (user.id || user._id) === selectedTenantAdminId && user.role === 'tenant_admin'
  ));

  return (
    <div className="workspace-page company-details-page">
      <div className="page-header">
        <h1>Company Details</h1>
        <p>Browse companies and manage each company’s settings and users.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {notice && <div className="alert-success" role="status">{notice}</div>}
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">All Companies</h2>
          <Link to="/super-admin/companies">Create company</Link>
        </div>
        {companiesLoading ? (
          <Loading message="Loading companies..." />
        ) : companies.length === 0 ? (
          <EmptyState
            icon="🏢"
            title="No companies found"
            message="Create a company to start managing tenant details."
          />
        ) : (
          <DataTable
            columns={companyColumns}
            data={companies}
            searchable
            pagination
          />
        )}
      </section>
      {!companyId ? (
        <div className="section">
          <p>Select a company above to manage its settings, users, and feature permissions.</p>
        </div>
      ) : company ? (
        <>
          <section className="section">
            <div className="company-profile-heading">
              <span className="company-profile-mark">{(company.name || 'C').slice(0, 1).toUpperCase()}</span>
              <div>
                <h2>{company.name}</h2>
                <p>
                  {company.slug}{company.domain ? ` · ${company.domain}` : ''}
                  {company.createdAt ? ` · Created ${new Date(company.createdAt).toLocaleDateString()}` : ''}
                </p>
              </div>
              <StatusBadge>{company.status || (company.isActive ? 'active' : 'suspended')}</StatusBadge>
            </div>
            <div className="stats-grid company-stats-grid">
              <StatCard title="Tenant admins" value={company.tenantAdmins || 0} icon={<FiUserCheck />} color="green" />
              <StatCard title="Agents" value={displayCountOfTwoAsOne(company.agents || 0)} icon={<FiHeadphones />} color="blue" />
              <StatCard title="Supervisors" value={company.supervisors || 0} icon={<FiUsers />} color="purple" />
              <StatCard title="Customers" value={company.customers || 0} icon={<FiUser />} color="yellow" />
              <StatCard title="Total tickets" value={company.totalTickets || company.tickets || 0} icon={<FiTag />} color="green" />
            </div>
            <div className="company-detail-tabs" role="tablist" aria-label={`${company.name} settings`}>
              {[
                ['information', 'Company information'],
                ['admin', 'Create company admin'],
                ['users', 'Company users'],
                ['activity', 'Company activity'],
              ].map(([tab, label]) => (
                <button
                  key={tab}
                  id={`company-tab-${tab}`}
                  className={activeTab === tab ? 'btn-primary' : 'btn-secondary'}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  aria-controls="company-detail-panel"
                  onClick={() => setActiveTab(tab)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {activeTab === 'information' && <section className="section" id="company-detail-panel" role="tabpanel" aria-labelledby="company-tab-information">
            <h2 className="section-title">Company information</h2>
            <form className="auth-form" onSubmit={(event) => void saveCompany(event)}>
              <div className="form-group">
                <label htmlFor="edit-company-name">Company name</label>
                <input
                  id="edit-company-name"
                  value={companyDraft.name}
                  onChange={(event) => setCompanyDraft((current) => ({ ...current, name: event.target.value }))}
                  maxLength={120}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="edit-company-slug">Company identifier</label>
                <input
                  id="edit-company-slug"
                  value={companyDraft.slug}
                  onChange={(event) => setCompanyDraft((current) => ({ ...current, slug: event.target.value }))}
                  pattern="[a-zA-Z0-9-]+"
                  maxLength={64}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="edit-company-domain">Domain (optional)</label>
                <input
                  id="edit-company-domain"
                  value={companyDraft.domain}
                  onChange={(event) => setCompanyDraft((current) => ({ ...current, domain: event.target.value }))}
                  maxLength={253}
                />
              </div>
              <button className="btn-primary" type="submit" disabled={savingCompany}>
                {savingCompany ? 'Saving…' : 'Save company'}
              </button>
            </form>
          </section>}

          {activeTab === 'admin' && <section className="section" id="company-detail-panel" role="tabpanel" aria-labelledby="company-tab-admin">
            <h2 className="section-title">Create Company Admin</h2>
            <p>Set a temporary password of at least 12 characters and share it securely. The admin signs in with this company identifier and email.</p>
            <form className="auth-form" onSubmit={(event) => void createAdmin(event)}>
              <div className="form-group">
                <label htmlFor="company-admin-name">Admin name</label>
                <input
                  id="company-admin-name"
                  value={adminDraft.name}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, name: event.target.value }))}
                  maxLength={120}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="company-admin-email">Admin email</label>
                <input
                  id="company-admin-email"
                  type="email"
                  value={adminDraft.email}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, email: event.target.value }))}
                  maxLength={254}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="company-admin-password">Temporary password</label>
                <input
                  id="company-admin-password"
                  type="password"
                  value={adminDraft.password}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, password: event.target.value }))}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </div>
              <button className="btn-primary" type="submit" disabled={creatingAdmin}>
                {creatingAdmin ? 'Creating…' : 'Create company admin'}
              </button>
            </form>
            {createdAdminCredentials && (
              <div className="alert-success" role="status">
                <p>Share these temporary credentials with the admin through a secure channel, then clear them from this screen.</p>
                <p>Email: <strong>{createdAdminCredentials.email}</strong></p>
                <p>Temporary password: <code>{createdAdminCredentials.password}</code></p>
                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() => setCreatedAdminCredentials(null)}
                >
                  Clear credentials
                </button>
              </div>
            )}
          </section>}

          {activeTab === 'users' && <section className="section" id="company-detail-panel" role="tabpanel" aria-labelledby="company-tab-users">
            {selectedTenantAdmin ? (
              <>
                <div className="section-header">
                  <div>
                    <h2 className="section-title">Tenant features</h2>
                    <p>Company-level permissions opened from {selectedTenantAdmin.name}’s admin account.</p>
                  </div>
                  <button
                    className="btn-secondary"
                    type="button"
                    onClick={() => setSelectedTenantAdminId('')}
                  >
                    Back to company users
                  </button>
                </div>
                <div className="feature-permissions">
                  {[
                    ['agentAssignment', 'Agent creation', 'Allow this company’s admin to create agents.'],
                    ['supervisorCreation', 'Supervisor creation', 'Allow this company’s admin to create supervisors.'],
                  ].map(([feature, label, description]) => (
                    <label key={feature}>
                      <input
                        type="checkbox"
                        checked={company.features?.[feature] !== false}
                        disabled={Boolean(savingFeature)}
                        onChange={(event) => void updateFeature(feature, event.target.checked)}
                      />
                      <span>
                        <strong>{label}</strong>
                        <small>{description}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="company-users-toolbar">
                  <div>
                    <h2 className="section-title">Company users</h2>
                    <p>Filter by role. Select a company admin to manage this company’s tenant features.</p>
                  </div>
                  <div className="company-user-role-filter">
                    <label htmlFor="company-user-role-filter">User role</label>
                    <select
                      id="company-user-role-filter"
                      value={userRoleFilter}
                      onChange={(event) => {
                        setUserRoleFilter(event.target.value);
                        setSelectedTenantAdminId('');
                      }}
                    >
                      <option value="all">All roles</option>
                      <option value="tenant_admin">Company admins</option>
                      <option value="supervisor">Supervisors</option>
                      <option value="agent">Agents</option>
                      <option value="customer">Customers</option>
                    </select>
                  </div>
                </div>
                {usersLoading ? (
                  <Loading message="Loading company users..." />
                ) : (
                  <DataTable
                    columns={[
                      {
                        key: 'name',
                        label: 'Name',
                        render: (value, user) => user.role === 'tenant_admin' ? (
                          <button
                            className="company-admin-link"
                            type="button"
                            aria-label={`Manage ${value}'s tenant features`}
                            onClick={() => setSelectedTenantAdminId(user.id || user._id)}
                          >
                            {value}<span>Manage tenant features</span>
                          </button>
                        ) : value,
                      },
                      { key: 'email', label: 'Email' },
                      {
                        key: 'role',
                        label: 'Role',
                        render: (value) => ({
                          tenant_admin: 'Company admin',
                          supervisor: 'Supervisor',
                          agent: 'Agent',
                          customer: 'Customer',
                        }[value] || value),
                      },
                      { key: 'isActive', label: 'Account', render: (value) => value ? 'Active' : 'Inactive' },
                      { key: 'createdAt', label: 'Created', render: (value) => value ? new Date(value).toLocaleDateString() : '—' },
                      {
                        key: 'actions',
                        label: 'User controls',
                        render: (_value, user) => (
                          <details>
                            <summary>{user.isActive ? 'Deactivate' : 'Activate'}</summary>
                            <form
                              className="auth-form"
                              onSubmit={(event) => void updateCompanyUserStatus(event, user)}
                            >
                              <label htmlFor={`user-reason-${user.id}`}>Reason (required for audit)</label>
                              <textarea
                                id={`user-reason-${user.id}`}
                                value={userStatusReasons[user.id] || ''}
                                onChange={(event) => setUserStatusReasons((current) => ({
                                  ...current,
                                  [user.id]: event.target.value,
                                }))}
                                minLength={10}
                                maxLength={500}
                                required
                              />
                              <button
                                className="btn-primary"
                                type="submit"
                                disabled={updatingUserId === user.id}
                              >
                                {updatingUserId === user.id ? 'Saving…' : `${user.isActive ? 'Deactivate' : 'Activate'} user`}
                              </button>
                            </form>
                          </details>
                        ),
                      },
                    ]}
                    data={filteredCompanyUsers}
                    searchable
                    pagination
                  />
                )}
              </>
            )}
          </section>}

          {activeTab === 'activity' && <section className="section" id="company-detail-panel" role="tabpanel" aria-labelledby="company-tab-activity">
            <div className="section-header">
              <div>
                <h2 className="section-title">Company activity</h2>
                <p>Recent platform events associated with {company.name}.</p>
              </div>
            </div>
            {activityLoading ? (
              <Loading message="Loading company activity..." />
            ) : companyActivity.length ? (
              <DataTable
                columns={[
                  { key: 'at', label: 'Time', render: (value) => value ? new Date(value).toLocaleString() : '—' },
                  { key: 'actor', label: 'User' },
                  { key: 'type', label: 'Type', render: (value) => (
                    <span className="activity-type"><ActivityIcon type={value} />{value?.replaceAll('_', ' ') || 'Activity'}</span>
                  ) },
                  { key: 'detail', label: 'Activity', render: (value, entry) => (
                    <span className="activity-detail-cell">
                      <span className="activity-detail-icon"><ActivityIcon type={entry.type} /></span>
                      <span>{value || 'Company activity'}</span>
                    </span>
                  ) },
                ]}
                data={companyActivity}
                searchable
                pagination
              />
            ) : (
              <EmptyState title="No recent company activity" message="Company-related platform events will appear here." />
            )}
          </section>}
        </>
      ) : (
        <section className="section">
          <p>{loading ? 'Loading company details…' : 'Company details are unavailable.'}</p>
        </section>
      )}
    </div>
  );
}
