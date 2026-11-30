import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Badge from './Badge';
import './Calendar.css';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January','February','March','April','May','June',
                'July','August','September','October','November','December'];

const NOTE_TYPES = [
  { value: 'note', label: 'Note' },
  { value: 'deadline', label: 'Deadline' },
  { value: 'announcement', label: 'Announcement' },
];

const NOTE_TYPE_ICON = { note: '📝', deadline: '⏰', announcement: '📣' };
const EVENT_STATUS_ICON = { confirmed: '✓', pencil: '✎' };

export default function Calendar({ events = [], notes = [], onAddNote, role, focusDate }) {
  const navigate = useNavigate();
  const today = new Date();
  const [current, setCurrent] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selectedDay, setSelectedDay] = useState(null);
  const [draftText, setDraftText] = useState('');
  const [draftType, setDraftType] = useState('note');
  const [saving, setSaving] = useState(false);
  const [highlightDay, setHighlightDay] = useState(null);

  // Jump straight to a specific date (e.g. arriving from a search result) and open it.
  useEffect(() => {
    if (!focusDate) return;
    const d = new Date(focusDate);
    if (Number.isNaN(d.getTime())) return;
    setCurrent({ year: d.getFullYear(), month: d.getMonth() });
    setSelectedDay(d.getDate());
    setHighlightDay(d.getDate());
    setDraftText('');
    setDraftType('note');
  }, [focusDate]);

  const { year, month } = current;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const eventMap = {};
  events.forEach((ev) => {
    const d = new Date(ev.date);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const key = d.getDate();
      if (!eventMap[key]) eventMap[key] = [];
      eventMap[key].push(ev);
    }
  });

  const noteMap = {};
  notes.forEach((n) => {
    const d = new Date(n.date);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const key = d.getDate();
      if (!noteMap[key]) noteMap[key] = [];
      noteMap[key].push(n);
    }
  });

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const prev = () => {
    setHighlightDay(null);
    setCurrent(c => {
      const m = c.month === 0 ? 11 : c.month - 1;
      const y = c.month === 0 ? c.year - 1 : c.year;
      return { year: y, month: m };
    });
  };
  const next = () => {
    setHighlightDay(null);
    setCurrent(c => {
      const m = c.month === 11 ? 0 : c.month + 1;
      const y = c.month === 11 ? c.year + 1 : c.year;
      return { year: y, month: m };
    });
  };

  const openDay = (day) => {
    if (!day) return;
    setSelectedDay(day);
    setHighlightDay(null);
    setDraftText('');
    setDraftType('note');
  };

  const closeDay = () => { setSelectedDay(null); setHighlightDay(null); };

  const selectedDate = selectedDay ? new Date(year, month, selectedDay) : null;
  const notesForSelected = selectedDay ? (noteMap[selectedDay] ?? []) : [];
  const eventsForSelected = selectedDay ? (eventMap[selectedDay] ?? []) : [];

  const handleAdd = async () => {
    if (!draftText.trim() || !onAddNote) return;
    setSaving(true);
    try {
      await onAddNote(selectedDate, draftText.trim(), draftType);
      setDraftText('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="calendar">
      <div className="calendar-header">
        <button className="cal-nav" onClick={prev}>‹</button>
        <span className="cal-title">{MONTHS[month]} {year}</span>
        <button className="cal-nav" onClick={next}>›</button>
      </div>

      <div className="calendar-grid">
        {DAYS.map(d => (
          <div key={d} className="cal-day-label">{d}</div>
        ))}
        {cells.map((day, i) => {
          const dayEvents = day ? (eventMap[day] ?? []) : [];
          const dayNotes = day ? (noteMap[day] ?? []) : [];
          const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
          const isHighlighted = day === highlightDay;
          const isClickable = Boolean(day && (onAddNote || dayEvents.length));
          const Tag = isClickable ? 'button' : 'div';
          return (
            <Tag
              key={i}
              type={isClickable ? 'button' : undefined}
              className={`cal-cell ${day ? '' : 'cal-cell-empty'} ${isToday ? 'cal-cell-today' : ''} ${isClickable ? 'cal-cell-clickable' : ''} ${isHighlighted ? 'cal-cell-highlight' : ''}`}
              onClick={isClickable ? () => openDay(day) : undefined}
              aria-label={day ? `${MONTHS[month]} ${day}, ${year}${isClickable ? ' — view events, add a note or deadline' : ''}` : undefined}
              disabled={!isClickable && !day}
            >
              {day && (
                <>
                  <span className="cal-day-num">{day}</span>
                  <div className="cal-chips">
                    {dayEvents.slice(0, 2).map((ev, j) => (
                      <span key={`c${j}`} className={`cal-chip cal-chip-${ev.status}`} title={ev.clientName}>
                        <span className="cal-chip-icon" aria-hidden="true">{EVENT_STATUS_ICON[ev.status] ?? ''}</span>
                        {ev.clientName}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="cal-chip-more">+{dayEvents.length - 2} more</span>
                    )}
                  </div>
                  {dayNotes.length > 0 && (
                    <div className="cal-note-icons">
                      {dayNotes.slice(0, 4).map((n, j) => (
                        <span key={`ni${j}`} className={`cal-note-icon cal-note-icon-${n.type}`} title={n.text}>
                          {NOTE_TYPE_ICON[n.type] ?? '•'}
                        </span>
                      ))}
                      {dayNotes.length > 4 && (
                        <span className="cal-note-icon-more">+{dayNotes.length - 4}</span>
                      )}
                    </div>
                  )}
                  <div className="cal-dots">
                    {dayEvents.map((ev, j) => (
                      <span key={`e${j}`} className={`cal-dot cal-dot-${ev.status}`} />
                    ))}
                  </div>
                </>
              )}
            </Tag>
          );
        })}
      </div>

      <div className="cal-legend">
        <span className="cal-legend-item"><span className="cal-legend-icon cal-legend-icon-confirmed" aria-hidden="true">✓</span>Confirmed</span>
        <span className="cal-legend-item"><span className="cal-legend-icon cal-legend-icon-pencil" aria-hidden="true">✎</span>Pencil Booking</span>
        <span className="cal-legend-item"><span className="cal-legend-icon cal-legend-icon-note" aria-hidden="true">📝</span>Note</span>
        <span className="cal-legend-item"><span className="cal-legend-icon cal-legend-icon-deadline" aria-hidden="true">⏰</span>Deadline</span>
        <span className="cal-legend-item"><span className="cal-legend-icon cal-legend-icon-announcement" aria-hidden="true">📣</span>Announcement</span>
      </div>

      {selectedDay && (
        <div className="modal-overlay" onClick={closeDay}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">
              {MONTHS[month]} {selectedDay}, {year}
            </h2>

            {eventsForSelected.length > 0 && (
              <div className="cal-day-notes" style={{ marginBottom: 14 }}>
                {eventsForSelected.map(ev => {
                  const clickable = role === 'ae' && ev.id;
                  const Row = clickable ? 'button' : 'div';
                  return (
                    <Row
                      key={ev.id ?? ev.clientName}
                      type={clickable ? 'button' : undefined}
                      onClick={clickable ? () => navigate(`/ae/clients/${ev.id}`) : undefined}
                      className="cal-day-note"
                      style={clickable ? { cursor: 'pointer', width: '100%', textAlign: 'left', background: 'none', border: 'none', font: 'inherit', padding: 0 } : undefined}
                    >
                      <Badge variant={ev.status} />
                      <span className="cal-day-note-text">{ev.clientName}{ev.venue ? ` — ${ev.venue}` : ''}</span>
                      {clickable && <span className="cal-day-note-author">View →</span>}
                    </Row>
                  );
                })}
              </div>
            )}

            {notesForSelected.length > 0 && (
              <div className="cal-day-notes">
                {notesForSelected.map(n => (
                  <div key={n._id} className="cal-day-note">
                    <span className={`cal-day-note-tag cal-day-note-tag-${n.type}`}>
                      <span aria-hidden="true">{NOTE_TYPE_ICON[n.type] ?? '•'}</span> {n.type}
                    </span>
                    <span className="cal-day-note-text">{n.text}</span>
                    {n.createdBy && <span className="cal-day-note-author">— {n.createdBy}</span>}
                  </div>
                ))}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Add a note or deadline</label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="e.g. Site visit at 2 PM, or a payment deadline…"
                value={draftText}
                onChange={e => setDraftText(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Type</label>
              <select className="form-select" value={draftType} onChange={e => setDraftType(e.target.value)}>
                {NOTE_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={closeDay}>Close</button>
              <button type="button" className="btn btn-primary" disabled={saving || !draftText.trim()} onClick={handleAdd}>
                {saving ? 'Saving…' : 'Add'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
