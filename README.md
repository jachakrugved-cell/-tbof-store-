# Two Brothers India Farms — full-stack store

A working e-commerce store: Express API + PostgreSQL database + responsive storefront + admin dashboard with photo uploads, orders, stock, coupons and email outbox.

```
Browser ──► Express (server/) ──► PostgreSQL
                │
                ├── public/            storefront SPA  (fetch → /api)
                ├── public/admin.html  admin dashboard (fetch → /api/admin)
                └── public/uploads/    product photos uploaded from the dashboard
```

---

## 1. Quick start

You need **Node.js 18+** and **PostgreSQL 13+**.

```bash
# 1. create the database (any name you like)
createdb tbof                     # or: psql -c "create database tbof;"

# 2. configure
cp .env.example .env              # then edit DATABASE_URL if your Postgres differs

# 3. install, create tables, load the sample catalogue
npm install
npm run setup                     # = npm run migrate && npm run seed

# 4. run
npm start
```

| URL | What |
|---|---|
| http://localhost:3000 | Storefront |
| http://localhost:3000/admin | Admin dashboard |

**Seeded logins — change both before you go live**

| Role | Email | Password |
|---|---|---|
| Admin | `admin@twobrothersindia.com` | `Admin@12345` |
| Customer | `omi@example.com` | `Customer@123` |

Sample data: 9 categories, 28 products with variants, 4 coupons, 7 reviews.

---

## 2. Environment variables

Copy `.env.example` → `.env`. Everything except `DATABASE_URL` has a working default.

| Variable | Required | Default | What it does |
|---|---|---|---|
| `DATABASE_URL` | **yes** | `postgres://postgres:postgres@127.0.0.1:5432/tbof` | Postgres connection string |
| `PGSSL` | no | `false` | `true` for hosted DBs that require SSL (auto-detected for Render/Railway/Supabase/Neon) |
| `PORT` | no | `3000` | HTTP port |
| `SESSION_SECRET` | **set in production** | dev value | HMAC key for the signed session cookie |
| `COOKIE_SECURE` | no | `false` | `true` when served over HTTPS |
| `FREE_SHIP_ABOVE` | no | `999` | Free shipping threshold (₹) |
| `SHIPPING_FEE` | no | `79` | Flat shipping below the threshold (₹) |
| `TAX_RATE` | no | `5` | GST %, **included** in listed prices (shown as a component) |
| `UPI_ID` | no | `twobrothersindia@upi` | UPI ID shown on the payment page (with QR) |
| `UPI_NAME` | no | Two Brothers India Farms | Payee name on the UPI intent link |
| `PAYMENT_WINDOW_MINUTES` | no | `15` | How long a UPI payment stays open |
| `PUBLIC_URL` | optional | request host | Base URL used for the payment return pages |
| `SMTP_URL` | optional | empty | Enables real email. Empty = emails stored in the admin outbox |
| `MAIL_FROM` | no | orders@… | From address on order emails |
| `MAX_UPLOAD_MB` | no | `5` | Max product photo size |

---

## 3. Payments — UPI (demo) and Cash on Delivery

Checkout offers exactly two methods. There is no card form anywhere in the code, and no card data is collected, stored or forwarded.

### UPI — a full demo gateway flow

1. The order is created with `payment_status = pending` and a **15-minute payment window** (`payment_expires_at`).
2. The customer is sent to `/checkout/upi?order=TBOF-…`, which shows:
   - the **amount** (taken from the database, never from the browser),
   - the **UPI ID** (`UPI_ID`) with a copy button and the payee name,
   - a **QR code** encoding a standard `upi://pay?...` intent (amount, payee, order number),
   - an **Open in UPI app** button for phones,
   - a **live countdown** to the end of the window.
3. The customer pays in their UPI app and enters the **12-digit UTR / reference number** from that app (their own UPI ID is optional).
4. Confirming checks everything server-side and writes the result:

| Check | Behaviour |
|---|---|
| UTR format | must be exactly 12 digits, otherwise rejected with a message |
| Reused UTR | rejected — `payment_utr` has a unique index, exactly like a real gateway |
| Expired window | rejected, order moves to `failed` with “the payment window has closed” |
| Already paid | idempotent — a second confirm does not double-apply |
| Cancelled | rejected — the order has to be placed again |

5. On success the customer lands on the order confirmation showing **Payment received**, the UPI ID used and the UTR. The admin panel shows the same UTR, and *Verify & mark paid* / *Mark unpaid* let you override by hand.

You can also **simulate a failure** from the payment page to see the failed-payment path (order stays unpaid, customer can retry from the confirmation screen).

**What is demo about it:** no bank or PSP is contacted. The confirmation is a database write, not a verified bank message. Test UTRs: any 12 digits (e.g. `412345678901`); the same UTR cannot be used twice.

**To go live:** replace `confirmUpiPayment()` in `server/payments.js` with your PSP's API call and verify its webhook signature (Razorpay / Cashfree / PhonePe all support UPI collect + QR). The order states, the unique-UTR guard, the expiry, the admin view and the emails already work the same way, so nothing else changes.

### Cash on delivery

No payment step: the order is created with `payment_status = cod` and the confirmation says *pay ₹X when it arrives*. Admin can mark it paid after collection.

## 4. Email

**Default state: outbox.** With no `SMTP_URL`, every order email is still rendered and saved to the `email_outbox` table — read it in **Admin → Emails → Preview**. Nothing is sent.

**To send real email**, set `SMTP_URL` to any SMTP provider:

```
# Mailtrap (sandbox inbox — best for testing)
SMTP_URL=smtp://USERNAME:PASSWORD@sandbox.smtp.mailtrap.io:2520

# Resend
SMTP_URL=smtps://apikey:YOUR_API_KEY@smtp.resend.com:465

# Gmail (use an app password, not your login password)
SMTP_URL=smtps://you@gmail.com:APP_PASSWORD@smtp.gmail.com:465
```

The Emails page shows `SMTP — sending` once it is configured. Failures are recorded in the outbox with the error message, so nothing disappears silently.

---

## 5. Admin dashboard (`/admin`)

| Section | What you can do |
|---|---|
| **Dashboard** | Revenue, last-30-day orders, orders to fulfil, live products, low-stock count, best sellers, recent orders, integration status |
| **Products** | Add / edit / hide / delete products. Upload a photo (drag-drop or file picker, JPG/PNG/WEBP/AVIF/GIF ≤ 5 MB). Edit price, MRP, stock inline. Manage sizes/variants (label, price, MRP, stock). Concerns, badges, description, bullet points, ingredients, usage, storage |
| **Orders** | Search and filter, change status (pending → packed → shipped → delivered / cancelled), open an order for the full address, items, GST and totals, mark paid/unpaid |
| **Customers** | Accounts with order count and lifetime spend |
| **Coupons** | Create percent or flat coupons with a minimum order, enable/disable |
| **Emails** | Every order email, with an HTML preview |

Photos are written to `public/uploads/` and served from `/uploads/…`. If a product has no photo, the storefront draws a coloured pack illustration instead, so the catalogue never looks broken. To use S3/Cloudinary/Supabase Storage in production, change the storage engine in `server/upload.js` — nothing else moves.

---

## 6. Storefront features

Home (hero slider, press strip, *Top Picks* tabs, *Shop by Concern* tabs, spotlight, reviews, farmer band, newsletter) · category drawer with icon grid · search · category + concern filters and six sort orders (bottom sheets on mobile, sidebar on desktop) · product pages with variants, quantity, tabs and reviews · cart drawer and cart page · coupons · checkout with validation · UPI payment page (QR + UPI ID + UTR) or cash on delivery · order confirmation · customer accounts with order history and profile · wishlist (synced when signed in) · About / Contact / FAQ / Returns / Privacy / Terms pages · WhatsApp button, mobile bottom nav, loading/empty/error states.

Tax: prices are GST-inclusive (Indian retail convention). The order shows *Includes GST (5%)* as a component; change `TAX_RATE` to adjust.

---

## 7. Database

Tables: `categories`, `products`, `variants`, `users`, `addresses`, `orders`, `order_items`, `coupons`, `wishlist`, `reviews`, `email_outbox`. Full DDL in `db/schema.sql`.

```bash
npm run migrate   # create tables / add new columns (safe to re-run)
npm run seed      # wipe catalogue + orders, reload sample data
node db/seed.js --if-empty   # load sample data only when the catalogue is empty (used on hosted first boot)
```

Stock is decremented inside the same transaction that creates the order (`select … for update`), so two people cannot buy the last jar. Out-of-stock items are rejected with a clear message.

---

## 8. API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | — | DB connectivity check |
| GET | `/api/bootstrap` | — | categories, concerns, shipping/tax rules, integration modes |
| GET | `/api/products` | — | `?category=&concern=&q=&sort=&limit=` |
| GET | `/api/products/:slug` | — | product + variants + reviews + related |
| GET | `/api/reviews` | — | latest reviews |
| POST | `/api/coupons/validate` | — | check a code against a subtotal |
| POST | `/api/orders` | — | create order (guest or signed-in), validates stock and recomputes totals server-side |
| GET | `/api/orders/:orderNo` | order email or owner | order lookup for the confirmation page |
| POST | `/api/checkout/upi` | — | returns the UPI payment page URL + UPI ID + expiry |
| GET | `/checkout/upi?order=…` | — | UPI payment page (QR, UPI ID, UTR form, countdown) |
| POST | `/api/payments/upi/confirm` | — | `{order, utr, vpa}` → validates and marks paid |
| POST | `/api/payments/upi/fail` \| `cancel` | — | failure / cancellation paths |
| POST | `/api/auth/register` \| `login` \| `logout` | — | cookie session |
| GET/PATCH | `/api/auth/me` | user | profile |
| GET | `/api/auth/me/orders` | user | order history |
| GET/POST | `/api/auth/me/wishlist` | user | toggle wishlist |
| GET | `/api/admin/stats` \| `products` \| `orders` \| `customers` \| `coupons` \| `emails` | admin | dashboard data |
| POST/PUT/DELETE | `/api/admin/products[/:id]` | admin | catalogue CRUD |
| PATCH | `/api/admin/products/:id/stock` | admin | quick stock edit |
| PATCH | `/api/admin/orders/:id` | admin | status / payment status |
| POST | `/api/admin/upload` | admin | product photo (multipart `photo`) |

---

## 9. Get a shareable link (for a client demo)

This project runs from a terminal, so a public URL has to come from a host. Three routes, fastest first.

### A. Cloudflare quick tunnel — a link in 60 seconds, no account, nothing to deploy

Run the app on your own machine, then expose it:

```bash
# terminal 1
npm start

# terminal 2 (install cloudflared once: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
cloudflared tunnel --url http://localhost:3000
```

It prints a URL like `https://random-words-1234.trycloudflare.com` — that is your shareable link, storefront at `/`, admin at `/admin`. The link lives as long as both processes run (and it changes each time you restart). Good for a call; not for something that must stay up for days.

### B. Render — a permanent link, free plan, ~10 minutes

1. Push this folder to a GitHub repo.
2. [render.com](https://render.com) → **New → Blueprint** → pick the repo. `render.yaml` in this folder creates the web service **and** a free Postgres, wires `DATABASE_URL`, generates `SESSION_SECRET` and sets `PGSSL`/`COOKIE_SECURE` for you.
3. Apply. First boot runs `migrate` then `seed --if-empty`, so the catalogue appears by itself and restarts never wipe orders.
4. Your link: `https://tbof-store.onrender.com` (or whatever name you pick), admin at `/admin`.

Free-plan notes: the service sleeps after ~15 minutes idle and takes ~30s to wake; and Render's free disk is ephemeral, so **uploaded product photos disappear on redeploy** — mount a disk or switch `server/upload.js` to S3/Cloudinary if photos matter for the demo.

### C. Railway / Fly.io / Koyeb — Docker

The included `Dockerfile` (and `Procfile`) do the same `migrate → seed --if-empty → serve` on boot. On Railway: **New Project → Deploy from repo → add PostgreSQL**, then set `DATABASE_URL` (it is injected automatically when you reference the Postgres service) and `PGSSL=true`.

**Before you show anyone:** change the seeded admin password. `PUBLIC_URL` is optional on Render and Railway — the app reads `RENDER_EXTERNAL_URL` / `RAILWAY_PUBLIC_DOMAIN` automatically, so payment return pages point to the right place.

## 10. Deploying in production

1. **Database** — create a Postgres instance (Render, Railway, Supabase, Neon). Copy its connection string into `DATABASE_URL`; most need `PGSSL=true` (auto-detected for those hosts).
2. **App** — deploy the folder to Render/Railway/Fly or any Node host. Build: `npm install` · Start: `npm start` · run `npm run migrate` (and `npm run seed` once if you want the sample catalogue).
3. **Set** `SESSION_SECRET` (long random string), `COOKIE_SECURE=true`, `PUBLIC_URL=https://your-domain.com`, your real `UPI_ID`, and `SMTP_URL` if you want emails to send.
4. **Change the admin password** — the seeded one is public. Register a new account, or update the hash:
   ```bash
   node -e "console.log(require('bcryptjs').hashSync('YourNewPassword',10))"
   psql "$DATABASE_URL" -c "update users set password_hash='<hash>' where email='admin@twobrothersindia.com';"
   ```
5. Product photos live on local disk. On hosts with an ephemeral filesystem, mount a volume or switch `server/upload.js` to object storage.

---

## 11. What is real, what is demo

| Piece | State |
|---|---|
| Database, catalogue, stock, orders, coupons, accounts, wishlist | **Real** — Postgres, transactional |
| Admin dashboard, photo upload, order status, stock edits | **Real** |
| UPI payments | **Demo gateway.** Real QR, real UPI ID, real UTR validation, expiry and unique-reference rules — but no bank/PSP is contacted, so no money moves |
| Order emails | **Rendered + stored by default.** Real sending once `SMTP_URL` is set |
| Cash on delivery | Recorded as an unpaid (`cod`) order — no collection is tracked beyond the admin marking it paid |
| Shipping | Flat fee / free above threshold — no courier API |
| Tax | GST computed as an included component — no e-invoice integration |
| Legal pages | Placeholder drafts, clearly labelled — have them reviewed |
| Product photos in the seed data | None — pack illustrations are drawn in CSS; upload real photos in the dashboard |

---

## 12. Tests

```bash
node test/e2e.js      # needs the server running on :3000 and a seeded DB
```

Runs a headless browser through: home, tabs, filters, search, product page, add to cart, accessibility spot-checks (labelled quantity buttons, labelled checkout fields, live-region toast), UPI checkout → payment page (QR, UPI ID, countdown) → short UTR rejected → UTR confirmed → paid order, customer login, legal pages, mobile layout, admin login, photo upload + product creation, inline stock edit, order status change, coupon creation, email preview. 43 checks, prints PASS/FAIL per step.

---

## 13. Project layout

```
server/
  index.js            app wiring, static files, error handling
  db.js               pg pool + transaction helper
  auth.js             bcrypt + signed-cookie sessions, requireAdmin
  payments.js         UPI payment page (QR, UTR), payment state changes
  mailer.js           order email HTML + SMTP-or-outbox delivery
  upload.js           multer photo uploads → public/uploads
  routes/
    catalog.js        public catalogue API
    auth.js           register / login / profile / wishlist
    orders.js         order creation (stock transaction), coupons, lookup
    checkout.js       UPI payment page route, confirm/fail/cancel, return pages
    admin.js          dashboard, products CRUD, orders, coupons, emails
db/
  schema.sql          all tables
  migrate.js          apply schema + column upgrades
  seed.js             sample catalogue, coupons, users, reviews
public/
  index.html          storefront shell
  admin.html          admin shell
  assets/app.css|js   storefront
  assets/admin.css|js admin dashboard
  uploads/            uploaded product photos
test/e2e.js           browser end-to-end test
render.yaml           one-click Render blueprint (web service + Postgres)
Dockerfile            container image for Railway / Fly / Koyeb
Procfile              process definition for Heroku-style hosts
```
