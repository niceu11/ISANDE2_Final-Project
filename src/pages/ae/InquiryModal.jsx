import { useEffect, useId, useState } from 'react';
import { api } from '../../api/client';
import { getCurrentUser } from '../../components/RequireAuth';
import Modal from '../../components/Modal';

export default function InquiryModal({ onClose, onSaved }) {
  const titleId = useId();
  const discardTitleId = useId();
  const [form, setForm] = useState({
    clientName: '', contact: '', eventDate: '',
    eventType: 'wedding', venue: '', ceremony: 'church', notes: false,
  });
  const [dirty, setDirty] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [availability, setAvailability] = useState(null); // null | { checking } | { conflicts }

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setDirty(true); };

  const requestClose = () => {
    if (dirty) setConfirmingDiscard(true);
    else onClose();
  };

  useEffect(() => {
    if (!form.eventDate) {
      setAvailability(null);
      return;
    }
    setAvailability({ checking: true });
    const timer = setTimeout(() => {
      api.checkAvailability(form.eventDate)
        .then(res => setAvailability({ conflicts: res.conflicts }))
        .catch(() => setAvailability(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [form.eventDate]);

  const hasConflict = availability?.conflicts?.length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const user = getCurrentUser();
      await api.createEvent({ ...form, author: user?.name, authorRole: user?.role });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save inquiry');
    } finally {
      setSaving(false);
    }
  };

  if (confirmingDiscard) {
    return (
      <Modal labelledBy={discardTitleId} onRequestClose={() => setConfirmingDiscard(false)}>
        <h2 className="modal-title" id={discardTitleId}>Discard this inquiry?</h2>
        <p style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--color-text)' }}>
          What you've typed won't be saved.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setConfirmingDiscard(false)}>
            Keep editing
          </button>
          <button type="button" className="btn btn-danger" onClick={onClose}>
            Discard
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal labelledBy={titleId} onRequestClose={requestClose}>
        <h2 className="modal-title" id={titleId}>Add inquiry</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="inquiry-client-name">Client Name</label>
            <input id="inquiry-client-name" className="form-input" placeholder="Client name" value={form.clientName} onChange={e => set('clientName', e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="inquiry-contact">Contact Number</label>
            <input id="inquiry-contact" className="form-input" placeholder="+63 9XX XXX XXXX" value={form.contact} onChange={e => set('contact', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="inquiry-event-date">Event Date</label>
            <input id="inquiry-event-date" className="form-input" type="date" value={form.eventDate} onChange={e => set('eventDate', e.target.value)} />
            {availability?.checking && (
              <p style={{ fontSize: 11.5, color: 'var(--color-text-sub)', marginTop: 4 }}>Checking availability…</p>
            )}
            {availability?.conflicts && !availability.checking && (
              hasConflict ? (
                <div className="availability-warning">
                  <strong>⚠ Date already booked</strong>
                  <ul>
                    {availability.conflicts.map(c => (
                      <li key={c._id}>
                        {c.clientName} — {c.venue || 'venue TBD'} ({c.status === 'confirmed' ? 'Confirmed' : 'Pencil-booked'})
                      </li>
                    ))}
                  </ul>
                  <span style={{ fontSize: 11.5, opacity: 0.85 }}>You can still log this as a backup lead — just flagging it for you.</span>
                </div>
              ) : (
                <p style={{ fontSize: 11.5, color: 'var(--chip-confirmed-fg)', marginTop: 4 }}>✓ Date is available</p>
              )
            )}
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="inquiry-event-type">Event Type</label>
              <select id="inquiry-event-type" className="form-select" value={form.eventType} onChange={e => set('eventType', e.target.value)}>
                <option value="wedding">Wedding</option>
                <option value="debut">Debut</option>
                <option value="corporate">Corporate</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="inquiry-ceremony">Ceremony Type</label>
              <select id="inquiry-ceremony" className="form-select" value={form.ceremony} onChange={e => set('ceremony', e.target.value)}>
                <option value="church">Church</option>
                <option value="garden">Garden</option>
                <option value="civil">Civil</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="inquiry-venue">Venue Preference</label>
            <input id="inquiry-venue" className="form-input" placeholder="Venue preference" value={form.venue} onChange={e => set('venue', e.target.value)} />
          </div>
          <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" id="notes-check" checked={form.notes} onChange={e => set('notes', e.target.checked)} />
            <label htmlFor="notes-check" style={{ fontSize: 13, cursor: 'pointer' }}>
              Add initial notes for this inquiry
            </label>
          </div>
          <p style={{ fontSize: 11, color: 'var(--color-text-sub)', marginTop: 4 }}>
            New lead status defaults to <strong>Warm</strong> on save — change it manually from the pipeline view.
          </p>
          {error && <p style={{ color: 'var(--terracotta-text)', fontSize: 12 }}>{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={requestClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving || !form.clientName.trim()}>
              {saving ? 'Saving…' : 'Save inquiry'}
            </button>
          </div>
        </form>
    </Modal>
  );
}
