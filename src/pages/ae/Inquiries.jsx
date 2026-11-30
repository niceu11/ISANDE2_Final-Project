import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AppLayout from '../../components/AppLayout';
import Badge from '../../components/Badge';
import InquiryModal from './InquiryModal';
import { api, formatDate, buildFollowUpMessage, openSmsComposer } from '../../api/client';
import { usePolling } from '../../hooks/usePolling';
import { getCurrentUser } from '../../components/RequireAuth';
import { useToast } from '../../hooks/useToast';
import { TableSkeleton } from '../../components/Skeleton';
import ErrorPanel from '../../components/ErrorPanel';

const VALID_STATUSES = ['hot', 'warm', 'cold'];

const DATE_FILTER_OPTIONS = [
  { value: 'all', label: 'All Dates' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'nextMonth', label: 'Next Month' },
  { value: 'thisYear', label: 'This Year' },
  { value: 'past', label: 'Past' },
  { value: 'noDate', label: 'No Date Yet' },
];

function matchesDateFilter(eventDate, filter) {
  if (filter === 'all') return true;
  if (filter === 'noDate') return !eventDate;
  if (!eventDate) return false;
  const d = new Date(eventDate);
  const now = new Date();
  if (filter === 'past') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return d < startOfToday;
  }
  if (filter === 'thisMonth') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (filter === 'nextMonth') {
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return d.getFullYear() === next.getFullYear() && d.getMonth() === next.getMonth();
  }
  if (filter === 'thisYear') return d.getFullYear() === now.getFullYear();
  return true;
}

export default function Inquiries() {
  const [searchParams] = useSearchParams();
  const statusFromUrl = searchParams.get('status');
  const [statusFilter, setStatusFilter] = useState(VALID_STATUSES.includes(statusFromUrl) ? statusFromUrl : 'all');
  const [dateFilter, setDateFilter]     = useState('all');
  const [showModal, setShowModal]       = useState(false);
  const [events, setEvents] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noteStatus, setNoteStatus] = useState({});
  const navigate = useNavigate();
  const showToast = useToast();

  const load = (silent = false) => {
    if (!silent) setLoading(true);
    api.getEvents()
      .then(data => {
        setEvents(prev => {
          if (!silent || !editingId) return data;
          // Don't clobber a quick-note the user is actively typing during a background poll.
          return data.map(e => {
            if (e._id !== editingId) return e;
            const existing = prev.find(p => p._id === editingId);
            return existing ? { ...e, quickNote: existing.quickNote } : e;
          });
        });
        setError('');
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);
  usePolling(() => load(true));

  const setNote = (id, value) =>
    setEvents(rows => rows.map(r => (r._id === id ? { ...r, quickNote: value } : r)));

  const saveNote = (id, value) => {
    setNoteStatus(s => ({ ...s, [id]: 'saving' }));
    api.updateQuickNote(id, value)
      .then(() => {
        setNoteStatus(s => ({ ...s, [id]: 'saved' }));
        setTimeout(() => setNoteStatus(s => (s[id] === 'saved' ? { ...s, [id]: undefined } : s)), 1800);
      })
      .catch(err => {
        setError(err.message);
        setNoteStatus(s => ({ ...s, [id]: 'error' }));
      });
  };

  const user = getCurrentUser();
  const handleTextFollowUp = async (row) => {
    if (!row.contact) {
      showToast(`No phone number on file for ${row.clientName}.`, 'error');
      return;
    }
    openSmsComposer(row.contact, buildFollowUpMessage(row, user?.name));
    try {
      await api.logFollowUp(row._id, 'sms', user?.name, user?.role);
      load(true);
    } catch {
      // SMS composer already opened; logging failure isn't worth blocking the user over.
    }
  };

  const filtered = events.filter(i =>
    (statusFilter === 'all' || i.status === statusFilter) && matchesDateFilter(i.eventDate, dateFilter));

  const hasActiveFilters = statusFilter !== 'all' || dateFilter !== 'all';
  const clearFilters = () => { setStatusFilter('all'); setDateFilter('all'); };

  return (
    <AppLayout role="ae">
        <div className="page-header">
          <h1 className="page-title">Inquiry Management</h1>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            + Add inquiry
          </button>
        </div>

        <div className="filters-row">
          <div className="filter-field">
            <label className="filter-field-label" htmlFor="inquiries-status">Status</label>
            <select id="inquiries-status" className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="hot">Hot</option>
              <option value="warm">Warm</option>
              <option value="cold">Cold</option>
            </select>
          </div>
          <div className="filter-field">
            <label className="filter-field-label" htmlFor="inquiries-date">Event date</label>
            <select id="inquiries-date" className="filter-select" value={dateFilter} onChange={e => setDateFilter(e.target.value)}>
              {DATE_FILTER_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          {hasActiveFilters && (
            <button type="button" className="filter-clear" onClick={clearFilters}>Clear filters</button>
          )}
        </div>

        {loading && <TableSkeleton columns={7} rows={6} />}
        {error && <ErrorPanel reason={error} onRetry={() => load()} />}

        {!loading && !error && (
          <>
            <p className="filter-count">Showing {filtered.length} of {events.length} inquiries</p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Client Name</th>
                    <th>Event Date</th>
                    <th>Status</th>
                    <th>Last Activity</th>
                    <th>Follow-ups</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(row => (
                    <tr key={row._id}>
                      <td style={{ fontWeight: 500 }}>{row.clientName}</td>
                      <td>
                        {row.eventDate
                          ? formatDate(row.eventDate)
                          : <em title="No event date has been set yet" style={{ fontStyle: 'italic', fontSize: 12, color: 'var(--color-text-sub)' }}>No date yet</em>}
                      </td>
                      <td><Badge variant={row.status} /></td>
                      <td style={{ color: 'var(--color-text-sub)' }}>{formatDate(row.lastActivityAt, { month: 'short', day: 'numeric' })}</td>
                      <td>{row.followupsCompleted} of {row.followupsTotal}</td>
                      <td>
                        <div className="quick-note-field">
                          <input
                            className="form-input"
                            style={{ padding: '5px 8px', fontSize: 12, minWidth: 140 }}
                            placeholder="Add note..."
                            value={row.quickNote ?? ''}
                            onFocus={() => setEditingId(row._id)}
                            onChange={e => setNote(row._id, e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') { saveNote(row._id, e.target.value); e.target.blur(); } }}
                            onBlur={e => { saveNote(row._id, e.target.value); setEditingId(null); }}
                            title="Press Enter or click away to save this note"
                          />
                          <span className={`quick-note-status quick-note-status-${noteStatus[row._id] ?? 'idle'}`}>
                            {noteStatus[row._id] === 'saving' && 'Saving…'}
                            {noteStatus[row._id] === 'saved' && '✓ Saved'}
                            {noteStatus[row._id] === 'error' && '! Not saved'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-secondary btn-sm"
                            onClick={() => navigate(`/ae/clients/${row._id}`)}>
                            View
                          </button>
                          <button className="btn btn-secondary btn-sm"
                            onClick={() => handleTextFollowUp(row)}
                            title={`Send SMS to ${row.clientName} privately (not via Messenger/social)`}>
                            SMS
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="table-empty">
                        <div className="table-empty-text">
                          {events.length === 0 ? 'No inquiries yet.' : 'No inquiries match these filters.'}
                        </div>
                        {events.length === 0
                          ? <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>+ Add inquiry</button>
                          : <button type="button" className="filter-clear" onClick={clearFilters}>Clear filters</button>}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div style={{ marginTop: 20, display: 'flex', gap: 24 }}>
          <span style={{ fontSize: 12, color: 'var(--color-text-sub)' }}><Badge variant="hot" /> Serious lead — act today</span>
          <span style={{ fontSize: 12, color: 'var(--color-text-sub)' }}><Badge variant="warm" /> Engaged — needs follow-up</span>
          <span style={{ fontSize: 12, color: 'var(--color-text-sub)' }}><Badge variant="cold" /> Unresponsive after 3 follow-ups</span>
        </div>

        {showModal && <InquiryModal onClose={() => setShowModal(false)} onSaved={load} />}
    </AppLayout>
  );
}
