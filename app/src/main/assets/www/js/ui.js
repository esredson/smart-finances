export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (d, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="15.6" cy="15.6" r="1.3" fill="currentColor" stroke="none"/>'),
  alert: svg('<path d="M12 4a5.5 5.5 0 0 0-5.5 5.5c0 5-2 6.5-2 6.5h15s-2-1.500-2-6.500A5.500 5.500 0 0 0 12 4zM10 19.500a2.200 2.200 0 0 0 4 0"/>', 21),
  steps: svg('<path d="M4 20V5h4.500v5H13v5h4.500v5z"/><path d="M3 20h18"/>'),
  settings: svg('<path d="M4 7h9M17.500 7H20M4 17h2.500M11 17h9"/><circle cx="15.200" cy="7" r="2.300"/><circle cx="8.800" cy="17" r="2.300"/>'),
  pencil: svg('<path d="M4.500 19.500l1-4L16 5l3 3L8.500 18.500z"/>', 15),
  left: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
  right: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
  check: svg('<path d="M5.500 12.500l4.200 4.200L18.500 8" stroke-width="3.400"/>', 12),
  bang: svg('<path d="M12 5v8.500M12 18.500v.1" stroke-width="3.600"/>', 12),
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
  layer().innerHTML = `<div class="scrim${still}"></div><form class="sheet${still}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</form>`;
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
