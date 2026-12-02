import { Router } from 'express';
import Event from '../models/Event.js';
import Payment from '../models/Payment.js';
import { asyncHandler } from '../asyncHandler.js';
import { requireRole } from '../auth.js';

const EDITORS = requireRole('ae', 'manager');
const ON_SITE = requireRole('staff', 'ae', 'manager');
import { logAudit } from '../audit.js';
import { PENCIL_HOLD_DAYS, addDays, pencilExpiry } from '../housekeeping.js';

const router = Router();

router.get('/featured', asyncHandler(async (req, res) => {
  const event = await Event.findOne({ featured: true }) ?? await Event.findOne().sort({ createdAt: 1 });
  if (!event) return res.status(404).json({ error: 'No events found' });
  res.json(event);
}));

router.get('/', asyncHandler(async (req, res) => {
  const events = await Event.find().sort({ eventDate: 1 });
  res.json(events);
}));

router.get('/availability', asyncHandler(async (req, res) => {
  const { date, excludeId } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required (YYYY-MM-DD)' });
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(dayStart.getTime())) return res.status(400).json({ error: 'Invalid date' });
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const query = {
    eventDate: { $gte: dayStart, $lt: dayEnd },
    status: { $in: ['confirmed', 'pencil'] },
  };
  if (excludeId) query._id = { $ne: excludeId };
  const conflicts = await Event.find(query).select('clientName venue status eventDate');
  res.json({ available: conflicts.length === 0, conflicts });
}));

const STATUS_VALUES = ['hot', 'warm', 'cold', 'pencil', 'confirmed'];
const CONTRACT_VALUES = ['signed', 'pending'];

router.post('/import', EDITORS, asyncHandler(async (req, res) => {
  const { rows } = req.body;
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ error: 'rows array is required' });
  }

  const docs = rows
    .filter(r => r.clientName && String(r.clientName).trim())
    .map(r => {
      const parsedDate = r.eventDate ? new Date(r.eventDate) : null;
      return {
        clientName: String(r.clientName).trim(),
        contact: r.contact ? String(r.contact).trim() : '',
        email: r.email ? String(r.email).trim() : '',
        eventDate: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : undefined,
        eventType: r.eventType ? String(r.eventType).trim() : '',
        venue: r.venue ? String(r.venue).trim() : '',
        guestCount: Number(r.guestCount) || 0,
        status: STATUS_VALUES.includes(r.status) ? r.status : 'warm',
        contractStatus: CONTRACT_VALUES.includes(r.contractStatus) ? r.contractStatus : 'pending',
        ...(r.status === 'pencil' ? { pencilSetAt: new Date(), pencilExpiresAt: pencilExpiry() } : {}),
        lastActivityAt: new Date(),
        notes: [{ date: new Date(), author: 'Import', text: 'Imported from spreadsheet.' }],
      };
    });

  if (docs.length === 0) {
    return res.status(400).json({ error: 'No valid rows to import — Client Name is required in every row' });
  }

  const inserted = await Event.insertMany(docs);
  res.status(201).json({ imported: inserted.length, skipped: rows.length - docs.length });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  res.json(event);
}));

router.patch('/:id/quick-note', EDITORS, asyncHandler(async (req, res) => {
  const { quickNote } = req.body;
  const event = await Event.findByIdAndUpdate(req.params.id, { quickNote }, { new: true });
  if (!event) return res.status(404).json({ error: 'Event not found' });
  res.json(event);
}));

router.patch('/:id/status', EDITORS, asyncHandler(async (req, res) => {
  const { status, author = '', authorRole = '' } = req.body;
  if (!STATUS_VALUES.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${STATUS_VALUES.join(', ')}` });
  }
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  if (event.status === 'confirmed' && status !== 'confirmed') {
    return res.status(400).json({ error: 'This booking is confirmed — status can no longer be changed' });
  }

  if (status === 'confirmed' && !event.eventDate) {
    return res.status(400).json({ error: 'Set an event date before confirming this booking' });
  }

  if (status === 'pencil' && !event.eventDate) {
    return res.status(400).json({ error: 'Set an event date before pencil-booking it' });
  }

  const previousStatus = event.status;
  event.status = status;
  event.lastActivityAt = new Date();
  if (status === 'pencil' && previousStatus !== 'pencil') {
    event.pencilSetAt = new Date();
    event.pencilExpiresAt = pencilExpiry(event.pencilSetAt);
    event.pencilExtensions = 0;
    event.pencilReleasedAt = undefined;
  } else if (status !== 'pencil') {
    event.pencilSetAt = undefined;
    event.pencilExpiresAt = undefined;
  }
  await event.save();

  if (previousStatus !== status) {
    await logAudit({
      action: 'event.status_changed',
      entityType: 'event',
      entityId: event._id,
      entityLabel: event.clientName,
      actorName: author,
      actorRole: authorRole,
      detail: `Changed status from ${previousStatus} to ${status}`,
    });
  }
  res.json(event);
}));

router.patch('/:id/pencil/extend', EDITORS, asyncHandler(async (req, res) => {
  const { days = PENCIL_HOLD_DAYS, reason = '', author = '', authorRole = '' } = req.body;
  const extraDays = Number(days);
  if (!Number.isInteger(extraDays) || extraDays < 1 || extraDays > 14) {
    return res.status(400).json({ error: 'days must be a whole number from 1 to 14' });
  }
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.status !== 'pencil') {
    return res.status(400).json({ error: 'Only a pencil booking can have its hold extended' });
  }

  // Extending adds days to whatever is left of the hold, never to a time already past.
  const base = event.pencilExpiresAt && event.pencilExpiresAt > new Date() ? event.pencilExpiresAt : new Date();
  event.pencilExpiresAt = addDays(base, extraDays);
  event.pencilExtensions = (event.pencilExtensions ?? 0) + 1;
  event.lastActivityAt = new Date();
  event.notes.unshift({
    date: new Date(),
    author: author || authorRole || 'System',
    text: `Pencil hold extended by ${extraDays} day${extraDays === 1 ? '' : 's'}, now until ${event.pencilExpiresAt.toDateString()}.${reason ? ` Reason: ${reason}` : ''}`,
  });
  await event.save();

  await logAudit({
    action: 'event.pencil_extended',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Extended pencil hold by ${extraDays} day${extraDays === 1 ? '' : 's'} to ${event.pencilExpiresAt.toDateString()}${reason ? ` (${reason})` : ''}`,
  });
  res.json(event);
}));

router.patch('/:id/date', EDITORS, asyncHandler(async (req, res) => {
  const { eventDate, author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  if (event.status === 'confirmed') {
    return res.status(400).json({ error: 'This event is confirmed — the date is locked and can no longer be edited' });
  }

  const parsed = eventDate ? new Date(eventDate) : undefined;
  if (eventDate && Number.isNaN(parsed?.getTime())) {
    return res.status(400).json({ error: 'Invalid date' });
  }
  event.eventDate = parsed;
  event.lastActivityAt = new Date();
  await event.save();

  await logAudit({
    action: 'event.date_set',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Set event date to ${parsed ? parsed.toDateString() : '(cleared)'}`,
  });
  res.json(event);
}));

router.patch('/:id/package-sent', EDITORS, asyncHandler(async (req, res) => {
  const { packageSent, author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  event.packageSent = Boolean(packageSent);
  await event.save();

  await logAudit({
    action: 'event.package_sent',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: event.packageSent ? 'Marked package as sent to client' : 'Unmarked package-sent status',
  });
  res.json(event);
}));

const FOLLOWUP_LABEL = { sms: 'SMS', call: 'phone call', email: 'email' };

router.patch('/:id/follow-up', EDITORS, asyncHandler(async (req, res) => {
  const { method = 'sms', author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const label = FOLLOWUP_LABEL[method] ?? method;
  event.notes.unshift({
    date: new Date(),
    author: author || authorRole || 'System',
    text: `Follow-up sent via ${label}.`,
  });
  event.followupsCompleted = Math.min(event.followupsCompleted + 1, event.followupsTotal);
  event.lastActivityAt = new Date();
  await event.save();

  await logAudit({
    action: 'followup.sent',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Sent follow-up via ${label}`,
  });
  res.json(event);
}));

router.post('/:id/suppliers', EDITORS, asyncHandler(async (req, res) => {
  const { role, company, contact, author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  event.suppliers.push({ role, company, contact, status: 'pending' });
  await event.save();

  await logAudit({
    action: 'supplier.added',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Added supplier ${company} (${role})`,
  });
  res.status(201).json(event);
}));

router.patch('/:id/suppliers/:supplierId', EDITORS, asyncHandler(async (req, res) => {
  const { status, contact, company, author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const supplier = event.suppliers.id(req.params.supplierId);
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
  const previousStatus = supplier.status;
  if (status) supplier.status = status;
  if (contact) supplier.contact = contact;
  if (company) supplier.company = company;
  await event.save();

  if (status && status !== previousStatus) {
    await logAudit({
      action: 'supplier.status_changed',
      entityType: 'event',
      entityId: event._id,
      entityLabel: event.clientName,
      actorName: author,
      actorRole: authorRole,
      detail: `${supplier.company} (${supplier.role}) status changed from ${previousStatus} to ${status}`,
    });
  }
  res.json(event);
}));

router.patch('/:id/suppliers/:supplierId/check-in', ON_SITE, asyncHandler(async (req, res) => {
  const { checkedIn = true, author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const supplier = event.suppliers.id(req.params.supplierId);
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' });

  if (checkedIn) {
    supplier.checkedInAt = new Date();
    supplier.checkedInBy = author;
  } else {
    supplier.checkedInAt = undefined;
    supplier.checkedInBy = '';
  }
  await event.save();

  await logAudit({
    action: checkedIn ? 'supplier.checked_in' : 'supplier.check_in_undone',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: checkedIn
      ? `${supplier.company} (${supplier.role}) checked in at the venue`
      : `Undid check-in for ${supplier.company} (${supplier.role})`,
  });
  res.json(event);
}));

function addOnBlockedReason(event, payment) {
  if (event.eventDate && new Date(event.eventDate) < new Date(new Date().toDateString())) {
    return 'This event has already taken place — add-ons can only change before the event';
  }
  if (payment?.balance?.status === 'verified') {
    return "This client's balance is already verified as paid, so it can't change. Ask the Events Manager how to bill the add-on";
  }
  return null;
}

// Moves the contract total and the balance due by the same amount, so add-ons show up
// in what the client still owes (and in the Payment Tracker's history).
function applyAddOnToPayment(payment, amount, label) {
  payment.totalAmount += amount;
  payment.balance.amount = Math.max(0, (payment.balance.amount ?? 0) + amount);
  payment.history.push({
    label,
    date: new Date(),
    amount: Math.abs(amount),
    status: payment.balance.status === 'overdue' ? 'overdue' : 'pending',
  });
}

router.post('/:id/add-ons', EDITORS, asyncHandler(async (req, res) => {
  const { name, amount, author = '', authorRole = '' } = req.body;
  const label = String(name ?? '').trim();
  const price = Number(amount);
  if (!label) return res.status(400).json({ error: 'Name the add-on (e.g. "Extra hour", "Photo booth")' });
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Amount must be zero or more' });

  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const payment = await Payment.findOne({ eventId: event._id });
  const blocked = addOnBlockedReason(event, payment);
  if (blocked) return res.status(400).json({ error: blocked });

  event.addOns.push({ name: label, amount: price, addedAt: new Date(), addedBy: author });
  event.lastActivityAt = new Date();
  await event.save();
  if (payment && price > 0) {
    applyAddOnToPayment(payment, price, `Add-on: ${label} — added to balance`);
    await payment.save();
  }

  await logAudit({
    action: 'event.addon_added',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Added add-on "${label}" (${price.toLocaleString('en-PH')})${payment ? ' — balance due increased' : ''}`,
  });
  res.status(201).json(event);
}));

router.delete('/:id/add-ons/:addOnId', EDITORS, asyncHandler(async (req, res) => {
  const { author = '', authorRole = '' } = req.body ?? {};
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const addOn = event.addOns.id(req.params.addOnId);
  if (!addOn) return res.status(404).json({ error: 'Add-on not found' });
  const payment = await Payment.findOne({ eventId: event._id });
  const blocked = addOnBlockedReason(event, payment);
  if (blocked) return res.status(400).json({ error: blocked });

  event.addOns.pull(addOn._id);
  event.lastActivityAt = new Date();
  await event.save();
  if (payment && addOn.amount > 0) {
    applyAddOnToPayment(payment, -addOn.amount, `Add-on removed: ${addOn.name} — deducted from balance`);
    await payment.save();
  }

  await logAudit({
    action: 'event.addon_removed',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Removed add-on "${addOn.name}" (${addOn.amount.toLocaleString('en-PH')})`,
  });
  res.json(event);
}));

router.post('/:id/incidents', ON_SITE, asyncHandler(async (req, res) => {
  const { text, author = '', authorRole = '' } = req.body;
  const description = String(text ?? '').trim();
  if (!description) return res.status(400).json({ error: 'Describe what happened before saving the incident' });
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  event.incidents.unshift({ date: new Date(), text: description, reportedBy: author, reportedByRole: authorRole });
  await event.save();

  await logAudit({
    action: 'event.incident_logged',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Incident logged: ${description}`,
  });
  res.status(201).json(event);
}));

router.post('/:id/suppliers/:supplierId/alternates', EDITORS, asyncHandler(async (req, res) => {
  const { name, contact } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const supplier = event.suppliers.id(req.params.supplierId);
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
  supplier.alternates.push({ name, contact });
  await event.save();
  res.status(201).json(event);
}));

router.post('/:id/suppliers/:supplierId/alternates/:altId/promote', EDITORS, asyncHandler(async (req, res) => {
  const { author = '', authorRole = '' } = req.body;
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const supplier = event.suppliers.id(req.params.supplierId);
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
  const alt = supplier.alternates.id(req.params.altId);
  if (!alt) return res.status(404).json({ error: 'Alternate not found' });

  const previousPrimary = { name: supplier.company, contact: supplier.contact };
  supplier.company = alt.name;
  supplier.contact = alt.contact;
  supplier.status = 'pending';
  supplier.alternates.pull(alt._id);
  supplier.alternates.push(previousPrimary);
  await event.save();

  await logAudit({
    action: 'supplier.alternate_promoted',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Promoted alternate ${alt.name} to replace ${previousPrimary.name} for ${supplier.role}`,
  });
  res.json(event);
}));

router.post('/', EDITORS, asyncHandler(async (req, res) => {
  const { clientName, contact, eventDate, eventType, venue, ceremony, notes, author = '', authorRole = '' } = req.body;
  const event = await Event.create({
    clientName,
    contact,
    eventDate: eventDate || undefined,
    eventType: ceremony ? `${eventType} (${ceremony})` : eventType,
    venue,
    status: 'warm',
    contractStatus: 'pending',
    lastActivityAt: new Date(),
    notes: notes ? [{ date: new Date(), author: 'You', text: 'Initial inquiry logged.' }] : [],
  });

  await logAudit({
    action: 'event.created',
    entityType: 'event',
    entityId: event._id,
    entityLabel: event.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Logged new inquiry${eventDate ? ` for ${new Date(eventDate).toDateString()}` : ''}`,
  });
  res.status(201).json(event);
}));

export default router;
