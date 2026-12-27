export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (d, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  clip: svg('<path d="M20 11.300l-8.400 8.400a5.300 5.300 0 0 1-7.500-7.500l8.700-8.700a3.500 3.500 0 0 1 5 5l-8.700 8.700a1.800 1.800 0 0 1-2.500-2.500l7.900-7.900"/>'),
  syncing: svg('<path d="M20 12a8 8 0 0 1-14 5.300M4 12a8 8 0 0 1 14-5.300"/><path d="M18.500 3v4h-4M5.500 21v-4h4"/>'),
  synced: svg('<path d="M7 18.500a4.500 4.500 0 0 1-.6-8.960A6 6 0 0 1 18 10.500a4 4 0 0 1-.5 8z"/><path d="M9.300 14l2 2 3.700-3.700"/>'),
  unsynced: svg('<path d="M7 18.500a4.500 4.500 0 0 1-.6-8.960A6 6 0 0 1 18 10.500a4 4 0 0 1-.5 8z"/><path d="M12 10.500v3M12 15.800v.1"/>'),
  flow: svg('<path d="M8 20V5M3.500 9.500L8 5l4.500 4.500M16 4v15M11.500 14.500L16 19l4.500-4.500"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.500" stroke-width="2.600"/><path d="M12 7.500V12l3 2" stroke-width="2.600"/>', 14),
  steps: svg('<path d="M4 20V5h4.500v5H13v5h4.500v5z"/><path d="M3 20h18"/>'),
  settings: svg('<path d="M4 7h9M17.500 7H20M4 17h2.500M11 17h9"/><circle cx="15.200" cy="7" r="2.300"/><circle cx="8.800" cy="17" r="2.300"/>'),
  check: svg('<path d="M5.500 12.500l4.200 4.200L18.500 8" stroke-width="3.400"/>', 12),
  bang: svg('<path d="M12 5v8.500M12 18.500v.1" stroke-width="3.600"/>', 12),
  left: svg('<path d="M14.500 5.500L8 12l6.500 6.500"/>'),
  chevron: svg('<path d="M9 6l6 6-6 6"/>', 20),
  remove: svg('<path d="M7 7l10 10M17 7L7 17"/>', 20),
  plus: svg('<path d="M12 6v12M6 12h12"/>', 20),
  toTop: svg('<path d="M12 19V6M6 11.500L12 5.500l6 6"/>', 20),
  add: svg('<path d="M12 5v14M5 12h14"/>', 24),
  search: svg('<circle cx="11" cy="11" r="6.500"/><path d="M15.800 15.800L20.500 20.500"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 15),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>', 15),
  file: svg('<path d="M13.500 3.500H7.500a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8.500zM13.500 3.500v5h5M12 17v-5M9.800 14l2.200-2.200 2.200 2.200"/>', 21),
};

const layer = () => document.getElementById('layer');
export const sheetOpen = () => !!layer().firstChild;
let returnFocus = null;
export function closeSheet() { layer().innerHTML = ''; if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true }); returnFocus = null; }
/** Opens a panel from the bottom. `on` maps data-do names to handlers. */
export function openSheet(html, on = {}, label = '') {
  const still = sheetOpen() ? ' still' : '';
  if (!still) returnFocus = document.activeElement;
  document.getElementById('toast').classList.remove('on');
  layer().innerHTML = `<div class="scrim${still}"></div><form novalidate class="sheet${still}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</form>`;
  const form = layer().querySelector('.sheet');
  layer().querySelector('.scrim').onclick = closeSheet;
  form.onsubmit = e => { e.preventDefault(); if (on.submit) on.submit(form); };
  form.querySelectorAll('[data-do]').forEach(b => { b.onclick = () => (b.dataset.do === 'close' ? closeSheet() : on[b.dataset.do](form)); });
  return form;
}
let timer;
export function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3600);
}
