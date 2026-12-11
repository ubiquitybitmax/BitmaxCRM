import { useEffect, useMemo, useState } from 'react';
import { Loading } from '../../components/common/Loading';
import { TicketList } from '../../features/support/TicketList';
import { tenantAdminService } from '../../services/support.service';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'new', label: 'New' },
  { value: 'open', label: 'Open' },
  { value: 'pending', label: 'Pending' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

function toDateRange(from, to) {
  if (!from || !to) return {};
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

export function Tickets() {
  return <TenantTickets />;
}

export function TenantTickets() {
  const revision = useWorkspaceRevision('crm:tenant-admin-data-updated');
  const [tickets, setTickets] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const dateRangeError = (from && !to) || (!from && to)
    ? 'Choose both a start and end date to filter by date.'
    : from && to && from > to
      ? 'The start date must be on or before the end date.'
      : '';
  const invalidDateRange = Boolean(dateRangeError);
  const query = useMemo(() => ({
    page,
    limit: PAGE_SIZE,
    status,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...toDateRange(from, to),
  }), [from, page, search, status, to]);

  useEffect(() => {
    let active = true;
    if (invalidDateRange) {
      setTickets([]);
      setPagination({ page: 1, limit: PAGE_SIZE, total: 0, pages: 0 });
      setLoading(false);
      setError(dateRangeError);
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    tenantAdminService.tickets(query).then((response) => {
      if (!active) return;
      setTickets(response.tickets || []);
      setPagination(response.pagination || { page, limit: PAGE_SIZE, total: 0, pages: 0 });
    }).catch((requestError) => {
      if (active) {
        setTickets([]);
        setError(requestError.message || 'Unable to load tenant tickets.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [dateRangeError, invalidDateRange, page, query, revision]);

  const resetFilters = () => {
    setStatus('all');
    setSearch('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  return (
    <div>
      <div className="page-header">
        <h1>All Tickets</h1>
        <p>Browse and filter tickets across your tenant.</p>
      </div>
      <section className="section">
        <div className="tenant-ticket-filters">
          <label>
            <span>Status</span>
            <select
              aria-label="Filter tickets by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="tenant-ticket-search">
            <span>Search</span>
            <input
              type="search"
              aria-label="Search tickets"
              placeholder="Ticket number, subject, or customer"
              value={search}
              maxLength={100}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>From</span>
            <input
              type="date"
              aria-label="Ticket start date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>To</span>
            <input
              type="date"
              aria-label="Ticket end date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <button className="btn-secondary" type="button" onClick={resetFilters}>
            Clear filters
          </button>
        </div>
        {error && !invalidDateRange && <div className="alert-error" role="alert">{error}</div>}
        {invalidDateRange && <p className="tenant-ticket-filter-error" role="status">{error}</p>}
        <TicketList
          title="No tickets found"
          emptyMessage="No tickets match the selected filters."
          tickets={tickets}
          loading={loading}
          error=""
        />
        {!loading && !error && pagination.total > 0 && (
          <div className="tenant-ticket-pagination" aria-label="Ticket pagination">
            <button
              className="btn-secondary"
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <span>Page {pagination.page} of {Math.max(pagination.pages, 1)} · {pagination.total} tickets</span>
            <button
              className="btn-secondary"
              type="button"
              disabled={page >= pagination.pages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
