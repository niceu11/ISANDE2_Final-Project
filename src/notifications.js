import { pencilHoldStatus } from './utils/pencil';

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_REMINDER_DAYS = 7;
const TRANCHE_LABEL = { downpayment: 'Downpayment', balance: 'Balance' };

const TYPE_LABEL = {
  inquiry: 'New Inquiry',
  payment: 'Payment',
  incident: 'Incident',
  pencil: 'Pencil Hold',
  followup: 'Follow-up',
  upcoming: 'Upcoming Event',
  deadline: 'Deadline',
  announcement: 'Announcement',
  note: 'Note',
};

const PRIORITY_RANK = { urgent: 0, normal: 1, low: 2 };

export function computeNotifications({ events = [], calendarNotes = [], payments = [], reminderDays = DEFAULT_REMINDER_DAYS, now = Date.now() }) {
  const items = [];

  payments.forEach(p => {
    ['downpayment', 'balance'].forEach(field => {
      const t = p[field];
      if (!t || !t.amount) return;
      const label = TRANCHE_LABEL[field];
      if (t.status === 'overdue') {
        const days = Math.max(0, Math.floor((now - new Date(t.dueDate).getTime()) / DAY_MS));
        items.push({
          id: `payment-overdue-${p._id}-${field}`,
          type: 'payment',
          entityId: p.eventId,
          text: `${label} overdue: ${p.clientName}${days ? ` (${days}d late)` : ''}`,
          date: t.dueDate,
          priority: 'urgent',
        });
      } else if (t.status === 'pending' && !t.proofUploaded && t.dueDate) {
        const daysOut = (new Date(t.dueDate).getTime() - now) / DAY_MS;
        if (daysOut >= 0 && daysOut <= reminderDays) {
          const rounded = Math.ceil(daysOut);
          items.push({
            id: `payment-due-${p._id}-${field}`,
            type: 'payment',
            entityId: p.eventId,
            text: `${label} due ${rounded === 0 ? 'today' : `in ${rounded}d`}: ${p.clientName}`,
            date: t.dueDate,
            priority: rounded <= 1 ? 'urgent' : 'normal',
          });
        }
      }
    });
  });

  events.forEach(e => {
    if (e.createdAt && now - new Date(e.createdAt).getTime() < DAY_MS) {
      items.push({
        id: `inquiry-${e._id}`,
        type: 'inquiry',
        entityId: e._id,
        text: `New inquiry logged: ${e.clientName}`,
        date: e.createdAt,
        priority: 'low',
      });
    }

    (e.incidents ?? []).forEach(inc => {
      if (now - new Date(inc.date).getTime() < 2 * DAY_MS) {
        items.push({
          id: `incident-${inc._id}`,
          type: 'incident',
          entityId: e._id,
          text: `Incident at ${e.clientName}: ${inc.text}`,
          date: inc.date,
          priority: 'urgent',
        });
      }
    });

    const hold = pencilHoldStatus(e, now);
    if (hold?.expiringSoon) {
      items.push({
        id: `pencil-${e._id}`,
        type: 'pencil',
        entityId: e._id,
        text: `${e.clientName}: ${hold.label.toLowerCase()}`,
        date: e.pencilExpiresAt,
        priority: 'urgent',
      });
    }
    if (e.pencilReleasedAt && now - new Date(e.pencilReleasedAt).getTime() < 3 * DAY_MS) {
      items.push({
        id: `pencil-released-${e._id}`,
        type: 'pencil',
        entityId: e._id,
        text: `Pencil hold expired — date released: ${e.clientName}`,
        date: e.pencilReleasedAt,
        priority: 'normal',
      });
    }

    if (['hot', 'warm'].includes(e.status) && e.followupsCompleted < e.followupsTotal) {
      items.push({
        id: `followup-${e._id}`,
        type: 'followup',
        entityId: e._id,
        text: `Follow-up due: ${e.clientName}`,
        date: e.lastActivityAt || e.createdAt,
        priority: e.status === 'hot' ? 'urgent' : 'normal',
      });
    }

    if (['confirmed', 'pencil'].includes(e.status) && e.eventDate) {
      const daysOut = (new Date(e.eventDate).getTime() - now) / DAY_MS;
      if (daysOut >= 0 && daysOut <= 7) {
        const roundedDays = Math.ceil(daysOut);
        items.push({
          id: `upcoming-${e._id}`,
          type: 'upcoming',
          entityId: e._id,
          text: `${e.clientName} in ${roundedDays === 0 ? 'today' : `${roundedDays}d`}`,
          date: e.eventDate,
          priority: roundedDays <= 1 ? 'urgent' : 'normal',
        });
      }
    }
  });

  calendarNotes.forEach(n => {
    const daysOut = (new Date(n.date).getTime() - now) / DAY_MS;
    if (daysOut >= -1 && daysOut <= 14) {
      const isPastDue = n.type === 'deadline' && daysOut < 0;
      items.push({
        id: `note-${n._id}`,
        type: n.type,
        entityId: n._id,
        text: isPastDue ? `Overdue: ${n.text}` : n.text,
        date: n.date,
        priority: isPastDue ? 'urgent' : n.type === 'deadline' ? 'normal' : 'low',
      });
    }
  });

  items.sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (rankDiff !== 0) return rankDiff;
    return new Date(a.date) - new Date(b.date);
  });

  return items.map(item => ({ ...item, typeLabel: TYPE_LABEL[item.type] ?? item.type }));
}
