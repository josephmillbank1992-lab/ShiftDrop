const {
  db,
  tables,
  noStore,
  body,
  readUnsubscribeToken,
} = require('../lib/server');

module.exports = async (req, res) => {
  noStore(res);
  if (req.method !== 'POST')
    return res
      .status(405)
      .json({ message: 'Open the unsubscribe link in your email.' });
  try {
    const value = readUnsubscribeToken(body(req).token);
    if (!value)
      return res
        .status(400)
        .json({
          message:
            'This link is invalid. Email connect@shiftdropuk.com to unsubscribe.',
        });
    await db(
      tables[value.audience] +
        '?' +
        new URLSearchParams({
          email: 'eq.' + value.email,
          unsubscribed_at: 'is.null',
        }),
      {
        method: 'PATCH',
        body: JSON.stringify({ unsubscribed_at: new Date().toISOString() }),
      }
    );
    return res.status(200).json({ ok: true });
  } catch {
    return res
      .status(503)
      .json({
        message:
          'We couldn’t update your preferences. Please try again or email connect@shiftdropuk.com.',
      });
  }
};
