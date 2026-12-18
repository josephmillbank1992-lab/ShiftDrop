const {
  noStore,
  sameOrigin,
  body,
  allowedUser,
  admin,
} = require('../lib/server');
const cookieName = '__Host-shiftdrop-admin';

module.exports = async (req, res) => {
  noStore(res);
  try {
    if (req.method === 'GET')
      return res.status((await admin(req)) ? 200 : 401).json({});
    if (!['POST', 'DELETE'].includes(req.method))
      return res.status(405).json({ message: 'Method not allowed.' });
    if (!sameOrigin(req))
      return res
        .status(403)
        .json({ message: 'Please sign in from the ShiftDrop admin page.' });
    if (req.method === 'DELETE') {
      res.setHeader(
        'Set-Cookie',
        `${cookieName}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`
      );
      return res.status(200).json({ ok: true });
    }
    if (!process.env.SHIFTDROP_ADMIN_EMAILS)
      return res.status(503).json({ message: 'Admin access is being set up.' });
    const { email, password } = body(req);
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      email.length > 254 ||
      password.length > 1000
    )
      return res
        .status(400)
        .json({ message: 'Enter your email and password.' });
    // Supabase applies the authentication rate limits and verifies the password.
    const response = await fetch(
      process.env.SUPABASE_URL + '/auth/v1/token?grant_type=password',
      {
        method: 'POST',
        headers: {
          apikey: process.env.SUPABASE_SECRET_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!response.ok)
      return res
        .status(response.status === 429 ? 429 : 401)
        .json({
          message:
            response.status === 429
              ? 'Too many sign-in attempts. Please try again later.'
              : 'Check your email and password.',
        });
    const session = await response.json();
    if (!allowedUser(session.user))
      return res
        .status(403)
        .json({ message: 'This account does not have waiting-list access.' });
    // No refresh token or client-readable credentials are saved in the browser.
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${session.access_token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${Math.min(session.expires_in || 3600, 3600)}`
    );
    return res.status(200).json({ ok: true });
  } catch {
    return res
      .status(503)
      .json({
        message: 'Sign-in is temporarily unavailable. Please try again.',
      });
  }
};
