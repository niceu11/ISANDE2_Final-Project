import { Router } from 'express';
import Setting from '../models/Setting.js';
import { asyncHandler } from '../asyncHandler.js';
import { logAudit } from '../audit.js';
import { requireRole } from '../auth.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  res.json(await Setting.getGlobal());
}));

router.put('/', requireRole('manager'), asyncHandler(async (req, res) => {
  const { paymentReminderDays, author = '', authorRole = '' } = req.body;
  const days = Number(paymentReminderDays);
  if (!Number.isInteger(days) || days < 1 || days > 60) {
    return res.status(400).json({ error: 'Reminder days must be a whole number from 1 to 60' });
  }
  const settings = await Setting.getGlobal();
  const previous = settings.paymentReminderDays;
  settings.paymentReminderDays = days;
  await settings.save();

  if (previous !== days) {
    await logAudit({
      action: 'settings.updated',
      entityType: 'settings',
      entityId: settings._id,
      entityLabel: 'Payment reminders',
      actorName: author,
      actorRole: authorRole,
      detail: `Payment reminders now start ${days} day${days === 1 ? '' : 's'} before a due date (was ${previous})`,
    });
  }
  res.json(settings);
}));

export default router;
