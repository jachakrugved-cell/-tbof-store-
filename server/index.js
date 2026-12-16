const path = require('path');
const express = require('express');
const { loadEnv } = require('./env');
loadEnv();

const { attachUser } = require('./auth');
const catalog = require('./routes/catalog');
const authRoutes = require('./routes/auth');
const orders = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const checkoutRoutes = require('./routes/checkout');
const { pool } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));
app.use(attachUser);

// Tiny request log — keeps the console readable in production
app.use((req, _res, next) => {
  if (req.path.startsWith('/api')) console.log(`${req.method} ${req.path}`);
  next();
});

app.use('/api', catalog.router);
app.use('/api/auth', authRoutes);
app.use('/api', orders.router);
app.use('/api/admin', adminRoutes);
app.use('/', checkoutRoutes);      // browser redirects: /checkout/success, /checkout/cancel, /checkout/demo
app.use('/api', checkoutRoutes);   // storefront calls: POST /api/checkout/upi, /api/payments/upi/*

app.get('/api/health', async (_req, res) => {
  try {
    const r = await pool.query('select now() as time');
    res.json({ ok: true, db: r.rows[0].time, version: require('../package.json').version });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin.html')));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[error]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Something went wrong.' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Two Brothers store on port ${PORT} — admin at /admin`));
}

module.exports = app;
