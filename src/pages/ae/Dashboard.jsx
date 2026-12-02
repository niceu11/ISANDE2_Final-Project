import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../../components/AppLayout';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import InquiryModal from './InquiryModal';
import DashboardSkeleton from '../../components/Skeleton';
import ErrorPanel from '../../components/ErrorPanel';
import { api, formatCurrency, formatDate, daysOverdue } from '../../api/client';
import { usePolling } from '../../hooks/usePolling';
import { getCurrentUser } from '../../components/RequireAuth';
import { useToast } from '../../hooks/useToast';
import { timeOfDayGreeting } from '../../utils/greeting';
import { pencilHoldStatus } from '../../utils/pencil';

function currentUserName() {
  return getCurrentUser()?.name?.split(' ').pop() ?? 'there';
}

const STATUS_RANK = { hot: 0, warm: 1, cold: 2 };

export default function AEDashboard() {
  const navigate = useNavigate();
  const [showModal, setShowModal] = useState(false);
  const [events, setEvents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const showToast = useToast();

  const load = (silent = false) => {
    if (!silent) setLoading(true);
    Promise.all([api.getEvents(), api.getPayments()])
      .then(([ev, pay]) => { setEvents(ev); setPayments(pay); setError(''); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);
  usePolling(() => load(true));

  const leadCounts = { hot: 0, warm: 0, cold: 0 };
  events.forEach(e => { if (leadCounts[e.status] !== undefined) leadCounts[e.status] += 1; });

  const followups = events
    .filter(e => ['hot', 'warm'].includes(e.status) && e.followupsCompleted < e.followupsTotal)
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])
    .slice(0, 5);

  const in7Days = new Date();
  in7Days.setDate(in7Days.getDate() + 7);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const upcoming = events
    .filter(e => ['confirmed', 'pencil'].includes(e.status) && e.eventDate
      && new Date(e.eventDate) >= startOfToday && new Date(e.eventDate) <= in7Days)
    .sort((a, b) => new Date(a.eventDate) - new Date(b.eventDate));

  const overdue = [];
  payments.forEach(p => {
    ['downpayment', 'balance'].forEach(field => {
      if (p[field]?.status === 'overdue') {
        overdue.push({
          eventId: p.eventId,
          client: p.clientName,
          amount: formatCurrency(p[field].amount),
          daysOverdue: daysOverdue(p[field].dueDate),
        });
      }
    });
  });
  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue);

  const pencilHolds = events
    .map(e => ({ event: e, hold: pencilHoldStatus(e) }))
    .filter(x => x.hold)
    .sort((a, b) => a.hold.msLeft - b.hold.msLeft);
  const expiringHolds = pencilHolds.filter(x => x.hold.expiringSoon).length;

  const needsAttention = overdue.length + followups.length + expiringHolds;

  const user = getCurrentUser();
  const handleTextFollowUp = async (event) => {
    if (!event.contact) {
      showToast(`No phone number on file for ${event.clientName}.`, 'error');
      return;
    }
    try {
      await api.logFollowUp(event._id, 'sms', user?.name, user?.role);
      load(true);
      showToast(`SMS follow-up sent to ${event.clientName}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not send the follow-up', 'error');
    }
  };

  return (
    <AppLayout role="ae">
        <div className="page-header">
          <div>
            <h1 className="page-title">{timeOfDayGreeting()}, {currentUserName()}.</h1>
            <p style={{ color: 'var(--color-text-sub)', fontSize: 13, marginTop: 4 }}>
              {needsAttention > 0
                ? `${needsAttention} thing${needsAttention === 1 ? '' : 's'} need${needsAttention === 1 ? 's' : ''} your attention today.`
                : "Nothing urgent today — you're caught up."}
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            + Add Inquiry
          </button>
        </div>

        {loading && <DashboardSkeleton />}
        {error && <ErrorPanel reason={error} onRetry={() => load()} />}

        {!loading && !error && (
          <>
            <div className="grid-2" style={{ marginBottom: 28 }}>
              {/* Overdue payments — act on these first */}
              <Card
                title="Overdue Payments"
                accent="terracotta"
                urgent={overdue.length > 0}
                badge={overdue.length > 0 ? overdue.length : null}
              >
                {overdue.length === 0 ? (
                  <p style={{ color: 'var(--color-text-sub)', fontSize: 13 }}>No overdue payments — nothing to chase today.</p>
                ) : (
                  overdue.map((o, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => navigate(`/ae/payments/${o.eventId}`)}
                      style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', background: 'none', border: 'none', borderBottom: i < overdue.length - 1 ? '1px solid var(--color-border)' : 'none', textAlign: 'left', cursor: 'pointer', font: 'inherit' }}
                    >
                      <div>
                        <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--color-text)' }}>{o.client}</div>
                        <div style={{ fontSize: 11, color: 'var(--terracotta-text)' }}>{o.daysOverdue} days overdue</div>
                      </div>
                      <span style={{ fontWeight: 600, color: 'var(--terracotta-text)' }}>{o.amount}</span>
                    </button>
                  ))
                )}
              </Card>

              {/* Follow-ups due — hot leads first */}
              <Card title="Follow-ups to Send" accent="gold" badge={followups.length || null}>
                {followups.length === 0 && <p style={{ color: 'var(--color-text-sub)', fontSize: 13 }}>No follow-ups due.</p>}
                {followups.map((f, i) => (
                  <div key={f._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < followups.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 13 }}>{f.clientName}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-sub)' }}>{f.eventType} · {formatDate(f.eventDate)}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Badge variant={f.status} />
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '4px 10px', fontSize: 11 }}
                        onClick={() => handleTextFollowUp(f)}
                        title={`Send SMS to ${f.clientName} privately (not via Messenger/social)`}
                      >
                        SMS
                      </button>
                    </div>
                  </div>
                ))}
              </Card>
            </div>

            {/* Lead counts — click to jump to that filter in Inquiries */}
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 28 }}>
              {Object.entries(leadCounts).map(([status, count]) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => navigate(`/ae/inquiries?status=${status}`)}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', width: '100%' }}
                  title={`View ${status} leads in Inquiries`}
                >
                  <Card accent={status === 'hot' ? 'terracotta' : status === 'warm' ? 'gold' : 'navy'} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                    <div style={{ fontSize: 32, fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--color-heading)' }}>{count}</div>
                    <Badge variant={status} />
                    <div style={{ fontSize: 11, color: 'var(--color-text-sub)', marginTop: 4 }}>leads</div>
                  </Card>
                </button>
              ))}
            </div>

            <div className="grid-2">
            {/* Pencil holds — released automatically after 3 days unless confirmed or extended */}
            <Card
              title="Pencil Holds"
              subtitle="Released automatically if not confirmed in time"
              accent="gold"
              urgent={expiringHolds > 0}
              badge={pencilHolds.length || null}
            >
              {pencilHolds.length === 0 && <p style={{ color: 'var(--color-text-sub)', fontSize: 13 }}>No dates are pencil-booked right now.</p>}
              {pencilHolds.map(({ event: e, hold }, i) => (
                <button
                  key={e._id}
                  type="button"
                  onClick={() => navigate(`/ae/clients/${e._id}`)}
                  style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', background: 'none', border: 'none', borderBottom: i < pencilHolds.length - 1 ? '1px solid var(--color-border)' : 'none', textAlign: 'left', cursor: 'pointer', font: 'inherit' }}
                >
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--color-text)' }}>{e.clientName}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-text-sub)' }}>{formatDate(e.eventDate)} · {e.venue || 'Venue TBD'}</div>
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: hold.expiringSoon ? 'var(--terracotta-text)' : 'var(--color-text-sub)' }}>
                    {hold.label.replace('Hold expires', 'Expires')}
                  </span>
                </button>
              ))}
            </Card>

            {/* Upcoming bookings — awareness only */}
            <Card title="Events in the Next 7 Days" accent="sage">
              {upcoming.length === 0 && <p style={{ color: 'var(--color-text-sub)', fontSize: 13 }}>No events in the next 7 days.</p>}
              {upcoming.map((b, i) => (
                <div key={b._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < upcoming.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13 }}>{b.clientName}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-text-sub)' }}>{formatDate(b.eventDate)} · {b.venue}</div>
                  </div>
                  <Badge variant={b.status} />
                </div>
              ))}
            </Card>
            </div>
          </>
        )}

        {showModal && <InquiryModal onClose={() => setShowModal(false)} onSaved={load} />}
    </AppLayout>
  );
}
