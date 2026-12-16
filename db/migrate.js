// Creates every table and adds new columns to an existing database. Safe to re-run.
const fs = require('fs');
const path = require('path');
const { pool } = require('../server/db');

const UPGRADES = [
  `alter table products add column if not exists image text`,
  `alter table orders add column if not exists tax numeric(10,2) default 0`,
  `alter table orders add column if not exists payment_status text not null default 'pending'`,
  `alter table orders add column if not exists payment_ref text`,
  `alter table orders add column if not exists payment_utr text`,
  `alter table orders add column if not exists payment_expires_at timestamptz`,
  `create unique index if not exists orders_payment_utr_key on orders(payment_utr) where payment_utr is not null`
];

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  for (const stmt of UPGRADES) await pool.query(stmt);
  console.log('✔ schema applied (tables + column upgrades)');
  await pool.end();
})().catch(err => {
  console.error('✖ migrate failed:', err.message);
  process.exit(1);
});
