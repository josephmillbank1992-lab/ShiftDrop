const $ = (selector) => document.querySelector(selector);
let page = 0;
let busy = false;
function status(text, error = false) {
  $('#status').textContent = text;
  $('#status').dataset.state = error ? 'error' : '';
}
function signedIn(value) {
  $('#login').hidden = value;
  $('#dashboard').hidden = !value;
  $('#logout').hidden = !value;
}
function query() {
  return new URLSearchParams({
    audience: $('#audience').value,
    active: $('#active').value,
    page: String(page),
  });
}

async function load() {
  if (busy) return;
  busy = true;
  $('#refresh').disabled = true;
  status('Loading registrations…');
  for (const id of ['audience', 'active', 'export', 'previous', 'next'])
    $('#' + id).disabled = true;
  try {
    const response = await fetch('/api/admin-waitlist?' + query());
    const data = await response.json();
    if (response.status === 401) {
      signedIn(false);
      throw new Error('Please sign in to view the waiting lists.');
    }
    if (!response.ok) throw new Error(data.message);
    signedIn(true);
    $('#total').textContent =
      `${data.total} ${$('#audience').value === 'worker' ? 'workers' : 'businesses'}${$('#active').value === 'true' ? ' opted in' : ' registered'}`;
    $('#rows').replaceChildren();
    for (const row of data.rows) {
      const tr = document.createElement('tr');
      for (const value of [
        row.full_name,
        row.email,
        row.business_name || '—',
        row.location,
        new Date(row.registered_at).toLocaleString('en-GB', {
          timeZone: 'Europe/London',
        }),
        row.unsubscribed_at ? 'Unsubscribed' : 'Opted in',
      ]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      $('#rows').append(tr);
    }
    if (!data.rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = 'No registrations to show yet.';
      tr.append(td);
      $('#rows').append(tr);
    }
    $('#page').textContent =
      `Page ${page + 1} of ${Math.max(1, Math.ceil(data.total / 50))}`;
    $('#previous').disabled = page === 0;
    $('#next').disabled = (page + 1) * 50 >= data.total;
    $('#email-status').textContent = data.emailsConfigured
      ? `${data.pending} emails pending. ${data.review} need a delivery check before resending.`
      : 'Email sending is awaiting connection. Registrations are still saved safely.';
    $('#retry').disabled = !data.emailsConfigured || data.pending === 0;
    status('');
  } catch (error) {
    status(error.message || 'Could not load the waiting list.', true);
  } finally {
    busy = false;
    for (const id of ['audience', 'active', 'export', 'refresh'])
      $('#' + id).disabled = false;
  }
}

$('#login').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#login button');
  button.disabled = true;
  status('Signing in…');
  try {
    const response = await fetch('/api/admin-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(event.target))),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    $('#login').reset();
    await load();
  } catch (error) {
    status(error.message || 'Could not sign in.', true);
  } finally {
    button.disabled = false;
  }
});
$('#logout').addEventListener('click', async () => {
  try {
    const response = await fetch('/api/admin-session', { method: 'DELETE' });
    if (!response.ok) throw new Error();
    signedIn(false);
    $('#rows').replaceChildren();
    status('Signed out.');
  } catch {
    status('Could not sign out. Please try again.', true);
  }
});
for (const id of ['audience', 'active'])
  $('#' + id).addEventListener('change', () => {
    if (busy) return;
    page = 0;
    load();
  });
$('#refresh').addEventListener('click', load);
$('#previous').addEventListener('click', () => {
  if (!busy) {
    page--;
    load();
  }
});
$('#next').addEventListener('click', () => {
  if (!busy) {
    page++;
    load();
  }
});
$('#export').addEventListener('click', async () => {
  const button = $('#export');
  button.disabled = true;
  status('Preparing your export…');
  try {
    const params = query();
    params.set('export', 'csv');
    const response = await fetch('/api/admin-waitlist?' + params);
    if (!response.ok) throw new Error((await response.json()).message);
    const url = URL.createObjectURL(await response.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download =
      response.headers
        .get('content-disposition')
        ?.match(/filename="([^"]+)"/)?.[1] || 'shiftdrop-waitlist.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('Export downloaded.');
  } catch (error) {
    status(error.message || 'Could not export the waiting list.', true);
  } finally {
    button.disabled = false;
  }
});
$('#retry').addEventListener('click', async () => {
  $('#retry').disabled = true;
  try {
    const response = await fetch('/api/admin-waitlist', { method: 'POST' });
    if (!response.ok) throw new Error();
    await load();
  } catch {
    status('Emails could not be processed. Please try again later.', true);
    $('#retry').disabled = false;
  }
});
load();
