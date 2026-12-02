import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const PREFIX = 'scrypt$';

export const MIN_PASSWORD_LENGTH = 8;

export function isHashed(stored) {
  return typeof stored === 'string' && stored.startsWith(PREFIX);
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scryptAsync(String(password), salt, KEY_LENGTH);
  return `${PREFIX}${salt}$${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (!stored) return false;
  if (!isHashed(stored)) {
    // Accounts created before hashing was added; login upgrades them (routes/auth.js).
    return String(password) === stored;
  }
  const [, salt, keyHex] = stored.split('$');
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scryptAsync(String(password), salt, expected.length);
  return timingSafeEqual(actual, expected);
}
