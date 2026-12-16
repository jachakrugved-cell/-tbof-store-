const express = require('express');
const { q } = require('../db');

const router = express.Router();

const CONCERNS = [
  { slug: 'low-gi', name: 'Low GI' },
  { slug: 'digestive', name: 'Digestive Support' },
  { slug: 'immunity', name: 'Immunity Support' },
  { slug: 'wellness', name: 'Overall Wellness' }
];

const PRODUCT_SELECT = `
  select p.*, c.slug as category_slug, c.name as category_name,
         coalesce((select json_agg(json_build_object(
             'id', v.id, 'label', v.label, 'price', v.price, 'mrp', v.mrp,
             'stock', v.stock, 'isDefault', v.is_default)
           order by v.is_default desc, v.price asc)
           from variants v where v.product_id = p.id), '[]'::json) as variants
  from products p
  left join categories c on c.id = p.category_id
`;

function shape(row) {
  const variants = row.variants || [];
  const def = variants.find(v => v.isDefault) || variants[0] || null;
  const price = def ? Number(def.price) : Number(row.price);
  const mrp = def ? Number(def.mrp) : Number(row.mrp);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category_slug,
    categoryName: row.category_name,
    price,
    mrp,
    off: mrp > price ? Math.round((1 - price / mrp) * 100) : 0,
    weight: def ? def.label : row.weight,
    rating: Number(row.rating),
    reviews: row.reviews,
    badge: row.badge,
    tagline: row.tagline,
    description: row.description,
    notes: row.notes || [],
    ingredients: row.ingredients,
    storage: row.storage,
    usage: row.usage,
    concerns: row.concerns || [],
    stock: variants.reduce((n, v) => n + Number(v.stock), 0) || row.stock,
    image: row.image || null,
    variants
  };
}

router.get('/bootstrap', async (_req, res, next) => {
  try {
    const cats = await q('select slug, name, icon from categories order by sort');
    const counts = await q(`select c.slug, count(p.id)::int as n from categories c
      left join products p on p.category_id = c.id and p.active = true
      group by c.slug`);
    const nByCat = Object.fromEntries(counts.rows.map(r => [r.slug, r.n]));
    res.json({
      categories: cats.rows.map(c => ({ ...c, count: nByCat[c.slug] || 0 })),
      concerns: CONCERNS,
      announcement: 'ATTA AANDOLAN IS LIVE! 12% off all attas with code KHAPLI12 · Members get 18% off · Aadat se aazadi!',
      freeShippingAbove: Number(process.env.FREE_SHIP_ABOVE || 999),
      shippingFee: Number(process.env.SHIPPING_FEE || 79),
      taxRate: Number(process.env.TAX_RATE || 5),
      payments: ['upi', 'cod'],
      upiId: process.env.UPI_ID || 'twobrothersindia@upi',
      upiName: process.env.UPI_NAME || 'Two Brothers India Farms',
      paymentWindowMinutes: Number(process.env.PAYMENT_WINDOW_MINUTES || 15),
      emailMode: process.env.SMTP_URL ? 'smtp' : 'outbox'
    });
  } catch (err) { next(err); }
});

router.get('/products', async (req, res, next) => {
  try {
    const { category, q: search, sort = 'featured', concern, limit } = req.query;
    const where = ['p.active = true'];
    const params = [];
    if (category) { params.push(category); where.push(`c.slug = $${params.length}`); }
    if (concern) { params.push(concern); where.push(`$${params.length} = any(p.concerns)`); }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(p.name ilike $${params.length} or p.tagline ilike $${params.length} or p.description ilike $${params.length})`);
    }
    const order = {
      'price-asc': 'p.price asc',
      'price-desc': 'p.price desc',
      rating: 'p.rating desc, p.reviews desc',
      discount: '(1 - p.price / nullif(p.mrp,0)) desc',
      newest: 'p.created_at desc',
      featured: 'p.badge is null, p.reviews desc'
    }[sort] || 'p.reviews desc';

    let sql = `${PRODUCT_SELECT} where ${where.join(' and ')} order by ${order}`;
    if (limit) { params.push(Math.min(Number(limit) || 20, 100)); sql += ` limit $${params.length}`; }

    const r = await q(sql, params);
    res.json({ products: r.rows.map(shape), count: r.rows.length });
  } catch (err) { next(err); }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const r = await q(`${PRODUCT_SELECT} where p.slug = $1 and p.active = true`, [req.params.slug]);
    if (!r.rows.length) return res.status(404).json({ error: 'Product not found' });
    const product = shape(r.rows[0]);
    const reviews = await q('select name, city, rating, body, created_at from reviews where product_id=$1 order by created_at desc limit 8', [product.id]);
    const related = await q(
      `${PRODUCT_SELECT} where p.active = true and p.category_id = $1 and p.id <> $2 order by p.reviews desc limit 4`,
      [r.rows[0].category_id, product.id]
    );
    res.json({ product, reviews: reviews.rows, related: related.rows.map(shape) });
  } catch (err) { next(err); }
});

router.get('/reviews', async (_req, res, next) => {
  try {
    const r = await q(`select r.name, r.city, r.rating, r.body, p.name as product from reviews r
      join products p on p.id = r.product_id order by r.rating desc, r.created_at desc limit 12`);
    res.json({ reviews: r.rows });
  } catch (err) { next(err); }
});

module.exports = { router, shape, PRODUCT_SELECT, CONCERNS };
