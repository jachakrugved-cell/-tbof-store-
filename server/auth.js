// Stateless signed-cookie sessions (HMAC-SHA256) — no session store needed.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { q } = require('./db');

const SECRET = process.env.SESSION_SECRET || 'dev-only-secret-change-me';
const COOKIE = 'tbof_session';
const MAX_AGE = 60 * 60 * 24 * 14; // 14 days

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function verify(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i < 0) return;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function setSession(res, user) {
  const token = sign({ uid: user.id, role: user.role, exp: Date.now() + MAX_AGE * 1000 });
  res.setHeader('Set-Cookie',
    `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`);
}

function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// Attaches req.user (or null) on every request.
async function attachUser(req, _res, next) {
  try {
    const token = parseCookies(req.headers.cookie || '')[COOKIE];
    const payload = verify(token);
    if (!payload) return next();
    const r = await q('select id, name, email, phone, role, created_at from users where id=$1', [payload.uid]);
    req.user = r.rows[0] || null;
    next();
  } catch (err) {
    next(err);
  }
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Admin sign-in required.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'This account is not an admin.' });
  next();
}

const hashPassword = pw => bcrypt.hash(pw, 10);
const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);

module.exports = { attachUser, requireUser, requireAdmin, setSession, clearSession, hashPassword, checkPassword, verify, sign };
