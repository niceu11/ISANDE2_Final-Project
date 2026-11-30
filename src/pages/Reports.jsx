import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import Card from '../components/Card';
import Badge from '../components/Badge';
import DashboardSkeleton from '../components/Skeleton';
import ErrorPanel from '../components/ErrorPanel';
import { getCurrentUser } from '../components/RequireAuth';
import { api, formatCurrency } from '../api/client';
import { usePolling } from '../hooks/usePolling';
import { generateReportPdf } from '../pdf/generateReportPdf';

const STATUS_ORDER = ['hot', 'warm', 'cold', 'pencil', 'confirmed'];
const STATUS_LABEL = { hot: 'Hot', warm: 'Warm', cold: 'Cold', pencil: 'Pencil', confirmed: 'Confirmed' };
const TRANCHE_LABEL = { verified: 'Verified', pending: 'Pending', overdue: 'Overdue' };

const SECTION_OPTIONS = [
  { key: 'metrics', label: 'Key Metrics' },
  { key: 'monthly', label: 'Bookings by Month' },
  { key: 'tranches', label: 'Payment Tranche Status' },
  { key: 'pipeline', label: 'Inquiry Pipeline' },
];

function formatMonthLabel(ym) {
  return new Date(`${ym}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function periodLabel(from, to) {
  if (!from && !to) return 'All Time';
  if (from && to) return from === to ? formatMonthLabel(from) : `${formatMonthLabel(from)} – ${formatMonthLabel(to)}`;
  if (from) return `${formatMonthLabel(from)} onward`;
  return `Through ${formatMonthLabel(to)}`;
}

export default function Reports() {
  const role = getCurrentUser()?.role ?? 'manager';
  const [allEvents, setAllEvents] = useState([]);
  const [allPayments, setAllPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [periodFrom, setPeriodFrom] = useState(''); // '' = unbounded, else 'YYYY-MM'
  const [periodTo, setPeriodTo] = useState('');
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [sections, setSections] = useState({ metrics: true, monthly: true, tranches: true, pipeline: true });
  const exportBoxRef = useRef(null);

  const load = (silent = false) => {
    if (!silent) setLoading(true);
    Promise.all([api.getEvents(), api.getPayments()])
      .then(([ev, pay]) => { setAllEvents(ev); setAllPayments(pay); setError(''); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);
  usePolling(() => load(true));

  useEffect(() => {
    const onClickOutside = (e) => {
      if (exportBoxRef.current && !exportBoxRef.current.contains(e.target)) setShowExportOptions(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const hasRange = Boolean(periodFrom || periodTo);

  const inPeriod = (dateStr) => {
    if (!hasRange) return true;
    if (!dateStr) return false;
    const ym = new Date(dateStr).toISOString().slice(0, 7);
    if (periodFrom && ym < periodFrom) return false;
    if (periodTo && ym > periodTo) return false;
    return true;
  };

  const handleFromChange = (value) => {
    setPeriodFrom(value);
    if (value && periodTo && value > periodTo) setPeriodTo(value);
  };

  const handleToChange = (value) => {
    setPeriodTo(value);
    if (value && periodFrom && value < periodFrom) setPeriodFrom(value);
  };

  const clearRange = () => { setPeriodFrom(''); setPeriodTo(''); };

  const toggleSection = (key) => setSections(s => ({ ...s, [key]: !s[key] }));
  const anySectionSelected = Object.values(sections).some(Boolean);

  const events = allEvents.filter(e => inPeriod(e.eventDate));
  const payments = allPayments.filter(p => inPeriod(p.eventDate));

  const monthOptions = [...new Set(
    [...allEvents, ...allPayments]
      .map(x => x.eventDate)
      .filter(Boolean)
      .map(d => new Date(d).toISOString().slice(0, 7)),
  )].sort();

  // --- Revenue & outstanding ---
  let totalRevenue = 0;
  let totalOutstanding = 0;
  const tranches = { verified: { count: 0, amount: 0 }, pending: { count: 0, amount: 0 }, overdue: { count: 0, amount: 0 } };

  payments.forEach(p => {
    ['downpayment', 'balance'].forEach(field => {
      const t = p[field];
      if (!t) return;
      if (tranches[t.status]) {
        tranches[t.status].count += 1;
        tranches[t.status].amount += t.amount || 0;
      }
      if (t.status === 'verified') totalRevenue += t.amount || 0;
      else totalOutstanding += t.amount || 0;
    });
  });

  const avgBookingValue = payments.length
    ? payments.reduce((sum, p) => sum + (p.totalAmount || 0), 0) / payments.length
    : 0;

  // --- Pipeline breakdown ---
  const statusCounts = Object.fromEntries(STATUS_ORDER.map(s => [s, 0]));
  events.forEach(e => { if (statusCounts[e.status] !== undefined) statusCounts[e.status] += 1; });

  const confirmedCount = statusCounts.confirmed;
  const conversionRate = events.length ? Math.round((confirmedCount / events.length) * 100) : 0;

  // --- Bookings by month ---
  const monthly = {};
  events
    .filter(e => ['confirmed', 'pencil'].includes(e.status) && e.eventDate)
    .forEach(e => {
      const key = new Date(e.eventDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      monthly[key] = (monthly[key] || 0) + 1;
    });
  const monthEntries = Object.entries(monthly).sort((a, b) => new Date(a[0]) - new Date(b[0]));
  const maxMonthCount = Math.max(1, ...monthEntries.map(([, c]) => c));

  const handleExportPdf = () => {
    generateReportPdf({
      totalRevenue,
      totalOutstanding,
      conversionRate,
      confirmedCount,
      totalEvents: events.length,
      avgBookingValue,
      monthEntries,
      tranches,
      statusCounts,
      generatedBy: getCurrentUser()?.name,
      periodLabel: periodLabel(periodFrom, periodTo),
      sections,
    });
    setShowExportOptions(false);
  };

  return (
    <AppLayout role={role}>
        <div className="page-header" style={{ flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 className="page-title">Reports &amp; Analytics</h1>
            <p style={{ color: 'var(--color-text-sub)', fontSize: 13, marginTop: 4 }}>
              {hasRange
                ? `Figures for ${periodLabel(periodFrom, periodTo)} — ${events.length} tracked inquiries, ${payments.length} payment records.`
                : `Live figures across ${events.length} tracked inquiries and ${payments.length} active payment records.`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div className="filter-field">
              <label className="filter-field-label" htmlFor="reports-from">From</label>
              <select id="reports-from" className="filter-select" style={{ minWidth: 150 }} value={periodFrom} onChange={e => handleFromChange(e.target.value)}>
                <option value="">Earliest</option>
                {monthOptions.map(m => <option key={m} value={m}>{formatMonthLabel(m)}</option>)}
              </select>
            </div>
            <div className="filter-field">
              <label className="filter-field-label" htmlFor="reports-to">To</label>
              <select id="reports-to" className="filter-select" style={{ minWidth: 150 }} value={periodTo} onChange={e => handleToChange(e.target.value)}>
                <option value="">Latest</option>
                {monthOptions.map(m => <option key={m} value={m}>{formatMonthLabel(m)}</option>)}
              </select>
            </div>
            {hasRange && (
              <button type="button" className="filter-clear" onClick={clearRange}>Clear</button>
            )}
            <div className="export-options-wrap" ref={exportBoxRef}>
              <button className="btn btn-primary" onClick={() => setShowExportOptions(s => !s)} disabled={loading || !!error}>
                Download PDF Report
              </button>
              {showExportOptions && (
                <div className="export-options-panel">
                  <div className="export-options-title">Include in PDF</div>
                  {SECTION_OPTIONS.map(opt => (
                    <label key={opt.key} className="export-options-row">
                      <input type="checkbox" checked={sections[opt.key]} onChange={() => toggleSection(opt.key)} />
                      {opt.label}
                    </label>
                  ))}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                    disabled={!anySectionSelected}
                    onClick={handleExportPdf}
                  >
                    Generate PDF
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {loading && <DashboardSkeleton statCount={4} />}
        {error && <ErrorPanel reason={error} onRetry={() => load()} />}

        {!loading && !error && (
          <>
            {/* Headline stats */}
            <div className="stats-grid" style={{ marginBottom: 28 }}>
              <Card accent="sage">
                <div style={{ fontSize: 13, color: 'var(--color-text-sub)', marginBottom: 6 }}>Total Revenue (Verified)</div>
                <div style={{ fontSize: 30, fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--color-heading)' }}>{formatCurrency(totalRevenue)}</div>
              </Card>
              <Card accent="terracotta">
                <div style={{ fontSize: 13, color: 'var(--color-text-sub)', marginBottom: 6 }}>Outstanding Balance</div>
                <div style={{ fontSize: 30, fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--color-heading)' }}>{formatCurrency(totalOutstanding)}</div>
              </Card>
              <Card accent="gold">
                <div style={{ fontSize: 13, color: 'var(--color-text-sub)', marginBottom: 6 }}>Conversion Rate</div>
                <div style={{ fontSize: 30, fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--color-heading)' }}>{conversionRate}%</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-sub)' }}>{confirmedCount} confirmed ÷ {events.length} total</div>
              </Card>
              <Card accent="navy">
                <div style={{ fontSize: 13, color: 'var(--color-text-sub)', marginBottom: 6 }}>Avg. Booking Value</div>
                <div style={{ fontSize: 30, fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--color-heading)' }}>{formatCurrency(avgBookingValue)}</div>
              </Card>
            </div>

            <div className="grid-2" style={{ marginBottom: 24, gridTemplateColumns: '1.3fr 1fr', alignItems: 'start' }}>
              {/* Bookings by month */}
              <Card title="Bookings by Month" subtitle="Confirmed + pencil bookings, by event date" accent="navy">
                {monthEntries.length === 0 && <p style={{ color: 'var(--color-text-sub)', fontSize: 13 }}>No bookings yet.</p>}
                {monthEntries.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, height: 160, paddingTop: 8 }}>
                    {monthEntries.map(([month, count]) => (
                      <div key={month} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-heading)', marginBottom: 4 }}>{count}</div>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: 36,
                            height: `${(count / maxMonthCount) * 110 + 6}px`,
                            background: 'var(--gold)',
                            borderRadius: '4px 4px 2px 2px',
                          }}
                        />
                        <div style={{ fontSize: 11, color: 'var(--color-text-sub)', marginTop: 6, whiteSpace: 'nowrap' }}>{month}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Payment status breakdown */}
              <Card title="Payment Tranche Status" subtitle="Across all downpayment + balance tranches" accent="gold">
                {['verified', 'pending', 'overdue'].map((status, i, arr) => (
                  <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Badge variant={status} label={TRANCHE_LABEL[status]} />
                      <span style={{ fontSize: 12, color: 'var(--color-text-sub)' }}>{tranches[status].count} tranches</span>
                    </div>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{formatCurrency(tranches[status].amount)}</span>
                  </div>
                ))}
              </Card>
            </div>

            {/* Pipeline breakdown */}
            <Card title="Inquiry Pipeline" subtitle="Every tracked event, by current status" accent="sage">
              <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
                {STATUS_ORDER.map(status => (
                  <div key={status} style={{ textAlign: 'center', padding: '12px 0' }}>
                    <div style={{ fontSize: 26, fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--color-heading)' }}>{statusCounts[status]}</div>
                    <Badge variant={status} label={STATUS_LABEL[status]} />
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}
    </AppLayout>
  );
}
