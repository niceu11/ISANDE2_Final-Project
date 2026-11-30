import { useId } from 'react';
import Modal from './Modal';
import Badge from './Badge';
import { formatDate } from '../api/client';

export default function EventQuickView({ event, onClose }) {
  const titleId = useId();
  if (!event) return null;
  return (
    <Modal labelledBy={titleId} onRequestClose={onClose}>
      <div className="quick-view-header">
        <h2 className="modal-title" id={titleId} style={{ marginBottom: 0 }}>{event.clientName}</h2>
        <Badge variant={event.status} />
      </div>

      <div className="quick-view-rows">
        <div className="quick-view-row">
          <span>Event type</span>
          <strong>{event.eventType || 'Not specified'}</strong>
        </div>
        <div className="quick-view-row">
          <span>Event date</span>
          <strong>{event.eventDate ? formatDate(event.eventDate) : 'Not scheduled yet'}</strong>
        </div>
        <div className="quick-view-row">
          <span>Venue</span>
          <strong>{event.venue || 'Not yet assigned'}</strong>
        </div>
        <div className="quick-view-row">
          <span>Contact</span>
          <strong>{event.contact || 'Not provided'}</strong>
        </div>
      </div>

      <p className="quick-view-note">
        This is a read-only summary. Booking details are managed by the Account Executive team.
      </p>

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
