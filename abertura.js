(() => {
  const screen = document.querySelector('#opening');
  const shell = document.querySelector('#site-shell');
  const button = document.querySelector('#opening-continue');
  const status = document.querySelector('#opening-status');
  const preview = new URLSearchParams(location.search).get('previa') === 'abertura';

  screen.hidden = false;
  shell.inert = true;
  document.body.classList.add('opening-visible');
  if (preview) {
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-labelledby', 'opening-title');
  }

  function close(moveFocus = false) {
    screen.hidden = true;
    shell.inert = false;
    document.body.classList.remove('opening-visible');
    if (moveFocus) document.querySelector('#conteudo').focus();
  }

  document.addEventListener('enade:ready', () => {
    if (!preview) {
      close();
      return;
    }
    status.hidden = true;
    button.hidden = false;
    button.focus({preventScroll: true});
  }, {once: true});
  document.addEventListener('enade:load-error', () => close(), {once: true});
  document.querySelector('script[type="module"]').addEventListener('error', () => close(), {once: true});
  button.addEventListener('click', () => close(true));
  screen.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !button.hidden) close(true);
  });
})();
