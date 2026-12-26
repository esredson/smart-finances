// The "Sort by" and "Group by" controls. Tapping the chosen option again reverses it, unless it's `fixed`.
import { state, save } from './store.js';
import { icon } from './ui.js';

/** options: { id: { label, first: 'asc' | 'desc', value: entry => number or text, last?: entry => bool, fixed?: true } }. where: its name in settings. */
export function control(title, options, where) {
  const { by, dir } = state.settings[where];
  const arrow = (id, o) => (id !== by || o.fixed ? ['', ''] : dir === 'asc' ? [', ascending', icon.up] : [', descending', icon.down]);
  return `<div class="sort" role="group" aria-label="${title}"><span>${title}</span><div class="seg">${Object.entries(options).map(([id, o]) =>
    `<button data-${where.toLowerCase()}="${id}" aria-pressed="${id === by}" aria-label="${title} ${o.label.toLowerCase()}${arrow(id, o)[0]}">${o.label}${arrow(id, o)[1]}</button>`).join('')}</div></div>`;
}
export function wire(el, options, where, refresh) {
  const data = where.toLowerCase();
  el.querySelectorAll(`[data-${data}]`).forEach(b => { b.onclick = () => {
    const by = b.dataset[data], now = state.settings[where];
    if (now.by === by && options[by].fixed) return;
    state.settings[where] = { by, dir: now.by !== by ? options[by].first : now.dir === 'asc' ? 'desc' : 'asc' };
    save(); refresh(); document.querySelector(`[data-${data}="${by}"]`).focus({ preventScroll: true });
  }; });
}
export function sorted(list, options, where) {
  const { by, dir } = state.settings[where], { value, last = () => false } = options[by], sign = dir === 'asc' ? 1 : -1;
  return list.slice().sort((a, b) => last(a) - last(b) || sign * (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : 0) || b.cents - a.cents);
}
