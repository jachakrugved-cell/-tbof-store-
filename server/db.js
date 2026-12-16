const { loadEnv } = require('./env');
loadEnv();

const { Pool } = require('pg');

const connectionString =
  process.env.DATABASE_URL ||
  'postgres://postgres:postgres@127.0.0.1:5432/tbof';

// Most hosted providers (Render, Railway, Supabase, Neon) need SSL.
const needsSsl =
  process.env.PGSSL === 'true' ||
  /sslmode=require/.test(connectionString) ||
  /(render\.com|railway|supabase|neon\.tech|amazonaws)/.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : false,
  max: Number(process.env.PG_POOL_MAX || 10)
});

pool.on('error', err => console.error('[pg] idle client error', err.message));

const q = (text, params) => pool.query(text, params);

async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, q, tx };
