const SUPPLIER_STATUS_RANK = { 'no-response': 0, pending: 1, confirmed: 2 };

// Event Day order: suppliers who haven't arrived come first, with unresponsive ones at
// the very top since they need chasing; suppliers already checked in drop to the bottom.
export function sortSuppliersForEventDay(suppliers) {
  return [...suppliers].sort((a, b) => {
    const arrived = Number(Boolean(a.checkedInAt)) - Number(Boolean(b.checkedInAt));
    if (arrived !== 0) return arrived;
    return (SUPPLIER_STATUS_RANK[a.status] ?? 1) - (SUPPLIER_STATUS_RANK[b.status] ?? 1);
  });
}
