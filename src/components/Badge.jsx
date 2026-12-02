import './Badge.css';
import { STATUS_MEANING } from '../utils/status';

const VARIANTS = {
  hot:       { label: 'Hot',       className: 'badge-hot' },
  warm:      { label: 'Warm',      className: 'badge-warm' },
  cold:      { label: 'Cold',      className: 'badge-cold' },
  confirmed: { label: 'Confirmed', className: 'badge-confirmed' },
  pencil:    { label: 'Pencil',    className: 'badge-pencil' },
  overdue:   { label: 'Overdue',   className: 'badge-overdue' },
  verified:  { label: 'Verified',  className: 'badge-verified' },
  pending:   { label: 'Pending',   className: 'badge-pending' },
  rejected:  { label: 'Rejected',  className: 'badge-overdue' },
};

export default function Badge({ variant, label }) {
  const cfg = VARIANTS[variant] ?? { label: variant, className: 'badge-pending' };
  return (
    <span className={`badge ${cfg.className}`} title={STATUS_MEANING[variant]}>
      {label ?? cfg.label}
    </span>
  );
}
