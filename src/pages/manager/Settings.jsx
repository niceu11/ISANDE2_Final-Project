import { useEffect, useState } from 'react';
import AppLayout from '../../components/AppLayout';
import Card from '../../components/Card';
import ConfirmDialog from '../../components/ConfirmDialog';
import ErrorPanel from '../../components/ErrorPanel';
import { TableSkeleton } from '../../components/Skeleton';
import { getCurrentUser } from '../../components/RequireAuth';
import { useToast } from '../../hooks/useToast';
import { api } from '../../api/client';

const ROLE_OPTIONS = [
  { value: 'ae', label: 'Account Executive' },
  { value: 'manager', label: 'Events Manager' },
  { value: 'ceo', label: 'CEO' },
  { value: 'staff', label: 'On-site Staff' },
];
const ROLE_LABEL = Object.fromEntries(ROLE_OPTIONS.map(o => [o.value, o.label]));
const MIN_PASSWORD_LENGTH = 8;
const EMPTY_FORM = { name: '', email: '', role: 'ae', password: '' };

function ReminderSettings() {
  const user = getCurrentUser();
  const showToast = useToast();
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getSettings()
      .then(s => { setSaved(s.paymentReminderDays); setDraft(String(s.paymentReminderDays)); })
      .catch(err => setError(err.message));
  }, []);

  const days = Number(draft);
  const valid = Number.isInteger(days) && days >= 1 && days <= 60;

  const save = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError('');
    try {
      const s = await api.updateSettings({ paymentReminderDays: days, author: user?.name, authorRole: user?.role });
      setSaved(s.paymentReminderDays);
      showToast(`Payment reminders now start ${s.paymentReminderDays} day${s.paymentReminderDays === 1 ? '' : 's'} before the due date.`, 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Payment Reminders" subtitle="When upcoming due dates start appearing in everyone's notifications" accent="gold">
      <form onSubmit={save} style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="reminder-days">Days before the due date</label>
          <input id="reminder-days" className="form-input" type="number" min={1} max={60} step={1}
            style={{ width: 120 }} value={draft} onChange={e => setDraft(e.target.value)} disabled={saved === null} />
        </div>
        <button className="btn btn-primary" type="submit" disabled={saving || !valid || days === saved}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
      {!valid && draft !== '' && <p style={{ color: 'var(--terracotta-text)', fontSize: 12, marginTop: 8 }}>Enter a whole number from 1 to 60.</p>}
      {error && <p style={{ color: 'var(--terracotta-text)', fontSize: 12, marginTop: 8 }}>{error}</p>}
      <p style={{ fontSize: 11.5, color: 'var(--color-text-sub)', marginTop: 10 }}>
        Overdue payments are always flagged the day after their due date, whatever this is set to.
      </p>
    </Card>
  );
}

function TeamAccounts() {
  const me = getCurrentUser();
  const showToast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    api.getUsers()
      .then(list => { setUsers(list); setError(''); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const actor = { author: me?.name, authorRole: me?.role };

  const addUser = async (e) => {
    e.preventDefault();
    setFormError('');
    if (form.password.length < MIN_PASSWORD_LENGTH) {
      setFormError(`The temporary password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setAdding(true);
    try {
      const created = await api.createUser({ ...form, ...actor });
      setForm(EMPTY_FORM);
      load();
      showToast(`${created.name} can now sign in as ${ROLE_LABEL[created.role]}.`, 'success');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const confirmRemove = async () => {
    setBusy(true);
    try {
      await api.removeUser(removing._id, actor);
      showToast(`Removed access for ${removing.name}.`, 'success');
      setRemoving(null);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmReset = async () => {
    setBusy(true);
    try {
      await api.updateUser(resetting._id, { password: newPassword, ...actor });
      showToast(`Password reset for ${resetting.name}. Share the new one with them directly.`, 'success');
      setResetting(null);
      setNewPassword('');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Team Accounts" subtitle="Add staff when they join and remove their access when they leave" accent="navy">
      {loading && <TableSkeleton rows={4} />}
      {error && <ErrorPanel reason={error} onRetry={load} />}
      {!loading && !error && (
        <div className="table-wrap">
          <table className="data-table" style={{ boxShadow: 'none', border: 'none' }}>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
            </thead>
            <tbody>
              {users.map(u => {
                const isMe = u.email === me?.email;
                return (
                  <tr key={u._id}>
                    <td>{u.name}{isMe && <span style={{ color: 'var(--color-text-sub)', fontSize: 11 }}> (you)</span>}</td>
                    <td>{u.email}</td>
                    <td>{ROLE_LABEL[u.role] ?? u.role}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button className="btn btn-secondary" style={{ fontSize: 11.5, padding: '4px 10px' }}
                        onClick={() => { setResetting(u); setNewPassword(''); }}>
                        Reset password
                      </button>
                      {!isMe && (
                        <button className="btn btn-secondary" style={{ fontSize: 11.5, padding: '4px 10px', marginLeft: 6, color: 'var(--terracotta-text)' }}
                          onClick={() => setRemoving(u)}>
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={addUser} style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--color-border)' }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--color-heading)' }}>Add a team member</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="new-name">Full name</label>
            <input id="new-name" className="form-input" required value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="new-email">Email</label>
            <input id="new-email" className="form-input" type="email" required value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="new-role">Role</label>
            <select id="new-role" className="form-select" value={form.role}
              onChange={e => setForm({ ...form, role: e.target.value })}>
              {ROLE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="new-password">Temporary password</label>
            <input id="new-password" className="form-input" type="text" autoComplete="new-password" required
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`} value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })} />
          </div>
        </div>
        {formError && <p style={{ color: 'var(--terracotta-text)', fontSize: 12, marginTop: 8 }}>{formError}</p>}
        <button className="btn btn-primary" type="submit" style={{ marginTop: 12 }} disabled={adding}>
          {adding ? 'Adding…' : '+ Add account'}
        </button>
      </form>

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}'s access?`}
          message={`${removing.name} will no longer be able to sign in. Their past notes and history entries stay on record.`}
          confirmLabel="Remove access"
          busy={busy}
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      )}

      {resetting && (
        <ConfirmDialog
          title={`Reset ${resetting.name}'s password?`}
          message="Their old password stops working immediately. Give them the new one in person or by text."
          confirmLabel="Reset password"
          busy={busy}
          confirmDisabled={newPassword.length < MIN_PASSWORD_LENGTH}
          onConfirm={confirmReset}
          onCancel={() => setResetting(null)}
        >
          <div className="form-group">
            <label className="form-label" htmlFor="reset-password">New password</label>
            <input id="reset-password" className="form-input" type="text" autoComplete="new-password"
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              value={newPassword} onChange={e => setNewPassword(e.target.value)} />
          </div>
        </ConfirmDialog>
      )}
    </Card>
  );
}

export default function Settings() {
  return (
    <AppLayout role="manager">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p style={{ color: 'var(--color-text-sub)', fontSize: 13, marginTop: 4 }}>
            System settings and team accounts. Only the Events Manager can change these.
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <ReminderSettings />
        <TeamAccounts />
      </div>
    </AppLayout>
  );
}
