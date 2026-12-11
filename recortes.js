export function renderZoomButton() {
  return '<button type="button" class="zoom-trigger" aria-haspopup="dialog">Ampliar</button>';
}

export function bindRecorteViewer(root) {
  const trigger = root.querySelector('.zoom-trigger');
  if (!trigger) return;
  trigger.addEventListener('click', () => openViewer(trigger));
}

function openViewer(trigger) {
  const figures = [...trigger.parentElement.querySelectorAll('figure')];
  const dialog = document.createElement('dialog');
  dialog.className = 'recorte-viewer';
  dialog.setAttribute('aria-labelledby', 'recorte-titulo');
  dialog.innerHTML = `<header class="recorte-toolbar">
    <h2 id="recorte-titulo">Material da questão</h2>
    <div class="recorte-controls" aria-label="Ampliação">
      <button type="button" data-zoom="-1" aria-label="Reduzir">−</button>
      <button type="button" data-zoom="0" aria-label="Ajustar à tela">Ajustar</button>
      <button type="button" data-zoom="1" aria-label="Aumentar">+</button>
    </div>
    <button type="button" class="recorte-close" autofocus>Fechar</button>
  </header>
  <div class="recorte-scroll" tabindex="0" aria-label="Material ampliado. Use a rolagem para percorrer a imagem.">
    <div class="recorte-content"></div>
  </div>`;
  const panel = dialog.querySelector('.recorte-scroll');
  const content = dialog.querySelector('.recorte-content');
  const images = figures.map(figure => {
    const copy = figure.cloneNode(true);
    const img = copy.querySelector('img');
    content.append(copy);
    return img;
  });
  const levels = [1, 1.5, 2, 3];
  let zoom = 0;
  const reduce = dialog.querySelector('[data-zoom="-1"]');
  const increase = dialog.querySelector('[data-zoom="1"]');
  function updateZoom() {
    const available = content.clientWidth;
    for (const img of images) {
      const width = img.naturalWidth || Number(img.getAttribute('width')) || available;
      img.style.width = `${Math.min(available, width) * levels[zoom]}px`;
    }
    reduce.disabled = zoom === 0;
    increase.disabled = zoom === levels.length - 1;
  }
  const resize = new ResizeObserver(updateZoom);
  dialog.querySelector('.recorte-controls').addEventListener('click', event => {
    const control = event.target.closest('[data-zoom]');
    if (!control) return;
    const step = Number(control.dataset.zoom);
    zoom = step === 0 ? 0 : Math.max(0, Math.min(zoom + step, levels.length - 1));
    updateZoom();
    if (!step) panel.scrollTo(0, 0);
    if (control.disabled) dialog.querySelector('[data-zoom="0"]').focus({preventScroll: true});
  });
  dialog.querySelector('.recorte-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    resize.disconnect();
    dialog.remove();
    document.body.classList.remove('recorte-open');
    trigger.focus({preventScroll: true});
  }, {once: true});
  document.body.append(dialog);
  dialog.showModal();
  document.body.classList.add('recorte-open');
  resize.observe(content);
  for (const img of images) img.addEventListener('load', updateZoom, {once: true});
  updateZoom();
}
