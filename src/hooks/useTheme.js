import { useContext } from 'react';
import { ThemeContext } from './themeContext';

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be called inside a ThemeProvider');
  return ctx;
}
