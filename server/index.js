import 'dotenv/config';
import { connectDB } from './src/db.js';
import app from './src/app.js';
import { runHousekeeping } from './src/housekeeping.js';

const HOUSEKEEPING_INTERVAL_MS = 10 * 60 * 1000;

const PORT = process.env.PORT || 4000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Soiree Hub API listening on http://localhost:${PORT}`));
    // Expired pencil holds and overdue payments are also caught on every API read;
    // the timer makes sure they are flagged even when nobody has the app open.
    const tick = () => runHousekeeping().catch(err => console.error('Housekeeping failed:', err.message));
    tick();
    setInterval(tick, HOUSEKEEPING_INTERVAL_MS);
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB!:', err.message);
    process.exit(1);
  });
