const { db, tables, site, unsubscribeToken } = require('./server');
const { welcome, notification } = require('./emails');

function configured() {
  return Boolean(
    process.env.SHIFTDROP_EMAILS_ENABLED === 'true' &&
    process.env.RESEND_API_KEY &&
    process.env.SHIFTDROP_EMAIL_FROM &&
    process.env.SHIFTDROP_NOTIFICATION_EMAIL &&
    process.env.SHIFTDROP_UNSUBSCRIBE_SECRET
  );
}

async function deliver(audience, email) {
  if (!configured()) return { configured: false, sent: 0 };
  const jobs = await (
    await db('rpc/claim_waitlist_emails', {
      method: 'POST',
      body: JSON.stringify({
        p_audience: audience || null,
        p_email: email || null,
      }),
    })
  ).json();
  let sent = 0;
  for (const job of jobs) {
    let status = 'pending';
    let providerId = null;
    let failure = null;
    try {
      const query = new URLSearchParams({
        email: 'eq.' + job.email,
        select: '*',
        limit: '1',
      });
      const [row] = await (await db(tables[job.audience] + '?' + query)).json();
      if (!row || row.unsubscribed_at) {
        status = 'skipped';
      } else {
        const unsubscribe = `${site}/unsubscribe.html#${unsubscribeToken(job.audience, job.email)}`;
        const content =
          job.kind === 'welcome'
            ? welcome(unsubscribe)
            : notification(job.audience, row);
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'shiftdrop-' + job.id,
          },
          body: JSON.stringify({
            from: process.env.SHIFTDROP_EMAIL_FROM,
            to: [
              job.kind === 'welcome'
                ? row.email
                : process.env.SHIFTDROP_NOTIFICATION_EMAIL,
            ],
            reply_to: process.env.SHIFTDROP_PRIVACY_EMAIL,
            ...content,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok)
          throw new Error('Email provider returned ' + response.status);
        providerId = (await response.json()).id;
        if (!providerId)
          throw new Error('Email provider did not confirm acceptance');
        status = 'sent';
        sent++;
      }
    } catch (error) {
      // Keep personal information and provider credentials out of logs.
      failure = error.message.startsWith('Email provider')
        ? error.message
        : 'Email delivery could not be confirmed';
    }
    await db(
      'waitlist_email_jobs?' +
        new URLSearchParams({ id: 'eq.' + job.id, lease: 'eq.' + job.lease }),
      {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          provider_id: providerId,
          last_error: failure,
          sent_at: status === 'sent' ? new Date().toISOString() : null,
          available_at: new Date(Date.now() + 15 * 60000).toISOString(),
        }),
      }
    );
  }
  return { configured: true, sent };
}

module.exports = { deliver, configured };
