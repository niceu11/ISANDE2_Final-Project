import { createHmac, timingSafeEqual } from 'node:crypto';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // one working day
const DEV_SECRET = 'soiree-hub-dev-secret-change-me';

let warned = false;
function secret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (!warned && process.env.NODE_ENV !== 'test') {
    console.warn('AUTH_SECRET is not set — using the development secret. Set AUTH_SECRET in server/.env before going live.');
    warned = true;
  }
  return DEV_SECRET;
}

function sign(payload) {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

// A small signed token (payload.signature), so the API can trust who is calling and
// with which role without a session store. Built on Node's crypto; no extra package.
export function issueToken(user, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    id: String(user._id),
    name: user.name,
    role: user.role,
    exp: now + TOKEN_TTL_MS,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readToken(token, now = Date.now()) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature ?? '');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > now ? data : null;
  } catch {
    return null;
  }
}

const PUBLIC_PATHS = ['/health', '/auth/login'];

export function requireAuth(req, res, next) {
  if (req.method === 'OPTIONS' || PUBLIC_PATHS.includes(req.path)) return next();
  const header = req.get('authorization') ?? '';
  const user = readToken(header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!user) return res.status(401).json({ error: 'Your session has expired — please sign in again' });
  req.user = user;
  // The audit trail records who did what from the verified login, never from what the
  // browser claims, so an entry can't be written under someone else's name.
  if (req.body && typeof req.body === 'object') {
    req.body.author = user.name;
    req.body.authorRole = user.role;
  }
  next();
}

const ROLE_LABEL = { ae: 'Account Executives', manager: 'the Events Manager', ceo: 'the CEO', staff: 'On-site Staff' };

export function requireRole(...roles) {
  return (req, res, next) => {
    if (req.user && roles.includes(req.user.role)) return next();
    const who = roles.map(r => ROLE_LABEL[r] ?? r).join(' or ');
    res.status(403).json({ error: `Only ${who} can do this` });
  };
}
