// What the panel of an entry has in common for every kind of change: nothing is applied until it's saved, and each change
// says whether it's only for this entry or for all like it.
import { state } from './store.js';
import { sharing } from './model.js';
import { esc, icon, openSheet } from './ui.js';

/** was: the values before, by field. A draft is what the person has chosen so far: { [field]: value, all: {}, touched: {} }. */
export const newDraft = was => ({ ...was, all: {}, touched: {} });

/** e: the entry, or null for one that doesn't exist yet, which has no others to share a change with. */
export function changes(e, was, d) {
  const { names, entries } = e ? sharing(state, e) : { names: [], entries: [] }, n = entries.length;
  const label = n > 1 ? `All ${n} and future ones` : 'This and future ones';
  const differs = field => d[field] !== was[field];
  // Choosing the same value again also counts if it's to extend it to the others.
  const changed = field => differs(field) || !!(d.touched[field] && d.all[field]);
  return {
    shared: n,
    changed,
    any: () => Object.keys(was).some(changed),
    /** How many entries it all applies to, or 1 if some of it is only for this one. */
    reach: () => (Object.keys(was).every(f => !changed(f) || d.all[f]) ? n : 1),
    of: field => (changed(field) ? { value: d[field], all: !!d.all[field] } : null),
    choice: field => `<div class="seg scope" data-scope="${field}" role="group" aria-label="Apply this change to" hidden><button type="button" data-all="">Only this one</button><button type="button" data-all="1">${label}</button></div>`,
    note: `<p class="hint" data-note hidden>“${label}” is every entry called ${names.map(x => `<b>${esc(x)}</b>`).join(' or ')}, also in files you attach later.</p>`,
    /** update: runs after each one. */
    wire(form, update) {
      form.querySelectorAll('[data-scope] button').forEach(b => { b.onclick = () => { d.all[b.parentNode.dataset.scope] = !!b.dataset.all; update(); }; });
      const box = form.querySelector('[data-off]');
      if (box) box.onclick = () => { d.off = !d.off; d.touched.off = true; update(); };
    },
    show(form) {
      form.querySelectorAll('[data-scope]').forEach(s => {
        const field = s.dataset.scope;
        s.hidden = !differs(field) && !d.touched[field];
        s.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!b.dataset.all === !!d.all[field]));
      });
      form.querySelector('[data-off]')?.setAttribute('aria-checked', d.off);
      const note = form.querySelector('[data-note]');
      if (note) note.hidden = ![...form.querySelectorAll('[data-scope]')].some(s => !s.hidden && d.all[s.dataset.scope]);
    },
  };
}

/** The box that leaves an entry out of the totals. about: a line below it, if there's something to say. */
export const offBox = about => `<button type="button" class="check" role="checkbox" data-off><i>${icon.check}</i><span>Leave out of the totals${about ? `<small>${esc(about)}</small>` : ''}</span></button>`;

/** Before losing what wasn't saved. back: opens the panel again as it was. */
export function askDiscard(back) {
  openSheet(`<h2>Discard your changes?</h2><p>They haven’t been saved.</p>
    <div class="acts"><button type="button" class="btn" data-do="back">Keep editing</button><button type="button" class="btn bad" data-do="close">Discard</button></div>`, { back, leave: () => { back(); return false; } }, 'Discard your changes?');
  return false;
}
