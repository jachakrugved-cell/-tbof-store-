// UPI payments — demo implementation.
//
// The order total, the UPI ID and the payment window all come from the server.
// The customer pays (in real life) into the UPI ID shown, then confirms with the
// 12-digit UTR their UPI app gave them. Nothing here moves real money: the
// "payment" is recorded in the database exactly the way a real gateway webhook would.
//
// To go live you would replace `confirmUpiPayment()` with a call to your PSP
// (Razorpay / Cashfree / PhonePe) and verify their webhook signature — the rest of
// the flow (pending → paid / failed / expired, unique UTR, admin view) stays the same.
const QRCode = require('qrcode');
const { q } = require('./db');

const UPI_ID = process.env.UPI_ID || 'twobrothersindia@upi';
const UPI_NAME = process.env.UPI_NAME || 'Two Brothers India Farms';
const WINDOW_MIN = Number(process.env.PAYMENT_WINDOW_MINUTES || 15);

const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');

// Standard UPI intent link — opens GPay / PhonePe / Paytm on a phone.
function upiUri(order) {
  const p = new URLSearchParams({
    pa: UPI_ID,
    pn: UPI_NAME,
    am: Number(order.total).toFixed(2),
    cu: 'INR',
    tn: `Order ${order.order_no}`,
    tr: order.order_no
  });
  return 'upi://pay?' + p.toString();
}

async function qrDataUrl(order) {
  return QRCode.toDataURL(upiUri(order), { margin: 1, width: 320, color: { dark: '#123D2E', light: '#FFFFFF' } });
}

const isExpired = order => !!order.payment_expires_at && new Date(order.payment_expires_at).getTime() < Date.now();

/* ---------------- demo UPI payment page ---------------- */
async function paymentPage(order, items) {
  const qr = await qrDataUrl(order);
  const rows = items.map(i => `<tr><td>${i.qty} × ${i.name}<br><span class="muted">${i.variant_label || ''}</span></td><td class="r">${money(i.price * i.qty)}</td></tr>`).join('');
  const paid = order.payment_status === 'paid';
  const expired = isExpired(order);
  const dead = paid || expired || order.payment_status === 'cancelled';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pay with UPI — ${order.order_no}</title>
<style>
  :root{--green:#123D2E;--green-2:#1D5C46;--line:#E6DECD;--cream:#FBF7EF;--ink:#14231C;--soft:#54655B;--terra:#BF5B32}
  *{box-sizing:border-box}
  body{margin:0;background:var(--cream);color:var(--ink);font-family:Helvetica,Arial,sans-serif;padding:20px 14px 40px}
  .card{max-width:470px;margin:0 auto;background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px}
  h1{font-family:Georgia,serif;font-weight:400;font-size:21px;margin:0 0 2px}
  .sub{font-size:12.5px;color:var(--soft)}
  .amount{font-family:Georgia,serif;font-size:34px;margin:14px 0 2px}
  .notice{background:#FFF6E0;border:1px solid #F0D9A0;color:#7A5A00;font-size:12px;border-radius:9px;padding:10px 12px;margin:12px 0;line-height:1.5}
  .notice b{color:#5E4400}
  .box{border:1px solid var(--line);border-radius:12px;padding:14px;margin-top:12px}
  .upi{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#F6F1E4;border-radius:9px;padding:10px 12px}
  .upi code{font-size:14px;font-weight:700;letter-spacing:.01em}
  .copy{font-size:11.5px;font-weight:700;color:var(--green);border:1px solid var(--line);background:#fff;border-radius:7px;padding:6px 10px}
  .qr{display:grid;place-items:center;margin:14px 0 6px}
  .qr img{width:200px;height:200px;border:1px solid var(--line);border-radius:10px}
  .hint{font-size:11.5px;color:var(--soft);text-align:center}
  table{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}
  td{padding:7px 0;border-bottom:1px solid #f1ece0;vertical-align:top}
  .r{text-align:right;white-space:nowrap}
  .muted{color:var(--soft);font-size:11.5px}
  .total{display:flex;justify-content:space-between;font-weight:700;font-size:16px;margin:12px 0 0;padding-top:10px;border-top:1px solid var(--line)}
  label{display:block;font-size:12px;color:var(--soft);margin:14px 0 5px}
  input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:9px;font-size:14px;font-family:inherit}
  input:focus{outline:0;border-color:var(--green);box-shadow:0 0 0 3px rgba(18,61,46,.08)}
  .err{color:#C0392B;font-size:12px;min-height:16px;margin-top:4px}
  button{width:100%;padding:13px;border-radius:9px;font-size:14px;font-weight:700;border:1px solid transparent;cursor:pointer;margin-top:8px;font-family:inherit}
  .pay{background:var(--green);color:#fff}
  .pay:disabled{background:#B9C6BB;cursor:not-allowed}
  .ghost{background:#fff;border-color:var(--line);color:var(--ink);font-weight:600}
  .fail{background:#FBEAE7;border-color:#F3D3CD;color:#A32B1B;font-weight:600}
  .timer{display:flex;align-items:center;justify-content:center;gap:6px;font-size:12.5px;color:var(--soft);margin-top:10px}
  .timer b{color:var(--terra);font-variant-numeric:tabular-nums}
  .state{padding:14px;border-radius:10px;text-align:center;font-size:14px;margin-top:12px}
  .state.paid{background:#DDF0E3;color:#1D6B3D}
  .state.expired{background:#FFF0D0;color:#8A5A00}
  .state.cancelled{background:#FBE0DC;color:#A32B1B}
  .steps{font-size:12px;color:var(--soft);margin:10px 0 0;padding-left:18px;line-height:1.7}
</style></head>
<body>
  <div class="card">
    <h1>Pay with UPI</h1>
    <div class="sub">Order ${order.order_no} · ${order.email}</div>

    ${paid ? `<div class="state paid"><b>Payment already received.</b><br>UTR ${order.payment_utr || '—'}</div>` : ''}
    ${!paid && expired ? '<div class="state expired"><b>This payment window has closed.</b><br>Place the order again, or contact us on WhatsApp 7406753753.</div>' : ''}
    ${order.payment_status === 'cancelled' ? '<div class="state cancelled"><b>Payment cancelled.</b><br>Nothing was charged. Your order is on hold.</div>' : ''}

    <div class="amount">${money(order.total)}</div>
    <div class="sub">${items.reduce((n, i) => n + i.qty, 0)} item(s) · inclusive of GST</div>

    <div class="notice">
      <b>Demo payment — no real money moves.</b><br>
      This page behaves like a UPI collect page, but the confirmation is written straight to the
      database instead of being verified by a bank. Replace it with Razorpay / Cashfree / PhonePe
      before you take real orders.
    </div>

    <div class="box">
      <div class="upi">
        <div><div class="muted">Pay to</div><code>${UPI_ID}</code><div class="muted">${UPI_NAME}</div></div>
        <button class="copy" type="button" onclick="navigator.clipboard&&navigator.clipboard.writeText('${UPI_ID}');this.textContent='Copied'">Copy</button>
      </div>
      <div class="qr"><img src="${qr}" alt="UPI QR code for ${money(order.total)}"></div>
      <div class="hint">Scan with any UPI app, or open this page on your phone and tap the button below.</div>
      <a class="btn" href="${upiUri(order)}" style="display:block;text-align:center;background:#F6F1E4;border:1px solid var(--line);border-radius:9px;padding:12px;margin-top:12px;text-decoration:none;color:#123D2E;font-weight:700;font-size:14px">Open in UPI app</a>
      <ol class="steps">
        <li>Pay ${money(order.total)} to ${UPI_ID}</li>
        <li>Copy the 12-digit UTR / reference number from your UPI app</li>
        <li>Paste it below and confirm</li>
      </ol>
    </div>

    <div class="box">
      <table>${rows}
        ${Number(order.discount) ? `<tr><td>Coupon ${order.coupon || ''}</td><td class="r">− ${money(order.discount)}</td></tr>` : ''}
        <tr><td>Shipping</td><td class="r">${Number(order.shipping) ? money(order.shipping) : 'Free'}</td></tr>
        <tr><td>GST included</td><td class="r">${money(order.tax)}</td></tr>
      </table>
      <div class="total"><span>Total</span><span>${money(order.total)}</span></div>
    </div>

    <form method="POST" action="/api/payments/upi/confirm" id="payForm">
      <input type="hidden" name="order" value="${order.order_no}">
      <label for="utr">UTR / reference number (12 digits)</label>
      <input id="utr" name="utr" inputmode="numeric" maxlength="12" placeholder="123456789012" autocomplete="off" ${dead ? 'disabled' : ''}>
      <label for="vpa">Your UPI ID (optional)</label>
      <input id="vpa" name="vpa" placeholder="yourname@okhdfcbank" autocomplete="off" ${dead ? 'disabled' : ''}>
      <div class="err" id="err"></div>
      <button class="pay" type="submit" ${dead ? 'disabled' : ''}>I have paid ${money(order.total)}</button>
    </form>

    <form method="POST" action="/api/payments/upi/fail" ${dead ? 'style="display:none"' : ''}>
      <input type="hidden" name="order" value="${order.order_no}">
      <button class="fail" type="submit">Simulate a failed payment</button>
    </form>

    <form method="POST" action="/api/payments/upi/cancel" ${dead ? 'style="display:none"' : ''}>
      <input type="hidden" name="order" value="${order.order_no}">
      <button class="ghost" type="submit">Cancel this payment</button>
    </form>

    ${!dead ? `<div class="timer">Payment window closes in <b id="clock">--:--</b></div>` : ''}
    <div class="hint" style="margin-top:10px">Demo UTRs to try: any 12 digits, e.g. 412345678901. Reusing the same UTR on a second order is rejected, exactly like a real gateway.</div>
  </div>

  <script>
    const exp = ${order.payment_expires_at ? new Date(order.payment_expires_at).getTime() : 0};
    const clock = document.getElementById('clock');
    if (clock && exp) {
      const tick = () => {
        const left = Math.max(0, exp - Date.now());
        const m = String(Math.floor(left / 60000)).padStart(2, '0');
        const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
        clock.textContent = m + ':' + s;
        if (left <= 0) {
          clock.textContent = '00:00';
          document.querySelectorAll('#payForm input, #payForm button').forEach(el => el.disabled = true);
          const e = document.getElementById('err');
          if (e) e.textContent = 'Payment window closed. Please place the order again.';
        }
      };
      tick(); setInterval(tick, 1000);
    }
    const form = document.getElementById('payForm');
    if (form) form.addEventListener('submit', e => {
      const utr = document.getElementById('utr').value.trim();
      if (!/^[0-9]{12}$/.test(utr)) {
        e.preventDefault();
        document.getElementById('err').textContent = 'Enter the 12-digit UTR from your UPI app.';
        document.getElementById('utr').focus();
      }
    });
  </script>
</body></html>`;
}

/* ---------------- state changes ---------------- */
async function confirmUpiPayment(orderNo, utr, vpa) {
  const found = await q('select * from orders where order_no=$1', [orderNo]);
  if (!found.rowCount) return { error: 'Order not found.', status: 404 };
  const order = found.rows[0];

  if (order.payment !== 'upi') return { error: 'This order is not a UPI order.', status: 400 };
  if (order.payment_status === 'paid') return { ok: true, already: true, order };
  if (order.payment_status === 'cancelled') return { error: 'This payment was cancelled. Please place the order again.', status: 409 };
  if (isExpired(order)) {
    await q("update orders set payment_status='failed' where id=$1 and payment_status='pending'", [order.id]);
    return { error: 'The payment window has closed. Please place the order again.', status: 409 };
  }
  if (!/^[0-9]{12}$/.test(String(utr || ''))) return { error: 'UTR must be exactly 12 digits.', status: 400 };

  const used = await q('select order_no from orders where payment_utr=$1 and id<>$2', [utr, order.id]);
  if (used.rowCount) return { error: 'That UTR has already been used for another order.', status: 409 };

  try {
    const r = await q(
      `update orders set payment_status='paid', payment_utr=$1, payment_ref=$2
        where id=$3 and payment_status='pending' returning *`,
      [utr, vpa ? 'UPI:' + vpa : 'UPI', order.id]
    );
    if (!r.rowCount) return { ok: true, already: true, order };
    return { ok: true, order: r.rows[0] };
  } catch (err) {
    if (err.code === '23505') return { error: 'That UTR has already been used for another order.', status: 409 };
    throw err;
  }
}

async function failUpiPayment(orderNo) {
  await q("update orders set payment_status='failed' where order_no=$1 and payment_status='pending'", [orderNo]);
}

async function cancelUpiPayment(orderNo) {
  await q("update orders set payment_status='cancelled' where order_no=$1 and payment_status='pending'", [orderNo]);
}

module.exports = {
  UPI_ID, UPI_NAME, WINDOW_MIN, upiUri, qrDataUrl, paymentPage,
  confirmUpiPayment, failUpiPayment, cancelUpiPayment, isExpired
};
