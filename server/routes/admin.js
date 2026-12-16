const express = require('express');
const { q, tx } = require('../db');
const { requireAdmin } = require('../auth');
const { upload } = require('../upload');

const router = express.Router();
router.use(requireAdmin);

const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/* ---------------- dashboard ---------------- */
router.get('/stats', async (_req, res, next) => {
  try {
    const [rev, orders, pending, products, low, customers, top, recent] = await Promise.all([
      q(`select coalesce(sum(total),0) as revenue, count(*)::int as n from orders where status <> 'cancelled'`),
      q(`select count(*)::int as n from orders where created_at > now() - interval '30 days'`),
      q(`select count(*)::int as n from orders where status in ('pending','packed')`),
      q(`select count(*)::int as n from products where active=true`),
      q(`select count(*)::int as n from variants v join products p on p.id=v.product_id where v.stock < 20 and p.active=true`),
      q(`select count(*)::int as n from users where role='customer'`),
      q(`select p.name, sum(oi.qty)::int as units, sum(oi.qty*oi.price) as value
           from order_items oi join products p on p.id=oi.product_id
          group by p.name order by units desc limit 5`),
      q(`select order_no, customer_name, total, status, created_at from orders order by created_at desc limit 8`)
    ]);
    res.json({
      revenue: Number(rev.rows[0].revenue),
      ordersTotal: rev.rows[0].n,
      orders30: orders.rows[0].n,
      pending: pending.rows[0].n,
      products: products.rows[0].n,
      lowStock: low.rows[0].n,
      customers: customers.rows[0].n,
      topProducts: top.rows,
      recentOrders: recent.rows,
      paymentsMode: 'upi-demo',
      upiId: process.env.UPI_ID || 'twobrothersindia@upi',
      paymentWindowMinutes: Number(process.env.PAYMENT_WINDOW_MINUTES || 15),
      emailMode: process.env.SMTP_URL ? 'smtp' : 'outbox',
      taxRate: Number(process.env.TAX_RATE || 5)
    });
  } catch (err) { next(err); }
});

/* ---------------- products ---------------- */
router.get('/products', async (req, res, next) => {
  try {
    const params = [];
    let where = '';
    if (req.query.q) {
      params.push(`%${req.query.q}%`);
      where = `where p.name ilike $1 or p.slug ilike $1`;
    }
    const r = await q(
      `select p.*, c.slug as category_slug, c.name as category_name,
              coalesce((select json_agg(json_build_object('id',v.id,'label',v.label,'price',v.price,
                'mrp',v.mrp,'stock',v.stock,'isDefault',v.is_default) order by v.is_default desc, v.price)
                from variants v where v.product_id=p.id), '[]'::json) as variants
         from products p left join categories c on c.id=p.category_id
         ${where} order by p.created_at desc, p.id desc`,
      params
    );
    res.json({ products: r.rows });
  } catch (err) { next(err); }
});

async function writeVariants(client, productId, variants, fallback) {
  await client.query('delete from variants where product_id=$1', [productId]);
  const list = Array.isArray(variants) && variants.length ? variants : [fallback];
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    await client.query(
      'insert into variants (product_id, label, price, mrp, stock, is_default) values ($1,$2,$3,$4,$5,$6)',
      [productId, String(v.label || 'Default').slice(0, 60), Number(v.price) || 0,
        Number(v.mrp) || Number(v.price) || 0, Math.max(0, Number(v.stock) || 0), i === 0]
    );
  }
}

router.post('/products', async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.name || !String(b.name).trim()) return res.status(400).json({ error: 'Product name is required.' });
    const price = Number(b.price);
    if (!(price > 0)) return res.status(400).json({ error: 'Price must be greater than zero.' });

    const cat = await q('select id from categories where slug=$1', [b.category]);
    if (!cat.rowCount) return res.status(400).json({ error: 'Unknown category.' });

    const slug = slugify(b.slug || b.name);
    const dup = await q('select 1 from products where slug=$1', [slug]);
    if (dup.rowCount) return res.status(409).json({ error: `Slug "${slug}" is already used.` });

    const out = await tx(async client => {
      const r = await client.query(
        `insert into products (slug, name, category_id, price, mrp, weight, badge, tagline, description,
           notes, ingredients, storage, usage, concerns, stock, image, active)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,$17) returning *`,
        [slug, b.name, cat.rows[0].id, price, Number(b.mrp) || price, b.weight || '', b.badge || null,
          b.tagline || '', b.description || '', JSON.stringify(b.notes || []), b.ingredients || '',
          b.storage || '', b.usage || '', b.concerns || [], Number(b.stock) || 0, b.image || null,
          b.active !== false]
      );
      await writeVariants(client, r.rows[0].id, b.variants, {
        label: b.weight || 'Default', price, mrp: Number(b.mrp) || price, stock: Number(b.stock) || 0
      });
      return r.rows[0];
    });
    res.status(201).json({ product: out });
  } catch (err) { next(err); }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const exists = await q('select * from products where id=$1', [id]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Product not found.' });

    const cat = await q('select id from categories where slug=$1', [b.category || exists.rows[0].category_slug]);
    const price = Number(b.price) > 0 ? Number(b.price) : Number(exists.rows[0].price);

    await tx(async client => {
      await client.query(
        `update products set name=$1, category_id=$2, price=$3, mrp=$4, weight=$5, badge=$6, tagline=$7,
           description=$8, notes=$9::jsonb, ingredients=$10, storage=$11, usage=$12, concerns=$13,
           stock=$14, image=$15, active=$16 where id=$17`,
        [b.name || exists.rows[0].name, (cat.rows[0] || {}).id || exists.rows[0].category_id, price,
          Number(b.mrp) || price, b.weight || exists.rows[0].weight, b.badge || null, b.tagline || '',
          b.description || '', JSON.stringify(b.notes || []), b.ingredients || '', b.storage || '',
          b.usage || '', b.concerns || [], Math.max(0, Number(b.stock) || 0),
          b.image === undefined ? exists.rows[0].image : (b.image || null),
          b.active !== false, id]
      );
      if (b.variants) {
        await writeVariants(client, id, b.variants, { label: b.weight || 'Default', price, mrp: price, stock: Number(b.stock) || 0 });
      }
    });
    const r = await q('select * from products where id=$1', [id]);
    res.json({ product: r.rows[0] });
  } catch (err) { next(err); }
});

// Quick stock edit from the products table
router.patch('/products/:id/stock', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const stock = Math.max(0, Number(req.body.stock) || 0);
    const r = await q('update products set stock=$1 where id=$2 returning id, name, stock', [stock, id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Product not found.' });
    // Keep the default variant in step so the storefront shows the same number
    await q(`update variants set stock=$1 where product_id=$2 and is_default=true`, [stock, id]);
    res.json({ product: r.rows[0] });
  } catch (err) { next(err); }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (req.query.hard === '1') {
      await q('delete from products where id=$1', [id]);
      return res.json({ ok: true, deleted: true });
    }
    const r = await q('update products set active=false where id=$1 returning id', [id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Product not found.' });
    res.json({ ok: true, archived: true });
  } catch (err) { next(err); }
});

/* ---------------- orders ---------------- */
router.get('/orders', async (req, res, next) => {
  try {
    const params = [];
    const where = [];
    if (req.query.status && req.query.status !== 'all') { params.push(req.query.status); where.push(`status = $${params.length}`); }
    if (req.query.q) {
      params.push(`%${req.query.q}%`);
      where.push(`(order_no ilike $${params.length} or customer_name ilike $${params.length} or phone ilike $${params.length} or email ilike $${params.length})`);
    }
    const r = await q(
      `select * from orders ${where.length ? 'where ' + where.join(' and ') : ''} order by created_at desc limit 200`,
      params
    );
    const ids = r.rows.map(o => o.id);
    const items = ids.length
      ? await q('select * from order_items where order_id = any($1::int[])', [ids])
      : { rows: [] };
    res.json({ orders: r.rows.map(o => ({ ...o, items: items.rows.filter(i => i.order_id === o.id) })) });
  } catch (err) { next(err); }
});

router.patch('/orders/:id', async (req, res, next) => {
  try {
    const allowed = ['pending', 'packed', 'shipped', 'delivered', 'cancelled'];
    const id = Number(req.params.id);
    const sets = [];
    const params = [];
    if (req.body.status !== undefined) {
      const status = String(req.body.status);
      if (!allowed.includes(status)) return res.status(400).json({ error: 'Unknown status.' });
      params.push(status); sets.push(`status = $${params.length}`);
    }
    if (req.body.payment_status !== undefined) {
      const ps = String(req.body.payment_status);
      if (!['pending', 'paid', 'failed', 'cancelled', 'cod', 'demo'].includes(ps)) {
        return res.status(400).json({ error: 'Unknown payment status.' });
      }
      params.push(ps); sets.push(`payment_status = $${params.length}`);
    }
    if (!sets.length) return res.status(400).json({ error: 'Nothing to update.' });
    params.push(id);
    const r = await q(`update orders set ${sets.join(', ')} where id=$${params.length} returning *`, params);
    if (!r.rowCount) return res.status(404).json({ error: 'Order not found.' });
    res.json({ order: r.rows[0] });
  } catch (err) { next(err); }
});

/* ---------------- coupons ---------------- */
router.get('/coupons', async (_req, res, next) => {
  try {
    const r = await q('select * from coupons order by code');
    res.json({ coupons: r.rows });
  } catch (err) { next(err); }
});

router.post('/coupons', async (req, res, next) => {
  try {
    const code = String(req.body.code || '').toUpperCase().trim();
    const type = req.body.type === 'flat' ? 'flat' : 'pct';
    const value = Number(req.body.value);
    if (!code) return res.status(400).json({ error: 'Code is required.' });
    if (!(value > 0)) return res.status(400).json({ error: 'Value must be greater than zero.' });
    const r = await q(
      'insert into coupons (code, type, value, min_subtotal) values ($1,$2,$3,$4) returning *',
      [code, type, value, Number(req.body.min_subtotal) || 0]
    );
    res.status(201).json({ coupon: r.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'That coupon code already exists.' });
    next(err);
  }
});

router.patch('/coupons/:id', async (req, res, next) => {
  try {
    const r = await q('update coupons set active=$1 where id=$2 returning *', [!!req.body.active, Number(req.params.id)]);
    if (!r.rowCount) return res.status(404).json({ error: 'Coupon not found.' });
    res.json({ coupon: r.rows[0] });
  } catch (err) { next(err); }
});

/* ---------------- product photos ---------------- */
router.post('/upload', (req, res, next) => {
  upload.single('photo')(req, res, err => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file received.' });
    res.status(201).json({ url: '/uploads/' + req.file.filename, size: req.file.size });
  });
});

/* ---------------- emails ---------------- */
router.get('/emails', async (_req, res, next) => {
  try {
    const r = await q('select id, to_email, subject, status, error, created_at from email_outbox order by created_at desc limit 100');
    res.json({ emails: r.rows, mode: process.env.SMTP_URL ? 'smtp' : 'outbox' });
  } catch (err) { next(err); }
});

router.get('/emails/:id', async (req, res, next) => {
  try {
    const r = await q('select * from email_outbox where id=$1', [Number(req.params.id)]);
    if (!r.rowCount) return res.status(404).json({ error: 'Email not found.' });
    res.json({ email: r.rows[0] });
  } catch (err) { next(err); }
});

/* ---------------- customers ---------------- */
router.get('/customers', async (_req, res, next) => {
  try {
    const r = await q(
      `select u.id, u.name, u.email, u.phone, u.created_at,
              count(o.id)::int as orders, coalesce(sum(o.total),0) as spent
         from users u left join orders o on o.user_id = u.id and o.status <> 'cancelled'
        where u.role='customer' group by u.id order by u.created_at desc`
    );
    res.json({ customers: r.rows });
  } catch (err) { next(err); }
});

module.exports = router;
