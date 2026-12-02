import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, formatDate } from '../api/client';
import { computeNotifications } from '../notifications';
import { usePolling } from '../hooks/usePolling';
import { getCurrentUser } from './RequireAuth';
import './NotificationPanel.css';

const SECTIONS = [
  { key: 'incident',     title: 'Event-Day Incidents' },
  { key: 'payment',      title: 'Payments' },
  { key: 'pencil',       title: 'Pencil Holds' },
  { key: 'followup',     title: 'Follow-ups' },
  { key: 'inquiry',      title: 'New Inquiries' },
  { key: 'upcoming',     title: 'Upcoming Events' },
  { key: 'deadline',     title: 'Deadlines' },
  { key: 'announcement', title: 'Announcements' },
  { key: 'note',         title: 'Notes' },
];

const MAX_VISIBLE_PER_SECTION = 4;

function destinationFor(item, role) {
  if (item.type === 'payment') {
    if (role === 'ae') return `/ae/payments/${item.entityId}`;
    return role === 'manager' ? '/manager/dashboard' : null;
  }
  if (item.type === 'inquiry' || item.type === 'followup' || item.type === 'pencil' || item.type === 'incident') {
    return role === 'ae' ? `/ae/clients/${item.entityId}` : null;
  }
  return '/calendar';
}

const COLLAPSE_KEY = 'soiree-notif-collapsed';

export default function NotificationPanel() {
  const [items, setItems] = useState([]);
  const [pulse, setPulse] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const navigate = useNavigate();
  const role = getCurrentUser()?.role;

  const toggleCollapsed = () => {
    setCollapsed(c => {
      const next = !c;
      try { localStorage.setItem(COLLAPSE_KEY, String(next)); } catch { /* storage unavailable */ }
      return next;
    });
  };

  const load = () => {
    // Staff only see event-day information (4.1), so payment alerts are left out for them.
    const paymentsPromise = getCurrentUser()?.role === 'staff' ? Promise.resolve([]) : api.getPayments().catch(() => []);
    const settingsPromise = api.getSettings().catch(() => null);
    Promise.all([api.getEvents(), api.getCalendarNotes(), paymentsPromise, settingsPromise])
      .then(([events, calendarNotes, payments, settings]) => {
        setItems(computeNotifications({ events, calendarNotes, payments, reminderDays: settings?.paymentReminderDays }));
        setPulse(true);
        setTimeout(() => setPulse(false), 700);
      })
      .catch(() => {});
  };

  useEffect(load, []);
  usePolling(load);

  const grouped = SECTIONS
    .map(s => ({ ...s, items: items.filter(i => i.type === s.key) }))
    .filter(s => s.items.length > 0);

  const urgentItems = items.filter(i => i.priority === 'urgent');
  const urgentCount = urgentItems.length;
  const firstUrgentDest = urgentItems.length ? destinationFor(urgentItems[0], role) : null;

  if (collapsed) {
    return (
      <aside className="notif-rail">
        <button
          type="button"
          className="notif-rail-bell"
          onClick={toggleCollapsed}
          title={`${items.length} notification${items.length === 1 ? '' : 's'} — click to expand`}
        >
          🔔
          {items.length > 0 && <span className="notif-rail-count">{items.length}</span>}
        </button>
      </aside>
    );
  }

  return (
    <aside className="notif-panel">
      <div className="notif-panel-header">
        <div>
          <span className="notif-panel-eyebrow">Live overview</span>
          <h2 className="notif-panel-title">Notifications</h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className={`notif-live ${pulse ? 'notif-live-pulse' : ''}`}>
            <span className="notif-live-dot" />
            Live
          </div>
          <button type="button" className="notif-collapse-btn" onClick={toggleCollapsed} title="Collapse notifications">
            »
          </button>
        </div>
      </div>

      {urgentCount > 0 && (
        firstUrgentDest ? (
          <button
            type="button"
            className="notif-urgent-banner notif-urgent-banner-clickable"
            onClick={() => navigate(firstUrgentDest)}
            title={urgentItems[0].text}
          >
            <span className="notif-urgent-banner-dot" />
            {urgentCount} need{urgentCount === 1 ? 's' : ''} your attention first
            <span className="notif-urgent-banner-arrow">→</span>
          </button>
        ) : (
          <div className="notif-urgent-banner">
            <span className="notif-urgent-banner-dot" />
            {urgentCount} need{urgentCount === 1 ? 's' : ''} your attention first
          </div>
        )
      )}

      <div className="notif-panel-body">
        {items.length === 0 && (
          <div className="notif-panel-empty">
            <span className="notif-panel-empty-icon">✓</span>
            <span>You're all caught up.</span>
          </div>
        )}

        {grouped.map(section => {
          const visible = section.items.slice(0, MAX_VISIBLE_PER_SECTION);
          const hidden = section.items.length - visible.length;
          return (
            <div key={section.key} className="notif-section">
              <div className="notif-section-head">
                <span className="notif-section-title">{section.title}</span>
                <span className="notif-section-count">{section.items.length}</span>
              </div>
              <div className="notif-section-list">
                {visible.map(item => {
                  const dest = destinationFor(item, role);
                  const Tag = dest ? 'button' : 'div';
                  return (
                    <Tag
                      key={item.id}
                      type={dest ? 'button' : undefined}
                      className={`notif-row ${item.priority === 'urgent' ? 'notif-row-urgent' : ''} ${dest ? 'notif-row-clickable' : ''}`}
                      onClick={dest ? () => navigate(dest) : undefined}
                    >
                      <span className={`notif-row-dot notif-row-dot-${item.type} ${item.priority === 'urgent' ? 'notif-row-dot-urgent' : ''}`} />
                      <div className="notif-row-body">
                        <p className="notif-row-text">{item.text}</p>
                        <span className="notif-row-date">{formatDate(item.date, { month: 'short', day: 'numeric' })}</span>
                      </div>
                    </Tag>
                  );
                })}
                {hidden > 0 && (
                  <div className="notif-row-more">+{hidden} more</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
