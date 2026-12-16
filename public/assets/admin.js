/* Admin console — talks to /api/admin */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dt = s => new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });

let me = null;
let cats = [];
let cache = { products: [], orders: [], customers: [], coupons: [], emails: [] };
let photoUrl = null;

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    headers: opts.body && !(opts.body instanceof FormData) ? { 'content-type': 'application/json' } : undefined,
    ...opts,
    body: opts.body ? (opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body)) : undefined
  });
  let data = {};
  try { data = await res.json(); } catch (_) {}
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) { showLogin(); }
    throw new Error(data.error || 'Request failed (' + res.status + ')');
  }
  return data;
}

let toastT;
function toast(msg, err) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast on' + (err ? ' err' : '');
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.className = 'toast'; }, 2600);
}

/* ---------------- auth ---------------- */
function showLogin() {
  $('#shell').classList.add('hide');
  $('#login').classList.remove('hide');
}
function showShell() {
  $('#login').classList.add('hide');
  $('#shell').classList.remove('hide');
}

window.doLogin = async function (e) {
  e.preventDefault();
  const btn = $('#loginBtn');
  $('#loginErr').textContent = '';
  btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    const out = await api('/auth/login', { method: 'POST', body: { email: $('#l-email').value.trim(), password: $('#l-pass').value } });
    if (out.user.role !== 'admin') throw new Error('This account is not an admin.');
    me = out.user;
    showShell();
    route();
  } catch (err) {
    $('#loginErr').textContent = err.message;
  } finally {
    btn.disabled = false; btn.textContent = 'Sign in';
  }
};

window.doLogout = async function (e) {
  e.preventDefault();
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  me = null;
  showLogin();
};

/* ---------------- router ---------------- */
const TITLES = {
  dashboard: ['Dashboard', 'Revenue, orders and stock at a glance'],
  products: ['Products', 'Add products, upload photos, edit prices and stock'],
  orders: ['Orders', 'Every order in the database, with status updates'],
  customers: ['Customers', 'Registered accounts and what they have spent'],
  coupons: ['Coupons', 'Discount codes the storefront accepts'],
  emails: ['Emails', 'Order confirmation emails (real SMTP or stored outbox)']
};

function route() {
  if (!me) return;
  const view = (location.hash.replace(/^#/, '') || 'dashboard').split('?')[0];
  const [title, sub] = TITLES[view] || TITLES.dashboard;
  $('#pageTitle').textContent = title;
  $('#pageSub').textContent = sub;
  $('#pageActions').innerHTML = '';
  $$('.side a.nav').forEach(a => a.classList.toggle('on', a.dataset.view === view));
  ({ dashboard: viewDashboard, products: viewProducts, orders: viewOrders, customers: viewCustomers, coupons: viewCoupons, emails: viewEmails }[view] || viewDashboard)();
}

/* ---------------- dashboard ---------------- */
async function viewDashboard() {
  $('#view').innerHTML = '<div class="spin"></div>';
  const s = await api('/admin/stats');
  const modeBits = [
    `Payments: <b>${s.paymentsMode || ''}</b>`
  ];
  $('#view').innerHTML = `
    <div class="cards">
      <div class="stat"><span>Revenue</span><b>${inr(s.revenue)}</b><div class="small muted">${s.ordersTotal} orders</div></div>
      <div class="stat"><span>Last 30 days</span><b>${s.orders30}</b><div class="small muted">orders placed</div></div>
      <div class="stat"><span>To fulfil</span><b>${s.pending}</b><div class="small muted">pending or packed</div></div>
      <div class="stat"><span>Live products</span><b>${s.products}</b><div class="small muted">${s.lowStock} low on stock</div></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Recent orders</h2><a class="btn btn-ghost btn-sm" href="#orders">All orders</a></div>
      <div class="table-wrap">
        <table class="t">
          <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Placed</th></tr></thead>
          <tbody>
            ${s.recentOrders.map(o => `<tr>
              <td><b>${esc(o.order_no)}</b></td>
              <td>${esc(o.customer_name)}</td>
              <td>${inr(o.total)}</td>
              <td><span class="tag ${statusClass(o.status)}">${esc(o.status)}</span></td>
              <td class="small muted">${dt(o.created_at)}</td>
            </tr>`).join('') || '<tr><td colspan="5" class="empty">No orders yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Best sellers</h2><span class="small muted">by units sold</span></div>
      <div class="panel-body">
        ${s.topProducts.map(p => `<div class="kv"><span>${esc(p.name)}</span><b>${p.units} units · ${inr(p.value)}</b></div>`).join('') || '<div class="muted">No sales yet.</div>'}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Integrations</h2></div>
      <div class="panel-body small">
        <div class="kv"><span>Payments</span><b>UPI demo gateway — ${esc(s.upiId || '')}</b></div>
        <div class="kv"><span>Other method</span><b>Cash on delivery</b></div>
        <div class="kv"><span>Email</span><b>${s.emailMode === 'smtp' ? 'SMTP — sending for real' : 'Stored in outbox (add SMTP_URL to send)'}</b></div>
        <div class="kv"><span>Database</span><b>PostgreSQL — connected</b></div>
        <div class="kv" style="border:0"><span>Tax</span><b>GST ${s.taxRate}% included in prices</b></div>
      </div>
    </div>`;
}

const statusClass = s => ({ packed: 'amber', shipped: 'blue', delivered: 'green', cancelled: 'red' }[s] || '');

/* ---------------- products ---------------- */
async function loadCats() {
  if (cats.length) return cats;
  const b = await api('/bootstrap');
  cats = b.categories;
  return cats;
}

async function viewProducts() {
  $('#pageActions').innerHTML = '<button class="btn btn-primary" onclick="openProduct()">+ Add product</button>';
  $('#view').innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>All products</h2>
        <div class="toolbar">
          <input id="pSearch" placeholder="Search name or slug…" oninput="filterProducts(this.value)">
          <select id="pCat" onchange="filterProducts(document.getElementById('pSearch').value)"><option value="">All categories</option></select>
        </div>
      </div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>Photo</th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Visible</th><th></th></tr></thead>
        <tbody id="prodRows"><tr><td colspan="7" class="empty">Loading…</td></tr></tbody>
      </table></div>
    </div>`;
  await loadCats();
  const data = await api('/admin/products');
  cache.products = data.products;
  $('#pCat').innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option value="${c.slug}">${esc(c.name)}</option>`).join('');
  renderProductRows(cache.products);
}

function renderProductRows(list) {
  const tbody = $('#prodRows');
  if (!tbody) return;
  if (!list.length) { tbody.innerHTML = '<tr><td colspan="7" class="empty">No products match.</td></tr>'; return; }
  tbody.innerHTML = list.map(p => {
    const v = (p.variants || [])[0] || {};
    const stock = (p.variants || []).reduce((n, x) => n + Number(x.stock), 0);
    return `<tr>
      <td>${p.image ? `<img class="thumb" src="${esc(p.image)}" alt="">` : '<div class="thumb ph">no photo</div>'}</td>
      <td><b>${esc(p.name)}</b><div class="small muted">${esc(p.slug)}</div></td>
      <td>${esc(p.category_name || p.category_slug || '—')}</td>
      <td>${inr(v.price || p.price)}<div class="small muted">MRP ${inr(v.mrp || p.mrp)}</div></td>
      <td><input class="stock-in" type="number" min="0" value="${stock}" onchange="saveStock(${p.id}, this.value, this)"></td>
      <td><span class="tag ${p.active ? 'green' : 'pill-off'}">${p.active ? 'live' : 'hidden'}</span></td>
      <td><div class="actions">
        <button class="btn btn-ghost btn-sm" onclick="openProduct(${p.id})">Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="toggleActive(${p.id}, ${p.active})">${p.active ? 'Hide' : 'Show'}</button>
        <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id}, '${esc(p.name).replace(/'/g, '')}')">Delete</button>
      </div></td>
    </tr>`;
  }).join('');
}

window.filterProducts = function (q) {
  const cat = $('#pCat') ? $('#pCat').value : '';
  const term = String(q || '').toLowerCase();
  renderProductRows(cache.products.filter(p =>
    (!cat || p.category_slug === cat) &&
    (!term || (p.name + ' ' + p.slug).toLowerCase().includes(term))
  ));
};

window.saveStock = async function (id, stock, input) {
  try {
    await api('/admin/products/' + id + '/stock', { method: 'PATCH', body: { stock: Number(stock) } });
    toast('Stock updated');
    input.style.borderColor = '#2E7D5B';
    setTimeout(() => { input.style.borderColor = ''; }, 900);
  } catch (err) { toast(err.message, true); }
};

window.toggleActive = async function (id, active) {
  try {
    await api('/admin/products/' + id, { method: 'PUT', body: Object.assign({}, pickProduct(cache.products.find(p => p.id === id)), { active: !active }) });
    toast(active ? 'Product hidden' : 'Product is live');
    viewProducts();
  } catch (err) { toast(err.message, true); }
};

window.deleteProduct = async function (id, name) {
  if (!confirm('Delete "' + name + '"? This removes it from the catalogue. Orders already placed keep their copy.')) return;
  try {
    await api('/admin/products/' + id + '?hard=1', { method: 'DELETE' });
    toast('Product deleted');
    viewProducts();
  } catch (err) { toast(err.message, true); }
};

function pickProduct(p) {
  return {
    name: p.name, slug: p.slug, category: p.category_slug, price: Number(p.price), mrp: Number(p.mrp),
    weight: p.weight, badge: p.badge || '', tagline: p.tagline || '', description: p.description || '',
    notes: p.notes || [], ingredients: p.ingredients || '', storage: p.storage || '', usage: p.usage || '',
    concerns: p.concerns || [], stock: Number(p.stock) || 0, image: p.image || null, active: p.active,
    variants: (p.variants || []).map(v => ({ label: v.label, price: Number(v.price), mrp: Number(v.mrp), stock: Number(v.stock) }))
  };
}

/* ---------------- product modal ---------------- */
window.openProduct = async function (id) {
  await loadCats();
  const p = id ? cache.products.find(x => x.id === id) : null;
  $('#pmTitle').textContent = p ? 'Edit product' : 'Add product';
  $('#p-id').value = p ? p.id : '';
  $('#p-name').value = p ? p.name : '';
  $('#p-slug').value = p ? p.slug : '';
  $('#p-category').innerHTML = cats.map(c => `<option value="${c.slug}">${esc(c.name)}</option>`).join('');
  $('#p-category').value = p ? p.category_slug : (cats[0] || {}).slug;
  $('#p-price').value = p ? Number(p.price) : '';
  $('#p-mrp').value = p ? Number(p.mrp) : '';
  $('#p-weight').value = p ? (p.weight || '') : '';
  $('#p-stock').value = p ? Number(p.stock) : 0;
  $('#p-badge').value = p && p.badge ? p.badge : '';
  $('#p-tagline').value = p ? (p.tagline || '') : '';
  $('#p-description').value = p ? (p.description || '') : '';
  $('#p-notes').value = p ? (p.notes || []).join('\n') : '';
  $('#p-ingredients').value = p ? (p.ingredients || '') : '';
  $('#p-usage').value = p ? (p.usage || '') : '';
  $('#p-storage').value = p ? (p.storage || '') : '';
  $('#p-active').checked = p ? !!p.active : true;
  $('#p-concerns').innerHTML = ['low-gi', 'digestive', 'immunity', 'wellness'].map(c =>
    `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" value="${c}" ${p && (p.concerns || []).includes(c) ? 'checked' : ''}> ${c}</label>`).join('');

  photoUrl = p ? p.image : null;
  setPreview(photoUrl);

  $('#variantRows').innerHTML = '';
  const vs = p && (p.variants || []).length ? p.variants : [];
  if (vs.length) vs.forEach(v => addVariantRow(v));
  else addVariantRow();

  $('#productModal').classList.add('on');
};

function setPreview(url) {
  const img = $('#p-preview');
  if (url) {
    img.src = url;
    img.classList.remove('ph');
  } else {
    img.removeAttribute('src');
    img.classList.add('ph');
    img.alt = 'No photo';
  }
}

window.closeProduct = function () {
  $('#productModal').classList.remove('on');
};

window.clearPhoto = function () {
  photoUrl = null;
  setPreview(null);
  $('#p-file').value = '';
};

function addVariantRow(v) {
  const row = document.createElement('div');
  row.className = 'vrow';
  row.innerHTML = `
    <input placeholder="500 ml (Glass Jar)" value="${v ? esc(v.label) : ''}">
    <input type="number" min="0" placeholder="1890" value="${v ? v.price : ''}">
    <input type="number" min="0" placeholder="2150" value="${v ? v.mrp : ''}">
    <input type="number" min="0" placeholder="60" value="${v ? v.stock : ''}">
    <button class="btn btn-ghost btn-sm" type="button" onclick="this.parentNode.remove()">✕</button>`;
  $('#variantRows').appendChild(row);
}
window.addVariantRow = addVariantRow;

function readVariants() {
  return $$('#variantRows .vrow').map(r => {
    const i = r.querySelectorAll('input');
    return { label: i[0].value.trim(), price: Number(i[1].value) || 0, mrp: Number(i[2].value) || Number(i[1].value) || 0, stock: Number(i[3].value) || 0 };
  }).filter(v => v.label && v.price > 0);
}

window.saveProduct = async function () {
  const id = $('#p-id').value;
  const body = {
    name: $('#p-name').value.trim(),
    slug: $('#p-slug').value.trim() || undefined,
    category: $('#p-category').value,
    price: Number($('#p-price').value),
    mrp: Number($('#p-mrp').value) || Number($('#p-price').value),
    weight: $('#p-weight').value.trim(),
    stock: Number($('#p-stock').value) || 0,
    badge: $('#p-badge').value || null,
    tagline: $('#p-tagline').value.trim(),
    description: $('#p-description').value.trim(),
    notes: $('#p-notes').value.split('\n').map(s => s.trim()).filter(Boolean),
    ingredients: $('#p-ingredients').value.trim(),
    usage: $('#p-usage').value.trim(),
    storage: $('#p-storage').value.trim(),
    concerns: $$('#p-concerns input:checked').map(c => c.value),
    image: photoUrl,
    active: $('#p-active').checked,
    variants: readVariants()
  };
  if (!body.name) return toast('Product name is required', true);
  if (!(body.price > 0)) return toast('Price must be greater than zero', true);

  const btn = $('#pmSave');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    if (id) await api('/admin/products/' + id, { method: 'PUT', body });
    else await api('/admin/products', { method: 'POST', body });
    toast(id ? 'Product updated' : 'Product created');
    closeProduct();
    cache.products = [];
    viewProducts();
  } catch (err) {
    toast(err.message, true);
  } finally {
    btn.disabled = false; btn.textContent = 'Save product';
  }
};

/* ---------------- photo upload ---------------- */
async function uploadFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) return toast('Please choose an image file', true);
  if (file.size > 5 * 1024 * 1024) return toast('Image must be under 5 MB', true);
  const fd = new FormData();
  fd.append('photo', file);
  $('#uploadState').textContent = 'Uploading…';
  try {
    const out = await api('/admin/upload', { method: 'POST', body: fd });
    photoUrl = out.url;
    setPreview(photoUrl);
    $('#uploadState').textContent = 'Uploaded ✓';
    setTimeout(() => { $('#uploadState').textContent = ''; }, 1500);
  } catch (err) {
    $('#uploadState').textContent = '';
    toast(err.message, true);
  }
}

$('#p-file').addEventListener('change', e => uploadFile(e.target.files[0]));
const drop = $('#drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => uploadFile(e.dataTransfer.files[0]));
drop.addEventListener('click', e => { if (e.target.tagName !== 'BUTTON') $('#p-file').click(); });

/* ---------------- orders ---------------- */
async function viewOrders() {
  $('#view').innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Orders</h2>
        <div class="toolbar">
          <input id="oSearch" placeholder="Order no, name, phone…" oninput="loadOrders()">
          <select id="oStatus" onchange="loadOrders()">
            <option value="all">All statuses</option><option>pending</option><option>packed</option>
            <option>shipped</option><option>delivered</option><option>cancelled</option>
          </select>
        </div>
      </div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Placed</th><th></th></tr></thead>
        <tbody id="orderRows"><tr><td colspan="8" class="empty">Loading…</td></tr></tbody>
      </table></div>
    </div>`;
  loadOrders();
}

window.loadOrders = async function () {
  const q = ($('#oSearch') || {}).value || '';
  const status = ($('#oStatus') || {}).value || 'all';
  const data = await api('/admin/orders?status=' + encodeURIComponent(status) + '&q=' + encodeURIComponent(q));
  cache.orders = data.orders;
  const tbody = $('#orderRows');
  if (!data.orders.length) { tbody.innerHTML = '<tr><td colspan="8" class="empty">No orders yet. Place one from the storefront to see it here.</td></tr>'; return; }
  tbody.innerHTML = data.orders.map(o => `<tr>
    <td><b>${esc(o.order_no)}</b></td>
    <td>${esc(o.customer_name)}<div class="small muted">${esc(o.phone)}</div></td>
    <td>${o.items.length}</td>
    <td>${inr(o.total)}</td>
    <td><span class="tag ${o.payment_status === 'paid' ? 'green' : (o.payment_status === 'pending' ? 'amber' : (o.payment_status === 'cod' ? 'blue' : 'red'))}">${esc(o.payment_status)}</span><div class="small muted">${o.payment === 'upi' ? 'UPI' : 'COD'}${o.payment_utr ? ' · ' + esc(o.payment_utr) : ''}</div></td>
    <td><select onchange="setOrderStatus(${o.id}, this.value)">
      ${['pending', 'packed', 'shipped', 'delivered', 'cancelled'].map(s => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
    </select></td>
    <td class="small muted">${dt(o.created_at)}</td>
    <td><button class="btn btn-ghost btn-sm" onclick="openOrder(${o.id})">View</button></td>
  </tr>`).join('');
};

window.setOrderStatus = async function (id, status) {
  try {
    await api('/admin/orders/' + id, { method: 'PATCH', body: { status } });
    toast('Order marked ' + status);
    loadOrders();
  } catch (err) { toast(err.message, true); }
};

window.openOrder = function (id) {
  const o = cache.orders.find(x => x.id === id);
  if (!o) return;
  $('#omTitle').textContent = o.order_no;
  $('#omBody').innerHTML = `
    <div class="kv"><span>Placed</span><b>${dt(o.created_at)}</b></div>
    <div class="kv"><span>Customer</span><b>${esc(o.customer_name)}</b></div>
    <div class="kv"><span>Phone</span><b>${esc(o.phone)}</b></div>
    <div class="kv"><span>Email</span><b>${esc(o.email)}</b></div>
    <div class="kv"><span>Address</span><b style="text-align:right;max-width:60%">${esc(o.address)}, ${esc(o.city)} ${esc(o.pincode)}${o.state ? ', ' + esc(o.state) : ''}</b></div>
    <div class="kv"><span>Payment method</span><b>${o.payment === 'upi' ? 'UPI (demo)' : 'Cash on delivery'}</b></div>
    <div class="kv"><span>Payment status</span><b><span class="tag ${o.payment_status === 'paid' ? 'green' : (o.payment_status === 'pending' ? 'amber' : (o.payment_status === 'cod' ? 'blue' : 'red'))}">${esc(o.payment_status)}</span></b></div>
    ${o.payment_utr ? `<div class="kv"><span>UPI UTR</span><b>${esc(o.payment_utr)}</b></div>` : ''}
    ${o.payment_ref ? `<div class="kv"><span>Paid from</span><b>${esc(o.payment_ref)}</b></div>` : ''}
    ${o.payment_expires_at && o.payment_status === 'pending' ? `<div class="kv"><span>Payment window ends</span><b>${dt(o.payment_expires_at)}</b></div>` : ''}
    <div class="kv"><span>Status</span><b><span class="tag ${statusClass(o.status)}">${esc(o.status)}</span></b></div>
    <div style="margin:14px 0 6px"><b>Items</b></div>
    ${o.items.map(i => `<div class="kv"><span>${i.qty} × ${esc(i.name)}<div class="small muted">${esc(i.variant_label || '')}</div></span><b>${inr(i.price * i.qty)}</b></div>`).join('')}
    <div class="kv"><span>Subtotal</span><b>${inr(o.subtotal)}</b></div>
    ${Number(o.discount) ? `<div class="kv"><span>Coupon ${esc(o.coupon || '')}</span><b>− ${inr(o.discount)}</b></div>` : ''}
    <div class="kv"><span>Shipping</span><b>${Number(o.shipping) ? inr(o.shipping) : 'Free'}</b></div>
    <div class="kv"><span>GST included</span><b>${inr(o.tax)}</b></div>
    <div class="kv" style="font-size:16px;font-weight:700"><span>Total</span><b>${inr(o.total)}</b></div>
    <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
      ${o.payment === 'upi' && o.payment_status !== 'paid' ? `<button class="btn btn-ghost btn-sm" onclick="setPayment(${o.id},'paid')">Verify &amp; mark paid</button>` : ''}
      ${o.payment === 'upi' && o.payment_status === 'pending' ? '' : `<button class="btn btn-ghost btn-sm" onclick="setPayment(${o.id},'paid')">Mark paid</button>`}
      <button class="btn btn-ghost btn-sm" onclick="setPayment(${o.id},'pending')">Mark unpaid</button>
      <button class="btn btn-ghost btn-sm" onclick="setOrderStatus(${o.id},'shipped')">Mark shipped</button>
      <button class="btn btn-ghost btn-sm" onclick="setOrderStatus(${o.id},'delivered')">Mark delivered</button>
      <a class="btn btn-ghost btn-sm" href="/#/order/${esc(o.order_no)}" target="_blank">Customer view ↗</a>
    </div>`;
  $('#orderModal').classList.add('on');
};

window.setPayment = async function (id, payment_status) {
  try {
    await api('/admin/orders/' + id, { method: 'PATCH', body: { payment_status } });
    toast('Payment marked ' + payment_status);
    closeModal('orderModal');
    loadOrders();
  } catch (err) { toast(err.message, true); }
};

window.closeModal = function (id) { $('#' + id).classList.remove('on'); };

/* ---------------- customers ---------------- */
async function viewCustomers() {
  $('#view').innerHTML = '<div class="spin"></div>';
  const data = await api('/admin/customers');
  cache.customers = data.customers;
  $('#view').innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>Customers</h2><span class="small muted">${data.customers.length} accounts</span></div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Spent</th><th>Joined</th></tr></thead>
        <tbody>
          ${data.customers.map(c => `<tr>
            <td><b>${esc(c.name)}</b></td><td>${esc(c.email)}</td><td>${esc(c.phone || '—')}</td>
            <td>${c.orders}</td><td>${inr(c.spent)}</td><td class="small muted">${dt(c.created_at)}</td>
          </tr>`).join('') || '<tr><td colspan="6" class="empty">No customers yet</td></tr>'}
        </tbody>
      </table></div>
    </div>`;
}

/* ---------------- coupons ---------------- */
async function viewCoupons() {
  $('#view').innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>New coupon</h2></div>
      <div class="panel-body">
        <div class="grid3">
          <div class="field"><label>Code</label><input id="c-code" placeholder="KHAPLI12"></div>
          <div class="field"><label>Type</label><select id="c-type"><option value="pct">Percent off</option><option value="flat">Flat ₹ off</option></select></div>
          <div class="field"><label>Value</label><input id="c-value" type="number" min="1" placeholder="12"></div>
          <div class="field"><label>Minimum order (₹)</label><input id="c-min" type="number" min="0" placeholder="0"></div>
        </div>
        <button class="btn btn-primary" style="margin-top:8px" onclick="createCoupon()">Create coupon</button>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><h2>Coupons</h2></div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Min order</th><th>Status</th><th></th></tr></thead>
        <tbody id="couponRows"><tr><td colspan="6" class="empty">Loading…</td></tr></tbody>
      </table></div>
    </div>`;
  loadCoupons();
}

async function loadCoupons() {
  const data = await api('/admin/coupons');
  cache.coupons = data.coupons;
  $('#couponRows').innerHTML = data.coupons.map(c => `<tr>
    <td><b>${esc(c.code)}</b></td>
    <td>${c.type === 'pct' ? 'Percent' : 'Flat'}</td>
    <td>${c.type === 'pct' ? Number(c.value) + '%' : inr(c.value)}</td>
    <td>${Number(c.min_subtotal) ? inr(c.min_subtotal) : '—'}</td>
    <td><span class="tag ${c.active ? 'green' : 'pill-off'}">${c.active ? 'active' : 'off'}</span></td>
    <td><button class="btn btn-ghost btn-sm" onclick="toggleCoupon(${c.id}, ${c.active})">${c.active ? 'Disable' : 'Enable'}</button></td>
  </tr>`).join('') || '<tr><td colspan="6" class="empty">No coupons</td></tr>';
}

window.createCoupon = async function () {
  try {
    await api('/admin/coupons', {
      method: 'POST',
      body: { code: $('#c-code').value, type: $('#c-type').value, value: Number($('#c-value').value), min_subtotal: Number($('#c-min').value) || 0 }
    });
    toast('Coupon created');
    $('#c-code').value = ''; $('#c-value').value = ''; $('#c-min').value = '';
    loadCoupons();
  } catch (err) { toast(err.message, true); }
};

window.toggleCoupon = async function (id, active) {
  try {
    await api('/admin/coupons/' + id, { method: 'PATCH', body: { active: !active } });
    loadCoupons();
  } catch (err) { toast(err.message, true); }
};

/* ---------------- emails ---------------- */
async function viewEmails() {
  $('#view').innerHTML = '<div class="spin"></div>';
  const data = await api('/admin/emails');
  cache.emails = data.emails;
  $('#view').innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Order emails</h2>
        <span class="tag ${data.mode === 'smtp' ? 'green' : 'amber'}">${data.mode === 'smtp' ? 'SMTP — sending' : 'Outbox only — add SMTP_URL to send'}</span>
      </div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>To</th><th>Subject</th><th>Status</th><th>Queued</th><th></th></tr></thead>
        <tbody>
          ${data.emails.map(e => `<tr>
            <td>${esc(e.to_email)}</td>
            <td>${esc(e.subject)}</td>
            <td><span class="tag ${e.status === 'sent' ? 'green' : (e.status === 'failed' ? 'red' : 'amber')}">${esc(e.status)}</span></td>
            <td class="small muted">${dt(e.created_at)}</td>
            <td><button class="btn btn-ghost btn-sm" onclick="openEmail(${e.id})">Preview</button></td>
          </tr>`).join('') || '<tr><td colspan="5" class="empty">No emails yet — place an order.</td></tr>'}
        </tbody>
      </table></div>
    </div>`;
}

window.openEmail = async function (id) {
  try {
    const { email } = await api('/admin/emails/' + id);
    $('#emBody').innerHTML = `<div class="small muted" style="margin-bottom:8px">To ${esc(email.to_email)} · ${esc(email.subject)}</div>
      <iframe class="mail" title="Email preview" srcdoc="${esc(email.body)}"></iframe>`;
    $('#emailModal').classList.add('on');
  } catch (err) { toast(err.message, true); }
};

/* ---------------- boot ---------------- */
window.addEventListener('hashchange', route);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') $$('.modal').forEach(m => m.classList.remove('on'));
});

(async () => {
  try {
    const { user } = await api('/auth/me');
    if (user && user.role === 'admin') {
      me = user;
      showShell();
      route();
    } else {
      showLogin();
    }
  } catch (_) {
    showLogin();
  }
})();
