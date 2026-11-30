import { useCallback, useRef, useState } from 'react';
import { ToastContext } from '../hooks/toastContext';
import './Toast.css';

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts(list => list.filter(t => t.id !== id));
  }, []);

  const showToast = useCallback((message, tone = 'success') => {
    const id = ++nextId.current;
    setToasts(list => [...list, { id, message, tone }]);
    setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map(t => (
          <button
            key={t.id}
            type="button"
            className={`toast toast-${t.tone}`}
            role="status"
            onClick={() => dismiss(t.id)}
          >
            <span className="toast-icon">{t.tone === 'success' ? '✓' : '!'}</span>
            {t.message}
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
