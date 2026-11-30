import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, formatDate } from '../../api/client';
import { ClockIcon, LocationIcon, GuestsIcon, CoordinatorIcon } from '../../components/icons/MetaIcons';
import Badge from '../../components/Badge';
import { DetailSkeleton } from '../../components/Skeleton';
import ErrorPanel from '../../components/ErrorPanel';
import './EventDay.css';

const SUPPLIER_STATUS_RANK = { 'no-response': 0, pending: 1, confirmed: 2 };

function heroLabel(eventDate) {
  if (!eventDate) return 'Upcoming Event';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(eventDate);
  d.setHours(0, 0, 0, 0);
  const diffDays = Math.round((d - today) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays > 0) return `Next event — in ${diffDays} day${diffDays === 1 ? '' : 's'}`;
  return 'Past Event';
}

function telHref(contact) {
  const digits = contact?.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : null;
}

export default function EventDay() {
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api.getFeaturedEvent()
      .then(data => { setEvent(data); setError(''); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  if (loading) return <div className="event-day-bg"><div style={{ padding: 40 }}><DetailSkeleton /></div></div>;
  if (error || !event) return <div className="event-day-bg"><div style={{ padding: 40 }}><ErrorPanel reason={error || 'No event found'} onRetry={load} /></div></div>;

  const sortedSuppliers = [...event.suppliers].sort(
    (a, b) => (SUPPLIER_STATUS_RANK[a.status] ?? 1) - (SUPPLIER_STATUS_RANK[b.status] ?? 1),
  );

  return (
    <div className="event-day-bg">
      <div className="event-day-container">
        {/* Header */}
        <div className="event-day-header">
          <button className="event-day-back" onClick={() => navigate('/staff/dashboard')}>← Dashboard</button>
          <div className="event-day-brand">Soirée Hub · Event Day View</div>
          <div className="event-day-date">{formatDate(event.eventDate, { month: 'long', day: 'numeric', year: 'numeric' })}</div>
        </div>

        {/* Hero event card */}
        <div className="event-hero-card">
          <div className="event-hero-label">{heroLabel(event.eventDate)}</div>
          <h1 className="event-hero-title">{event.clientName}</h1>
          <p className="event-hero-type">{event.eventType}</p>
          <div className="event-hero-meta">
            <span><ClockIcon /> {event.time}</span>
            <span><LocationIcon /> {event.venue}</span>
            <span><GuestsIcon /> {event.guestCount} guests</span>
            <span><CoordinatorIcon /> Coord: {event.coordinator}</span>
          </div>
        </div>

        {/* Suppliers — list, not a table, so it stays usable on a phone at the venue */}
        <div className="event-section">
          <h2 className="event-section-title">Assigned Suppliers</h2>
          {sortedSuppliers.length === 0 && (
            <p style={{ fontSize: 15, color: 'var(--color-text-sub)' }}>No suppliers assigned yet.</p>
          )}
          <div className="supplier-list">
            {sortedSuppliers.map((s) => {
              const href = telHref(s.contact);
              return (
                <div key={s._id} className="supplier-row">
                  <div className="supplier-row-main">
                    <div className="supplier-row-role">{s.role}</div>
                    <div className="supplier-row-company">{s.company}</div>
                    <Badge variant={s.status === 'no-response' ? 'overdue' : s.status} label={s.status === 'no-response' ? 'No Response' : undefined} />
                  </div>
                  {href ? (
                    <a className="btn btn-primary supplier-call-btn" href={href}>Call</a>
                  ) : (
                    <span className="supplier-call-btn supplier-call-btn-disabled">No number</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Client instructions */}
        <div className="event-section">
          <h2 className="event-section-title">Client Instructions</h2>
          <div className="event-instructions-card">
            <ul className="event-instructions-list">
              {event.instructions.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
