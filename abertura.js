(() => {
  const minimumDuration = 2000;
  const screen = document.querySelector('#opening');
  const shell = document.querySelector('#site-shell');
  let elapsed = false;
  let loaded = false;

  screen.hidden = false;
  shell.inert = true;
  document.body.classList.add('opening-visible');

  function dismissWhenReady() {
    if (!elapsed || !loaded) return;
    screen.hidden = true;
    shell.inert = false;
    document.body.classList.remove('opening-visible');
  }

  function onLoadFinished() {
    loaded = true;
    dismissWhenReady();
  }

  document.addEventListener('enade:ready', onLoadFinished, {once: true});
  document.addEventListener('enade:load-error', onLoadFinished, {once: true});
  document.querySelector('script[type="module"]').addEventListener('error', onLoadFinished, {once: true});

  // Allow the opening screen to paint before its minimum display time starts.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    setTimeout(() => {
      elapsed = true;
      dismissWhenReady();
    }, minimumDuration);
  }));
})();
