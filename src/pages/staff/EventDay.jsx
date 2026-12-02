import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, formatDate } from '../../api/client';
import { ClockIcon, LocationIcon, GuestsIcon, CoordinatorIcon } from '../../components/icons/MetaIcons';
import Badge from '../../components/Badge';
import { DetailSkeleton } from '../../components/Skeleton';
import ErrorPanel from '../../components/ErrorPanel';
import { getCurrentUser } from '../../components/RequireAuth';
import { useToast } from '../../hooks/useToast';
import { sortSuppliersForEventDay } from '../../utils/suppliers';
import './EventDay.css';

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

function formatTime(date) {
  return new Date(date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export default function EventDay() {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const showToast = useToast();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkingIn, setCheckingIn] = useState(null);
  const [incidentText, setIncidentText] = useState('');
  const [savingIncident, setSavingIncident] = useState(false);

  const load = () => {
    setLoading(true);
    api.getFeaturedEvent()
      .then(data => { setEvent(data); setError(''); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const toggleCheckIn = async (supplier) => {
    setCheckingIn(supplier._id);
    try {
      const updated = await api.checkInSupplier(event._id, supplier._id, !supplier.checkedInAt, user?.name, user?.role);
      setEvent(updated);
      showToast(supplier.checkedInAt ? `Undid check-in for ${supplier.company}.` : `${supplier.company} checked in.`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not update check-in', 'error');
    } finally {
      setCheckingIn(null);
    }
  };

  const saveIncident = async (e) => {
    e.preventDefault();
    if (!incidentText.trim()) return;
    setSavingIncident(true);
    try {
      const updated = await api.logIncident(event._id, incidentText.trim(), user?.name, user?.role);
      setEvent(updated);
      setIncidentText('');
      showToast('Incident logged. The account executive and manager can see it on the client profile.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save the incident', 'error');
    } finally {
      setSavingIncident(false);
    }
  };

  if (loading) return <div className="event-day-bg"><div style={{ padding: 40 }}><DetailSkeleton /></div></div>;
  if (error || !event) return <div className="event-day-bg"><div style={{ padding: 40 }}><ErrorPanel reason={error || 'No event found'} onRetry={load} /></div></div>;

  const sortedSuppliers = sortSuppliersForEventDay(event.suppliers);
  const arrivedCount = event.suppliers.filter(s => s.checkedInAt).length;
  const incidents = event.incidents ?? [];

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
          <h2 className="event-section-title">
            Assigned Suppliers
            {event.suppliers.length > 0 && (
              <span className="event-section-count">{arrivedCount} of {event.suppliers.length} checked in</span>
            )}
          </h2>
          {sortedSuppliers.length === 0 && (
            <p style={{ fontSize: 15, color: 'var(--color-text-sub)' }}>No suppliers assigned yet.</p>
          )}
          <div className="supplier-list">
            {sortedSuppliers.map((s) => {
              const href = telHref(s.contact);
              const arrived = Boolean(s.checkedInAt);
              return (
                <div key={s._id} className={`supplier-row ${arrived ? 'supplier-row-arrived' : ''}`}>
                  <div className="supplier-row-main">
                    <div className="supplier-row-role">{s.role}</div>
                    <div className="supplier-row-company">{s.company}</div>
                    {arrived
                      ? <Badge variant="confirmed" label={`Arrived ${formatTime(s.checkedInAt)}`} />
                      : <Badge variant={s.status === 'no-response' ? 'overdue' : s.status} label={s.status === 'no-response' ? 'No Response' : undefined} />}
                  </div>
                  <div className="supplier-row-actions">
                    <button
                      type="button"
                      className={`btn ${arrived ? 'btn-secondary' : 'btn-primary'} supplier-call-btn`}
                      disabled={checkingIn === s._id}
                      onClick={() => toggleCheckIn(s)}
                      aria-pressed={arrived}
                    >
                      {checkingIn === s._id ? 'Saving…' : arrived ? 'Undo' : 'Check in'}
                    </button>
                    {href ? (
                      <a className="btn btn-secondary supplier-call-btn" href={href}>Call</a>
                    ) : (
                      <span className="supplier-call-btn supplier-call-btn-disabled">No number</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Client instructions */}
        <div className="event-section">
          <h2 className="event-section-title">Client Instructions</h2>
          <div className="event-instructions-card">
            {event.instructions.length === 0 ? (
              <p style={{ fontSize: 15, color: 'var(--color-text-sub)' }}>No special instructions for this event.</p>
            ) : (
              <ul className="event-instructions-list">
                {event.instructions.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Incident log */}
        <div className="event-section">
          <h2 className="event-section-title">Incident Log</h2>
          <form className="incident-form" onSubmit={saveIncident}>
            <label className="form-label" htmlFor="incident-text">Something the account executive or manager should know about?</label>
            <textarea
              id="incident-text"
              className="form-input incident-textarea"
              rows={3}
              placeholder="e.g. Generator tripped at 6:40 PM, power back after 5 minutes. No damage."
              value={incidentText}
              onChange={e => setIncidentText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary supplier-call-btn" disabled={savingIncident || !incidentText.trim()}>
              {savingIncident ? 'Saving…' : 'Log incident'}
            </button>
          </form>
          {incidents.length > 0 && (
            <ul className="incident-list">
              {incidents.map(inc => (
                <li key={inc._id} className="incident-item">
                  <div className="incident-meta">{formatTime(inc.date)} · {inc.reportedBy || 'Staff'}</div>
                  <p>{inc.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
