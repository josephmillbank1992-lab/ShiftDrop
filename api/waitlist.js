const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const tables = { worker: 'worker_waitlist', business: 'business_waitlist' };
const maxBodyBytes = 4096;
const consentVersion = 'launch-email-v1';
const { deliver } = require('../lib/delivery');

function clean(input, max) {
  if (typeof input !== 'string') return '';
  const value = input.trim();
  return value.length <= max ? value : '';
}

function socialLink(value, hosts) {
  try {
    const url = new URL(value);
    if (
      url.protocol === 'https:' &&
      hosts.includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.pathname !== '/'
    )
      return url.href;
  } catch {}
  return undefined;
}

function settings(env) {
  const privacy = {
    controller: clean(env.SHIFTDROP_CONTROLLER, 180),
    email: clean(env.SHIFTDROP_PRIVACY_EMAIL, 254),
    processing: clean(env.SHIFTDROP_PROCESSING_NOTICE, 2000),
    retention: clean(env.SHIFTDROP_RETENTION_NOTICE, 1000),
  };
  const privacyReady =
    privacy.controller &&
    emailPattern.test(privacy.email) &&
    privacy.processing &&
    privacy.retention;
  const open = Boolean(
    env.SHIFTDROP_WAITLIST_OPEN === 'true' &&
    privacyReady &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SUPABASE_URL ?? '') &&
    env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')
  );
  return {
    open,
    privacy: privacyReady ? privacy : null,
    socials: {
      Instagram: socialLink(env.SHIFTDROP_INSTAGRAM_URL, [
        'www.instagram.com',
        'instagram.com',
      ]),
      TikTok: socialLink(env.SHIFTDROP_TIKTOK_URL, [
        'www.tiktok.com',
        'tiktok.com',
      ]),
      Facebook: socialLink(env.SHIFTDROP_FACEBOOK_URL, [
        'www.facebook.com',
        'facebook.com',
      ]),
      LinkedIn: socialLink(env.SHIFTDROP_LINKEDIN_URL, [
        'www.linkedin.com',
        'linkedin.com',
      ]),
    },
  };
}

module.exports = async function waitlist(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const config = settings(process.env);
  if (req.method === 'GET') return res.status(200).json(config);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ message: 'Method not allowed.' });
  }
  if (!config.open)
    return res.status(503).json({ message: 'The waitlist will open soon.' });
  if (
    req.headers['sec-fetch-site'] &&
    req.headers['sec-fetch-site'] !== 'same-origin'
  ) {
    return res
      .status(403)
      .json({ message: 'Submit this form from the ShiftDrop website.' });
  }
  if (
    !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')
  ) {
    return res
      .status(415)
      .json({ message: 'Open the ShiftDrop waitlist form and try again.' });
  }
  let body;
  try {
    const raw =
      typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (!raw || Buffer.byteLength(raw) > maxBodyBytes)
      throw new Error('Invalid body size');
    body = JSON.parse(raw);
    if (!body || Array.isArray(body) || typeof body !== 'object')
      throw new Error('Invalid body');
  } catch {
    return res
      .status(400)
      .json({ message: 'Check your details and try again.' });
  }

  if (body.website) return res.status(200).json({ ok: true });
  const { audience, consent } = body;
  const fullName = clean(body.fullName, 100);
  const email = clean(body.email, 254).toLowerCase();
  const location = clean(body.location, 80);
  const businessName = clean(body.businessName, 120);
  if (
    (audience !== 'worker' && audience !== 'business') ||
    consent !== 'yes' ||
    !fullName ||
    !emailPattern.test(email) ||
    !location ||
    (audience === 'business' && !businessName)
  ) {
    return res
      .status(400)
      .json({
        message:
          'Check your details and tick the box to receive launch emails.',
      });
  }

  const row = {
    full_name: fullName,
    email,
    location,
    consent_version: consentVersion,
  };
  if (audience === 'business') row.business_name = businessName;
  try {
    const response = await fetch(
      process.env.SUPABASE_URL +
        '/rest/v1/' +
        tables[audience] +
        '?on_conflict=email',
      {
        method: 'POST',
        headers: {
          apikey: process.env.SUPABASE_SECRET_KEY,
          'Content-Type': 'application/json',
          Prefer: 'resolution=ignore-duplicates,return=minimal',
        },
        body: JSON.stringify(row),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!response.ok) throw new Error('Database returned ' + response.status);
    // The insert trigger records email jobs in the same transaction as the sign-up.
    // Failure to send must never turn a saved registration into an apparent failure.
    try {
      await deliver(audience, email);
    } catch {
      console.error('Waitlist email processing deferred');
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Waitlist write failed:', error.name);
    return res
      .status(502)
      .json({
        message: 'We couldn’t save your registration. Please try again.',
      });
  }
};
