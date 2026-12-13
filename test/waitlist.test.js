const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { unsubscribeToken, readUnsubscribeToken } = require('../lib/server');
const { welcome, notification } = require('../lib/emails');
const { csvCell } = require('../api/admin-waitlist');
const { deliver } = require('../lib/delivery');
const waitlist = require('../api/waitlist');
const adminList = require('../api/admin-waitlist');
const unsubscribe = require('../api/unsubscribe');
const originalFetch = global.fetch;
const originalEnv = { ...process.env };

beforeEach(() => {
  Object.assign(process.env, {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
    SHIFTDROP_UNSUBSCRIBE_SECRET: 'test-secret-only-for-local-tests',
    SHIFTDROP_WAITLIST_OPEN: 'true',
    SHIFTDROP_CONTROLLER: 'ShiftDrop',
    SHIFTDROP_PRIVACY_EMAIL: 'connect@shiftdropuk.com',
    SHIFTDROP_PROCESSING_NOTICE: 'Test',
    SHIFTDROP_RETENTION_NOTICE: 'Test',
  });
  delete process.env.SHIFTDROP_EMAILS_ENABLED;
});
afterEach(() => {
  global.fetch = originalFetch;
  process.env = { ...originalEnv };
});

function res() {
  return {
    code: 200,
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(n) {
      this.code = n;
      return this;
    },
    json(value) {
      this.value = value;
      return this;
    },
    send(value) {
      this.value = value;
      return this;
    },
  };
}
function json(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}
const fields = {
  audience: 'worker',
  fullName: 'Test User',
  email: 'test@example.com',
  location: 'Essex',
  consent: 'yes',
};
function enable() {
  Object.assign(process.env, {
    SHIFTDROP_EMAILS_ENABLED: 'true',
    RESEND_API_KEY: 're_test',
    SHIFTDROP_EMAIL_FROM: 'ShiftDrop <connect@shiftdropuk.com>',
    SHIFTDROP_NOTIFICATION_EMAIL: 'connect@shiftdropuk.com',
  });
}

test('unsubscribe tokens reject tampering and preserve plus-tag email addresses', () => {
  const token = unsubscribeToken('business', 'hello+tag@example.com');
  assert.deepEqual(readUnsubscribeToken(token), {
    audience: 'business',
    email: 'hello+tag@example.com',
  });
  assert.equal(readUnsubscribeToken(token + 'x'), null);
  assert.equal(readUnsubscribeToken(token + '.extra'), null);
  assert.equal(readUnsubscribeToken('not-a-token'), null);
});
test('CSV quotes values and prevents formula execution, including leading whitespace', () => {
  for (const value of [
    '=HYPERLINK("bad")',
    ' +SUM(1)',
    '@a',
    '-1',
    '\tformula',
  ])
    assert.match(csvCell(value), /^"'/);
  assert.equal(csvCell('A "quoted", name'), '"A ""quoted"", name"');
});
test('welcome matches the provided copy and notification escapes untrusted values', () => {
  const email = welcome('https://www.shiftdropuk.com/unsubscribe.html#test');
  assert.match(email.html, /Welcome to the first drop/);
  assert.match(email.text, /smarter staffing to Essex/);
  assert.match(email.html, /Unsubscribe/);
  assert.doesNotMatch(
    notification('worker', {
      full_name: '<img src=x>',
      email: 'x@example.com',
      location: '<script>',
    }).html,
    /<img|<script>/
  );
});
test('saved signup succeeds when email processing fails', async () => {
  enable();
  let calls = 0;
  global.fetch = async () => {
    if (++calls === 1) return new Response(null, { status: 201 });
    throw new Error('Email processing unavailable');
  };
  const response = res();
  await waitlist(
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
      },
      body: fields,
    },
    response
  );
  assert.equal(response.code, 200);
  assert.equal(response.value.ok, true);
});
test('failed database save never starts email sending', async () => {
  enable();
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return json({}, 503);
  };
  const response = res();
  await waitlist(
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: fields,
    },
    response
  );
  assert.equal(response.code, 502);
  assert.equal(calls, 1);
});
test('no consent, cross-site submission and honeypots cannot send emails', async () => {
  let calls = 0;
  global.fetch = async () => {
    calls++;
    throw new Error();
  };
  for (const [headers, body, expected] of [
    [{ 'content-type': 'application/json' }, { ...fields, consent: 'no' }, 400],
    [{ 'sec-fetch-site': 'cross-site' }, fields, 403],
    [
      { 'content-type': 'application/json' },
      { ...fields, website: 'spam' },
      200,
    ],
  ]) {
    const response = res();
    await waitlist({ method: 'POST', headers, body }, response);
    assert.equal(response.code, expected);
  }
  assert.equal(calls, 0);
});
test('admin does not expose registrations without a verified allowlisted session', async () => {
  global.fetch = async () => {
    throw new Error('Must not query data');
  };
  const response = res();
  await adminList({ method: 'GET', headers: {}, query: {} }, response);
  assert.equal(response.code, 401);
  assert.match(response.headers['Cache-Control'], /no-store/);
});
test('admin rejects a valid Supabase user outside the allowlist', async () => {
  process.env.SHIFTDROP_ADMIN_EMAILS = 'owner@example.com';
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return json({
      email: 'other@example.com',
      email_confirmed_at: '2026-01-01',
    });
  };
  const response = res();
  await adminList(
    {
      method: 'GET',
      headers: { cookie: '__Host-shiftdrop-admin=valid-test-token' },
      query: {},
    },
    response
  );
  assert.equal(response.code, 401);
  assert.equal(calls, 1);
});
test('default export excludes unsubscribed records and uses all pages', async () => {
  process.env.SHIFTDROP_ADMIN_EMAILS = 'owner@example.com';
  let pages = 0;
  global.fetch = async (url) => {
    if (url.includes('/auth/'))
      return json({
        email: 'owner@example.com',
        email_confirmed_at: '2026-01-01',
      });
    assert.match(url, /unsubscribed_at=is.null/);
    pages++;
    return json(
      [
        {
          full_name: pages === 1 ? '=test' : 'Second',
          email: 'test@example.com',
        },
      ],
      200,
      { 'Content-Range': `${pages - 1}-${pages - 1}/501` }
    );
  };
  const response = res();
  // The server uses 500-row offsets and count=exact rather than silently accepting the API's default row cap.
  global.fetch = ((original) => async (url, options) => {
    const result = await original(url, options);
    if (url.includes('/rest/'))
      return json(
        pages === 1
          ? Array.from({ length: 500 }, () => ({
              full_name: '=test',
              email: 'test@example.com',
            }))
          : [{ full_name: 'Second', email: 'two@example.com' }],
        200,
        { 'Content-Range': '0-499/501' }
      );
    return result;
  })(global.fetch);
  await adminList(
    {
      method: 'GET',
      headers: { cookie: '__Host-shiftdrop-admin=valid-test-token' },
      query: { export: 'csv' },
    },
    response
  );
  assert.equal(response.code, 200);
  assert.equal(pages, 2);
  assert.match(response.value, /Second/);
  assert.match(response.value, /'=test/);
});
test('queued welcome and owner alert use separate recipients and stable idempotency keys', async () => {
  enable();
  const sends = [];
  const updates = [];
  global.fetch = async (url, options = {}) => {
    if (url.includes('claim_waitlist_emails'))
      return json(
        ['welcome', 'notification'].map((kind, i) => ({
          id: `id-${i}`,
          lease: 'lease',
          kind,
          audience: 'worker',
          email: 'test@example.com',
        }))
      );
    if (url.includes('worker_waitlist?'))
      return json([
        {
          full_name: 'Test User',
          email: 'test@example.com',
          location: 'Essex',
          unsubscribed_at: null,
        },
      ]);
    if (url === 'https://api.resend.com/emails') {
      sends.push({ ...JSON.parse(options.body), headers: options.headers });
      return json({ id: 'provider-id' });
    }
    updates.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  };
  assert.equal((await deliver('worker', 'test@example.com')).sent, 2);
  assert.deepEqual(
    sends.map((s) => s.to[0]),
    ['test@example.com', 'connect@shiftdropuk.com']
  );
  assert.equal(sends[0].headers['Idempotency-Key'], 'shiftdrop-id-0');
  assert.ok(updates.every((u) => u.status === 'sent'));
});
test('withdrawal suppresses queued emails before sending', async () => {
  enable();
  let sent = false;
  let updated;
  global.fetch = async (url, options = {}) => {
    if (url.includes('claim_waitlist_emails'))
      return json([
        {
          id: 'id',
          lease: 'lease',
          audience: 'worker',
          kind: 'welcome',
          email: 'test@example.com',
        },
      ]);
    if (url.includes('worker_waitlist?'))
      return json([{ unsubscribed_at: '2026-12-08' }]);
    if (url.includes('resend.com')) {
      sent = true;
      throw new Error();
    }
    updated = JSON.parse(options.body);
    return new Response(null, { status: 204 });
  };
  await deliver();
  assert.equal(sent, false);
  assert.equal(updated.status, 'skipped');
});
test('invalid unsubscribe token cannot change the database', async () => {
  global.fetch = async () => {
    throw new Error('Must not call database');
  };
  const response = res();
  await unsubscribe({ method: 'POST', body: { token: 'forged' } }, response);
  assert.equal(response.code, 400);
});
