// The "Sort by" control. Tapping the chosen option again reverses it.
import { state, save } from './store.js';
import { icon } from './ui.js';

/** options: { id: { label, hint, first: 'asc' | 'desc', value: entry => number or text } }. where: its name in settings. */
export function sortControl(options, where) {
  const { by, dir } = state.settings[where];
  return `<div class="sort"><span>Sort by</span><div class="seg">${Object.entries(options).map(([id, o]) =>
    `<button data-sort="${id}" aria-pressed="${id === by}" aria-label="Sort by ${o.hint}${id === by ? (dir === 'asc' ? ', ascending' : ', descending') : ''}">${o.label}${id === by ? (dir === 'asc' ? icon.up : icon.down) : ''}</button>`).join('')}</div></div>`;
}
export function wireSort(el, options, where, refresh) {
  el.querySelectorAll('[data-sort]').forEach(b => { b.onclick = () => {
    const by = b.dataset.sort, now = state.settings[where];
    state.settings[where] = { by, dir: now.by !== by ? options[by].first : now.dir === 'asc' ? 'desc' : 'asc' };
    save(); refresh(); document.querySelector(`[data-sort="${by}"]`).focus({ preventScroll: true });
  }; });
}
export function sorted(list, options, where) {
  const { by, dir } = state.settings[where], { value } = options[by], sign = dir === 'asc' ? 1 : -1;
  return list.slice().sort((a, b) => sign * (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : 0) || b.cents - a.cents);
}
