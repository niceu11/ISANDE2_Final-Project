// A new key on purpose: the old 'soiree-theme' key always held 'light' even when nobody
// chose it, which would have kept existing browsers from following the device.
export const THEME_KEY = 'soiree-theme-preference';
export const DARK_QUERY = '(prefers-color-scheme: dark)';

// No stored value means "follow the device" — the default for every new user.
export function readStoredPreference() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === 'dark' || stored === 'light' ? stored : 'system';
  } catch {
    return 'system';
  }
}

export function storePreference(preference) {
  try {
    if (preference === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, preference);
  } catch { /* storage unavailable */ }
}

export function systemTheme() {
  return typeof window !== 'undefined' && window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
}

export function resolveTheme(preference, deviceTheme) {
  return preference === 'system' ? deviceTheme : preference;
}
