import { computeNotifications } from './notifications';

const NOW = new Date('2026-12-10T09:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;
const at = (days) => new Date(NOW + days * DAY).toISOString();

function payment(overrides) {
  return {
    _id: 'p1',
    eventId: 'e1',
    clientName: 'Santos Family',
    downpayment: { amount: 50000, status: 'verified', dueDate: at(-30) },
    balance: { amount: 150000, status: 'pending', dueDate: at(20), proofUploaded: false },
    ...overrides,
  };
}

describe('computeNotifications — payments', () => {
  it('raises an urgent alert for an overdue tranche', () => {
    const items = computeNotifications({
      payments: [payment({ balance: { amount: 150000, status: 'overdue', dueDate: at(-5) } })],
      now: NOW,
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ type: 'payment', priority: 'urgent', entityId: 'e1' });
    expect(items[0].text).toBe('Balance overdue: Santos Family (5d late)');
  });

  it('reminds about a due date inside the reminder window only', () => {
    const dueIn5 = payment({ balance: { amount: 150000, status: 'pending', dueDate: at(5), proofUploaded: false } });
    expect(computeNotifications({ payments: [dueIn5], reminderDays: 7, now: NOW })).toHaveLength(1);
    expect(computeNotifications({ payments: [dueIn5], reminderDays: 3, now: NOW })).toHaveLength(0);
  });

  it('skips a tranche whose proof is already waiting for verification', () => {
    const items = computeNotifications({
      payments: [payment({ balance: { amount: 150000, status: 'pending', dueDate: at(2), proofUploaded: true } })],
      now: NOW,
    });
    expect(items).toHaveLength(0);
  });
});

describe('computeNotifications — pencil holds and incidents', () => {
  it('warns when a pencil hold has less than a day left', () => {
    const items = computeNotifications({
      events: [{ _id: 'e2', clientName: 'Garcia Debut', status: 'pencil', pencilExpiresAt: at(0.5) }],
      now: NOW,
    });
    expect(items[0]).toMatchObject({ type: 'pencil', priority: 'urgent' });
    expect(items[0].text).toBe('Garcia Debut: hold expires in 12 hours');
  });

  it('does not warn about a hold with days to spare', () => {
    const items = computeNotifications({
      events: [{ _id: 'e2', clientName: 'Garcia Debut', status: 'pencil', pencilExpiresAt: at(2.5) }],
      now: NOW,
    });
    expect(items.filter(i => i.type === 'pencil')).toHaveLength(0);
  });

  it('reports a hold that was released automatically', () => {
    const items = computeNotifications({
      events: [{ _id: 'e3', clientName: 'Mendoza Christening', status: 'warm', pencilReleasedAt: at(-1) }],
      now: NOW,
    });
    expect(items.find(i => i.type === 'pencil')?.text).toBe('Pencil hold expired — date released: Mendoza Christening');
  });

  it('surfaces a recent event-day incident as urgent', () => {
    const items = computeNotifications({
      events: [{ _id: 'e1', clientName: 'Santos Family', status: 'confirmed', incidents: [{ _id: 'i1', date: at(-0.1), text: 'Generator tripped' }] }],
      now: NOW,
    });
    expect(items.find(i => i.type === 'incident')).toMatchObject({ priority: 'urgent', text: 'Incident at Santos Family: Generator tripped' });
  });

  it('lists urgent items before normal ones', () => {
    const items = computeNotifications({
      events: [{ _id: 'e4', clientName: 'Cruz, Maria', status: 'warm', followupsCompleted: 0, followupsTotal: 3, lastActivityAt: at(-1) }],
      payments: [payment({ balance: { amount: 1, status: 'overdue', dueDate: at(-1) } })],
      now: NOW,
    });
    expect(items.map(i => i.priority)).toEqual(['urgent', 'normal']);
  });
});
