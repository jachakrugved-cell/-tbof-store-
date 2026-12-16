// Order emails.
// If SMTP_URL is set (Mailtrap / Resend SMTP / Gmail app password / Ethereal),
// mail is really sent with nodemailer. Otherwise every email is still rendered and
// stored in the `email_outbox` table so you can read it in the admin panel.
const nodemailer = require('nodemailer');
const { q } = require('./db');

const FROM = process.env.MAIL_FROM || 'Two Brothers India Farms <orders@twobrothersindia.com>';
let transport = null;

function getTransport() {
  if (transport) return transport;
  if (!process.env.SMTP_URL) return null;
  transport = nodemailer.createTransport(process.env.SMTP_URL);
  return transport;
}

const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');

function orderEmailHtml(order, items) {
  const rows = items.map(i => `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid #eee">${i.qty} × ${i.name}<br>
        <span style="color:#6b7a70;font-size:12px">${i.variant_label || ''}</span></td>
      <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${money(i.price * i.qty)}</td>
    </tr>`).join('');

  return `<!doctype html><html><body style="margin:0;background:#FBF7EF;font-family:Helvetica,Arial,sans-serif;color:#14231C">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <h1 style="font-family:Georgia,serif;font-weight:400;font-size:24px;margin:0 0 4px">Two Brothers India Farms</h1>
    <p style="color:#54655B;font-size:13px;margin:0 0 20px">Thoughtfully crafted food</p>
    <div style="background:#fff;border:1px solid #E6DECD;border-radius:12px;padding:20px">
      <h2 style="font-family:Georgia,serif;font-weight:400;font-size:19px;margin:0 0 6px">Thank you, ${order.customer_name.split(' ')[0]}.</h2>
      <p style="font-size:13px;color:#54655B;margin:0 0 16px">
        Your order <b>${order.order_no}</b> is confirmed. We will pack it in Pune and ship within 24 hours.
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px">${rows}</table>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px">
        <tr><td style="padding:4px 0;color:#54655B">Subtotal</td><td style="text-align:right">${money(order.subtotal)}</td></tr>
        ${Number(order.discount) ? `<tr><td style="padding:4px 0;color:#54655B">Coupon ${order.coupon || ''}</td><td style="text-align:right">− ${money(order.discount)}</td></tr>` : ''}
        <tr><td style="padding:4px 0;color:#54655B">Shipping</td><td style="text-align:right">${Number(order.shipping) ? money(order.shipping) : 'Free'}</td></tr>
        <tr><td style="padding:4px 0;color:#54655B">Includes GST (${process.env.TAX_RATE || 5}%)</td><td style="text-align:right">${money(order.tax)}</td></tr>
        <tr><td style="padding:10px 0 0;font-weight:700">Total</td><td style="text-align:right;font-weight:700">${money(order.total)}</td></tr>
      </table>
      <p style="font-size:13px;color:#54655B;margin:16px 0 0">
        Delivering to:<br>${order.address}, ${order.city} ${order.pincode}${order.state ? ', ' + order.state : ''}<br>
        ${order.phone}
      </p>
      <p style="font-size:12px;color:#6b7a70;margin:14px 0 0">
        Payment: ${order.payment === 'cod'
          ? 'Cash on delivery — pay ' + money(order.total) + ' when it arrives'
          : 'UPI — ' + (order.payment_status === 'paid' ? 'received' : 'awaiting payment') + (order.payment_utr ? ' · UTR ' + order.payment_utr : '')}
      </p>
    </div>
    <p style="font-size:11px;color:#7E8F82;margin-top:18px">
      TBOF Foods Private Limited · Magarpatta City, Hadapsar, Pune 411028 · 7406753753<br>
      Questions? Reply to this email or WhatsApp us on 7406753753.
    </p>
  </div></body></html>`;
}

async function sendOrderConfirmation(order, items) {
  const subject = `Order ${order.order_no} confirmed — Two Brothers India Farms`;
  const html = orderEmailHtml(order, items);
  const tx = getTransport();
  let status = 'queued';
  let error = null;

  if (tx) {
    try {
      await tx.sendMail({ from: FROM, to: order.email, subject, html });
      status = 'sent';
    } catch (err) {
      status = 'failed';
      error = err.message;
      console.error('[mail] send failed:', err.message);
    }
  } else {
    console.log(`[mail] SMTP_URL not set — order ${order.order_no} email stored in email_outbox`);
  }

  try {
    await q('insert into email_outbox (to_email, subject, body, status, error) values ($1,$2,$3,$4,$5)',
      [order.email, subject, html, status, error]);
  } catch (err) {
    console.error('[mail] could not write outbox row:', err.message);
  }
  return status;
}

module.exports = { sendOrderConfirmation, orderEmailHtml, getTransport };
