const form = document.querySelector('#signup-form');
const companyField = document.querySelector('#company-field');
const companyInput = form.elements.businessName;
const submit = form.querySelector('button');
const status = document.querySelector('#form-status');
const socialLinks = document.querySelector('#social-links');
let available = false;

function selectAudience() {
  const isBusiness = form.elements.audience.value === 'business';
  companyField.hidden = !isBusiness;
  companyInput.disabled = !isBusiness;
  companyInput.required = isBusiness;
}

function showStatus(message, state = '') {
  status.textContent = message;
  status.dataset.state = state;
}

form.addEventListener('change', selectAudience);
document.querySelectorAll('[data-audience]').forEach((link) => {
  link.addEventListener('click', () => {
    form.elements.audience.value = link.dataset.audience;
    selectAudience();
  });
});
selectAudience();

fetch('/api/waitlist', { headers: { Accept: 'application/json' } })
  .then((response) => {
    if (!response.ok) throw new Error('Configuration unavailable');
    return response.json();
  })
  .then((config) => {
    for (const [name, url] of Object.entries(config.socials ?? {})) {
      const link = document.createElement('a');
      link.href = url;
      link.textContent = name;
      socialLinks.append(link);
    }
    socialLinks.hidden = !socialLinks.childElementCount;
    available = config.open === true;
    submit.disabled = !available;
    showStatus(available ? '' : 'The waitlist will open soon.');
  })
  .catch(() =>
    showStatus('The waitlist is currently unavailable. Please check back soon.')
  );

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!available || submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  submit.disabled = true;
  submit.textContent = 'Registering…';
  form.setAttribute('aria-busy', 'true');
  showStatus('');
  try {
    const response = await fetch('/api/waitlist', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(fields),
    });
    const result = await response.json();
    if (!response.ok) {
      showStatus(
        result.message ||
          'We couldn’t save your registration. Please try again.',
        'error'
      );
      return;
    }
    form.reset();
    form.elements.audience.value = fields.audience;
    selectAudience();
    showStatus(
      'You’re on the list. We’ll email you about the ShiftDrop launch.',
      'success'
    );
  } catch {
    showStatus(
      'We couldn’t save your registration. Please try again.',
      'error'
    );
  } finally {
    submit.disabled = false;
    submit.textContent = 'Count me in';
    form.removeAttribute('aria-busy');
  }
});
