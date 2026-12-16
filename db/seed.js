// Seeds categories, products + variants, coupons, users and a few reviews.
// Run with: npm run seed        (wipes catalogue rows first)
const bcrypt = require('bcryptjs');
const { pool, tx } = require('../server/db');

const CATEGORIES = [
  { slug: 'ghee', name: 'Ghee', icon: 'ghee', sort: 1 },
  { slug: 'oil', name: 'Oil', icon: 'oil', sort: 2 },
  { slug: 'atta', name: 'Atta', icon: 'atta', sort: 3 },
  { slug: 'sweetener', name: 'Natural Sweetener', icon: 'sweetener', sort: 4 },
  { slug: 'immunity', name: 'Immunity Support', icon: 'immunity', sort: 5 },
  { slug: 'rice', name: 'Rice', icon: 'rice', sort: 6 },
  { slug: 'breakfast', name: 'Breakfast & Snacks', icon: 'breakfast', sort: 7 },
  { slug: 'grains', name: 'Grain & Pulses', icon: 'grains', sort: 8 },
  { slug: 'spices', name: 'Spices', icon: 'spices', sort: 9 }
];

// [slug, name, category, tagline, badge, concerns, rating, reviews, stock, variants[[label, price, mrp, stock]]]
const PRODUCTS = [
  ['a2-desi-cow-ghee', 'A2 Desi Cow Ghee - Bilona Method', 'ghee', 'Bilona-made | Glyphosate-free', 'Trending', ['wellness'], 4.8, 3094, 120,
    [['500 ml (Glass Jar)', 1890, 2150, 60], ['1000 ml (Glass Bottle)', 3595, 4090, 60]]],
  ['cultured-turmeric-ghee', 'Cultured Turmeric Ghee', 'ghee', 'Lakadong turmeric | Cultured', 'New Launch', ['immunity', 'wellness'], 4.8, 642, 80,
    [['250 g', 855, 995, 80]]],
  ['ashwagandha-ghee', 'Ashwagandha Ghee, Cultured', 'ghee', 'Cultured A2 ghee | Ashwagandha root', null, ['wellness'], 4.7, 318, 70,
    [['250 g', 945, 1090, 70]]],
  ['colostrum-powder', 'Colostrum Powder, Desi Gir Cow', 'ghee', 'First-milking | Freeze-dried', null, ['immunity'], 4.8, 412, 40,
    [['100 g', 1590, 1870, 40]]],
  ['cold-pressed-groundnut-oil', 'Cold-Pressed Groundnut Oil', 'oil', 'Wood-pressed | Unrefined', 'Trending', ['wellness'], 4.7, 588, 90,
    [['1 L', 545, 640, 60], ['5 L', 2450, 2890, 30]]],
  ['virgin-coconut-oil', 'Virgin Coconut Oil', 'oil', 'Cold-pressed | Single origin', null, ['wellness'], 4.6, 341, 85,
    [['500 ml', 425, 499, 85]]],
  ['khapli-wheat-atta', 'Khapli Wheat Atta (Emmer Wheat)', 'atta', 'Low GI | Glyphosate-free', 'Trending', ['low-gi'], 4.8, 2270, 150,
    [['5 kg', 1190, 1390, 70], ['10 kg', 2295, 2690, 80]]],
  ['khapli-multigrain-atta', 'Khapli Multigrain Atta', 'atta', '50% Khapli | 50% Supergrains', null, ['low-gi'], 4.7, 1075, 130,
    [['5 kg', 995, 1150, 60], ['10 kg', 1745, 1990, 70]]],
  ['high-protein-atta', 'High Protein Atta', 'atta', 'Low Gluten | Glyphosate-free', 'New Launch', ['low-gi', 'wellness'], 4.5, 130, 110,
    [['10 kg', 2370, 2690, 110]]],
  ['sprouted-ragi-flour', 'Sprouted Ragi Flour - Nachni Satva', 'atta', 'Sprouted | Calcium rich', null, ['low-gi'], 4.9, 147, 95,
    [['500 g', 459, 540, 95]]],
  ['sugarcane-jaggery-block', 'Sugarcane Jaggery Block', 'sweetener', 'Open pan | No sulphur', null, ['wellness'], 4.6, 441, 200,
    [['500 g', 195, 230, 120], ['1 kg', 369, 440, 80]]],
  ['acacia-honey', 'Acacia Honey, Raw Mono-floral', 'sweetener', 'Raw | Unfiltered | Mono-floral', null, ['wellness'], 4.8, 876, 100,
    [['500 g', 633, 745, 100]]],
  ['wild-forest-honey', 'Wild Forest Honey, Raw', 'sweetener', 'Wild harvest | Never heated', null, ['wellness'], 4.7, 703, 90,
    [['500 g', 545, 640, 90]]],
  ['chyawanprash', 'Chyawanprash, Hand-Made', 'immunity', '40+ herbs | Jaggery sweetened', 'Trending', ['immunity', 'wellness'], 4.8, 412, 75,
    [['500 g', 745, 855, 75]]],
  ['moringa-powder', 'Moringa Leaf Powder', 'immunity', 'Shade-dried | Leaf only', null, ['immunity', 'wellness'], 4.7, 358, 88,
    [['200 g', 275, 330, 88]]],
  ['amla-pickle', 'Amla Pickle, Sun-Cured', 'immunity', '40+ herbs | Certified Glyphosate-Free', 'Winter Special', ['immunity', 'digestive'], 4.7, 287, 65,
    [['500 g', 1120, 1290, 65]]],
  ['low-gi-rice', 'Low GI Rice - Indian Native Aromatic', 'rice', 'Low GI | 6k-50 variety', 'New Launch', ['low-gi'], 4.8, 97, 70,
    [['5 kg', 2145, 2450, 30], ['10 kg', 4095, 4690, 40]]],
  ['crunchy-peanut-butter', 'Crunchy Peanut Butter with Jaggery', 'breakfast', 'Stone-ground | No palm oil', 'Trending', ['wellness'], 4.8, 664, 140,
    [['500 g', 449, 520, 140]]],
  ['creamy-peanut-butter', 'Creamy Peanut Butter', 'breakfast', '100% peanuts | Unsweetened', null, ['wellness'], 4.7, 521, 130,
    [['500 g', 429, 499, 130]]],
  ['truemato-ketchup', 'Truemato Ketchup', 'breakfast', 'No refined sugar | No colour', null, ['wellness'], 4.6, 233, 120,
    [['500 g', 299, 360, 120]]],
  ['khapli-dalia', 'Khapli Wheat Dalia', 'grains', 'Stone-ground | High fibre', null, ['low-gi', 'digestive'], 4.6, 188, 110,
    [['1 kg', 285, 340, 110]]],
  ['unpolished-moong-dal', 'Unpolished Moong Dal', 'grains', 'Unpolished | Single farm', null, ['digestive', 'wellness'], 4.7, 264, 150,
    [['1 kg', 215, 260, 150]]],
  ['lakadong-turmeric', 'Single Origin Lakadong Turmeric Powder', 'spices', '7%+ curcumin | Meghalaya', 'Sale', ['immunity', 'wellness'], 4.8, 251, 160,
    [['150 g', 237, 279, 100], ['500 g', 699, 840, 60]]],
  ['salem-haldi', 'Salem Haldi, Ground Turmeric', 'spices', 'Single district | No fillers', null, ['wellness'], 4.7, 389, 140,
    [['250 g', 495, 580, 140]]],
  ['coriander-mint-sauce', 'Coriander Mint Sauce', 'spices', 'Cold-blended | No colour', null, ['digestive'], 4.7, 176, 90,
    [['250 g', 395, 460, 90]]],
  ['mango-sauce', 'Mango Sauce', 'spices', 'Real mango pulp | No concentrate', null, ['wellness'], 4.6, 198, 95,
    [['250 g', 395, 460, 95]]],
  ['gulkand', 'Gulkand, Rose Petal Preserve', 'spices', 'Sun-cured 30 days | No essence', null, ['digestive', 'wellness'], 4.8, 311, 85,
    [['400 g', 425, 490, 85]]],
  ['lemon-pickle', 'Lemon Pickle, Sun-Cured', 'spices', 'Sun-cured 21 days | No preservatives', null, ['digestive'], 4.8, 592, 100,
    [['300 g', 345, 410, 100]]]
];

const COPY = {
  ghee: {
    description: 'Churned the bilona way from cultured curd — never from malai. Grainy, deeply aromatic and made in small batches from a single herd of free-grazing Gir cows.',
    notes: ['Churned from cultured curd, the traditional bilona way', 'Single-herd Gir cows on open pasture', 'Nothing added: no colour, no essence, no preservatives'],
    ingredients: '100% cow milk fat (A2, Desi Gir).',
    usage: 'For tadka, on hot rotis, in dal, or a spoon straight from the jar.',
    storage: 'Cool, dry place with the lid tight. A dry spoon only. Winter graining is normal.'
  },
  oil: {
    description: 'Wood-pressed in small batches at low temperature, so the oil keeps its natural aroma and nutrients instead of being refined, bleached and deodorised.',
    notes: ['Wood-pressed, never refined', 'No hexane, no bleaching, no deodorising', 'Single-press, batch coded'],
    ingredients: '100% cold-pressed oil.',
    usage: 'Everyday cooking, tempering and dressings. Store away from sunlight.',
    storage: 'Cool, dark shelf. Use within 6 months of opening.'
  },
  atta: {
    description: 'Ancient grains, stone-ground in small lots with the bran intact. No ultra-milling, no maida blended in — the flour behaves differently and tastes like wheat used to.',
    notes: ['Stone-ground in small batches', 'Bran retained, nothing blended in', 'Every lot tested for glyphosate residue'],
    ingredients: 'Whole grain (see pack for the exact blend).',
    usage: 'Needs a softer dough and 20 minutes of rest before rolling.',
    storage: 'Airtight container. Refrigerate in humid months.'
  },
  sweetener: {
    description: 'Made the slow way: open-pan boiling or raw extraction, with nothing added to stretch it. The aroma tells you what is in the jar.',
    notes: ['No sulphur, no chemical clarifiers', 'Raw and unheated where applicable', 'Small-lot production'],
    ingredients: 'See pack for the single ingredient.',
    usage: 'Use as you would sugar or honey — a little goes a long way.',
    storage: 'Airtight; natural products draw moisture from the air.'
  },
  immunity: {
    description: 'Traditional preparations made in small batches with named herbs and no shortcuts — no sugar syrup, no vanaspati, no preservatives.',
    notes: ['Hand-made in small batches', 'Jaggery sweetened, never refined sugar', 'No synthetic preservatives'],
    ingredients: 'See pack for the full herb list.',
    usage: 'A teaspoon in the morning, or in warm milk. Not a substitute for medical treatment.',
    storage: 'Cool, dry place. Dry spoon only.'
  },
  rice: {
    description: 'Native aromatic rice with a genuinely low glycemic index, grown without synthetic inputs and milled gently so the grain stays whole.',
    notes: ['Native variety, single origin', 'Low glycemic index', 'Unpolished, gently milled'],
    ingredients: '100% native aromatic rice.',
    usage: 'Soak 20 minutes, cook 1:2 with water. Absorbs more water than polished rice.',
    storage: 'Airtight container, dry shelf.'
  },
  breakfast: {
    description: 'Everyday breakfast staples with a short ingredient list — stone-ground, small-batch and free of palm oil, refined sugar and synthetic colour.',
    notes: ['Short ingredient list, nothing hidden', 'No palm oil, no refined sugar', 'Small-batch production'],
    ingredients: 'See pack for the exact ingredient list.',
    usage: 'Straight from the jar, on toast, or in smoothies.',
    storage: 'Room temperature. Stir natural separation back in.'
  },
  grains: {
    description: 'Unpolished pulses and stone-ground grains bought directly from farmer partners, cleaned in small lots and packed without polishing agents.',
    notes: ['Unpolished, no oil coating', 'Direct from farmer partners', 'Cleaned and packed in small lots'],
    ingredients: '100% single grain or pulse.',
    usage: 'Rinse well; soak 30 minutes for faster cooking.',
    storage: 'Airtight container with a dry spoon.'
  },
  spices: {
    description: 'Single-origin spices and preserves ground or cooked in small lots, with no colour, no starch fillers and no preservatives.',
    notes: ['Single-origin, named district', 'Ground in small lots', 'No colour, no fillers, no preservatives'],
    ingredients: 'See pack for the full list.',
    usage: 'A quarter teaspoon is usually plenty — bloom in ghee for curries.',
    storage: 'Airtight, away from light. Dry spoon for preserves.'
  }
};

const REVIEWS = [
  ['a2-desi-cow-ghee', 'Ruchi Patel', 'Pune', 5, 'Tastes like the ghee my grandmother made. Grainy, and it actually smells of milk rather than perfume.'],
  ['a2-desi-cow-ghee', 'Arjun Menon', 'Bengaluru', 5, 'Bought the 1 litre glass bottle. No leak, no mess, and the ghee is properly aromatic.'],
  ['khapli-wheat-atta', 'Sravyasri Adepu', 'Hyderabad', 5, 'Switched the whole family to Khapli. Rotis need a softer dough, but nobody wants to go back now.'],
  ['khapli-wheat-atta', 'Neha Kulkarni', 'Mumbai', 4, 'Great flavour, needed a couple of tries to get the dough right.'],
  ['sugarcane-jaggery-block', 'Vikrant Dsolva', 'Mumbai', 5, 'Arrived well packed. Open the box and you can smell the cane — no chemicals at all.'],
  ['lakadong-turmeric', 'Meera Iyer', 'Chennai', 5, 'The colour is intense. A quarter teaspoon is enough for a whole dal.'],
  ['crunchy-peanut-butter', 'Ajinkya R', 'Pune', 5, 'Best organic peanut butter I have tried — natural taste, no palm oil aftertaste.']
];

async function seed() {
  // `node db/seed.js --if-empty` only loads the sample catalogue when the
  // database has no products yet — used on first boot of a hosted demo, so
  // restarts never wipe real orders.
  if (process.argv.includes('--if-empty')) {
    const { rows } = await pool.query('select count(*)::int as n from products');
    if (rows[0].n > 0) {
      console.log(`↷ seed skipped — ${rows[0].n} products already in the database`);
      return;
    }
  }
  await tx(async c => {
    await c.query(`truncate order_items, orders, wishlist, addresses, reviews, variants, products,
      categories, coupons, users, email_outbox restart identity cascade`);

    const catIds = {};
    for (const cat of CATEGORIES) {
      const r = await c.query(
        'insert into categories (slug, name, icon, sort) values ($1,$2,$3,$4) returning id',
        [cat.slug, cat.name, cat.icon, cat.sort]
      );
      catIds[cat.slug] = r.rows[0].id;
    }

    for (const [slug, name, cat, tagline, badge, concerns, rating, reviews, stock, variants] of PRODUCTS) {
      const copy = COPY[cat];
      const def = variants[0];
      const p = await c.query(
        `insert into products
          (slug, name, category_id, price, mrp, weight, rating, reviews, badge, tagline,
           description, notes, ingredients, storage, usage, concerns, stock)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17) returning id`,
        [slug, name, catIds[cat], def[1], def[2], def[0], rating, reviews, badge, tagline,
          copy.description, JSON.stringify(copy.notes), copy.ingredients, copy.storage, copy.usage,
          concerns, stock]
      );
      const pid = p.rows[0].id;
      for (let i = 0; i < variants.length; i++) {
        const [label, price, mrp, vstock] = variants[i];
        await c.query(
          'insert into variants (product_id, label, price, mrp, stock, is_default) values ($1,$2,$3,$4,$5,$6)',
          [pid, label, price, mrp, vstock, i === 0]
        );
      }
    }

    await c.query(`insert into coupons (code, type, value, min_subtotal, active) values
      ('KHAPLI12','pct',12,0,true),
      ('TBIF10','pct',10,3000,true),
      ('FIRST200','flat',200,1499,true),
      ('MEMBER18','pct',18,5000,true)`);

    for (const [slug, name, city, rating, body] of REVIEWS) {
      await c.query(
        'insert into reviews (product_id, name, city, rating, body) select id,$2,$3,$4,$5 from products where slug=$1',
        [slug, name, city, rating, body]
      );
    }

    const adminHash = await bcrypt.hash('Admin@12345', 10);
    const custHash = await bcrypt.hash('Customer@123', 10);
    await c.query(
      `insert into users (name, email, phone, password_hash, role) values
        ('Store Admin','admin@twobrothersindia.com','7406753753',$1,'admin'),
        ('Omi Girl','omi@example.com','9876543210',$2,'customer')`,
      [adminHash, custHash]
    );
  });

  console.log(`✔ seeded ${CATEGORIES.length} categories, ${PRODUCTS.length} products, coupons, users and reviews`);
  console.log('  admin login   : admin@twobrothersindia.com / Admin@12345');
  console.log('  customer login: omi@example.com / Customer@123');
}

seed()
  .then(() => pool.end())
  .catch(err => { console.error('✖ seed failed:', err); process.exit(1); });
