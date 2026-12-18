const { db, tables, admin, noStore, sameOrigin } = require('../lib/server');
const { deliver, configured } = require('../lib/delivery');

function csvCell(value) {
  let text = String(value ?? '');
  // Stop names, locations and emails being interpreted as spreadsheet formulas.
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

async function rows(audience, active, offset, limit) {
  const params = new URLSearchParams({
    select: '*',
    order: 'registered_at.desc,email.asc',
    offset: String(offset),
    limit: String(limit),
  });
  if (active) params.set('unsubscribed_at', 'is.null');
  const response = await db(tables[audience] + '?' + params, {
    headers: { Prefer: 'count=exact' },
  });
  const data = await response.json();
  return {
    rows: data.map((row) => ({ audience, ...row })),
    total: Number(response.headers.get('content-range')?.split('/')[1] || 0),
  };
}

module.exports = async (req, res) => {
  noStore(res);
  try {
    if (!(await admin(req)))
      return res.status(401).json({ message: 'Please sign in again.' });
    if (req.method === 'POST') {
      if (!sameOrigin(req))
        return res
          .status(403)
          .json({ message: 'Open the ShiftDrop admin page.' });
      return res.status(200).json(await deliver());
    }
    if (req.method !== 'GET')
      return res.status(405).json({ message: 'Method not allowed.' });
    const audience = req.query.audience || 'worker';
    if (!Object.hasOwn(tables, audience))
      return res.status(400).json({ message: 'Choose workers or businesses.' });
    const active = req.query.active !== 'false';
    if (req.query.export === 'csv') {
      const columns = [
        'audience',
        'full_name',
        'email',
        'business_name',
        'location',
        'registered_at',
        'consent_version',
        'unsubscribed_at',
      ];
      let all = [];
      for (let offset = 0; ; offset += 500) {
        const page = await rows(audience, active, offset, 500);
        all.push(...page.rows);
        if (all.length >= page.total) break;
        if (offset >= 49500)
          return res
            .status(413)
            .json({
              message:
                'This export is too large. Contact support for a full export.',
            });
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="shiftdrop-${audience}-${active ? 'opted-in' : 'all'}-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      return res
        .status(200)
        .send(
          '\uFEFF' +
            [columns, ...all.map((row) => columns.map((key) => row[key]))]
              .map((row) => row.map(csvCell).join(','))
              .join('\r\n')
        );
    }
    const page = Math.max(
      0,
      Math.min(100000, Number.parseInt(req.query.page, 10) || 0)
    );
    const [list, pending, failed] = await Promise.all([
      rows(audience, active, page * 50, 50),
      db('waitlist_email_jobs?select=id&status=in.(pending,sending)&limit=1', {
        headers: { Prefer: 'count=exact' },
      }),
      db('waitlist_email_jobs?select=id&status=eq.review&limit=1', {
        headers: { Prefer: 'count=exact' },
      }),
    ]);
    return res
      .status(200)
      .json({
        ...list,
        page,
        emailsConfigured: configured(),
        pending: Number(
          pending.headers.get('content-range')?.split('/')[1] || 0
        ),
        review: Number(failed.headers.get('content-range')?.split('/')[1] || 0),
      });
  } catch {
    return res
      .status(503)
      .json({
        message:
          'The waiting list is temporarily unavailable. Please try again.',
      });
  }
};
module.exports.csvCell = csvCell;
