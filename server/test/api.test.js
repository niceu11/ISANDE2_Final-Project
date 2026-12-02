// @vitest-environment node
// Integration tests: the real Express app against a throwaway MongoDB database.
// They need the local MongoDB service; if it isn't running they are skipped, not failed.
import mongoose from 'mongoose';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Event from '../src/models/Event.js';
import Payment from '../src/models/Payment.js';
import AuditLog from '../src/models/AuditLog.js';
import Setting from '../src/models/Setting.js';
import { hashPassword } from '../src/passwords.js';
import { runHousekeeping } from '../src/housekeeping.js';

const TEST_DB = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/soiree-hub-test';
const mongoUp = await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 2000 }).then(() => true, () => false);

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n) => new Date(Date.now() + n * DAY);

let server;
let base;
const tokens = {};

async function call(method, path, { as, body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(as ? { Authorization: `Bearer ${tokens[as]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function resetData() {
  await Promise.all([Event, Payment, AuditLog, Setting].map(M => M.deleteMany({})));
}

describe.skipIf(!mongoUp)('Soirée Hub API', () => {
  beforeAll(async () => {
    await User.deleteMany({});
    const password = await hashPassword('password123');
    await User.insertMany([
      { name: 'Miss Paula', email: 'paula@test.local', password, role: 'ae', title: 'Account Executive' },
      { name: 'Christine', email: 'christine@test.local', password, role: 'manager', title: 'Events Manager' },
      { name: 'Rowena', email: 'rowena@test.local', password, role: 'ceo', title: 'CEO' },
      { name: 'Miguel', email: 'miguel@test.local', password, role: 'staff', title: 'On-site Staff' },
    ]);
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;
    for (const [key, email] of [['ae', 'paula'], ['manager', 'christine'], ['ceo', 'rowena'], ['staff', 'miguel']]) {
      const res = await call('POST', '/auth/login', { body: { email: `${email}@test.local`, password: 'password123' } });
      tokens[key] = res.body.token;
    }
  });

  afterAll(async () => {
    server?.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  beforeEach(resetData);

  describe('sign-in and access control', () => {
    it('rejects a wrong password and never returns the password hash', async () => {
      const bad = await call('POST', '/auth/login', { body: { email: 'paula@test.local', password: 'nope' } });
      expect(bad.status).toBe(401);
      const good = await call('POST', '/auth/login', { body: { email: 'PAULA@test.local', password: 'password123' } });
      expect(good.status).toBe(200);
      expect(good.body).not.toHaveProperty('password');
    });

    it('upgrades a legacy plain-text password to a hash on login', async () => {
      await User.create({ name: 'Legacy', email: 'legacy@test.local', password: 'oldpassword', role: 'ae' });
      expect((await call('POST', '/auth/login', { body: { email: 'legacy@test.local', password: 'oldpassword' } })).status).toBe(200);
      expect((await User.findOne({ email: 'legacy@test.local' })).password).toMatch(/^scrypt\$/);
      await User.deleteOne({ email: 'legacy@test.local' });
    });

    it('requires a session for every API call', async () => {
      expect((await call('GET', '/events')).status).toBe(401);
    });

    it('lets only the Events Manager verify a payment', async () => {
      const event = await Event.create({ clientName: 'Client A', eventDate: daysFromNow(30), status: 'confirmed' });
      await Payment.create({ eventId: event._id, clientName: 'Client A', totalAmount: 100, downpayment: { amount: 50, proofUploaded: true }, balance: { amount: 50 } });
      for (const role of ['ae', 'ceo', 'staff']) {
        expect((await call('PATCH', `/payments/event/${event._id}/verify`, { as: role, body: { field: 'downpayment' } })).status).toBe(403);
      }
      const ok = await call('PATCH', `/payments/event/${event._id}/verify`, { as: 'manager', body: { field: 'downpayment' } });
      expect(ok.status).toBe(200);
      expect(ok.body.downpayment.status).toBe('verified');
    });

    it('keeps the CEO read-only and staff away from payments', async () => {
      const event = await Event.create({ clientName: 'Client B', status: 'warm' });
      expect((await call('PATCH', `/events/${event._id}/status`, { as: 'ceo', body: { status: 'hot' } })).status).toBe(403);
      expect((await call('GET', '/payments', { as: 'staff' })).status).toBe(403);
      expect((await call('GET', '/payments', { as: 'ceo' })).status).toBe(200);
    });

    it('records the signed-in user in the audit trail, whatever the request claims', async () => {
      const event = await Event.create({ clientName: 'Client C', status: 'warm' });
      await call('PATCH', `/events/${event._id}/follow-up`, { as: 'ae', body: { author: 'Christine', authorRole: 'manager' } });
      const log = await AuditLog.findOne({ action: 'followup.sent' });
      expect(log).toMatchObject({ actorName: 'Miss Paula', actorRole: 'ae' });
    });
  });

  describe('pencil bookings', () => {
    it('starts a three-day hold when a date is pencil-booked', async () => {
      const event = await Event.create({ clientName: 'Client D', eventDate: daysFromNow(40), status: 'hot' });
      const res = await call('PATCH', `/events/${event._id}/status`, { as: 'ae', body: { status: 'pencil' } });
      expect(res.status).toBe(200);
      const held = new Date(res.body.pencilExpiresAt) - new Date(res.body.pencilSetAt);
      expect(held).toBe(3 * DAY);
    });

    it('refuses to pencil-book without a date', async () => {
      const event = await Event.create({ clientName: 'Client E', status: 'hot' });
      expect((await call('PATCH', `/events/${event._id}/status`, { as: 'ae', body: { status: 'pencil' } })).status).toBe(400);
    });

    it('releases an expired hold automatically and frees the date', async () => {
      const eventDate = daysFromNow(30);
      const event = await Event.create({
        clientName: 'Client F', eventDate, status: 'pencil',
        pencilSetAt: daysFromNow(-4), pencilExpiresAt: daysFromNow(-1),
      });
      const day = eventDate.toISOString().slice(0, 10);
      const res = await call('GET', `/events/${event._id}`, { as: 'ae' });
      expect(res.body.status).toBe('warm');
      expect(res.body.pencilReleasedAt).toBeTruthy();
      expect(res.body.notes[0].text).toMatch(/expired/);
      expect((await call('GET', `/events/availability?date=${day}`, { as: 'ae' })).body.available).toBe(true);
      expect(await AuditLog.countDocuments({ action: 'event.pencil_expired' })).toBe(1);
    });

    it('lets the AE extend a hold, adding to the time left', async () => {
      const expires = daysFromNow(1);
      const event = await Event.create({ clientName: 'Client G', eventDate: daysFromNow(30), status: 'pencil', pencilSetAt: daysFromNow(-2), pencilExpiresAt: expires });
      const res = await call('PATCH', `/events/${event._id}/pencil/extend`, { as: 'ae', body: { reason: 'Client abroad' } });
      expect(res.status).toBe(200);
      expect(new Date(res.body.pencilExpiresAt) - expires).toBe(3 * DAY);
      expect(res.body.pencilExtensions).toBe(1);
      expect(res.body.notes[0].text).toMatch(/Client abroad/);
    });
  });

  describe('payments', () => {
    async function seedPayment(tranche) {
      const event = await Event.create({ clientName: 'Client H', eventDate: daysFromNow(30), status: 'confirmed' });
      const payment = await Payment.create({
        eventId: event._id, clientName: 'Client H', totalAmount: 100000,
        downpayment: { amount: 40000, status: 'pending', dueDate: daysFromNow(-2), ...tranche },
        balance: { amount: 60000, status: 'pending', dueDate: daysFromNow(20) },
      });
      return { event, payment };
    }

    it('marks an unpaid tranche overdue once its due date passes', async () => {
      const { event } = await seedPayment({ proofUploaded: false });
      const res = await call('GET', `/payments/event/${event._id}`, { as: 'ae' });
      expect(res.body.downpayment.status).toBe('overdue');
      expect(res.body.balance.status).toBe('pending');
      expect(res.body.history.at(-1).status).toBe('overdue');
    });

    it('does not flag a tranche whose proof is waiting for verification', async () => {
      const { event } = await seedPayment({ proofUploaded: true });
      await runHousekeeping();
      expect((await call('GET', `/payments/event/${event._id}`, { as: 'ae' })).body.downpayment.status).toBe('pending');
    });

    it('lets the manager reject a proof with a note, and the AE re-upload', async () => {
      const { event } = await seedPayment({ proofUploaded: true, proofFileName: 'slip.jpg', dueDate: daysFromNow(5) });
      expect((await call('PATCH', `/payments/event/${event._id}/reject`, { as: 'manager', body: { field: 'downpayment' } })).status).toBe(400);

      const rejected = await call('PATCH', `/payments/event/${event._id}/reject`, {
        as: 'manager', body: { field: 'downpayment', note: 'Amount on slip is wrong' },
      });
      expect(rejected.status).toBe(200);
      expect(rejected.body.downpayment).toMatchObject({ status: 'pending', proofUploaded: false, rejectionNote: 'Amount on slip is wrong', rejectedBy: 'Christine' });
      expect(rejected.body.history.at(-1)).toMatchObject({ status: 'rejected', note: 'Amount on slip is wrong' });

      const reuploaded = await call('PATCH', `/payments/event/${event._id}/upload-proof`, { as: 'ae', body: { field: 'downpayment', fileName: 'slip2.jpg' } });
      expect(reuploaded.body.downpayment).toMatchObject({ proofUploaded: true, rejectionNote: '' });
    });
  });

  describe('add-ons', () => {
    it('adds to and removes from the balance due', async () => {
      const event = await Event.create({ clientName: 'Client I', eventDate: daysFromNow(30), status: 'confirmed' });
      await Payment.create({ eventId: event._id, clientName: 'Client I', totalAmount: 100000, downpayment: { amount: 40000 }, balance: { amount: 60000, dueDate: daysFromNow(20) } });

      const added = await call('POST', `/events/${event._id}/add-ons`, { as: 'ae', body: { name: 'Photo booth', amount: 8500 } });
      expect(added.status).toBe(201);
      let payment = await Payment.findOne({ eventId: event._id });
      expect(payment.totalAmount).toBe(108500);
      expect(payment.balance.amount).toBe(68500);

      await call('DELETE', `/events/${event._id}/add-ons/${added.body.addOns[0]._id}`, { as: 'ae' });
      payment = await Payment.findOne({ eventId: event._id });
      expect(payment.balance.amount).toBe(60000);
    });

    it('refuses add-ons once the balance is verified', async () => {
      const event = await Event.create({ clientName: 'Client J', eventDate: daysFromNow(30), status: 'confirmed' });
      await Payment.create({ eventId: event._id, clientName: 'Client J', totalAmount: 100, downpayment: { amount: 50, status: 'verified' }, balance: { amount: 50, status: 'verified' } });
      expect((await call('POST', `/events/${event._id}/add-ons`, { as: 'ae', body: { name: 'Extra hour', amount: 5000 } })).status).toBe(400);
    });
  });

  describe('event day', () => {
    it('lets on-site staff check in a supplier and log an incident', async () => {
      const event = await Event.create({ clientName: 'Client K', status: 'confirmed', suppliers: [{ role: 'Catering', company: 'La Mesa', contact: '0917' }] });
      const supplierId = event.suppliers[0]._id;
      const checked = await call('PATCH', `/events/${event._id}/suppliers/${supplierId}/check-in`, { as: 'staff', body: { checkedIn: true } });
      expect(checked.body.suppliers[0]).toMatchObject({ checkedInBy: 'Miguel' });
      expect(checked.body.suppliers[0].checkedInAt).toBeTruthy();

      const incident = await call('POST', `/events/${event._id}/incidents`, { as: 'staff', body: { text: 'Generator tripped' } });
      expect(incident.status).toBe(201);
      expect(incident.body.incidents[0]).toMatchObject({ text: 'Generator tripped', reportedBy: 'Miguel' });

      expect((await call('PATCH', `/events/${event._id}/status`, { as: 'staff', body: { status: 'hot' } })).status).toBe(403);
    });
  });

  describe('settings and accounts', () => {
    it('lets only the manager change the reminder window', async () => {
      expect((await call('PUT', '/settings', { as: 'ae', body: { paymentReminderDays: 3 } })).status).toBe(403);
      expect((await call('PUT', '/settings', { as: 'manager', body: { paymentReminderDays: 0 } })).status).toBe(400);
      const res = await call('PUT', '/settings', { as: 'manager', body: { paymentReminderDays: 14 } });
      expect(res.body.paymentReminderDays).toBe(14);
    });

    it('lets the manager add and remove accounts, but never the last manager', async () => {
      const created = await call('POST', '/users', { as: 'manager', body: { name: 'New AE', email: 'new@test.local', role: 'ae', password: 'welcome123' } });
      expect(created.status).toBe(201);
      expect((await call('POST', '/auth/login', { body: { email: 'new@test.local', password: 'welcome123' } })).status).toBe(200);
      expect((await call('DELETE', `/users/${created.body._id}`, { as: 'manager' })).status).toBe(200);

      const me = await User.findOne({ role: 'manager' });
      expect((await call('DELETE', `/users/${me._id}`, { as: 'manager' })).status).toBe(400);
      expect((await call('GET', '/users', { as: 'ae' })).status).toBe(403);
    });
  });
});
