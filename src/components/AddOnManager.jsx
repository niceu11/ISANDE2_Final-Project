import { useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import { api, formatCurrency, formatDate } from '../api/client';
import { getCurrentUser } from './RequireAuth';
import { useToast } from '../hooks/useToast';

export default function AddOnManager({ event, onUpdated }) {
  const user = getCurrentUser();
  const showToast = useToast();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  const addOns = event.addOns ?? [];
  const total = addOns.reduce((sum, a) => sum + (a.amount ?? 0), 0);
  const price = Number(amount);
  const canSave = name.trim() && amount !== '' && Number.isFinite(price) && price >= 0;

  const add = async (e) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      const updated = await api.addAddOn(event._id, name.trim(), price, user?.name, user?.role);
      onUpdated(updated);
      showToast(`Added ${name.trim()} (${formatCurrency(price)}) — balance due updated.`, 'success');
      setName('');
      setAmount('');
    } catch (err) {
      setError(err.message || 'Could not add the add-on');
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = async () => {
    setRemoveBusy(true);
    try {
      const updated = await api.removeAddOn(event._id, removing._id, user?.name, user?.role);
      onUpdated(updated);
      showToast(`Removed ${removing.name}.`, 'success');
      setRemoving(null);
    } catch (err) {
      showToast(err.message || 'Could not remove the add-on', 'error');
    } finally {
      setRemoveBusy(false);
    }
  };

  return (
    <>
      {addOns.length === 0 && <p style={{ color: 'var(--color-text-sub)', fontSize: 13 }}>No add-ons yet.</p>}
      {addOns.map((a, i) => (
        <div key={a._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: i < addOns.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{a.name}</div>
            <div style={{ fontSize: 11, color: 'var(--color-text-sub)' }}>
              Added {formatDate(a.addedAt)}{a.addedBy ? ` by ${a.addedBy}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>{formatCurrency(a.amount)}</span>
            <button type="button" onClick={() => setRemoving(a)} aria-label={`Remove ${a.name}`}
              style={{ background: 'none', border: 'none', color: 'var(--terracotta-text)', fontSize: 12, cursor: 'pointer', padding: 0 }}>
              Remove
            </button>
          </div>
        </div>
      ))}
      {addOns.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
          <span>Add-ons total</span>
          <span>{formatCurrency(total)}</span>
        </div>
      )}

      <form onSubmit={add} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 14 }}>
        <div className="form-group" style={{ flex: '2 1 180px', marginBottom: 0 }}>
          <label className="form-label" htmlFor="addon-name">Add-on</label>
          <input id="addon-name" className="form-input" placeholder="e.g. Extra hour, Photo booth"
            value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div className="form-group" style={{ flex: '1 1 110px', marginBottom: 0 }}>
          <label className="form-label" htmlFor="addon-amount">Amount (₱)</label>
          <input id="addon-amount" className="form-input" type="number" min={0} step="1" placeholder="0"
            value={amount} onChange={e => setAmount(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={saving || !canSave}>
          {saving ? 'Adding…' : '+ Add'}
        </button>
      </form>
      {error && <p style={{ color: 'var(--terracotta-text)', fontSize: 12, marginTop: 8 }}>{error}</p>}

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`}
          message={`${formatCurrency(removing.amount)} will be taken off the client's balance due.`}
          confirmLabel="Remove add-on"
          busy={removeBusy}
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
