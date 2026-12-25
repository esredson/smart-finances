// The "Sort by" and "Group by" controls. Tapping the chosen option again reverses it.
import { state, save } from './store.js';
import { icon } from './ui.js';

/** options: { id: { label, first: 'asc' | 'desc', value: entry => number or text, last?: entry => bool } }. where: its name in settings. */
export function control(title, options, where) {
  const { by, dir } = state.settings[where];
  return `<div class="sort" role="group" aria-label="${title}"><span>${title}</span><div class="seg">${Object.entries(options).map(([id, o]) =>
    `<button data-${where.toLowerCase()}="${id}" aria-pressed="${id === by}" aria-label="${title} ${o.label.toLowerCase()}${id === by ? (dir === 'asc' ? ', ascending' : ', descending') : ''}">${o.label}${id === by ? (dir === 'asc' ? icon.up : icon.down) : ''}</button>`).join('')}</div></div>`;
}
/** changed: runs after the choice and before it's saved. */
export function wire(el, options, where, refresh, changed = () => {}) {
  const data = where.toLowerCase();
  el.querySelectorAll(`[data-${data}]`).forEach(b => { b.onclick = () => {
    const by = b.dataset[data], now = state.settings[where];
    state.settings[where] = { by, dir: now.by !== by ? options[by].first : now.dir === 'asc' ? 'desc' : 'asc' };
    changed(); save(); refresh(); document.querySelector(`[data-${data}="${by}"]`).focus({ preventScroll: true });
  }; });
}
export function sorted(list, options, where) {
  const { by, dir } = state.settings[where], { value, last = () => false } = options[by], sign = dir === 'asc' ? 1 : -1;
  return list.slice().sort((a, b) => last(a) - last(b) || sign * (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : 0) || b.cents - a.cents);
}
