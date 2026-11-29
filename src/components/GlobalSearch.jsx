import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, formatDate } from '../api/client';
import { getCurrentUser } from './RequireAuth';
import Badge from './Badge';
import EventQuickView from './EventQuickView';
import './GlobalSearch.css';

const MAX_RESULTS = 6;

export default function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [events, setEvents] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [quickViewEvent, setQuickViewEvent] = useState(null);
  const navigate = useNavigate();
  const role = getCurrentUser()?.role;
  const boxRef = useRef(null);

  useEffect(() => {
    api.getEvents().then(setEvents).catch(() => {});
  }, []);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const q = query.trim().toLowerCase();
  const results = q.length === 0
    ? []
    : events
        .filter(e =>
          e.clientName?.toLowerCase().includes(q) ||
          e.eventType?.toLowerCase().includes(q) ||
          e.venue?.toLowerCase().includes(q)
        )
        .slice(0, MAX_RESULTS);

  const goTo = (event) => {
    setOpen(false);
    setQuery('');
    if (role === 'ae') {
      navigate(`/ae/clients/${event._id}`);
      return;
    }
    // The shared calendar only plots confirmed/pencil bookings that have a date —
    // anything else (a lead still being worked) has no page of its own for these
    // roles, so show a read-only summary instead of dropping them on a blank view.
    const isScheduledBooking = event.eventDate && ['confirmed', 'pencil'].includes(event.status);
    if (isScheduledBooking) navigate(`/calendar?date=${encodeURIComponent(event.eventDate)}`);
    else setQuickViewEvent(event);
  };

  const handleKeyDown = (e) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      goTo(results[activeIndex] ?? results[0]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="global-search" ref={boxRef}>
      <div className="global-search-input-wrap">
        <span className="global-search-icon" aria-hidden="true">⌕</span>
        <input
          type="text"
          className="global-search-input"
          placeholder="Search clients, events, venues…"
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); setActiveIndex(-1); }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          aria-label="Search clients, events, and venues"
        />
        {query && (
          <button type="button" className="global-search-clear" aria-label="Clear search" onClick={() => { setQuery(''); setOpen(false); }}>
            ×
          </button>
        )}
      </div>

      {open && q.length > 0 && (
        <div className="global-search-results" role="listbox">
          {results.length === 0 && (
            <div className="global-search-empty">No clients, events, or venues match "{query}".</div>
          )}
          {results.map((e, i) => (
            <button
              type="button"
              key={e._id}
              role="option"
              aria-selected={i === activeIndex}
              className={`global-search-result ${i === activeIndex ? 'global-search-result-active' : ''}`}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => goTo(e)}
            >
              <div className="global-search-result-main">
                <span className="global-search-result-name">{e.clientName}</span>
                <Badge variant={e.status} />
              </div>
              <div className="global-search-result-sub">
                {e.eventType || 'Event'} · {e.eventDate ? formatDate(e.eventDate, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date set'}
                {e.venue ? ` · ${e.venue}` : ''}
              </div>
            </button>
          ))}
        </div>
      )}

      {quickViewEvent && (
        <EventQuickView event={quickViewEvent} onClose={() => setQuickViewEvent(null)} />
      )}
    </div>
  );
}
