import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import paymentRoutes from './routes/payments.js';
import calendarNoteRoutes from './routes/calendarNotes.js';
import auditLogRoutes from './routes/auditLogs.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/calendar-notes', calendarNoteRoutes);
app.use('/api/audit-logs', auditLogRoutes);

app.use((err, req, res, next) => {
  if (err.name === 'CastError') {
    return res.status(400).json({ error: `Invalid ${err.path}: "${err.value}"` });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: Object.values(err.errors).map(e => e.message).join('; ') });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
