import { Router } from 'express';
import Payment from '../models/Payment.js';
import Event from '../models/Event.js';
import { asyncHandler } from '../asyncHandler.js';
import { requireRole } from '../auth.js';

const VIEWERS = requireRole('ae', 'manager', 'ceo');
const MANAGER = requireRole('manager');
import { logAudit } from '../audit.js';
import { unpaidStatus, TRANCHE_LABEL } from '../housekeeping.js';

const router = Router();

router.get('/featured', VIEWERS, asyncHandler(async (req, res) => {
  const featuredEvent = await Event.findOne({ featured: true });
  const payment = featuredEvent
    ? await Payment.findOne({ eventId: featuredEvent._id })
    : await Payment.findOne().sort({ createdAt: 1 });
  if (!payment) return res.status(404).json({ error: 'No payments found' });
  res.json(payment);
}));

router.get('/', VIEWERS, asyncHandler(async (req, res) => {
  const payments = await Payment.find().sort({ eventDate: 1 });
  res.json(payments);
}));

router.get('/event/:eventId', VIEWERS, asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ eventId: req.params.eventId });
  if (!payment) return res.status(404).json({ error: 'Payment not found for this event' });
  res.json(payment);
}));

router.patch('/event/:eventId/upload-proof', requireRole('ae', 'manager'), asyncHandler(async (req, res) => {
  const { field, fileName, author = '', authorRole = '' } = req.body; // 'downpayment' | 'balance'
  if (!['downpayment', 'balance'].includes(field)) {
    return res.status(400).json({ error: 'field must be "downpayment" or "balance"' });
  }
  const payment = await Payment.findOne({ eventId: req.params.eventId });
  if (!payment) return res.status(404).json({ error: 'Payment not found for this event' });

  payment[field].proofUploaded = true;
  payment[field].proofFileName = fileName || 'proof-of-payment';
  payment[field].proofUploadedAt = new Date();
  payment[field].rejectionNote = '';
  payment[field].rejectedAt = undefined;
  payment[field].rejectedBy = '';
  if (payment[field].status !== 'verified') payment[field].status = 'pending';

  payment.history.push({
    label: `${field === 'downpayment' ? 'Downpayment' : 'Balance'} proof submitted — awaiting verification`,
    date: new Date(),
    amount: payment[field].amount,
    status: 'pending',
  });
  await payment.save();

  await logAudit({
    action: 'payment.proof_uploaded',
    entityType: 'payment',
    entityId: payment._id,
    entityLabel: payment.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Uploaded proof of payment for ${field} (${payment[field].proofFileName})`,
  });
  res.json(payment);
}));

router.patch('/event/:eventId/verify', MANAGER, asyncHandler(async (req, res) => {
  const { field, author = '', authorRole = '' } = req.body; // 'downpayment' | 'balance'
  if (!['downpayment', 'balance'].includes(field)) {
    return res.status(400).json({ error: 'field must be "downpayment" or "balance"' });
  }
  const payment = await Payment.findOne({ eventId: req.params.eventId });
  if (!payment) return res.status(404).json({ error: 'Payment not found for this event' });

  payment[field].status = 'verified';
  payment.history.push({
    label: `${field === 'downpayment' ? 'Downpayment' : 'Balance'} verified`,
    date: new Date(),
    amount: payment[field].amount,
    status: 'verified',
  });
  await payment.save();

  await logAudit({
    action: 'payment.verified',
    entityType: 'payment',
    entityId: payment._id,
    entityLabel: payment.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Verified ${field} of ${payment[field].amount.toLocaleString('en-PH')} for ${payment.clientName}`,
  });
  res.json(payment);
}));

router.patch('/event/:eventId/reject', MANAGER, asyncHandler(async (req, res) => {
  const { field, note = '', author = '', authorRole = '' } = req.body;
  if (!['downpayment', 'balance'].includes(field)) {
    return res.status(400).json({ error: 'field must be "downpayment" or "balance"' });
  }
  const reason = String(note).trim();
  if (!reason) {
    return res.status(400).json({ error: 'A note explaining the problem is required when rejecting a payment' });
  }
  const payment = await Payment.findOne({ eventId: req.params.eventId });
  if (!payment) return res.status(404).json({ error: 'Payment not found for this event' });

  const tranche = payment[field];
  if (tranche.status === 'verified') {
    return res.status(400).json({ error: 'This payment is already verified and can no longer be rejected' });
  }
  if (!tranche.proofUploaded) {
    return res.status(400).json({ error: 'There is no submitted proof of payment to reject' });
  }

  const rejectedFile = tranche.proofFileName;
  tranche.proofUploaded = false;
  tranche.proofFileName = '';
  tranche.proofUploadedAt = undefined;
  tranche.rejectionNote = reason;
  tranche.rejectedAt = new Date();
  tranche.rejectedBy = author;
  // Back to unpaid: overdue straight away if the due date has already passed.
  tranche.status = unpaidStatus(tranche);
  payment.history.push({
    label: `${TRANCHE_LABEL[field]} proof rejected — returned to the account executive`,
    date: new Date(),
    amount: tranche.amount,
    status: 'rejected',
    note: reason,
  });
  await payment.save();

  await logAudit({
    action: 'payment.rejected',
    entityType: 'payment',
    entityId: payment._id,
    entityLabel: payment.clientName,
    actorName: author,
    actorRole: authorRole,
    detail: `Rejected ${field} proof${rejectedFile ? ` (${rejectedFile})` : ''}: ${reason}`,
  });
  res.json(payment);
}));

export default router;
