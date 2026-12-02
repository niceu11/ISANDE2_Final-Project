// @vitest-environment node
import { isPencilExpired, isTrancheOverdue, pencilExpiry, unpaidStatus } from '../src/housekeeping.js';
import { hashPassword, isHashed, verifyPassword } from '../src/passwords.js';
import { issueToken, readToken } from '../src/auth.js';

const NOW = new Date('2026-12-10T09:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (days) => new Date(NOW.getTime() + days * DAY);

describe('pencil booking expiry', () => {
  it('holds a date for exactly three days', () => {
    expect(pencilExpiry(NOW).getTime() - NOW.getTime()).toBe(3 * DAY);
  });

  it('expires only pencil bookings whose hold has passed', () => {
    expect(isPencilExpired({ status: 'pencil', pencilExpiresAt: at(-0.01) }, NOW)).toBe(true);
    expect(isPencilExpired({ status: 'pencil', pencilExpiresAt: at(1) }, NOW)).toBe(false);
    expect(isPencilExpired({ status: 'confirmed', pencilExpiresAt: at(-1) }, NOW)).toBe(false);
  });
});

describe('overdue payments', () => {
  const tranche = (overrides) => ({ amount: 50000, status: 'pending', proofUploaded: false, dueDate: at(-1), ...overrides });

  it('flags an unpaid tranche past its due date', () => {
    expect(isTrancheOverdue(tranche(), NOW)).toBe(true);
  });

  it('leaves alone tranches that are not yet due, verified, zero, or already paid in', () => {
    expect(isTrancheOverdue(tranche({ dueDate: at(1) }), NOW)).toBe(false);
    expect(isTrancheOverdue(tranche({ status: 'verified' }), NOW)).toBe(false);
    expect(isTrancheOverdue(tranche({ amount: 0 }), NOW)).toBe(false);
    expect(isTrancheOverdue(tranche({ proofUploaded: true }), NOW)).toBe(false);
  });

  it('returns a rejected payment to overdue when its due date has passed', () => {
    expect(unpaidStatus({ dueDate: at(-1) }, NOW)).toBe('overdue');
    expect(unpaidStatus({ dueDate: at(1) }, NOW)).toBe('pending');
  });
});

describe('passwords', () => {
  it('stores a salted hash and verifies against it', async () => {
    const stored = await hashPassword('password123');
    expect(isHashed(stored)).toBe(true);
    expect(stored).not.toContain('password123');
    expect(await verifyPassword('password123', stored)).toBe(true);
    expect(await verifyPassword('wrong-password', stored)).toBe(false);
    expect(await hashPassword('password123')).not.toBe(stored);
  });
});

describe('session tokens', () => {
  const user = { _id: 'u1', name: 'Christine', role: 'manager' };

  it('round-trips the user and role', () => {
    expect(readToken(issueToken(user))).toMatchObject({ id: 'u1', name: 'Christine', role: 'manager' });
  });

  it('rejects a token whose role was edited', () => {
    const [payload, signature] = issueToken({ ...user, role: 'ae' }).split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), role: 'manager' })).toString('base64url');
    expect(readToken(`${forged}.${signature}`)).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = issueToken(user, Date.now() - 13 * 60 * 60 * 1000);
    expect(readToken(token)).toBeNull();
  });
});
