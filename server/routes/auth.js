const express = require('express');
const { q } = require('../db');
const { setSession, clearSession, hashPassword, checkPassword, requireUser } = require('../auth');

const router = express.Router();
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

    const exists = await q('select 1 from users where email=$1', [email]);
    if (exists.rowCount) return res.status(409).json({ error: 'An account with this email already exists.' });

    const hash = await hashPassword(password);
    const r = await q(
      'insert into users (name, email, phone, password_hash) values ($1,$2,$3,$4) returning id, name, email, phone, role',
      [name, email, phone, hash]
    );
    setSession(res, r.rows[0]);
    res.status(201).json({ user: publicUser(r.rows[0]) });
  } catch (err) { next(err); }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const r = await q('select * from users where email=$1', [email]);
    if (!r.rowCount) return res.status(401).json({ error: 'Email or password is incorrect.' });
    const ok = await checkPassword(password, r.rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: 'Email or password is incorrect.' });
    setSession(res, r.rows[0]);
    res.json({ user: publicUser(r.rows[0]) });
  } catch (err) { next(err); }
});

router.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null });
});

router.patch('/me', requireUser, async (req, res, next) => {
  try {
    const name = String(req.body.name || req.user.name).trim();
    const phone = String(req.body.phone || req.user.phone || '').trim();
    const r = await q('update users set name=$1, phone=$2 where id=$3 returning id, name, email, phone, role',
      [name, phone, req.user.id]);
    res.json({ user: publicUser(r.rows[0]) });
  } catch (err) { next(err); }
});

// Order history for the signed-in customer
router.get('/me/orders', requireUser, async (req, res, next) => {
  try {
    const orders = await q('select * from orders where user_id=$1 order by created_at desc', [req.user.id]);
    const ids = orders.rows.map(o => o.id);
    let items = { rows: [] };
    if (ids.length) {
      items = await q('select * from order_items where order_id = any($1::int[])', [ids]);
    }
    res.json({
      orders: orders.rows.map(o => ({ ...o, items: items.rows.filter(i => i.order_id === o.id) }))
    });
  } catch (err) { next(err); }
});

// Wishlist (synced for signed-in users)
router.get('/me/wishlist', requireUser, async (req, res, next) => {
  try {
    const r = await q('select product_id from wishlist where user_id=$1', [req.user.id]);
    res.json({ ids: r.rows.map(x => x.product_id) });
  } catch (err) { next(err); }
});

router.post('/me/wishlist', requireUser, async (req, res, next) => {
  try {
    const id = Number(req.body.productId);
    if (!id) return res.status(400).json({ error: 'productId required' });
    const exists = await q('select 1 from wishlist where user_id=$1 and product_id=$2', [req.user.id, id]);
    if (exists.rowCount) {
      await q('delete from wishlist where user_id=$1 and product_id=$2', [req.user.id, id]);
    } else {
      await q('insert into wishlist (user_id, product_id) values ($1,$2)', [req.user.id, id]);
    }
    const r = await q('select product_id from wishlist where user_id=$1', [req.user.id]);
    res.json({ ids: r.rows.map(x => x.product_id) });
  } catch (err) { next(err); }
});

module.exports = router;
