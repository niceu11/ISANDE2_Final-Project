import AppLayout from '../components/AppLayout';
import Card from '../components/Card';
import { getCurrentUser } from '../components/RequireAuth';
import { useTheme } from '../hooks/useTheme';

const APPEARANCE_OPTIONS = [
  { value: 'system', label: 'Match device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const ROLE_LABEL = {
  ae: 'Account Executive',
  manager: 'Events Manager',
  ceo: 'CEO',
  staff: 'On-site Staff',
};

export default function Profile() {
  const user = getCurrentUser();
  const role = user?.role ?? 'ae';
  const { preference, setTheme } = useTheme();

  return (
    <AppLayout role={role}>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p style={{ color: 'var(--color-text-sub)', fontSize: 13, marginTop: 4 }}>
            Your account details for Soirée Hub.
          </p>
        </div>
      </div>

      <Card accent="navy" style={{ maxWidth: 460 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
          <div className="profile-avatar">{user?.name?.charAt(0) ?? '?'}</div>
          <div>
            <div style={{ fontSize: 19, fontWeight: 600, fontFamily: 'var(--font-heading)', color: 'var(--color-heading)' }}>
              {user?.name ?? 'Unknown user'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--color-text-sub)' }}>
              {user?.title || ROLE_LABEL[role] || role}
            </div>
          </div>
        </div>

        <div className="quick-view-rows">
          <div className="quick-view-row">
            <span>Email</span>
            <strong>{user?.email || 'Not available'}</strong>
          </div>
          <div className="quick-view-row">
            <span>Role</span>
            <strong>{ROLE_LABEL[role] ?? role}</strong>
          </div>
        </div>

        <div style={{ marginTop: 20 }}>
          <div className="form-label" id="appearance-label">Appearance</div>
          <div className="segmented" role="radiogroup" aria-labelledby="appearance-label">
            {APPEARANCE_OPTIONS.map(o => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={preference === o.value}
                className={`segmented-option ${preference === o.value ? 'segmented-option-active' : ''}`}
                onClick={() => setTheme(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 11.5, color: 'var(--color-text-sub)', marginTop: 6 }}>
            “Match device” switches between light and dark automatically with your computer or phone setting.
          </p>
        </div>

        <p style={{ fontSize: 11.5, color: 'var(--color-text-sub)', marginTop: 16 }}>
          To change your name, email, or password, contact your Soirée Hub administrator at{' '}
          <a href="mailto:admin@soireeeventsplace.com" style={{ color: 'var(--gold-text)' }}>
            admin@soireeeventsplace.com
          </a>.
        </p>
      </Card>
    </AppLayout>
  );
}
