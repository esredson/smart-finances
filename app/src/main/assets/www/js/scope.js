// The question after renaming, categorizing or ignoring an entry: is it only for this one, or for all like it?
import { state } from './store.js';
import { sharing } from './model.js';
import { esc, openSheet } from './ui.js';

/** apply(all, n): all is false for only this entry. n: how many entries it changes now. */
export function askScope(e, title, apply) {
  const { names, entries } = sharing(state, e), n = entries.length, called = names.map(x => `<b>${esc(x)}</b>`).join(' or ');
  openSheet(`<h2>${esc(title)}</h2><p>${n > 1 ? `${n} entries are called ${called}, including this one.` : `This is the only entry called ${called} so far.`} Future ones are any that come in files you attach later.</p>
    <div class="acts"><button type="button" class="btn" data-do="one">Only this one</button><button type="button" class="btn soft" data-do="all">${n > 1 ? `All ${n} and future ones` : 'This and future ones'}</button><button type="button" class="btn plainbtn" data-do="close">Cancel</button></div>`,
    { one: () => apply(false, 1), all: () => apply(true, n) }, title);
}
/** For the message after it. */
export const forAll = n => (n > 1 ? `, ${n} entries` : '');
