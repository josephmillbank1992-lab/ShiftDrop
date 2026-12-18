const { timingSafeEqual, createHmac } = require('node:crypto');

const tables = { worker: 'worker_waitlist', business: 'business_waitlist' };
const site = 'https://www.shiftdropuk.com';

async function db(path, options = {}) {
  const response = await fetch(process.env.SUPABASE_URL + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: process.env.SUPABASE_SECRET_KEY,
      'Content-Type': 'application/json',
      ...options.headers,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw new Error('Database request failed (' + response.status + ')');
  return response;
}

function noStore(res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

function sameOrigin(req) {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function body(req) {
  const raw =
    typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  if (!raw || Buffer.byteLength(raw) > 4096) throw new Error('Invalid body');
  const value = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid body');
  return value;
}

function equal(a, b) {
  return (
    typeof a === 'string' &&
    typeof b === 'string' &&
    a.length > 0 &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}

async function admin(req) {
  const token = (req.headers.cookie || '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('__Host-shiftdrop-admin='))
    ?.split('=')[1];
  if (!token || !process.env.SHIFTDROP_ADMIN_EMAILS) return false;
  const response = await fetch(process.env.SUPABASE_URL + '/auth/v1/user', {
    headers: {
      apikey: process.env.SUPABASE_SECRET_KEY,
      Authorization: 'Bearer ' + token,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const user = await response.json();
  return allowedUser(user);
}

function allowedUser(user) {
  const emails = (process.env.SHIFTDROP_ADMIN_EMAILS || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim());
  return Boolean(
    user?.email_confirmed_at &&
    user.email &&
    emails.includes(user.email.toLowerCase())
  );
}

function unsubscribeToken(audience, email) {
  if (!process.env.SHIFTDROP_UNSUBSCRIBE_SECRET)
    throw new Error('Unsubscribe signing is not configured');
  const data = Buffer.from(JSON.stringify({ audience, email })).toString(
    'base64url'
  );
  const signature = createHmac(
    'sha256',
    process.env.SHIFTDROP_UNSUBSCRIBE_SECRET
  )
    .update(data)
    .digest('base64url');
  return data + '.' + signature;
}

function readUnsubscribeToken(token) {
  try {
    if (typeof token !== 'string' || token.length > 1000) return null;
    const [data, signature, extra] = token.split('.');
    if (extra || !signature) return null;
    const expected = createHmac(
      'sha256',
      process.env.SHIFTDROP_UNSUBSCRIBE_SECRET
    )
      .update(data)
      .digest('base64url');
    if (!equal(signature, expected)) return null;
    const value = JSON.parse(Buffer.from(data, 'base64url').toString());
    return Object.hasOwn(tables, value.audience) &&
      typeof value.email === 'string'
      ? value
      : null;
  } catch {
    return null;
  }
}

module.exports = {
  db,
  tables,
  site,
  noStore,
  sameOrigin,
  body,
  equal,
  admin,
  allowedUser,
  unsubscribeToken,
  readUnsubscribeToken,
};
