const express = require('express');
const { q, tx } = require('../db');
const { sendOrderConfirmation } = require('../mailer');
const { WINDOW_MIN } = require('../payments');

const router = express.Router();

const FREE_SHIP_ABOVE = Number(process.env.FREE_SHIP_ABOVE || 999);
const SHIPPING_FEE = Number(process.env.SHIPPING_FEE || 79);
// Indian retail prices are quoted GST-inclusive, so tax is shown as a component
// of the amount rather than added on top. Change TAX_RATE in .env if needed.
const TAX_RATE = Number(process.env.TAX_RATE || 5);
const taxComponent = net => Math.round((net * TAX_RATE) / (100 + TAX_RATE));

async function priceCoupon(code, subtotal, client = { query: q }) {
  if (!code) return { coupon: null, discount: 0 };
  const r = await client.query('select * from coupons where upper(code)=upper($1) and active=true', [String(code).trim()]);
  if (!r.rowCount) return { error: 'That coupon code is not valid.' };
  const c = r.rows[0];
  if (subtotal < Number(c.min_subtotal)) {
    return { error: `Coupon ${c.code} needs a minimum order of ₹${Number(c.min_subtotal).toLocaleString('en-IN')}.` };
  }
  const discount = c.type === 'pct'
    ? Math.round(subtotal * Number(c.value) / 100)
    : Math.min(Number(c.value), subtotal);
  return { coupon: c.code, discount, type: c.type, value: Number(c.value) };
}

router.get('/coupons', async (_req, res, next) => {
  try {
    const r = await q('select code, type, value, min_subtotal from coupons where active=true order by value desc');
    res.json({ coupons: r.rows });
  } catch (err) { next(err); }
});

router.post('/coupons/validate', async (req, res, next) => {
  try {
    const subtotal = Number(req.body.subtotal || 0);
    const out = await priceCoupon(req.body.code, subtotal);
    if (out.error) return res.status(400).json({ error: out.error });
    res.json(out);
  } catch (err) { next(err); }
});

function validateCustomer(b) {
  const errors = {};
  const name = String(b.name || '').trim();
  const phone = String(b.phone || '').replace(/\D/g, '');
  const email = String(b.email || '').trim();
  const address = String(b.address || '').trim();
  const city = String(b.city || '').trim();
  const pincode = String(b.pincode || '').replace(/\D/g, '');
  if (name.length < 2) errors.name = 'Please enter your full name.';
  if (phone.length !== 10) errors.phone = 'Enter a 10-digit mobile number.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (address.length < 6) errors.address = 'Enter the full street address.';
  if (city.length < 2) errors.city = 'Enter your city.';
  if (pincode.length !== 6) errors.pincode = 'PIN code must be 6 digits.';
  return { errors, clean: { name, phone, email, address, city, pincode, state: String(b.state || '').trim() } };
}

function orderNo() {
  const d = new Date();
  const stamp = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TBOF-${stamp}-${rand}`;
}

// Create an order. Stock is checked and decremented inside one transaction.
router.post('/orders', async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ error: 'Your basket is empty.' });

    const { errors, clean } = validateCustomer(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Please check the delivery details.', fields: errors });

    // Only two methods are offered: UPI (demo gateway) and cash on delivery.
    const payment = req.body.payment === 'upi' ? 'upi' : 'cod';

    const result = await tx(async client => {
      const lines = [];
      for (const raw of items) {
        const qty = Math.max(1, Math.min(20, Number(raw.qty) || 1));
        const v = await client.query(
          `select v.id as variant_id, v.label, v.price, v.stock, p.id as product_id, p.name, p.active
           from variants v join products p on p.id = v.product_id
           where v.id = $1 for update of v`,
          [Number(raw.variantId)]
        );
        if (!v.rowCount || !v.rows[0].active) {
          const err = new Error('One of the items is no longer available.');
          err.status = 409; throw err;
        }
        const row = v.rows[0];
        if (Number(row.stock) < qty) {
          const err = new Error(`Only ${row.stock} left of ${row.name} (${row.label}).`);
          err.status = 409; throw err;
        }
        lines.push({ ...row, qty });
      }

      const subtotal = lines.reduce((n, l) => n + Number(l.price) * l.qty, 0);
      const cp = await priceCoupon(req.body.coupon, subtotal, client);
      if (cp.error) { const err = new Error(cp.error); err.status = 400; throw err; }
      const discount = cp.discount || 0;
      const shipping = subtotal - discount >= FREE_SHIP_ABOVE ? 0 : SHIPPING_FEE;
      const total = Math.max(0, subtotal - discount + shipping);
      const tax = taxComponent(subtotal - discount);
      // UPI orders wait for the payment confirmation; COD is confirmed immediately.
      const paymentStatus = payment === 'cod' ? 'cod' : 'pending';
      const expiresAt = payment === 'upi' ? new Date(Date.now() + WINDOW_MIN * 60000) : null;

      const o = await client.query(
        `insert into orders (order_no, user_id, customer_name, phone, email, address, city, state, pincode,
                             payment, subtotal, discount, shipping, tax, total, coupon, note,
                             payment_status, payment_expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning *`,
        [orderNo(), req.user ? req.user.id : null, clean.name, clean.phone, clean.email, clean.address,
          clean.city, clean.state, clean.pincode, payment, subtotal, discount, shipping, tax, total,
          cp.coupon, String(req.body.note || '').slice(0, 500), paymentStatus, expiresAt]
      );
      const order = o.rows[0];

      for (const l of lines) {
        await client.query(
          `insert into order_items (order_id, product_id, variant_id, name, variant_label, qty, price)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [order.id, l.product_id, l.variant_id, l.name, l.label, l.qty, l.price]
        );
        await client.query('update variants set stock = stock - $1 where id = $2', [l.qty, l.variant_id]);
        await client.query('update products set stock = greatest(0, stock - $1) where id = $2', [l.qty, l.product_id]);
      }
      return order;
    });

    const items2 = await q('select name, variant_label, qty, price from order_items where order_id=$1', [result.id]);

    // Confirmation email (real SMTP if configured, otherwise stored in email_outbox)
    sendOrderConfirmation(result, items2.rows).catch(err => console.error('[mail]', err.message));

    res.status(201).json({
      order: {
        ...result,
        eta: new Date(Date.now() + 4 * 864e5).toDateString(),
        items: items2.rows,
        needsPayment: result.payment === 'upi' && result.payment_status === 'pending'
      }
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// Look up an order for the confirmation page (order number + email, or the signed-in owner)
router.get('/orders/:orderNo', async (req, res, next) => {
  try {
    const r = await q('select * from orders where order_no=$1', [req.params.orderNo]);
    if (!r.rowCount) return res.status(404).json({ error: 'Order not found.' });
    const order = r.rows[0];
    const owns = req.user && (req.user.id === order.user_id || req.user.role === 'admin');
    const emailOk = req.query.email && String(req.query.email).toLowerCase() === order.email.toLowerCase();
    if (!owns && !emailOk) return res.status(403).json({ error: 'Enter the email used on the order to view it.' });
    const items = await q('select name, variant_label, qty, price from order_items where order_id=$1', [order.id]);
    res.json({ order: { ...order, eta: new Date(new Date(order.created_at).getTime() + 4 * 864e5).toDateString(), items: items.rows } });
  } catch (err) { next(err); }
});

module.exports = { router, FREE_SHIP_ABOVE, SHIPPING_FEE, TAX_RATE };
