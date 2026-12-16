/* Two Brothers India Farms — storefront app (talks to the Express API) */
const API = '/api';
const LS_CART = 'tbof_cart_v1';
const LS_WISH = 'tbof_wish_v1';

const state = {
  boot: null,
  me: null,
  cart: {},
  wish: [],
  coupon: null,
  products: [],
  filters: { cat: '', concern: '', q: '', sort: 'featured' },
  slide: 0,
  picksTab: 0,
  concernTab: 0,
  timer: null
};

/* ---------------- helpers ---------------- */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const stars = r => '★★★★★'.slice(0, Math.round(r)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugOf = p => p.slug;

async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    credentials: 'same-origin',
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch (_) { data = {}; }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.fields = data.fields;
    throw err;
  }
  return data;
}

let toastT;
function toast(msg, isErr) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast on' + (isErr ? ' err' : '');
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.className = 'toast'; }, 2600);
}

/* ---------------- storage ---------------- */
function loadCart() {
  try { state.cart = JSON.parse(localStorage.getItem(LS_CART) || '{}'); } catch (_) { state.cart = {}; }
}
function saveCart() {
  try { localStorage.setItem(LS_CART, JSON.stringify(state.cart)); } catch (_) {}
}
function loadWish() {
  try { state.wish = JSON.parse(localStorage.getItem(LS_WISH) || '[]'); } catch (_) { state.wish = []; }
}
function saveWish() {
  try { localStorage.setItem(LS_WISH, JSON.stringify(state.wish)); } catch (_) {}
}

const cartLines = () => Object.values(state.cart).filter(l => l && l.qty > 0);
const cartCount = () => cartLines().reduce((n, l) => n + l.qty, 0);
const subtotal = () => cartLines().reduce((n, l) => n + l.price * l.qty, 0);
const freeAbove = () => (state.boot && state.boot.freeShippingAbove) || 999;
const shipFee = () => (state.boot && state.boot.shippingFee) || 79;

function discountValue() {
  if (!state.coupon) return 0;
  const s = subtotal();
  return state.coupon.type === 'pct'
    ? Math.round(s * state.coupon.value / 100)
    : Math.min(state.coupon.value, s);
}
const shippingValue = () => (subtotal() - discountValue() >= freeAbove() ? 0 : (subtotal() ? shipFee() : 0));
const totalValue = () => Math.max(0, subtotal() - discountValue() + shippingValue());
const taxRate = () => (state.boot && state.boot.taxRate) || 5;
const taxValue = () => Math.round(((subtotal() - discountValue()) * taxRate()) / (100 + taxRate()));

function syncBadges() {
  const c = $('#cartCount'), w = $('#wishCount');
  const n = cartCount();
  c.textContent = n; c.style.display = n ? 'grid' : 'none';
  w.textContent = state.wish.length; w.style.display = state.wish.length ? 'grid' : 'none';
}

/* ---------------- pack art ---------------- */
const CAT_CLASS = {
  ghee: 'pk-ghee', oil: 'pk-oil', atta: 'pk-atta', sweetener: 'pk-sweetener',
  immunity: 'pk-immunity', rice: 'pk-rice', breakfast: 'pk-breakfast',
  grains: 'pk-grains', spices: 'pk-spices'
};
const catClass = c => CAT_CLASS[c] || 'pk-atta';
const shortName = n => String(n).replace(/\s*[-–—]\s*.*$/, '').replace(/,.*$/, '');

function jar(name, weight) {
  return `<div class="jar"><span class="pb">Two Brothers</span><span class="pn">${esc(shortName(name))}</span><span class="pband">${esc(weight || '')}</span></div>`;
}
function pack(p, weight) {
  if (p.image) {
    return `<div class="pack ${catClass(p.category)}"><img class="photo" src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>`;
  }
  return `<div class="pack ${catClass(p.category)}">${jar(p.name, weight || p.weight)}</div>`;
}

const ICONS = {
  ghee: '<path d="M6 9h12l-1 9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/><path d="M8 9c0-2 1.5-3 4-3s4 1 4 3"/><path d="M14 3l4-1.5"/>',
  oil: '<path d="M10 2h4v4l2 3v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3z"/><path d="M9 14c1 2 3 2 4 0"/>',
  atta: '<path d="M6 8h12l1 11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M6 8c0-2 2.7-3.5 6-3.5S18 6 18 8"/><path d="M12 12v5M10 14l2-2 2 2"/>',
  sweetener: '<rect x="4" y="6" width="5" height="7" rx="1"/><rect x="10" y="6" width="5" height="7" rx="1"/><rect x="16" y="6" width="5" height="7" rx="1"/><path d="M3 15h19l-2 4H5z"/>',
  immunity: '<path d="M8 5h8v3l1.5 12a1.5 1.5 0 0 1-1.5 1.6H8A1.5 1.5 0 0 1 6.5 20L8 8z"/><circle cx="10.5" cy="14" r="2"/><circle cx="14" cy="16.5" r="1.6"/>',
  rice: '<path d="M6 8h12l1 11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M6 8c0-2 2.7-3.5 6-3.5S18 6 18 8"/><path d="M12 11v6M10 13h4"/>',
  breakfast: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c0-1.5 1-2.5 2.5-2.5"/><path d="M15 3l2 4"/>',
  grains: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><circle cx="9" cy="14" r="1"/><circle cx="12" cy="15.5" r="1"/><circle cx="15" cy="14" r="1"/>',
  spices: '<path d="M5 12h9a5 5 0 0 1-9 0z"/><path d="M14 6l5 12"/><path d="M7 12c0-3 1.5-5 4-5"/>'
};
const catIcon = slug => `<svg viewBox="0 0 24 24">${ICONS[slug] || ICONS.atta}</svg>`;

/* ---------------- drawers / sheets ---------------- */
function openDrawer(id) {
  $('#' + id).classList.add('on');
  $('#overlay').classList.add('on');
  document.body.style.overflow = 'hidden';
}
function closeAll() {
  $$('.drawer, .sheet').forEach(el => el.classList.remove('on'));
  $('#overlay').classList.remove('on');
  document.body.style.overflow = '';
}
function openCart() { renderCart(); openDrawer('cartDrawer'); }

/* ---------------- cart operations ---------------- */
function addToCart(product, variantId, qty) {
  const v = (product.variants || []).find(x => String(x.id) === String(variantId)) || (product.variants || [])[0];
  if (!v) return toast('That option is unavailable', true);
  const key = String(v.id);
  const line = state.cart[key] || {
    variantId: v.id, productId: product.id, slug: product.slug, name: product.name,
    label: v.label, price: Number(v.price), mrp: Number(v.mrp), category: product.category, qty: 0
  };
  line.qty = Math.min(20, line.qty + (qty || 1));
  line.price = Number(v.price);
  line.mrp = Number(v.mrp);
  line.label = v.label;
  state.cart[key] = line;
  saveCart(); syncBadges(); renderCart();
  toast(`${product.name} added to basket`);
  openCart();
}
function setQty(key, qty) {
  if (!state.cart[key]) return;
  if (qty <= 0) delete state.cart[key];
  else state.cart[key].qty = Math.min(20, qty);
  saveCart(); syncBadges(); renderCart();
  const path = location.hash.replace(/^#/, '').split('?')[0];
  if (path === '/cart' || path === '/checkout') render();
}

/* ---------------- wishlist ---------------- */
async function toggleWish(product) {
  const i = state.wish.indexOf(product.id);
  if (i > -1) { state.wish.splice(i, 1); toast('Removed from wishlist'); }
  else { state.wish.push(product.id); toast('Saved to wishlist'); }
  saveWish(); syncBadges();
  if (state.me) {
    try { await api('/auth/me/wishlist', { method: 'POST', body: { productId: product.id } }); } catch (_) {}
  }
  render();
}

/* ---------------- router ---------------- */
function route() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path: path || '/', params: new URLSearchParams(qs || '') };
}

async function render() {
  const r = route();
  const app = $('#app');
  closeAll();
  markNav(r.path);
  try {
    if (r.path === '/') app.innerHTML = await viewHome();
    else if (r.path === '/shop') app.innerHTML = await viewShop();
    else if (r.path.startsWith('/shop/')) {
      state.filters.cat = r.path.split('/')[2];
      app.innerHTML = await viewShop();
    }
    else if (r.path.startsWith('/p/')) app.innerHTML = await viewProduct(r.path.split('/')[2]);
    else if (r.path === '/cart') app.innerHTML = viewCart();
    else if (r.path === '/checkout') app.innerHTML = viewCheckout();
    else if (r.path === '/account') app.innerHTML = await viewAccount();
    else if (r.path === '/wishlist') app.innerHTML = await viewWishlist();
    else if (r.path.startsWith('/order/')) app.innerHTML = await viewOrder(r.path.split('/')[2], r.params.get('email'));
    else if (PAGES[r.path.slice(1)]) app.innerHTML = viewStatic(r.path.slice(1));
    else app.innerHTML = `<div class="wrap empty"><h1>Page not found</h1><p><a class="link" href="#/">Back to the shop</a></p></div>`;
  } catch (err) {
    app.innerHTML = `<div class="wrap empty"><h2>Could not load this page</h2><p class="muted">${esc(err.message)}</p><a class="btn btn-primary" href="#/">Try the home page</a></div>`;
  }
  window.scrollTo(0, 0);
  bind();
}

function markNav(path) {
  $$('.bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.nav === path || (path.startsWith('/p/') && a.dataset.nav === '/shop')));
  $$('#navLinks a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + path));
}

/* ---------------- shared partials ---------------- */
function card(p) {
  const wished = state.wish.includes(p.id);
  const badgeCls = p.badge === 'Sale' ? 'sale' : (p.badge === 'New Launch' ? 'new' : '');
  const badge = p.badge ? `<span class="badge ${badgeCls}">${esc(p.badge)}</span>` : '';
  const opts = (p.variants || []).map((v, i) => `<option value="${v.id}" data-price="${v.price}" data-mrp="${v.mrp}" ${i === 0 ? 'selected' : ''}>${esc(v.label)}${v.stock <= 0 ? ' — sold out' : ''}</option>`).join('');
  return `<article class="card" data-product="${p.id}">
    ${badge}
    <button class="wish ${wished ? 'on' : ''}" aria-label="Save ${esc(p.name)}" onclick="onWish(${p.id})">${wished ? '♥' : '♡'}</button>
    <a href="#/p/${p.slug}">${pack(p)}</a>
    <div class="card-body">
      <h3><a href="#/p/${p.slug}">${esc(p.name)}</a></h3>
      <div class="tag">${esc(p.tagline || '')}</div>
      <div class="rate"><span class="stars">${stars(p.rating)}</span> ${p.rating} · ${Number(p.reviews).toLocaleString('en-IN')} Reviews</div>
      <div class="price"><b class="p-price">${inr(p.price)}</b><s class="p-mrp">${inr(p.mrp)}</s>${p.off ? `<span class="off">${p.off}% off</span>` : ''}</div>
      ${opts ? `<select class="variant" onchange="onVariant(this, ${p.id})">${opts}</select>` : ''}
      <button class="add-btn" onclick="onAdd(${p.id}, this)">Add to cart</button>
    </div>
  </article>`;
}

function productById(id) {
  return state.products.find(p => p.id === Number(id));
}
window.onAdd = function (productId, btn) {
  const cardEl = btn.closest('.card');
  const sel = cardEl ? cardEl.querySelector('.variant') : null;
  const variantId = sel ? sel.value : null;
  const p = productById(productId) || (window.__lastProduct && window.__lastProduct.id === productId ? window.__lastProduct : null);
  if (!p) return toast('Please refresh and try again', true);
  addToCart(p, variantId, 1);
};
window.onVariant = function (sel, productId) {
  const cardEl = sel.closest('.card');
  const opt = sel.selectedOptions[0];
  const price = Number(opt.dataset.price), mrp = Number(opt.dataset.mrp);
  cardEl.querySelector('.p-price').textContent = inr(price);
  cardEl.querySelector('.p-mrp').textContent = inr(mrp);
  const offEl = cardEl.querySelector('.off');
  if (offEl) {
    const off = mrp > price ? Math.round((1 - price / mrp) * 100) : 0;
    offEl.textContent = off ? off + '% off' : '';
  }
};
window.onWish = function (productId) {
  const p = productById(productId) || (window.__lastProduct && window.__lastProduct.id === productId ? window.__lastProduct : null);
  if (p) toggleWish(p);
};

/* ---------------- home ---------------- */
const SLIDES = [
  {
    kicker: 'Atta Aandolan',
    pills: ['12% OFF', '18% OFF members'],
    title: 'Mamooli Atte Ki <em>Aadat Se Aazadi!</em>',
    sub: 'Ancient grains · no ultra-milling · nutrient loaded. Khapli, multigrain and high-protein attas, stone-ground in small lots.',
    cta: { label: 'Shop attas', href: '#/shop/atta' },
    bg: '#F5EBD3'
  },
  {
    kicker: 'Bilona ghee',
    pills: ['Bestseller'],
    title: 'Ghee churned from curd, <em>never from malai.</em>',
    sub: 'Single-herd Gir cows, cultured curd, wooden churn. Grainy, aromatic and tested for glyphosate in every lot.',
    cta: { label: 'Shop ghee', href: '#/shop/ghee' },
    bg: '#F3E3C6'
  },
  {
    kicker: 'Good food, backed by proof',
    pills: ['Lab tested'],
    title: 'Clean staples with the <em>reports on the pack.</em>',
    sub: 'Lakadong turmeric, raw honey, cold-pressed oils and unpolished dals — named farms, named districts, no fillers.',
    cta: { label: 'Shop all', href: '#/shop' },
    bg: '#E9EEDD'
  }
];

async function viewHome() {
  const [top, newLaunch, spices] = await Promise.all([
    api('/products?sort=rating&limit=8'),
    api('/products?sort=newest&limit=8'),
    api('/products?category=spices&limit=8')
  ]);
  const all = [...top.products, ...newLaunch.products, ...spices.products];
  all.forEach(p => { if (!state.products.find(x => x.id === p.id)) state.products.push(p); });
  const reviews = await api('/reviews').catch(() => ({ reviews: [] }));
  const byConcern = await Promise.all(
    (state.boot.concerns || []).map(c => api('/products?concern=' + c.slug + '&limit=4').catch(() => ({ products: [] })))
  );
  byConcern.forEach(r => r.products.forEach(p => { if (!state.products.find(x => x.id === p.id)) state.products.push(p); }));

  const spotlight = top.products[0] || all[0];
  const tabSets = [
    { name: 'Most Loved', cls: '', items: top.products.slice(0, 4) },
    { name: 'Special Farm Picks', cls: 'pink', items: newLaunch.products.slice(0, 4) },
    { name: 'Spices & Sauces', cls: 'orange', items: spices.products.slice(0, 4) }
  ];

  return `
  <div class="hero" id="hero" style="background:${SLIDES[0].bg}">
    ${SLIDES.map((s, i) => `
      <div class="slide ${i === 0 ? 'on' : ''}" data-slide="${i}">
        <div class="wrap slide-inner">
          <div>
            <div class="row" style="margin:0 0 8px">${s.pills.map((x, j) => `<span class="pill ${j ? 'dark' : ''}">${esc(x)}</span>`).join('')}</div>
            <div class="kicker">${esc(s.kicker)}</div>
            <h1>${s.title}</h1>
            <p>${esc(s.sub)}</p>
            <div class="row">
              <a class="btn btn-primary" href="${s.cta.href}">${esc(s.cta.label)}</a>
              <a class="btn btn-ghost" href="#/shop">Shop all products</a>
            </div>
          </div>
          <div class="hero-packs" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            ${(top.products.slice(i, i + 2)).map(p => `<a href="#/p/${p.slug}">${pack(p)}</a>`).join('')}
          </div>
        </div>
      </div>`).join('')}
    <div class="hero-dots">${SLIDES.map((_, i) => `<button data-dot="${i}" class="${i === 0 ? 'on' : ''}" aria-label="Slide ${i + 1}"></button>`).join('')}</div>
  </div>

  <div class="press">
    <div class="press-inner">
      <span>The Economic Times</span><span>YourStory</span><span>Mint</span><span>Vogue</span>
      <span>GQ</span><span>Hindustan Times</span><span>The Hindu</span><span>Forbes India</span>
      <span>The Economic Times</span><span>YourStory</span><span>Mint</span><span>Vogue</span>
      <span>GQ</span><span>Hindustan Times</span><span>The Hindu</span><span>Forbes India</span>
    </div>
  </div>

  <section>
    <div class="wrap">
      <div class="sec-head center" style="flex-direction:column;align-items:center">
        <h2>Top Picks For You</h2>
      </div>
      <div class="tabs" id="picksTabs">
        ${tabSets.map((t, i) => `<button class="tab ${t.cls} ${i === 0 ? 'on' : ''}" data-pick="${i}">${esc(t.name)}</button>`).join('')}
      </div>
      ${tabSets.map((t, i) => `<div class="grid" data-pickset="${i}" style="${i ? 'display:none' : ''}">${t.items.map(card).join('')}</div>`).join('')}
      <div class="center" style="margin-top:16px"><a class="viewall" href="#/shop">View all products →</a></div>
    </div>
  </section>

  <div class="trust">
    <div class="wrap trust-grid">
      <div class="trust-item"><span class="seal">GLYPHO<br>SATE<br>FREE</span><div><b>Glyphosate residue free</b><span>Independently tested and certified free from glyphosate, banned in 20+ countries.</span></div></div>
      <div class="trust-item"><span class="seal">GMP<br>CERT<br>IFIED</span><div><b>GMP certified facility</b><span>Internationally recognised standards for cleanliness, safety and quality.</span></div></div>
      <div class="trust-item"><span class="seal">FSSC<br>22000</span><div><b>FSSC 22000</b><span>Global food safety certification covering processes, ingredients and packaging.</span></div></div>
    </div>
  </div>

  <section>
    <div class="wrap">
      <div class="sec-head center" style="flex-direction:column;align-items:center">
        <h2>Shop By Concern</h2>
      </div>
      <div class="tabs" id="concernTabs">
        ${(state.boot.concerns || []).map((c, i) => `<button class="tab ${i === 0 ? 'on' : ''}" data-concern-tab="${i}">${esc(c.name)}</button>`).join('')}
      </div>
      ${byConcern.map((r, i) => `<div class="grid" data-concern-set="${i}" style="${i ? 'display:none' : ''}">${r.products.map(card).join('') || '<p class="muted">Nothing in this concern yet.</p>'}</div>`).join('')}
      <div class="center" style="margin-top:16px"><a class="viewall" href="#/shop">View all products →</a></div>
    </div>
  </section>

  <section style="padding-top:0">
    <div class="wrap">
      <div class="sec-head center" style="flex-direction:column;align-items:center"><h2>Spotlight</h2></div>
      <div class="spot">
        <a href="#/p/${spotlight.slug}">${pack(spotlight)}</a>
        <div class="spot-copy">
          <div class="eyebrow">This week</div>
          <h3>${esc(spotlight.name)}</h3>
          <p>${esc(spotlight.description || '')}</p>
          <div class="rate"><span class="stars">${stars(spotlight.rating)}</span> ${spotlight.rating} · ${Number(spotlight.reviews).toLocaleString('en-IN')} reviews</div>
          <div class="price"><b>${inr(spotlight.price)}</b> <s>${inr(spotlight.mrp)}</s></div>
          <div class="row" style="display:flex;gap:8px;margin-top:6px">
            <a class="btn btn-primary" href="#/p/${spotlight.slug}">View product</a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section style="padding-top:0">
    <div class="wrap">
      <div class="sec-head"><div><h2>What customers say</h2><p>Verified reviews from people who reorder.</p></div></div>
      <div class="tgrid">
        ${(reviews.reviews || []).slice(0, 3).map(r => `
          <div class="tcard">
            <div class="stars" style="margin-bottom:8px">${stars(r.rating)}</div>
            <p>“${esc(r.body)}”</p>
            <div class="who"><span class="avatar">${esc((r.name || '?')[0])}</span><div><b>${esc(r.name)}</b><span>${esc(r.city || 'India')} · verified buyer</span></div></div>
          </div>`).join('')}
      </div>
    </div>
  </section>

  <section style="padding-top:0">
    <div class="wrap">
      <div class="farmers">
        <div class="eyebrow" style="color:#C79A3A">We are farmers</div>
        <h2>Growing honest food with love &amp; care</h2>
        <p>1,800+ farmer partners, named districts, published prices. From the soil of India — a brand film by Two Brothers India Farms.</p>
        <button class="play" onclick="toast('Video player placeholder — drop in your brand film here')">▶ Watch the film · 2:14</button>
      </div>
    </div>
  </section>

  <section style="padding-top:0">
    <div class="wrap">
      <div class="news">
        <div class="eyebrow">Thoughtfully crafted food</div>
        <h2>Subscribe for special offers and new harvests</h2>
        <form onsubmit="event.preventDefault();this.reset();toast('Thanks — you are on the list')">
          <input type="email" placeholder="Your e-mail" required aria-label="Email">
          <button class="btn btn-primary" type="submit">→</button>
        </form>
      </div>
    </div>
  </section>`;
}

/* ---------------- shop ---------------- */
async function viewShop() {
  const f = state.filters;
  const qs = new URLSearchParams();
  if (f.cat) qs.set('category', f.cat);
  if (f.concern) qs.set('concern', f.concern);
  if (f.q) qs.set('q', f.q);
  if (f.sort) qs.set('sort', f.sort);
  const data = await api('/products?' + qs.toString());
  data.products.forEach(p => { if (!state.products.find(x => x.id === p.id)) state.products.push(p); });

  const activeCat = (state.boot.categories || []).find(c => c.slug === f.cat);
  const title = f.q ? `Results for “${esc(f.q)}”` : activeCat ? activeCat.name : 'Shop all products';

  return `
  <div class="wrap">
    <div class="shop-head">
      <div>
        <div class="muted" style="font-size:12px"><a href="#/">Home</a> / ${activeCat ? esc(activeCat.name) : 'Shop'}</div>
        <h1>${title}</h1>
        <div class="muted" style="font-size:12.5px">${data.count} product${data.count === 1 ? '' : 's'} · free shipping above ${inr(freeAbove())}</div>
      </div>
      <select onchange="setSort(this.value)" aria-label="Sort">
        ${[['featured', 'Featured'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['rating', 'Top rated'], ['discount', 'Biggest saving'], ['newest', 'Newest']]
          .map(([v, t]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
    </div>

    <div class="toolbar">
      <button onclick="openFilterSheet()"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 6h16l-6 7v6l-4 2v-8z"/></svg> Filters</button>
      <button onclick="openSortSheet()"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7h10M4 12h7M4 17h4M17 7v10M14 14l3 3 3-3"/></svg> Sort</button>
    </div>

    <div class="shop-layout">
      <aside class="sidebar">
        <h4>Categories</h4>
        <ul>
          <li><a href="${shopHash({ cat: '', concern: '' })}" class="${!f.cat ? 'on' : ''}">All products <span>${(state.boot.categories || []).reduce((n, c) => n + c.count, 0)}</span></a></li>
          ${(state.boot.categories || []).map(c => `<li><a href="${shopHash({ cat: c.slug, concern: '' })}" class="${f.cat === c.slug ? 'on' : ''}">${esc(c.name)} <span>${c.count}</span></a></li>`).join('')}
        </ul>
        <h4>Concerns</h4>
        <ul>
          ${(state.boot.concerns || []).map(c => `<li><a href="${shopHash({ concern: c.slug, cat: '' })}" class="${f.concern === c.slug ? 'on' : ''}">${esc(c.name)}</a></li>`).join('')}
        </ul>
      </aside>

      <div>
        ${(f.cat || f.concern || f.q) ? `<div class="chips">
          ${f.cat ? `<button class="chip on" onclick="setFilter('cat','')">${esc(activeCat ? activeCat.name : f.cat)} ✕</button>` : ''}
          ${f.concern ? `<button class="chip on" onclick="setFilter('concern','')">${esc(((state.boot.concerns || []).find(c => c.slug === f.concern) || {}).name || f.concern)} ✕</button>` : ''}
          ${f.q ? `<button class="chip on" onclick="setFilter('q','')">“${esc(f.q)}” ✕</button>` : ''}
        </div>` : ''}
        ${data.count ? `<div class="grid">${data.products.map(card).join('')}</div>`
          : `<div class="empty"><h2>Nothing matched that</h2><p>Try “ghee”, “atta”, “honey” or “turmeric”.</p><a class="btn btn-primary" href="#/shop">See all products</a></div>`}
      </div>
    </div>
  </div>`;
}

function shopHash(over) {
  const f = Object.assign({}, state.filters, over || {});
  const qs = new URLSearchParams();
  if (f.cat) qs.set('cat', f.cat);
  if (f.concern) qs.set('concern', f.concern);
  if (f.q) qs.set('q', f.q);
  if (f.sort && f.sort !== 'featured') qs.set('sort', f.sort);
  const s = qs.toString();
  return '#/shop' + (s ? '?' + s : '');
}
function goShop(over) {
  const h = shopHash(over);
  if (location.hash === h) render();
  else location.hash = h;
}
window.setSort = function (v) { goShop({ sort: v }); };
window.setFilter = function (k, v) { goShop({ [k]: v }); };
function openFilterSheet() {
  const f = state.filters;
  $('#filterBody').innerHTML = `
    <h4>Category</h4>
    <div class="opt"><input type="radio" name="fcat" value="" ${!f.cat ? 'checked' : ''}> <span>All products</span></div>
    ${(state.boot.categories || []).map(c => `<div class="opt"><input type="radio" name="fcat" value="${c.slug}" ${f.cat === c.slug ? 'checked' : ''}> <span>${esc(c.name)} (${c.count})</span></div>`).join('')}
    <h4>Shop by concern</h4>
    <div class="opt"><input type="radio" name="fconcern" value="" ${!f.concern ? 'checked' : ''}> <span>Any</span></div>
    ${(state.boot.concerns || []).map(c => `<div class="opt"><input type="radio" name="fconcern" value="${c.slug}" ${f.concern === c.slug ? 'checked' : ''}> <span>${esc(c.name)}</span></div>`).join('')}`;
  openDrawer('filterSheet');
}
function openSortSheet() {
  const opts = [['featured', 'Featured'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['rating', 'Top rated'], ['discount', 'Biggest saving'], ['newest', 'Newest']];
  $('#sortBody').innerHTML = opts.map(([v, t]) => `<div class="opt"><input type="radio" name="fsort" value="${v}" ${state.filters.sort === v ? 'checked' : ''}> <span>${t}</span></div>`).join('');
  openDrawer('sortSheet');
}
window.applyFilters = function () {
  const cat = (document.querySelector('input[name=fcat]:checked') || {}).value || '';
  const concern = (document.querySelector('input[name=fconcern]:checked') || {}).value || '';
  closeAll();
  goShop({ cat, concern });
};
window.clearFilters = function () {
  closeAll();
  state.filters = { cat: '', concern: '', q: '', sort: 'featured' };
  goShop({ cat: '', concern: '', q: '', sort: 'featured' });
};
document.addEventListener('change', e => {
  if (e.target.name === 'fsort') { closeAll(); goShop({ sort: e.target.value }); }
});

/* ---------------- product page ---------------- */
async function viewProduct(slug) {
  const data = await api('/products/' + slug);
  const p = data.product;
  window.__lastProduct = p;
  if (!state.products.find(x => x.id === p.id)) state.products.push(p);
  data.related.forEach(r => { if (!state.products.find(x => x.id === r.id)) state.products.push(r); });
  const wished = state.wish.includes(p.id);
  const def = p.variants.find(v => v.isDefault) || p.variants[0];
  const tags = ['Front', 'Label', 'Spoon', 'Pack'];

  return `
  <div class="wrap">
    <div class="muted" style="font-size:12px;padding-top:14px">
      <a href="#/">Home</a> / <a href="#/shop/${p.category}">${esc(p.categoryName || 'Shop')}</a> / ${esc(p.name)}
    </div>
    <div class="pdp">
      <div class="gallery">
        ${p.image
          ? `<div class="pack ${catClass(p.category)}" style="aspect-ratio:1/1"><img class="photo" src="${esc(p.image)}" alt="${esc(p.name)}"></div>`
          : `<div class="pack ${catClass(p.category)}" style="aspect-ratio:1/1">${jar(p.name, def.label)}</div>`}
        <div class="thumbs">
          ${tags.map((t, i) => `<div class="pack ${catClass(p.category)} ${i === 0 ? 'on' : ''}" onclick="document.querySelectorAll('.thumbs .pack').forEach(e=>e.classList.remove('on'));this.classList.add('on')">${jar(p.name, i === 0 ? def.label : t)}</div>`).join('')}
        </div>
      </div>
      <div>
        ${p.badge ? `<span class="badge" style="position:static;display:inline-block;border-radius:999px;padding:4px 11px;margin-bottom:6px">${esc(p.badge)}</span>` : ''}
        <h1>${esc(p.name)}</h1>
        <div class="rate"><span class="stars">${stars(p.rating)}</span> ${p.rating} · ${Number(p.reviews).toLocaleString('en-IN')} verified reviews</div>
        <div class="price" style="margin:10px 0 4px">
          <b id="pdpPrice">${inr(def.price)}</b>
          <s id="pdpMrp">${inr(def.mrp)}</s>
          <span class="save-tag" id="pdpSave">Save ${inr(def.mrp - def.price)}</span>
        </div>
        <div class="muted" style="font-size:12.5px">${esc(def.label)} · inclusive of all taxes · free shipping above ${inr(freeAbove())}</div>
        <p style="margin:14px 0 0;font-size:14px;color:var(--ink-soft)">${esc(p.description || '')}</p>

        <div class="variant-pick" id="variantPick">
          ${p.variants.map((v, i) => `<button class="${i === 0 ? 'on' : ''}" data-variant="${v.id}" data-price="${v.price}" data-mrp="${v.mrp}" data-label="${esc(v.label)}" ${v.stock <= 0 ? 'disabled' : ''} onclick="pickVariant(this)">${esc(v.label)}${v.stock <= 0 ? ' · sold out' : ''}</button>`).join('')}
        </div>

        <div class="buy-row">
          <div class="qty"><button aria-label="Decrease quantity" onclick="stepQty(-1)">−</button><span id="qtyVal" aria-live="polite">1</span><button aria-label="Increase quantity" onclick="stepQty(1)">+</button></div>
          <button class="btn btn-primary" onclick="pdpAdd(false)">Add to basket</button>
          <button class="btn btn-terra" onclick="pdpAdd(true)">Buy now</button>
        </div>
        <button class="btn btn-ghost btn-block" onclick="onWish(${p.id})">${wished ? '♥ Saved to wishlist' : '♡ Save for later'}</button>

        <div class="assure">
          <div><span>✓</span><span>Glyphosate-free lot report on the pack</span></div>
          <div><span>✓</span><span>Dispatched within 24 hours from Pune</span></div>
          <div><span>✓</span><span>7-day replacement if anything is off</span></div>
          <div><span>✓</span><span>Cash on delivery available</span></div>
        </div>

        <div class="ptabs">
          <div class="ptab-btns">
            <button class="on" data-ptab="why" onclick="showPtab('why')">Why it is different</button>
            <button data-ptab="use" onclick="showPtab('use')">How to use</button>
            <button data-ptab="keep" onclick="showPtab('keep')">Storage &amp; sourcing</button>
            <button data-ptab="rev" onclick="showPtab('rev')">Reviews (${data.reviews.length})</button>
          </div>
          <div class="ptab" id="ptab-why"><ul>${(p.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>
          <div class="ptab" id="ptab-use" style="display:none">${esc(p.usage || '')}</div>
          <div class="ptab" id="ptab-keep" style="display:none"><p>${esc(p.storage || '')}</p><p><b>Ingredients:</b> ${esc(p.ingredients || '')}</p></div>
          <div class="ptab" id="ptab-rev" style="display:none">
            ${data.reviews.length ? data.reviews.map(r => `<div style="padding:10px 0;border-bottom:1px solid var(--line-2)">
              <div class="stars">${stars(r.rating)}</div>
              <p style="margin:4px 0;font-size:13px">“${esc(r.body)}”</p>
              <div class="muted" style="font-size:11.5px">${esc(r.name)}${r.city ? ' · ' + esc(r.city) : ''}</div>
            </div>`).join('') : '<p class="muted">No reviews yet.</p>'}
          </div>
        </div>
      </div>
    </div>

    <section style="padding-top:6px">
      <div class="sec-head"><h2>Goes well with</h2></div>
      <div class="grid">${data.related.map(card).join('')}</div>
    </section>
  </div>`;
}
let pickedVariant = null;
window.pickVariant = function (btn) {
  $$('#variantPick button').forEach(b => b.classList.remove('on'));
  btn.classList.add('on');
  pickedVariant = btn.dataset.variant;
  $('#pdpPrice').textContent = inr(btn.dataset.price);
  $('#pdpMrp').textContent = inr(btn.dataset.mrp);
  const save = Number(btn.dataset.mrp) - Number(btn.dataset.price);
  $('#pdpSave').textContent = save > 0 ? 'Save ' + inr(save) : '';
  const gallery = document.querySelector('.gallery .jar .pband');
  if (gallery) gallery.textContent = btn.dataset.label;
};
window.stepQty = function (d) {
  const el = $('#qtyVal');
  el.textContent = Math.max(1, Math.min(20, Number(el.textContent) + d));
};
window.pdpAdd = function (goCheckout) {
  const p = window.__lastProduct;
  const sel = document.querySelector('#variantPick button.on');
  const variantId = sel ? sel.dataset.variant : (p.variants[0] || {}).id;
  addToCart(p, variantId, Number($('#qtyVal').textContent));
  if (goCheckout) location.hash = '#/checkout';
};
window.showPtab = function (k) {
  ['why', 'use', 'keep', 'rev'].forEach(x => {
    $('#ptab-' + x).style.display = x === k ? 'block' : 'none';
    const b = document.querySelector(`[data-ptab="${x}"]`);
    if (b) b.classList.toggle('on', x === k);
  });
};

/* ---------------- cart ---------------- */
function renderCart() {
  const lines = cartLines();
  const body = $('#cartBody'), foot = $('#cartFoot');
  if (!lines.length) {
    body.innerHTML = `<div class="empty"><p style="font-family:var(--serif);font-size:18px;color:var(--ink)">Your basket is empty</p>
      <p style="font-size:13px">Start with the bilona ghee or the Khapli atta — they are what most people reorder.</p>
      <a class="btn btn-primary" href="#/shop" onclick="closeAll()">Shop all products</a></div>`;
    foot.innerHTML = '';
    return;
  }
  body.innerHTML = lines.map(l => `
    <div class="line-item">
      <a href="#/p/${l.slug}" onclick="closeAll()"><div class="pack ${catClass(l.category)}">${jar(l.name, l.label)}</div></a>
      <div>
        <h4><a href="#/p/${l.slug}" onclick="closeAll()">${esc(l.name)}</a></h4>
        <div class="meta">${esc(l.label)} · ${inr(l.price)}</div>
        <div class="qty"><button aria-label="Decrease quantity" onclick="setQty('${l.variantId}',${l.qty - 1})">−</button><span aria-live="polite">${l.qty}</span><button aria-label="Increase quantity" onclick="setQty('${l.variantId}',${l.qty + 1})">+</button></div>
      </div>
      <div style="text-align:right"><b>${inr(l.price * l.qty)}</b><br><button class="rm" aria-label="Remove ${esc(l.name)} from basket" onclick="setQty('${l.variantId}',0)">Remove</button></div>
    </div>`).join('');
  const left = freeAbove() - subtotal();
  foot.innerHTML = `
    <div class="sum-row"><span>Subtotal (${cartCount()} items)</span><b>${inr(subtotal())}</b></div>
    <div class="ship-bar"><i style="width:${Math.min(100, subtotal() / freeAbove() * 100)}%"></i></div>
    <div class="sum-row" style="font-size:11.5px">${left > 0 ? `Add ${inr(left)} more for free shipping` : 'Free shipping unlocked'}</div>
    <a class="btn btn-primary btn-block" style="margin-top:10px" href="#/checkout" onclick="closeAll()">Checkout · ${inr(totalValue())}</a>
    <a class="btn btn-ghost btn-block" style="margin-top:6px" href="#/cart" onclick="closeAll()">View basket</a>`;
}

function viewCart() {
  const lines = cartLines();
  if (!lines.length) return `<div class="wrap empty" style="padding:70px 0"><h1>Your basket is empty</h1><p>Nothing in here yet.</p><a class="btn btn-primary" href="#/shop">Shop all products</a></div>`;
  const cancelled = route().params.get('payment') === 'cancelled';
  return `<div class="wrap">
    <div class="shop-head"><div><div class="muted" style="font-size:12px"><a href="#/">Home</a> / Basket</div><h1>Your basket</h1></div></div>
    ${cancelled ? '<div class="notice">Payment was cancelled — your basket is still here. Nothing has been charged.</div>' : ''}
    <div class="cart-layout">
      <div>
        ${lines.map(l => `
          <div class="line-item">
            <a href="#/p/${l.slug}"><div class="pack ${catClass(l.category)}">${jar(l.name, l.label)}</div></a>
            <div>
              <h4><a href="#/p/${l.slug}">${esc(l.name)}</a></h4>
              <div class="meta">${esc(l.label)} · ${inr(l.price)} each</div>
              <div class="qty"><button aria-label="Decrease quantity" onclick="setQty('${l.variantId}',${l.qty - 1})">−</button><span aria-live="polite">${l.qty}</span><button aria-label="Increase quantity" onclick="setQty('${l.variantId}',${l.qty + 1})">+</button></div>
            </div>
            <div style="text-align:right"><b>${inr(l.price * l.qty)}</b><br><button class="rm" aria-label="Remove ${esc(l.name)} from basket" onclick="setQty('${l.variantId}',0)">Remove</button></div>
          </div>`).join('')}
        <a class="btn btn-ghost" style="margin-top:16px" href="#/shop">← Continue shopping</a>
      </div>
      <div class="summary">
        <h3 style="margin-bottom:10px">Order summary</h3>
        <div class="sum-row"><span>Subtotal</span><b>${inr(subtotal())}</b></div>
        ${state.coupon ? `<div class="sum-row"><span>Coupon ${esc(state.coupon.code)}</span><b>− ${inr(discountValue())}</b></div>` : ''}
        <div class="sum-row"><span>Shipping</span><b>${shippingValue() ? inr(shippingValue()) : 'Free'}</b></div>
        <div class="sum-row"><span>Includes GST (${taxRate()}%)</span><b>${inr(taxValue())}</b></div>
        <div class="coupon">
          <input id="couponIn" placeholder="Coupon code" value="${state.coupon ? esc(state.coupon.code) : ''}" aria-label="Coupon code">
          <button onclick="applyCoupon()">Apply</button>
        </div>
        <div class="sum-total"><span>Total</span><span>${inr(totalValue())}</span></div>
        <a class="btn btn-primary btn-block" style="margin-top:14px" href="#/checkout">Checkout</a>
        <p class="muted" style="font-size:11.5px;margin-top:10px">Try KHAPLI12, TBIF10 (above ₹3,000) or FIRST200 (above ₹1,499).</p>
      </div>
    </div>
  </div>`;
}

window.applyCoupon = async function () {
  const code = ($('#couponIn').value || '').trim();
  if (!code) { state.coupon = null; render(); return; }
  try {
    const out = await api('/coupons/validate', { method: 'POST', body: { code, subtotal: subtotal() } });
    state.coupon = { code: out.coupon, type: out.type, value: Number(out.value) };
    toast(out.coupon + ' applied — you saved ' + inr(out.discount));
    render();
  } catch (err) {
    state.coupon = null;
    toast(err.message, true);
  }
};

/* ---------------- checkout ---------------- */
function viewCheckout() {
  const lines = cartLines();
  if (!lines.length) return `<div class="wrap empty" style="padding:70px 0"><h1>Nothing to check out</h1><a class="btn btn-primary" href="#/shop">Shop all products</a></div>`;
  const me = state.me;
  return `<div class="wrap">
    <div class="shop-head"><div><div class="muted" style="font-size:12px"><a href="#/cart">Basket</a> / Checkout</div><h1>Checkout</h1></div></div>
    <div class="cart-layout">
      <form id="coForm" onsubmit="placeOrder(event)" novalidate>
        <h3 style="margin-bottom:12px">Contact</h3>
        <div class="form-grid">
          <div class="field"><label for="f-name">Full name</label><input id="f-name" value="${me ? esc(me.name) : ''}" autocomplete="name"><span class="err" id="e-name"></span></div>
          <div class="field"><label for="f-phone">Mobile (10 digits)</label><input id="f-phone" inputmode="numeric" value="${me && me.phone ? esc(me.phone) : ''}" autocomplete="tel"><span class="err" id="e-phone"></span></div>
          <div class="field full"><label for="f-email">Email</label><input id="f-email" type="email" value="${me ? esc(me.email) : ''}" autocomplete="email"><span class="err" id="e-email"></span></div>
        </div>
        <h3 style="margin:22px 0 12px">Delivery address</h3>
        <div class="form-grid">
          <div class="field full"><label for="f-address">Address</label><input id="f-address" autocomplete="street-address"><span class="err" id="e-address"></span></div>
          <div class="field"><label for="f-pincode">PIN code</label><input id="f-pincode" inputmode="numeric" maxlength="6"><span class="err" id="e-pincode"></span></div>
          <div class="field"><label for="f-city">City</label><input id="f-city" autocomplete="address-level2"><span class="err" id="e-city"></span></div>
          <div class="field full"><label for="f-state">State</label>
            <select id="f-state">${['Maharashtra', 'Karnataka', 'Delhi', 'Tamil Nadu', 'Telangana', 'Gujarat', 'West Bengal', 'Uttar Pradesh', 'Kerala', 'Rajasthan', 'Punjab', 'Haryana', 'Other']
              .map(s => `<option>${s}</option>`).join('')}</select><span class="err"></span>
          </div>
        </div>
        <h3 style="margin:22px 0 12px">Payment</h3>
        <div class="pay-opts">
          <label class="pay-opt on" data-pay="upi"><span class="radio"></span><span><b>UPI</b><small>Pay to ${esc(state.boot.upiId || 'twobrothersindia@upi')} — QR, UPI ID and UTR confirmation</small></span></label>
          <label class="pay-opt" data-pay="cod"><span class="radio"></span><span><b>Cash on delivery</b><small>Pay ${inr(totalValue())} when it reaches you</small></span></label>
        </div>
        <button class="btn btn-primary btn-block" style="margin-top:18px" type="submit" id="placeBtn">Place order · ${inr(totalValue())}</button>
        <p class="muted" style="font-size:11.5px;margin-top:8px">Orders are saved in the database and show up in the admin panel.</p>
      </form>
      <div class="summary">
        <h3 style="margin-bottom:10px">${cartCount()} item${cartCount() === 1 ? '' : 's'}</h3>
        ${lines.map(l => `<div class="sum-row"><span>${l.qty} × ${esc(l.name)}<br><span style="font-size:11px">${esc(l.label)}</span></span><b>${inr(l.price * l.qty)}</b></div>`).join('')}
        <div class="sum-row" style="border-top:1px solid var(--line);margin-top:8px;padding-top:10px"><span>Subtotal</span><b>${inr(subtotal())}</b></div>
        ${state.coupon ? `<div class="sum-row"><span>Coupon ${esc(state.coupon.code)}</span><b>− ${inr(discountValue())}</b></div>` : ''}
        <div class="sum-row"><span>Shipping</span><b>${shippingValue() ? inr(shippingValue()) : 'Free'}</b></div>
        <div class="sum-row"><span>Includes GST (${taxRate()}%)</span><b>${inr(taxValue())}</b></div>
        <div class="sum-total"><span>Total</span><span>${inr(totalValue())}</span></div>
        <div class="notice small" style="margin-top:12px">
          <b>Demo payments.</b> UPI opens a payment page with the UPI ID, a QR code and a UTR box — no real money moves.
          Cash on delivery is recorded as an unpaid order.
        </div>
      </div>
    </div>
  </div>`;
}

window.placeOrder = async function (e) {
  e.preventDefault();
  const get = id => $('#' + id);
  const setErr = (f, msg) => {
    const el = get('e-' + f), input = get('f-' + f);
    if (el) el.textContent = msg || '';
    if (input) input.classList.toggle('bad', !!msg);
  };
  const body = {
    name: get('f-name').value.trim(),
    phone: get('f-phone').value.trim(),
    email: get('f-email').value.trim(),
    address: get('f-address').value.trim(),
    pincode: get('f-pincode').value.trim(),
    city: get('f-city').value.trim(),
    state: get('f-state').value,
    payment: (document.querySelector('.pay-opt.on') || {}).dataset ? document.querySelector('.pay-opt.on').dataset.pay : 'cod',
    coupon: state.coupon ? state.coupon.code : null,
    items: cartLines().map(l => ({ variantId: l.variantId, qty: l.qty }))
  };

  ['name', 'phone', 'email', 'address', 'pincode', 'city'].forEach(k => setErr(k, ''));
  const btn = get('placeBtn');
  btn.disabled = true; btn.textContent = 'Placing order…';
  try {
    const out = await api('/orders', { method: 'POST', body });
    state.cart = {}; state.coupon = null;
    saveCart(); syncBadges(); renderCart();

    if (out.order.needsPayment) {
      const pay = await api('/checkout/upi', { method: 'POST', body: { orderNo: out.order.order_no } });
      if (pay && pay.url) { window.location.href = pay.url; return; }
    }
    location.hash = `#/order/${out.order.order_no}?email=${encodeURIComponent(out.order.email)}`;
  } catch (err) {
    if (err.fields) Object.entries(err.fields).forEach(([k, v]) => setErr(k, v));
    toast(err.message, true);
    btn.disabled = false; btn.textContent = 'Place order · ' + inr(totalValue());
  }
};

/* ---------------- order confirmation ---------------- */
async function viewOrder(orderNo, email) {
  const qs = email ? '?email=' + encodeURIComponent(email) : '';
  const data = await api('/orders/' + orderNo + qs);
  const o = data.order;
  const params = route().params;
  const payLabel = { cod: 'Cash on delivery', upi: 'UPI' }[o.payment] || o.payment;
  const paid = o.payment_status === 'paid';
  const awaiting = o.payment === 'upi' && o.payment_status === 'pending';
  const failed = o.payment_status === 'failed' || o.payment_status === 'cancelled' || params.get('payment');
  const banner = paid
    ? `<div class="tick">✓</div><div class="eyebrow">Payment received</div>`
    : awaiting
      ? `<div class="tick" style="background:#FFF0D0;color:#8A5A00">₹</div><div class="eyebrow" style="color:#8A5A00">Awaiting UPI payment</div>`
      : o.payment === 'cod'
        ? `<div class="tick">✓</div><div class="eyebrow">Order confirmed</div>`
        : `<div class="tick" style="background:#FBE0DC;color:#A32B1B">!</div><div class="eyebrow" style="color:#A32B1B">Payment not completed</div>`;
  return `<div class="wrap confirm">
    ${banner}
    <h1 style="margin:8px 0 10px">Thank you, ${esc(o.customer_name.split(' ')[0])}.</h1>
    <p class="muted">Order <b style="color:var(--ink)">${esc(o.order_no)}</b> is saved${paid || o.payment === 'cod' ? ' and being packed in Pune' : ''}. A confirmation went to ${esc(o.email)}.</p>
    ${failed && !paid ? `<div class="notice">The UPI payment was ${o.payment_status === 'cancelled' ? 'cancelled' : 'not completed'}. Nothing has been charged — you can pay now or switch to cash on delivery by placing a new order.</div>` : ''}
    ${awaiting ? `<div class="notice">Complete the UPI payment to release this order. The payment window closes in ${state.boot.paymentWindowMinutes || 15} minutes.</div>` : ''}
    <div class="order-box">
      <div class="sum-row"><span>Estimated delivery</span><b>${esc(o.eta)}</b></div>
      <div class="sum-row"><span>Payment</span><b>${esc(payLabel)}${o.payment === 'upi' && o.payment_ref ? ' · ' + esc(String(o.payment_ref).replace(/^UPI:?/, '') || 'paid') : ''}</b></div>
      <div class="sum-row"><span>Payment status</span><b><span class="tag-pay ${esc(o.payment_status)}">${esc(o.payment_status)}</span></b></div>
      ${o.payment_utr ? `<div class="sum-row"><span>UTR</span><b>${esc(o.payment_utr)}</b></div>` : ''}
      <div class="sum-row"><span>Order status</span><b><span class="status ${esc(o.status)}">${esc(o.status)}</span></b></div>
      <div class="sum-row"><span>Delivering to</span><b style="text-align:right;max-width:60%">${esc(o.address)}, ${esc(o.city)} ${esc(o.pincode)}, ${esc(o.state || '')}</b></div>
      <div style="border-top:1px solid var(--line);margin:10px 0 6px"></div>
      ${o.items.map(i => `<div class="sum-row"><span>${i.qty} × ${esc(i.name)} <span style="font-size:11px">(${esc(i.variant_label)})</span></span><b>${inr(i.price * i.qty)}</b></div>`).join('')}
      <div style="border-top:1px solid var(--line);margin:10px 0 6px"></div>
      ${Number(o.discount) ? `<div class="sum-row"><span>Coupon ${esc(o.coupon)}</span><b>− ${inr(o.discount)}</b></div>` : ''}
      <div class="sum-row"><span>Shipping</span><b>${Number(o.shipping) ? inr(o.shipping) : 'Free'}</b></div>
      <div class="sum-row"><span>Includes GST (${taxRate()}%)</span><b>${inr(o.tax)}</b></div>
      <div class="sum-total"><span>Total</span><span>${inr(o.total)}</span></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:center;margin-top:22px;flex-wrap:wrap">
      ${awaiting || (failed && !paid) ? `<a class="btn btn-primary" href="/checkout/upi?order=${encodeURIComponent(o.order_no)}">Pay with UPI</a>` : ''}
      <a class="btn ${awaiting || (failed && !paid) ? 'btn-ghost' : 'btn-primary'}" href="#/shop">Continue shopping</a>
      <a class="btn btn-ghost" href="#/account">My orders</a>
    </div>
  </div>`;
}

/* ---------------- account ---------------- */
async function viewAccount() {
  if (!state.me) {
    return `<div class="wrap" style="padding:26px 0 50px">
      <div class="auth-card">
        <h2 id="authTitle">Sign in</h2>
        <p class="muted" style="font-size:13px">Access your orders, saved addresses and wishlist.</p>
        <form id="authForm" onsubmit="submitAuth(event)" novalidate>
          <div class="field" id="nameField" style="display:none"><label for="a-name">Full name</label><input id="a-name" autocomplete="name"></div>
          <div class="field" style="margin-top:8px"><label for="a-email">Email</label><input id="a-email" type="email" autocomplete="email"></div>
          <div class="field" style="margin-top:8px"><label for="a-password">Password</label><input id="a-password" type="password" autocomplete="current-password"></div>
          <div class="field" id="phoneField" style="display:none;margin-top:8px"><label for="a-phone">Mobile</label><input id="a-phone" inputmode="numeric"></div>
          <button class="btn btn-primary btn-block" style="margin-top:14px" type="submit" id="authBtn">Sign in</button>
          <div class="err" id="a-err" style="text-align:center;margin-top:8px"></div>
        </form>
        <div class="auth-switch">
          <span id="authHint">New here?</span> <button class="link" onclick="toggleAuth()">Create an account</button>
        </div>
        <div class="muted" style="font-size:11.5px;margin-top:14px;text-align:center">
          Demo logins — customer: omi@example.com / Customer@123 · admin: admin@twobrothersindia.com / Admin@12345
        </div>
      </div>
    </div>`;
  }
  const { orders } = await api('/auth/me/orders');
  return `<div class="wrap" style="padding:20px 0 50px">
    <div class="shop-head">
      <div><div class="muted" style="font-size:12px"><a href="#/">Home</a> / Account</div><h1>Hello, ${esc(state.me.name.split(' ')[0])}</h1></div>
      <button class="btn btn-ghost" onclick="logout()">Sign out</button>
    </div>
    <div class="cart-layout">
      <div>
        <h3 style="margin-bottom:12px">Your orders (${orders.length})</h3>
        <div class="orders-list">
          ${orders.length ? orders.map(o => `
            <div class="order-card">
              <div class="top">
                <b>${esc(o.order_no)}</b>
                <span class="status ${esc(o.status)}">${esc(o.status)}</span>
                <span>${new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>
              ${o.items.map(i => `<div class="sum-row" style="font-size:12.5px"><span>${i.qty} × ${esc(i.name)} (${esc(i.variant_label)})</span><b>${inr(i.price * i.qty)}</b></div>`).join('')}
              <div class="sum-total" style="font-size:14px"><span>Total</span><span>${inr(o.total)}</span></div>
              <a class="link" href="#/order/${o.order_no}">View order →</a>
            </div>`).join('') : '<p class="muted">No orders yet. <a class="link" href="#/shop">Start shopping</a></p>'}
        </div>
      </div>
      <div class="summary">
        <h3 style="margin-bottom:10px">Profile</h3>
        <div class="field"><label for="p-name">Name</label><input id="p-name" value="${esc(state.me.name)}"></div>
        <div class="field" style="margin-top:8px"><label for="p-phone">Mobile</label><input id="p-phone" value="${esc(state.me.phone || '')}"></div>
        <div class="field" style="margin-top:8px"><label for="p-email">Email</label><input id="p-email" value="${esc(state.me.email)}" disabled></div>
        <button class="btn btn-primary btn-block" style="margin-top:12px" onclick="saveProfile()">Save changes</button>
        <div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px">
          <div class="sum-row"><span>Wishlist</span><b>${state.wish.length} item${state.wish.length === 1 ? '' : 's'}</b></div>
          <a class="link" href="#/wishlist">View wishlist →</a>
        </div>
        ${state.me.role === 'admin' ? '<div style="margin-top:14px"><a class="btn btn-ghost btn-block" href="/admin">Open admin panel</a></div>' : ''}
      </div>
    </div>
  </div>`;
}

let authMode = 'login';
window.toggleAuth = function () {
  authMode = authMode === 'login' ? 'register' : 'login';
  const isReg = authMode === 'register';
  $('#authTitle').textContent = isReg ? 'Create an account' : 'Sign in';
  $('#authBtn').textContent = isReg ? 'Create account' : 'Sign in';
  $('#nameField').style.display = isReg ? 'flex' : 'none';
  $('#phoneField').style.display = isReg ? 'flex' : 'none';
  $('#authHint').textContent = isReg ? 'Already have an account?' : 'New here?';
  document.querySelector('.auth-switch .link').textContent = isReg ? 'Sign in instead' : 'Create an account';
};
window.submitAuth = async function (e) {
  e.preventDefault();
  const errEl = $('#a-err');
  errEl.textContent = '';
  const body = { email: $('#a-email').value.trim(), password: $('#a-password').value };
  if (authMode === 'register') {
    body.name = $('#a-name').value.trim();
    body.phone = $('#a-phone').value.trim();
  }
  try {
    const out = await api('/auth/' + (authMode === 'register' ? 'register' : 'login'), { method: 'POST', body });
    state.me = out.user;
    if (state.me) {
      const w = await api('/auth/me/wishlist').catch(() => ({ ids: [] }));
      state.wish = Array.from(new Set([...state.wish, ...w.ids]));
      saveWish(); syncBadges();
    }
    toast('Welcome, ' + state.me.name.split(' ')[0]);
    render();
  } catch (err) {
    errEl.textContent = err.message;
  }
};
window.logout = async function () {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  state.me = null;
  toast('Signed out');
  render();
};
window.saveProfile = async function () {
  try {
    const out = await api('/auth/me', { method: 'PATCH', body: { name: $('#p-name').value, phone: $('#p-phone').value } });
    state.me = out.user;
    toast('Profile updated');
    render();
  } catch (err) { toast(err.message, true); }
};

/* ---------------- wishlist page ---------------- */
async function viewWishlist() {
  if (!state.wish.length) {
    return `<div class="wrap empty" style="padding:60px 0"><h1>Nothing saved yet</h1>
      <p>Tap the heart on any product to keep it here.</p><a class="btn btn-primary" href="#/shop">Browse products</a></div>`;
  }
  const ids = state.wish.join(',');
  const data = await api('/products?limit=100');
  const items = data.products.filter(p => state.wish.includes(p.id));
  items.forEach(p => { if (!state.products.find(x => x.id === p.id)) state.products.push(p); });
  return `<div class="wrap" style="padding:20px 0 40px">
    <div class="shop-head"><div><div class="muted" style="font-size:12px"><a href="#/">Home</a> / Wishlist</div><h1>Saved for later</h1></div></div>
    <div class="grid">${items.map(card).join('')}</div>
  </div>`;
}

/* ---------------- info + legal pages ---------------- */
const DRAFT = '<div class="draft"><b>Placeholder content.</b> This text is a starting draft, not legal advice — have a lawyer review it before you take real orders.</div>';

const PAGES = {
  about: () => `
    <div class="eyebrow">Our story</div>
    <h1>We are farmers, growing honest food</h1>
    <p>Two Brothers India Farms started in 2019 in Pune with one idea: clean food should not be a premium product, and it should be provable.</p>
    <p>We work directly with 1,800+ farmer partners across Maharashtra, Meghalaya, Tamil Nadu and Karnataka. We buy at a published price, we name the district on the pack, and we test every lot for glyphosate residue and heavy metals before it ships.</p>
    <h2>What we do differently</h2>
    <ul>
      <li>Bilona ghee churned from cultured curd — never from malai.</li>
      <li>Stone-ground attas with the bran intact, milled in small lots.</li>
      <li>Single-origin spices, raw honey and cold-pressed oils with nothing added.</li>
      <li>Lot reports on the pack, not buried on a website.</li>
    </ul>
    <h2>Where we are</h2>
    <p>TBOF Foods Private Limited · CIN U01110PN2019TC182942<br>11th Floor, N-1104, Jasminium Building, Magarpatta City, Hadapsar, Pune, Maharashtra 411028</p>`,

  contact: () => `
    <div class="eyebrow">Contact</div>
    <h1>Talk to us</h1>
    <p>Real people, Monday to Saturday, 10am–6pm IST.</p>
    <h2>Order help &amp; WhatsApp</h2>
    <p>WhatsApp or call <b>7406753753</b> · Email <b>info@twobrothersindia.com</b></p>
    <h2>Grievances</h2>
    <p>Grievance officer: 7406753753 · Response within 48 hours.</p>
    <h2>Bulk, gifting and trade</h2>
    <p>Write to info@twobrothersindia.com with your requirement and delivery city.</p>
    <div class="notice">This form is a demo. Connect it to your helpdesk or an email service before launch.</div>
    <form onsubmit="event.preventDefault();this.reset();toast('Thanks — we will get back to you')">
      <div class="form-grid">
        <div class="field"><label for="c-name">Name</label><input id="c-name" required></div>
        <div class="field"><label for="c-email">Email</label><input id="c-email" type="email" required></div>
        <div class="field full"><label for="c-msg">Message</label><textarea id="c-msg" rows="4" required></textarea></div>
      </div>
      <button class="btn btn-primary" style="margin-top:12px" type="submit">Send message</button>
    </form>`,

  faq: () => `
    <div class="eyebrow">Help</div>
    <h1>Frequently asked questions</h1>
    ${[
      ['How long does delivery take?', 'Orders are packed in Pune within 24 hours. Metro cities usually receive in 2–4 days, other pin codes in 4–7 days.'],
      ['Do you charge for shipping?', `Free above ₹${freeAbove()}. Below that a flat ₹${shipFee()} applies.`],
      ['Is cash on delivery available?', 'Yes, on most pin codes. Card and UPI payments are also accepted at checkout.'],
      ['How do I know the food is clean?', 'Every lot is tested for glyphosate residue and heavy metals by an NABL-accredited lab. The lot report ships with the pack.'],
      ['Can I return a product?', 'Yes — 7 days from delivery for unopened packs, or immediately if something is wrong with what arrived.'],
      ['Are the prices GST inclusive?', `Yes. All prices include GST at ${taxRate()}%, shown as a component in your order summary.`],
      ['Do you have an app?', 'The app is on the way — this storefront is fully responsive in the meantime.']
    ].map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}`,

  privacy: () => `
    <div class="eyebrow">Legal</div>
    <h1>Privacy policy</h1>
    ${DRAFT}
    <h2>What we collect</h2>
    <p>Name, email, phone number, delivery address and order history. We never ask for or store card details. UPI payments are confirmed with the transaction reference (UTR) your UPI app gives you.</p>
    <h2>How we use it</h2>
    <p>To fulfil orders, send order confirmations, handle returns and (only if you opt in) send harvest emails. We do not sell personal data.</p>
    <h2>Cookies</h2>
    <p>A single session cookie keeps you signed in. Your basket and wishlist are stored in your own browser.</p>
    <h2>Your rights</h2>
    <p>Write to info@twobrothersindia.com to access, correct or delete your data.</p>`,

  terms: () => `
    <div class="eyebrow">Legal</div>
    <h1>Terms of service</h1>
    ${DRAFT}
    <h2>Orders</h2>
    <p>An order is an offer to buy. We confirm it when the payment is authorised and the order is marked confirmed. We may cancel an order if stock is unavailable or the address cannot be served.</p>
    <h2>Pricing</h2>
    <p>Prices are in Indian Rupees and include GST. We may change prices; the price at the time of order applies.</p>
    <h2>Delivery</h2>
    <p>Delivery estimates are indicative. Risk passes on delivery.</p>
    <h2>Contact</h2>
    <p>TBOF Foods Private Limited, Pune · info@twobrothersindia.com</p>`,

  returns: () => `
    <div class="eyebrow">Legal</div>
    <h1>Returns &amp; refunds</h1>
    ${DRAFT}
    <h2>7-day replacement</h2>
    <p>If a pack arrives damaged, leaking, past its best-before date or simply not what you ordered, tell us within 7 days of delivery with a photo and we will replace it or refund you.</p>
    <h2>Unopened packs</h2>
    <p>Unopened, sealed packs can be returned within 7 days. Opened food packs cannot be resold, so they are not returnable unless there is a quality issue.</p>
    <h2>Refund timelines</h2>
    <p>Prepaid refunds are processed to the original payment method within 5–7 working days of the return being picked up. COD orders are refunded by bank transfer or UPI.</p>
    <h2>How to start a return</h2>
    <p>WhatsApp 7406753753 with your order number.</p>`
};

function viewStatic(key) {
  return `<div class="wrap"><div class="prose">${PAGES[key]()}</div></div>`;
}

/* ---------------- boot ---------------- */
function bind() {
  $$('.pay-opt').forEach(el => el.addEventListener('click', () => {
    $$('.pay-opt').forEach(x => x.classList.remove('on'));
    el.classList.add('on');
  }));

  const picksTabs = $('#picksTabs');
  if (picksTabs) {
    picksTabs.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      $$('#picksTabs .tab').forEach(t => t.classList.remove('on'));
      b.classList.add('on');
      $$('[data-pickset]').forEach((el, i) => { el.style.display = i === Number(b.dataset.pick) ? 'grid' : 'none'; });
    });
  }
  const concernTabs = $('#concernTabs');
  if (concernTabs) {
    concernTabs.addEventListener('click', e => {
      const b = e.target.closest('[data-concern-tab]');
      if (!b) return;
      $$('#concernTabs .tab').forEach(t => t.classList.remove('on'));
      b.classList.add('on');
      $$('[data-concern-set]').forEach((el, i) => { el.style.display = i === Number(b.dataset.concernTab) ? 'grid' : 'none'; });
    });
  }
  const hero = $('#hero');
  if (hero) {
    clearInterval(state.timer);
    state.timer = setInterval(() => {
      if (location.hash.replace(/^#/, '') !== '/') return;
      state.slide = (state.slide + 1) % SLIDES.length;
      showSlide(state.slide);
    }, 6500);
    hero.addEventListener('click', e => {
      const d = e.target.closest('[data-dot]');
      if (!d) return;
      state.slide = Number(d.dataset.dot);
      showSlide(state.slide);
    });
  }
}

function showSlide(i) {
  const hero = $('#hero');
  if (!hero) return;
  $$('.slide').forEach((s, k) => s.classList.toggle('on', k === i));
  $$('[data-dot]').forEach((d, k) => d.classList.toggle('on', k === i));
  const bg = SLIDES[i].bg;
  hero.style.background = bg;
  const dots = $('.hero-dots');
  if (dots) dots.style.background = bg;
}

function buildChrome() {
  const boot = state.boot;
  $('#announce').innerHTML = `<span>${esc(boot.announcement)}</span><span>${esc(boot.announcement)}</span>`;

  $('#navLinks').innerHTML = (boot.categories || []).slice(0, 6).map(c => `<a href="#/shop/${c.slug}">${esc(c.name)}</a>`).join('');

  $('#catGrid').innerHTML = (boot.categories || []).map(c =>
    `<a href="#/shop/${c.slug}">${catIcon(c.icon)}<span>${esc(c.name)}</span></a>`).join('');

  $('#footCats').innerHTML = (boot.categories || []).map(c => `<a href="#/shop/${c.slug}">${esc(c.name)}</a>`).join('');

  $('#stamp').textContent = 'v1.0.0 · ' + new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function boot() {
  loadCart(); loadWish(); syncBadges();
  try {
    state.boot = await api('/bootstrap');
    const me = await api('/auth/me').catch(() => ({ user: null }));
    state.me = me.user;
    if (state.me) {
      const w = await api('/auth/me/wishlist').catch(() => ({ ids: [] }));
      state.wish = Array.from(new Set([...state.wish, ...w.ids]));
      saveWish();
    }
    $('#menuAccount').textContent = state.me ? 'Hi, ' + state.me.name.split(' ')[0] : 'Account';
  } catch (err) {
    $('#app').innerHTML = `<div class="wrap empty"><h2>The store could not reach its database</h2>
      <p class="muted">${esc(err.message)}</p><p class="muted" style="font-size:13px">Check that PostgreSQL is running and <code>DATABASE_URL</code> is set, then reload.</p></div>`;
    return;
  }
  buildChrome();
  syncBadges();
  renderCart();
  render();
}

/* ---------------- global chrome events ---------------- */
$('#menuBtn').addEventListener('click', () => openDrawer('menuDrawer'));
$('#cartBtn').addEventListener('click', openCart);
$$('[data-close]').forEach(b => b.addEventListener('click', closeAll));
$('#overlay').addEventListener('click', closeAll);
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  goShop({ q: $('#searchInput').value.trim() });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
window.addEventListener('hashchange', () => {
  const r = route();
  if (r.path === '/shop' || r.path.startsWith('/shop/')) {
    const fromPath = r.path.startsWith('/shop/') ? r.path.split('/')[2] || '' : '';
    state.filters = {
      cat: r.params.get('cat') || fromPath,
      concern: r.params.get('concern') || '',
      q: r.params.get('q') || '',
      sort: r.params.get('sort') || 'featured'
    };
  }
  render();
});

boot();
