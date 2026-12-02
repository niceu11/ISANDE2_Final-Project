import { pencilHoldStatus } from './pencil';
import { resolveTheme, readStoredPreference, storePreference, THEME_KEY } from './theme';
import { sortSuppliersForEventDay } from './suppliers';

const NOW = new Date('2026-12-10T09:00:00Z').getTime();
const HOUR = 60 * 60 * 1000;

describe('pencilHoldStatus', () => {
  const pencil = (hoursLeft) => ({ status: 'pencil', pencilExpiresAt: new Date(NOW + hoursLeft * HOUR).toISOString() });

  it('ignores anything that is not an active pencil booking', () => {
    expect(pencilHoldStatus({ status: 'confirmed' }, NOW)).toBeNull();
    expect(pencilHoldStatus({ status: 'pencil' }, NOW)).toBeNull();
  });

  it('counts whole days while more than a day is left', () => {
    expect(pencilHoldStatus(pencil(60), NOW)).toMatchObject({ label: 'Hold expires in 2 days', expiringSoon: false });
  });

  it('switches to hours and flags the last day', () => {
    expect(pencilHoldStatus(pencil(5), NOW)).toMatchObject({ label: 'Hold expires in 5 hours', expiringSoon: true });
  });

  it('reports an expired hold', () => {
    expect(pencilHoldStatus(pencil(-1), NOW)).toMatchObject({ expired: true });
  });
});

describe('theme preference', () => {
  afterEach(() => localStorage.clear());

  it('follows the device unless the user picked light or dark', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('light', 'dark')).toBe('light');
  });

  it('defaults to following the device', () => {
    expect(readStoredPreference()).toBe('system');
  });

  it('remembers an explicit choice and forgets it when set back to system', () => {
    storePreference('dark');
    expect(readStoredPreference()).toBe('dark');
    storePreference('system');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(readStoredPreference()).toBe('system');
  });
});

describe('sortSuppliersForEventDay', () => {
  it('puts unresponsive suppliers first and arrived suppliers last', () => {
    const sorted = sortSuppliersForEventDay([
      { company: 'Arrived', status: 'confirmed', checkedInAt: '2026-12-10T08:00:00Z' },
      { company: 'Confirmed', status: 'confirmed' },
      { company: 'Silent', status: 'no-response' },
      { company: 'Pending', status: 'pending' },
    ]);
    expect(sorted.map(s => s.company)).toEqual(['Silent', 'Pending', 'Confirmed', 'Arrived']);
  });
});
