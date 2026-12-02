import Event from './models/Event.js';
import Payment from './models/Payment.js';
import { logAudit } from './audit.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// A pencil booking is a three-day tentative hold (Section 3.2). The AE may extend
// it at their discretion when no competing inquiry has come in for the same date.
export const PENCIL_HOLD_DAYS = 3;

export const TRANCHES = ['downpayment', 'balance'];
export const TRANCHE_LABEL = { downpayment: 'Downpayment', balance: 'Balance' };

export function addDays(date, days) {
  return new Date(new Date(date).getTime() + days * DAY_MS);
}

export function pencilExpiry(from = new Date()) {
  return addDays(from, PENCIL_HOLD_DAYS);
}

export function isPencilExpired(event, now = new Date()) {
  return event.status === 'pencil'
    && Boolean(event.pencilExpiresAt)
    && new Date(event.pencilExpiresAt) <= now;
}

// A tranche becomes overdue once its due date has passed without the client paying.
// If the AE has already uploaded proof, the client has paid and it is only waiting on
// Christine's check, so it stays "pending" rather than being flagged against the client.
export function isTrancheOverdue(tranche, now = new Date()) {
  return Boolean(tranche)
    && tranche.status === 'pending'
    && !tranche.proofUploaded
    && (tranche.amount ?? 0) > 0
    && Boolean(tranche.dueDate)
    && new Date(tranche.dueDate) < now;
}

// Status a tranche should fall back to when it is not verified (e.g. after a rejection).
export function unpaidStatus(tranche, now = new Date()) {
  return tranche?.dueDate && new Date(tranche.dueDate) < now ? 'overdue' : 'pending';
}

async function backfillPencilHolds() {
  // Pencil bookings created before expiry tracking existed get a hold that starts
  // from their last activity, so they follow the same three-day rule.
  const legacy = await Event.find({ status: 'pencil', pencilExpiresAt: { $exists: false } });
  for (const event of legacy) {
    const start = event.pencilSetAt ?? event.lastActivityAt ?? event.updatedAt ?? new Date();
    event.pencilSetAt = start;
    event.pencilExpiresAt = pencilExpiry(start);
    await event.save();
  }
}

export async function releaseExpiredPencilBookings(now = new Date()) {
  await backfillPencilHolds();
  const expired = await Event.find({ status: 'pencil', pencilExpiresAt: { $lte: now } });
  for (const event of expired) {
    const heldUntil = event.pencilExpiresAt;
    event.status = 'warm';
    event.pencilReleasedAt = now;
    event.pencilSetAt = undefined;
    event.pencilExpiresAt = undefined;
    event.notes.unshift({
      date: now,
      author: 'System',
      text: `Pencil booking expired on ${heldUntil.toDateString()} without confirmation. The date was released and the lead moved back to Warm.`,
    });
    await event.save();
    await logAudit({
      action: 'event.pencil_expired',
      entityType: 'event',
      entityId: event._id,
      entityLabel: event.clientName,
      actorName: 'System',
      actorRole: 'system',
      detail: `Pencil hold expired on ${heldUntil.toDateString()} — date released, status changed from pencil to warm`,
    });
  }
  return expired.length;
}

export async function markOverduePayments(now = new Date()) {
  const candidates = await Payment.find({
    $or: TRANCHES.map(f => ({ [`${f}.status`]: 'pending', [`${f}.dueDate`]: { $lt: now } })),
  });
  let marked = 0;
  for (const payment of candidates) {
    const newlyOverdue = TRANCHES.filter(f => isTrancheOverdue(payment[f], now));
    if (newlyOverdue.length === 0) continue;
    for (const field of newlyOverdue) {
      payment[field].status = 'overdue';
      payment.history.push({
        label: `${TRANCHE_LABEL[field]} overdue — due ${payment[field].dueDate.toDateString()}`,
        date: now,
        amount: payment[field].amount,
        status: 'overdue',
      });
      marked += 1;
    }
    await payment.save();
    for (const field of newlyOverdue) {
      await logAudit({
        action: 'payment.overdue',
        entityType: 'payment',
        entityId: payment._id,
        entityLabel: payment.clientName,
        actorName: 'System',
        actorRole: 'system',
        detail: `${TRANCHE_LABEL[field]} of ${payment[field].amount.toLocaleString('en-PH')} passed its due date (${payment[field].dueDate.toDateString()}) unpaid`,
      });
    }
  }
  return marked;
}

let running = null;

// Runs both time-based rules. Concurrent callers share one run so two requests
// arriving together never release the same booking twice.
export function runHousekeeping(now = new Date()) {
  if (!running) {
    running = Promise.all([releaseExpiredPencilBookings(now), markOverduePayments(now)])
      .then(([pencilsReleased, paymentsMarkedOverdue]) => ({ pencilsReleased, paymentsMarkedOverdue }))
      .finally(() => { running = null; });
  }
  return running;
}

export function housekeepingMiddleware(req, res, next) {
  runHousekeeping().then(() => next(), next);
}
