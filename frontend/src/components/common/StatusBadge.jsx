export function StatusBadge({ children, tone }) {
  const normalized = String(tone || children || '').toLowerCase().replaceAll('_', '-');
  const statusTone = ['active', 'operational', 'configured', 'resolved', 'closed'].includes(normalized)
    ? 'success'
    : ['suspended', 'inactive', 'unavailable', 'failed', 'urgent'].includes(normalized)
      ? 'danger'
      : ['pending', 'open', 'new'].includes(normalized)
        ? 'warning'
        : 'neutral';

  return <span className={`status-badge status-badge-${statusTone}`}>{children}</span>;
}
