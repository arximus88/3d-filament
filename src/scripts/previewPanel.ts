// Product panel of the catalog (components/PreviewPanel.astro). On a wide
// screen it stands beside the grid and the page stays usable, so another card
// just replaces its content; under 1024px it is a modal sheet.

interface Facts {
  href?: string;
  nozzle?: string;
  bed?: string;
  notes?: string[];
}

const panel = document.getElementById('preview')!;
const backdrop = document.getElementById('previewBackdrop')!;
const body = panel.querySelector<HTMLElement>('.preview-body')!;
const facts: Record<string, Facts> = JSON.parse(document.getElementById('preview-facts')!.textContent!);
const sheetMode = window.matchMedia('(max-width: 1023px)');
const part = <T extends HTMLElement = HTMLElement>(name: string) => panel.querySelector<T>(`[data-p="${name}"]`)!;
const thumbs = [...panel.querySelectorAll<HTMLButtonElement>('[data-show]')];

let openCard: HTMLElement | null = null;
let opener: HTMLElement | null = null;
// The sheet adds a history entry, so the phone's Back button closes it.
let inHistory = false;

const text = (name: string, value: string | null | undefined) => {
  part(name).textContent = value ?? '';
  part(name).hidden = !value;
};

// Drops the old picture at once: a slow or broken new one must not leave the
// previous product's photo in place.
function setImage(img: HTMLImageElement, src: string | undefined) {
  if (src && img.getAttribute('src') === src) return;
  img.removeAttribute('src');
  if (src) img.src = src;
}

function show(kind: 'render' | 'photo') {
  const button = thumbs.find(b => b.dataset.show === kind)!;
  const image = part<HTMLImageElement>('image');
  setImage(image, button.dataset.src);
  image.alt = button.dataset.alt!;
  text('caption', kind === 'render' ? 'Приблизний вигляд: колір і фактуру взято з назви товару.' : 'Фото з сайту магазину.');
  thumbs.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
}
thumbs.forEach(b => b.addEventListener('click', () => show(b.dataset.show as 'render' | 'photo')));

function setThumb(kind: 'render' | 'photo', src: string | undefined, thumb: string | undefined, alt: string) {
  const button = thumbs.find(b => b.dataset.show === kind)!;
  button.hidden = !src;
  button.dataset.src = src ?? '';
  button.dataset.alt = alt;
  setImage(button.querySelector('img')!, thumb);
}

// The shop's photo is gone: show the render alone, or no picture at all.
function dropPhoto() {
  thumbs.find(b => b.dataset.show === 'photo')!.hidden = true;
  part('thumbs').hidden = true;
  if (openCard?.dataset.preview) show('render');
  else panel.querySelector<HTMLElement>('.preview-figure')!.hidden = true;
}
thumbs.find(b => b.dataset.show === 'photo')!.querySelector('img')!.addEventListener('error', dropPhoto);

function fill(card: HTMLElement) {
  const d = card.dataset;
  const name = card.querySelector('.product-name')?.textContent ?? '';
  const url = card.querySelector<HTMLAnchorElement>('.product-card-link')!.href;

  // A photo that failed to load has removed itself from the card.
  const photo = card.querySelector<HTMLImageElement>('.product-image img');
  const large = photo?.srcset.split(', ').at(-1)?.split(' ')[0] ?? photo?.src;
  const render = d.preview ? `/previews/${d.preview}.webp` : undefined;
  setThumb('render', render, render, `Рендер надрукованого зразка: ${d.material}${d.color ? `, ${d.color}` : ''}`);
  setThumb('photo', large, photo?.currentSrc || photo?.src, photo?.alt ?? name);
  panel.querySelector<HTMLElement>('.preview-figure')!.hidden = !render && !large;
  part('thumbs').hidden = !(render && large);
  if (render || large) show(render ? 'render' : 'photo');

  const kg = (n: string) => `${n.replace('.', ',')} кг`;
  text('material', d.material);
  text('brand', d.seller ? `${d.brand} у ${d.seller}` : d.brand);
  text('name', name);
  text('meta', [d.color, Number(d.weight) ? kg(d.weight!) : '', Number(d.diameter) ? `${d.diameter!.replace('.', ',')} мм` : ''].filter(Boolean).join(' · '));
  text('price', card.querySelector('.price-spool, .stock-note')?.textContent?.trim());
  text('perkg', card.querySelector('.price-kg')?.textContent);
  text('min', card.querySelector('.min-order')?.textContent);
  part<HTMLAnchorElement>('arrow').href = url;
  part<HTMLAnchorElement>('cta').href = url;
  text('cta', `До магазину${d.seller || d.brand ? ` ${d.seller || d.brand}` : ''} ↗`);

  const f = facts[d.material ?? ''] ?? {};
  part('facts').hidden = !f.href && !f.notes;
  text('factsTitle', f.notes ? `Коротко про ${d.material}` : null);
  part('temps').hidden = !(f.nozzle && f.bed);
  part('tempsNote').hidden = !(f.nozzle && f.bed);
  part('nozzle').textContent = f.nozzle ?? '';
  part('bed').textContent = f.bed ?? '';
  part('notes').hidden = !f.notes;
  part('notes').replaceChildren(...(f.notes ?? []).map(note => Object.assign(document.createElement('li'), { textContent: note })));
  text('more', f.href ? `Усі ціни на ${d.material} →` : null);
  if (f.href) part<HTMLAnchorElement>('more').href = f.href;
}

// Everything but the sheet is out of reach while it is open.
function setModal(on: boolean) {
  backdrop.hidden = !on;
  document.body.style.overflow = on ? 'hidden' : '';
  if (on) panel.setAttribute('aria-modal', 'true');
  else panel.removeAttribute('aria-modal');
  for (const el of document.querySelectorAll<HTMLElement>('.site-header, #catalogHeader, #catalogLayout, .material-prices, #filterFab, footer')) el.inert = on;
}

export function openPreview(card: HTMLElement, from: HTMLElement) {
  openCard?.classList.remove('is-previewed');
  openCard = card;
  opener = from;
  card.classList.add('is-previewed');
  fill(card);
  panel.hidden = false;
  body.scrollTop = 0;
  if (sheetMode.matches) {
    setModal(true);
    if (!inHistory) {
      history.pushState({ preview: true }, '');
      inHistory = true;
    }
  }
  panel.focus({ preventScroll: true });
}

function hide() {
  if (panel.hidden) return;
  panel.hidden = true;
  setModal(false);
  openCard?.classList.remove('is-previewed');
  openCard = null;
  opener?.focus({ preventScroll: true });
}

function close() {
  // Going back fires popstate, which hides the sheet.
  if (inHistory) history.back();
  else hide();
}

window.addEventListener('popstate', () => {
  inHistory = false;
  hide();
});
document.getElementById('previewClose')!.addEventListener('click', close);
backdrop.addEventListener('click', close);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !panel.hidden) close();
});
// Turning a tablet or resizing across the breakpoint switches the mode.
sheetMode.addEventListener('change', () => { if (!panel.hidden) setModal(sheetMode.matches); });
