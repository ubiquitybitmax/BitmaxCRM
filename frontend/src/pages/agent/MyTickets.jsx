import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCalendar, FiChevronDown } from 'react-icons/fi';
import { TicketList } from '../../features/support/TicketList';
import { agentService } from '../../services/support.service';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'open', label: 'Open' },
  { value: 'pending', label: 'Pending' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

function localDayStart(offset = 0) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

function parseLocalDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function getDateQuery(dateFilter) {
  if (dateFilter.preset === 'today') {
    return {
      startDate: localDayStart().toISOString(),
      endDate: new Date().toISOString(),
    };
  }
  if (dateFilter.preset === 'yesterday') {
    return {
      startDate: localDayStart(-1).toISOString(),
      endDate: localDayStart().toISOString(),
    };
  }
  if (dateFilter.preset === 'range') {
    const startDate = parseLocalDate(dateFilter.from);
    const endDate = parseLocalDate(dateFilter.to);
    endDate.setDate(endDate.getDate() + 1);
    return { startDate: startDate.toISOString(), endDate: endDate.toISOString() };
  }
  return {};
}

export function MyTickets() {
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState({ preset: 'all', from: '', to: '' });
  const [dateDraft, setDateDraft] = useState({ from: '', to: '' });
  const [dateRangeError, setDateRangeError] = useState('');
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const dateFilterRef = useRef(null);
  const navigate = useNavigate();

  const query = useMemo(() => ({
    page: 1,
    limit: 100,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...getDateQuery(dateFilter),
  }), [dateFilter, statusFilter]);

  const refreshTickets = useCallback(async () => {
    try {
      setTickets(await agentService.tickets(query));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load assigned tickets.');
    }
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    agentService.tickets(query).then((response) => {
      if (active) setTickets(response);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Unable to load assigned tickets.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [query]);

  useEffect(() => {
    const handleAssignmentChange = () => { void refreshTickets(); };
    window.addEventListener('crm:agent-ticket-updated', handleAssignmentChange);
    return () => window.removeEventListener('crm:agent-ticket-updated', handleAssignmentChange);
  }, [refreshTickets]);

  useEffect(() => {
    if (!datePopoverOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!dateFilterRef.current?.contains(event.target)) setDatePopoverOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setDatePopoverOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [datePopoverOpen]);

  const applyDatePreset = (preset) => {
    setDateFilter({ preset, from: '', to: '' });
    setDateRangeError('');
    setDatePopoverOpen(false);
  };

  const applyDateRange = (event) => {
    event.preventDefault();
    if (!dateDraft.from || !dateDraft.to) {
      setDateRangeError('Choose both a start and end date.');
      return;
    }
    if (parseLocalDate(dateDraft.from) > parseLocalDate(dateDraft.to)) {
      setDateRangeError('The start date must be on or before the end date.');
      return;
    }
    setDateFilter({ preset: 'range', ...dateDraft });
    setDateRangeError('');
    setDatePopoverOpen(false);
  };

  const dateFilterLabel = dateFilter.preset === 'today'
    ? 'Today'
    : dateFilter.preset === 'yesterday'
      ? 'Yesterday'
      : dateFilter.preset === 'range'
        ? `${dateFilter.from} – ${dateFilter.to}`
        : 'Any date';

  return (
    <div>
      <div className="assigned-ticket-filters">
          <div className="assigned-status-filters" role="group" aria-label="Filter tickets by status">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status.value || 'all'}
                type="button"
                className={statusFilter === status.value ? 'assigned-status-filter is-active' : 'assigned-status-filter'}
                aria-pressed={statusFilter === status.value}
                onClick={() => setStatusFilter(status.value)}
              >
                {status.label}
              </button>
            ))}
          </div>
          <div className="assigned-date-filter" ref={dateFilterRef}>
            <button
              type="button"
              className="assigned-date-trigger"
              aria-label="Filter assigned tickets by date"
              aria-expanded={datePopoverOpen}
              aria-controls={datePopoverOpen ? 'assigned-ticket-date-popover' : undefined}
              onClick={() => {
                setDateDraft({
                  from: dateFilter.preset === 'range' ? dateFilter.from : '',
                  to: dateFilter.preset === 'range' ? dateFilter.to : '',
                });
                setDatePopoverOpen((open) => !open);
              }}
            >
              <FiCalendar aria-hidden="true" />
              <span>{dateFilterLabel}</span>
              <FiChevronDown aria-hidden="true" />
            </button>
            {datePopoverOpen && (
              <div
                className="assigned-date-popover"
                id="assigned-ticket-date-popover"
                role="dialog"
                aria-label="Filter tickets by date"
              >
                <div className="assigned-date-presets">
                  <button type="button" onClick={() => applyDatePreset('all')}>Any date</button>
                  <button type="button" onClick={() => applyDatePreset('today')}>Today</button>
                  <button type="button" onClick={() => applyDatePreset('yesterday')}>Yesterday</button>
                </div>
                <form className="assigned-date-range" onSubmit={applyDateRange}>
                  <label>
                    From
                    <input
                      type="date"
                      aria-label="Start date"
                      value={dateDraft.from}
                      onChange={(event) => setDateDraft((draft) => ({ ...draft, from: event.target.value }))}
                    />
                  </label>
                  <label>
                    To
                    <input
                      type="date"
                      aria-label="End date"
                      value={dateDraft.to}
                      onChange={(event) => setDateDraft((draft) => ({ ...draft, to: event.target.value }))}
                    />
                  </label>
                  {dateRangeError && <p className="assigned-date-error" role="alert">{dateRangeError}</p>}
                  <button className="assigned-date-apply" type="submit">Apply date range</button>
                </form>
              </div>
            )}
          </div>
      </div>
      <section className="section">
        <TicketList
          title="No assigned tickets"
          tickets={tickets}
          loading={loading}
          error={error}
          onOpen={(ticket) => navigate(`/agent/conversations?ticketId=${encodeURIComponent(ticket.id || ticket._id)}`)}
        />
      </section>
    </div>
  );
}
