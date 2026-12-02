import { Router } from 'express';
import User from '../models/User.js';
import { asyncHandler } from '../asyncHandler.js';
import { hashPassword, isHashed, verifyPassword } from '../passwords.js';
import { issueToken } from '../auth.js';

const router = Router();

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email ?? '').trim().toLowerCase() });
  if (!user || !(await verifyPassword(password ?? '', user.password))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (!isHashed(user.password)) {
    user.password = await hashPassword(password);
    await user.save();
  }
  res.json({ name: user.name, email: user.email, role: user.role, title: user.title, token: issueToken(user) });
}));

export default router;
