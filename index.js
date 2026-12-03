// Express entry point (Point 8). Run: npm run dev  ->  http://localhost:4000
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const express = require('express');
const cors = require('cors');
const prisma = require('./db');
const { bootstrapAdmin } = require('./utils/adminBootstrap');

const app = express();
const allowedOrigins = process.env.FRONTEND_ORIGIN
  ? process.env.FRONTEND_ORIGIN.split(',').map((o) => o.trim())
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: 'connected' });
  } catch (e) {
    res.status(503).json({
      ok: false,
      db: 'not connected',
      error: String(e.message || e).slice(0, 300),
    });
  }
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api', require('./routes/flights.routes'));
app.use('/api', require('./routes/seats.routes'));
app.use('/api', require('./routes/admin.routes'));
app.use('/api', require('./routes/bookings.routes'));
app.use('/api', require('./routes/payments.routes'));
app.use('/api', require('./routes/checkin.routes'));
app.use('/api', require('./routes/analytics.routes'));
app.use('/api', require('./routes/disruptions.routes'));
app.use('/api', require('./routes/tickets.routes'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const PORT = process.env.PORT || 4000;
const BOOTSTRAP_TIMEOUT_MS = 8000;

async function startServer() {
  let timer;
  try {
    await Promise.race([
      bootstrapAdmin(),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          console.warn(
            `Admin bootstrap timed out after ${BOOTSTRAP_TIMEOUT_MS}ms; continuing server startup.`
          );
          resolve();
        }, BOOTSTRAP_TIMEOUT_MS);
        timer.unref();
      }),
    ]);
  } catch (err) {
    console.error('Unexpected admin bootstrap error:', err);
  } finally {
    if (timer) clearTimeout(timer);
  }

  app.listen(PORT, () =>
    console.log(`SkyBook backend running on http://localhost:${PORT}`)
  );
}

if (require.main === module) {
  startServer();
}

module.exports = app;
