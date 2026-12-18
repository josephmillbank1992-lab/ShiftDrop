const { site } = require('./server');
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]
  );

function welcome(unsubscribeUrl) {
  const text =
    "You're in!\n\nWelcome to the first drop.\n\nThank you for registering your interest in ShiftDrop. We're bringing flexible work and smarter staffing to Essex.\n\nYou're now on our waiting list and will be among the first to hear when we launch.\n\nIt's not who you know. It's being in the know.\n\nwww.shiftdropuk.com\n\nYou received this because you joined the ShiftDrop waiting list. Unsubscribe: " +
    unsubscribeUrl;
  const html = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#080908;color:#f6f6ee;font-family:Arial,sans-serif"><div style="display:none;max-height:0;overflow:hidden">You're on the ShiftDrop waiting list. Welcome to the first drop.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:auto;background:#191a17;border-radius:24px"><tr><td style="padding:32px 26px"><a href="${site}" style="color:#c7ff39;font-size:34px;font-weight:bold;letter-spacing:-2px;text-decoration:none">shiftdrop.</a><h1 style="font-size:40px;line-height:1.15;margin:32px 0;color:#f6f6ee">You're in!</h1><h2 style="color:#c7ff39;font-size:25px;line-height:1.3;margin:0 0 28px">Welcome to the first drop.</h2><p style="font-size:20px;line-height:1.6;margin:0 0 24px">Thank you for registering your interest in ShiftDrop. We're bringing flexible work and smarter staffing to Essex.</p><p style="font-size:20px;line-height:1.6;margin:0 0 30px">You're now on our waiting list and will be among the first to hear when we launch.</p><hr style="border:0;border-top:1px solid #45483f;margin:30px 0"><p style="color:#c7ff39;font-size:24px;line-height:1.5">It's not who you know. It's being in the know.</p><a href="${site}" style="color:#f6f6ee;font-size:18px;text-decoration:none">www.shiftdropuk.com</a><p style="font-size:12px;line-height:1.6;color:#c5c8bb;margin:30px 0 0">You received this because you joined the ShiftDrop waiting list.<br><a href="${escape(unsubscribeUrl)}" style="color:#c5c8bb">Unsubscribe from launch emails</a> · <a href="${site}/privacy.html" style="color:#c5c8bb">Privacy policy</a></p></td></tr></table></td></tr></table></body></html>`;
  return { subject: "You're in! Welcome to the first drop.", text, html };
}

function notification(audience, row) {
  const label = audience === 'worker' ? 'Worker' : 'Business';
  const text = [
    `A new ${label.toLowerCase()} has joined the ShiftDrop waiting list.`,
    '',
    `Name: ${row.full_name}`,
    `Email: ${row.email}`,
    `Location: ${row.location}`,
    ...(row.business_name ? [`Business: ${row.business_name}`] : []),
    '',
    `View and export your waiting lists: ${site}/admin.html`,
  ].join('\n');
  return {
    subject: `New ShiftDrop sign-up: ${label}`,
    text,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h1>New ${label.toLowerCase()} sign-up</h1><p>${escape(row.full_name)} has joined the waiting list.</p><p>Email: ${escape(row.email)}<br>Location: ${escape(row.location)}${row.business_name ? '<br>Business: ' + escape(row.business_name) : ''}</p><p><a href="${site}/admin.html">View and export your waiting lists</a></p></div>`,
  };
}

module.exports = { welcome, notification };
