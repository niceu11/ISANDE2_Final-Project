import { useEffect, useState } from 'react';
import { ThemeContext } from '../hooks/themeContext';
import { DARK_QUERY, readStoredPreference, resolveTheme, storePreference, systemTheme } from '../utils/theme';

// 'system' follows the device's light/dark setting; 'light' and 'dark' are explicit overrides.
export default function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(readStoredPreference);
  const [deviceTheme, setDeviceTheme] = useState(systemTheme);
  const theme = resolveTheme(preference, deviceTheme);

  useEffect(() => {
    const mql = window.matchMedia?.(DARK_QUERY);
    if (!mql) return undefined;
    const onChange = (e) => setDeviceTheme(e.matches ? 'dark' : 'light');
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => { storePreference(preference); }, [preference]);

  const setTheme = (next) => setPreference(['light', 'dark', 'system'].includes(next) ? next : 'system');

  return (
    <ThemeContext.Provider value={{ theme, preference, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
