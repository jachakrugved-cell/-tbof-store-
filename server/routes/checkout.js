// UPI payment routes (demo).
// Browser pages:  /checkout/upi, /checkout/success, /checkout/failed
// API:            POST /api/checkout/upi  ·  POST /api/payments/upi/{confirm,fail,cancel}
const express = require('express');
const { q } = require('../db');
const {
  paymentPage, confirmUpiPayment, failUpiPayment, cancelUpiPayment
} = require('../payments');

const router = express.Router();
// PUBLIC_URL wins; Render/Railway expose their own public URL, so payment
// return links are correct on a hosted deploy even if PUBLIC_URL is not set.
function originOf(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL;
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL;
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return `${req.protocol}://${req.get('host')}`;
}

async function loadOrder(orderNo) {
  const o = await q('select * from orders where order_no=$1', [orderNo]);
  if (!o.rowCount) return null;
  const items = await q('select name, variant_label, qty, price from order_items where order_id=$1', [o.rows[0].id]);
  return { order: o.rows[0], items: items.rows };
}

// The storefront calls this after creating a UPI order and is sent to the page.
router.post('/checkout/upi', async (req, res, next) => {
  try {
    const orderNo = String(req.body.orderNo || '');
    const found = await loadOrder(orderNo);
    if (!found) return res.status(404).json({ error: 'Order not found.' });
    if (found.order.payment !== 'upi') return res.status(400).json({ error: 'This order is not a UPI order.' });
    res.json({
      mode: 'upi',
      orderNo,
      url: `${originOf(req)}/checkout/upi?order=${encodeURIComponent(orderNo)}`,
      upiId: process.env.UPI_ID || 'twobrothersindia@upi',
      amount: Number(found.order.total),
      expiresAt: found.order.payment_expires_at
    });
  } catch (err) { next(err); }
});

router.get('/checkout/upi', async (req, res, next) => {
  try {
    const found = await loadOrder(String(req.query.order || ''));
    if (!found) return res.status(404).send('Order not found');
    res.type('html').send(await paymentPage(found.order, found.items));
  } catch (err) { next(err); }
});

// Accept both the HTML form post and a JSON call from the app.
const body = [express.urlencoded({ extended: false }), express.json()];

router.post('/payments/upi/confirm', ...body, async (req, res, next) => {
  try {
    const orderNo = String(req.body.order || req.body.orderNo || '');
    const out = await confirmUpiPayment(orderNo, String(req.body.utr || '').trim(), String(req.body.vpa || '').trim());
    if (out.error) {
      if (req.is('application/json')) return res.status(out.status || 400).json({ error: out.error });
      return res.status(out.status || 400).type('html').send(errorPage(out.error, orderNo));
    }
    if (req.is('application/json')) return res.json({ ok: true, orderNo, status: 'paid' });
    res.redirect(`/checkout/success?order=${encodeURIComponent(orderNo)}`);
  } catch (err) { next(err); }
});

router.post('/payments/upi/fail', ...body, async (req, res, next) => {
  try {
    const orderNo = String(req.body.order || '');
    await failUpiPayment(orderNo);
    if (req.is('application/json')) return res.json({ ok: true, status: 'failed' });
    res.redirect(`/checkout/failed?order=${encodeURIComponent(orderNo)}`);
  } catch (err) { next(err); }
});

router.post('/payments/upi/cancel', ...body, async (req, res, next) => {
  try {
    const orderNo = String(req.body.order || '');
    await cancelUpiPayment(orderNo);
    if (req.is('application/json')) return res.json({ ok: true, status: 'cancelled' });
    res.redirect(`/checkout/failed?order=${encodeURIComponent(orderNo)}&reason=cancelled`);
  } catch (err) { next(err); }
});

// Landing pages after a payment attempt — they hand back to the storefront.
router.get('/checkout/success', async (req, res) => {
  const orderNo = String(req.query.order || '');
  const found = await loadOrder(orderNo).catch(() => null);
  const email = found ? encodeURIComponent(found.order.email) : '';
  res.redirect(`/#/order/${encodeURIComponent(orderNo)}?email=${email}&paid=1`);
});

router.get('/checkout/failed', async (req, res) => {
  const orderNo = String(req.query.order || '');
  const found = await loadOrder(orderNo).catch(() => null);
  const email = found ? encodeURIComponent(found.order.email) : '';
  const reason = req.query.reason === 'cancelled' ? 'cancelled' : 'failed';
  res.redirect(`/#/order/${encodeURIComponent(orderNo)}?email=${email}&payment=${reason}`);
});

function errorPage(message, orderNo) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Payment not completed</title>
  <style>body{margin:0;background:#FBF7EF;font-family:Helvetica,Arial,sans-serif;color:#14231C;padding:28px 16px}
  .card{max-width:440px;margin:0 auto;background:#fff;border:1px solid #E6DECD;border-radius:14px;padding:22px}
  h1{font-family:Georgia,serif;font-weight:400;font-size:20px;margin:0 0 8px}
  p{font-size:13.5px;color:#54655B;line-height:1.6}
  a{display:inline-block;margin-top:12px;background:#123D2E;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-size:13.5px;font-weight:600}
  </style></head><body><div class="card">
    <h1>Payment not completed</h1>
    <p>${message}</p>
    <p>Order ${orderNo || ''}</p>
    <a href="/checkout/upi?order=${encodeURIComponent(orderNo || '')}">Try again</a>
  </div></body></html>`;
}

module.exports = router;
