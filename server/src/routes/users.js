import { Router } from 'express';
import User from '../models/User.js';
import { asyncHandler } from '../asyncHandler.js';
import { logAudit } from '../audit.js';
import { hashPassword, MIN_PASSWORD_LENGTH } from '../passwords.js';
import { requireRole } from '../auth.js';

const router = Router();

// Managing accounts is the Events Manager's job (4.3).
router.use(requireRole('manager'));

const ROLES = ['ae', 'manager', 'ceo', 'staff'];
const ROLE_TITLE = { ae: 'Account Executive', manager: 'Events Manager', ceo: 'CEO', staff: 'On-site Staff' };

function publicUser(user) {
  return { _id: user._id, name: user.name, email: user.email, role: user.role, title: user.title };
}

function validatePassword(password) {
  if (String(password ?? '').length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return null;
}

async function isLastManager(user) {
  return user.role === 'manager' && await User.countDocuments({ role: 'manager' }) <= 1;
}

router.get('/', asyncHandler(async (req, res) => {
  const users = await User.find().sort({ role: 1, name: 1 });
  res.json(users.map(publicUser));
}));

router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, role, title, author = '', authorRole = '' } = req.body;
  if (!String(name ?? '').trim() || !String(email ?? '').trim()) {
    return res.status(400).json({ error: 'Name and email are required' });
  }
  if (!ROLES.includes(role)) return res.status(400).json({ error: `role must be one of: ${ROLES.join(', ')}` });
  const passwordError = validatePassword(password);
  if (passwordError) return res.status(400).json({ error: passwordError });

  const normalizedEmail = String(email).trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) {
    return res.status(409).json({ error: 'An account with that email already exists' });
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: await hashPassword(password),
    role,
    title: String(title ?? '').trim() || ROLE_TITLE[role],
  });

  await logAudit({
    action: 'user.created',
    entityType: 'user',
    entityId: user._id,
    entityLabel: user.name,
    actorName: author,
    actorRole: authorRole,
    detail: `Added ${user.name} (${user.email}) as ${ROLE_TITLE[role]}`,
  });
  res.status(201).json(publicUser(user));
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const { name, title, role, password, author = '', authorRole = '' } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const changes = [];
  if (name !== undefined && String(name).trim() && name !== user.name) {
    user.name = String(name).trim();
    changes.push('name');
  }
  if (title !== undefined && title !== user.title) {
    user.title = String(title).trim();
    changes.push('title');
  }
  if (role !== undefined && role !== user.role) {
    if (!ROLES.includes(role)) return res.status(400).json({ error: `role must be one of: ${ROLES.join(', ')}` });
    if (await isLastManager(user)) {
      return res.status(400).json({ error: 'There must always be at least one Events Manager account' });
    }
    user.role = role;
    changes.push(`role to ${ROLE_TITLE[role]}`);
  }
  if (password !== undefined && password !== '') {
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ error: passwordError });
    user.password = await hashPassword(password);
    changes.push('password reset');
  }
  if (changes.length === 0) return res.json(publicUser(user));
  await user.save();

  await logAudit({
    action: 'user.updated',
    entityType: 'user',
    entityId: user._id,
    entityLabel: user.name,
    actorName: author,
    actorRole: authorRole,
    detail: `Updated ${user.name}: ${changes.join(', ')}`,
  });
  res.json(publicUser(user));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const { author = '', authorRole = '' } = req.body ?? {};
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (req.user && String(req.user.id) === String(user._id)) {
    return res.status(400).json({ error: "You can't remove your own account" });
  }
  if (await isLastManager(user)) {
    return res.status(400).json({ error: 'There must always be at least one Events Manager account' });
  }
  await User.findByIdAndDelete(user._id);

  await logAudit({
    action: 'user.removed',
    entityType: 'user',
    entityId: user._id,
    entityLabel: user.name,
    actorName: author,
    actorRole: authorRole,
    detail: `Removed access for ${user.name} (${user.email})`,
  });
  res.json({ ok: true });
}));

export default router;
