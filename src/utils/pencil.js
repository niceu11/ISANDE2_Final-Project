const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Mirrors PENCIL_HOLD_DAYS on the server (server/src/housekeeping.js).
export const PENCIL_HOLD_DAYS = 3;

// How much of a pencil booking's hold is left, for display. Returns null when the
// event isn't an active pencil hold.
export function pencilHoldStatus(event, now = Date.now()) {
  if (event?.status !== 'pencil' || !event.pencilExpiresAt) return null;
  const msLeft = new Date(event.pencilExpiresAt).getTime() - now;
  if (msLeft <= 0) return { msLeft, expired: true, expiringSoon: true, label: 'Hold expired — releasing date' };
  const expiringSoon = msLeft <= DAY_MS;
  let label;
  if (msLeft < HOUR_MS) label = 'Hold expires in under an hour';
  else if (msLeft < DAY_MS) {
    const hours = Math.floor(msLeft / HOUR_MS);
    label = `Hold expires in ${hours} hour${hours === 1 ? '' : 's'}`;
  } else {
    const days = Math.floor(msLeft / DAY_MS);
    label = `Hold expires in ${days} day${days === 1 ? '' : 's'}`;
  }
  return { msLeft, expired: false, expiringSoon, label };
}
