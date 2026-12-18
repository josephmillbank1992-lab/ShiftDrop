fetch('/api/waitlist')
  .then((response) => (response.ok ? response.json() : null))
  .then((config) => {
    if (!config?.privacy) return;
    const { controller, email, processing, retention } = config.privacy;
    document.querySelector('#controller-name').textContent = controller;
    const contact = document.querySelector('#privacy-email');
    contact.textContent = email;
    contact.href = 'mailto:' + email;
    document.querySelector('#privacy-retention').textContent = retention;
    const processingDetails = document.querySelector('#privacy-processing');
    processingDetails.textContent = processing;
    processingDetails.hidden = false;
    document.querySelector('#privacy-controller').hidden = false;
    document.querySelector('#privacy-preview').hidden = config.open;
  })
  .catch(() => {});
