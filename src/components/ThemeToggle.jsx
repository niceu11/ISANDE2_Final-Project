import { useTheme } from '../hooks/useTheme';
import './ThemeToggle.css';

export default function ThemeToggle({ className = '' }) {
  const { theme, setTheme } = useTheme();

  return (
    <div className={`theme-toggle ${className}`} role="group" aria-label="Appearance">
      <button
        type="button"
        className={`theme-toggle-btn ${theme === 'light' ? 'theme-toggle-btn-active' : ''}`}
        onClick={() => setTheme('light')}
        aria-pressed={theme === 'light'}
        title="Light mode"
      >
        ☀ Light
      </button>
      <button
        type="button"
        className={`theme-toggle-btn ${theme === 'dark' ? 'theme-toggle-btn-active' : ''}`}
        onClick={() => setTheme('dark')}
        aria-pressed={theme === 'dark'}
        title="Dark mode"
      >
        🌙 Dark
      </button>
    </div>
  );
}
