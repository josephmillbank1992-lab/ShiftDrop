const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const button = document.querySelector('#unsubscribe');
const message = document.querySelector('#message');
if (!token) {
  button.hidden = true;
  message.textContent =
    'Open the unsubscribe link in your ShiftDrop email, or email us below.';
}
button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    const response = await fetch('/api/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    message.textContent =
      'You’re unsubscribed. We won’t send you further launch emails for this waiting list.';
    button.hidden = true;
  } catch (error) {
    message.textContent =
      error.message || 'Please try again or email us below.';
    button.disabled = false;
  }
});
