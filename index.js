// Express entry point (Point 8). Run: npm run dev  ->  http://localhost:4000
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const express = require('express');
const cors = require('cors');
const prisma = require('./db');

const app = express();
app.use(cors());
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

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const PORT = process.env.PORT || 4000;
if (require.main === module) app.listen(PORT, () => console.log(`SkyBook backend running on http://localhost:${PORT}`));
module.exports = app;
