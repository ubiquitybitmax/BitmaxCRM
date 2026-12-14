import { useEffect, useState } from 'react';
import { Loading } from '../../components/common/Loading';
import { EmptyState } from '../../components/common/EmptyState';
import { superAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { FiActivity, FiCheckCircle, FiClock, FiDatabase, FiMail, FiShield } from 'react-icons/fi';

function formatUptime(seconds = 0) {
  const minutes = Math.floor((Number(seconds) || 0) / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${remainingMinutes}m`;
  return `${remainingMinutes}m`;
}

export function PlatformSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [supportDuration, setSupportDuration] = useState('30');
  const revision = useWorkspaceRevision('crm:super-admin-data-updated');

  useEffect(() => {
    let active = true;
    superAdminService.settings().then((response) => {
      if (active) {
        setSettings(response.settings);
        setSupportDuration(String(response.settings.supportAccessDurationMinutes || 30));
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load platform settings.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await superAdminService.updateSettings({
        supportAccessDurationMinutes: Number(supportDuration),
      });
      setSettings((current) => ({ ...current, ...response.settings }));
      setSupportDuration(String(response.settings.supportAccessDurationMinutes));
      setNotice('Platform settings saved and recorded.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to save platform settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading message="Loading platform settings..." />;

  const healthServices = settings ? [
    {
      label: 'Platform API',
      value: 'Connected',
      detail: 'Platform settings endpoint responded successfully',
      healthy: true,
      icon: <FiActivity />,
    },
    {
      label: 'Database',
      value: settings.databaseConnected ? 'Connected' : 'Unavailable',
      detail: settings.databaseConnected ? 'Database connection is active' : 'Database connection is unavailable',
      healthy: settings.databaseConnected,
      icon: <FiDatabase />,
    },
    {
      label: 'Email delivery',
      value: settings.emailDeliveryConfigured ? 'Configured' : 'Not configured',
      detail: settings.emailDeliveryConfigured ? 'Delivery settings are present' : 'Add SMTP settings to enable delivery',
      healthy: settings.emailDeliveryConfigured,
      icon: <FiMail />,
    },
  ] : [];

  return (
    <div className="platform-settings-page">
      <div className="page-header platform-settings-header">
        <span className="platform-settings-kicker">PLATFORM ADMINISTRATION</span>
        <h1>Platform Settings</h1>
        <p>Monitor platform services and manage safe, audited operational controls.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {notice && <div className="alert-success" role="status">{notice}</div>}
      {settings ? (
        <>
          <section className="section platform-health-section">
            <div className="platform-section-heading">
              <div>
                <span className="platform-section-kicker">LIVE MONITORING</span>
                <h2 className="section-title">Service health</h2>
              </div>
              <span className="platform-updated-label">
                <FiClock aria-hidden="true" />
                Current status
              </span>
            </div>
            <div className="platform-health-grid">
              {healthServices.map((service) => (
                <article className="platform-health-card" key={service.label}>
                  <div className="platform-health-card-top">
                    <span className="platform-health-icon" aria-hidden="true">{service.icon}</span>
                    <span className={`platform-health-status ${service.healthy ? 'is-healthy' : 'needs-attention'}`}>
                      <span className="platform-health-dot" />
                      {service.value}
                    </span>
                  </div>
                  <h3>{service.label}</h3>
                  <p>{service.detail}</p>
                </article>
              ))}
            </div>
            <div className="platform-runtime">
              <div>
                <span>Environment</span>
                <strong>{settings.environment || '—'}</strong>
              </div>
              <div>
                <span>API port</span>
                <strong>{settings.port || '—'}</strong>
              </div>
              <div>
                <span>Process uptime</span>
                <strong>{formatUptime(settings.uptimeSeconds)}</strong>
              </div>
            </div>
          </section>
          <section className="section platform-config-section">
            <div className="platform-config-intro">
              <span className="platform-config-icon" aria-hidden="true"><FiShield /></span>
              <div>
                <span className="platform-section-kicker">ACCESS POLICY</span>
                <h2 className="section-title">Platform configuration</h2>
                <p>Set a guardrail for administrative support access. Changes are recorded in Activity Logs.</p>
              </div>
            </div>
            <form className="platform-config-form" onSubmit={(event) => void saveSettings(event)}>
              <div className="form-group">
                <label htmlFor="support-access-duration">Maximum support-session duration</label>
                <p className="platform-field-description">Applies to new read-only tenant support sessions.</p>
                <div className="platform-duration-control">
                  <input
                    id="support-access-duration"
                    type="number"
                    min="5"
                    max="60"
                    step="1"
                    value={supportDuration}
                    onChange={(event) => setSupportDuration(event.target.value)}
                    required
                  />
                  <span>minutes</span>
                </div>
                <small>Choose between 5 and 60 minutes.</small>
              </div>
              <div className="platform-config-actions">
                <button className="btn-primary platform-save-button" type="submit" disabled={saving}>
                  <FiCheckCircle aria-hidden="true" />
                  {saving ? 'Saving…' : 'Save configuration'}
                </button>
                <button
                  className="btn-secondary platform-cancel-button"
                  type="button"
                  disabled={saving || !settings}
                  onClick={() => setSupportDuration(String(settings.supportAccessDurationMinutes || 30))}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        </>
      ) : !error ? (
        <EmptyState title="Settings unavailable" message="The platform did not return configuration status." />
      ) : null}
    </div>
  );
}
