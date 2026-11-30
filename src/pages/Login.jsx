import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ShieldCrest from '../components/ShieldCrest';
import ThemeToggle from '../components/ThemeToggle';
import { api } from '../api/client';
import './Login.css';

const ROLE_ROUTES = {
  ae: '/ae/dashboard',
  manager: '/manager/dashboard',
  ceo: '/ceo/dashboard',
  staff: '/staff/dashboard',
};

const QUICK_LOGINS = [
  { label: 'AE',      email: 'paula@soireeeventsplace.com' },
  { label: 'Manager', email: 'christine@soireeeventsplace.com' },
  { label: 'CEO',     email: 'rowena@soireeeventsplace.com' },
  { label: 'Staff',   email: 'miguel@soireeeventsplace.com' },
];

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [invalidFields, setInvalidFields] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const signIn = async (loginEmail, loginPassword) => {
    setError('');
    setInvalidFields(false);
    setLoading(true);
    try {
      const user = await api.login(loginEmail, loginPassword);
      localStorage.setItem('soiree-user', JSON.stringify(user));
      navigate(ROLE_ROUTES[user.role] ?? '/login');
    } catch (err) {
      setError(
        err.message === 'Invalid email or password'
          ? "We couldn't match that email and password. Check both fields and try again."
          : (err.message || 'Login failed — please try again.')
      );
      setInvalidFields(true);
      setPassword('');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    signIn(email, password);
  };

  const clearFieldError = () => {
    if (invalidFields) { setInvalidFields(false); setError(''); }
  };

  return (
    <div className="login-bg">
      <ThemeToggle className="login-theme-toggle" />
      <ShieldCrest size={640} color="#ffffff" className="login-watermark" />
      <div className="login-card">
        <div className="login-logo">
          <ShieldCrest size={52} color="#dcaf61" />
          <h1 className="login-brand">Soirée Hub</h1>
          <p className="login-tagline">Event Management System</p>
        </div>

        <form className={`login-form ${invalidFields ? 'login-form-shake' : ''}`} onSubmit={handleLogin}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              className={`form-input ${invalidFields ? 'form-input-invalid' : ''}`}
              type="email"
              placeholder="you@soireeeventsplace.com"
              value={email}
              onChange={e => { setEmail(e.target.value); clearFieldError(); }}
              aria-invalid={invalidFields}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className={`form-input ${invalidFields ? 'form-input-invalid' : ''}`}
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => { setPassword(e.target.value); clearFieldError(); }}
              aria-invalid={invalidFields}
              required
            />
          </div>

          {error && (
            <p className="login-error" role="alert">
              <span className="login-error-icon">!</span>
              {error}
            </p>
          )}

          <button className="btn btn-primary login-btn" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>

          <button type="button" className="login-help-link" onClick={() => setShowHelp(s => !s)}>
            Need help signing in?
          </button>
          {showHelp && (
            <p className="login-help-text">
              Contact your Soirée Hub administrator to reset your password or get access:{' '}
              <a href="mailto:admin@soireeeventsplace.com">admin@soireeeventsplace.com</a>
            </p>
          )}
        </form>

        <div className="login-quick">
          <span className="login-quick-label">Quick demo access</span>
          <div className="login-quick-buttons">
            {QUICK_LOGINS.map(r => (
              <button
                key={r.label}
                type="button"
                className="login-quick-btn"
                disabled={loading}
                onClick={() => signIn(r.email, 'password123')}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <p className="login-footer">Soirée Events Place · Internal System</p>
      </div>
    </div>
  );
}
