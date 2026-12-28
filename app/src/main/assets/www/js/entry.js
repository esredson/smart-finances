// The panel for one entry, used for every entry: rename it, give it a category, or leave it out of the totals.
import { state, save } from './store.js';
import { nameOf, setName, isIgnored, setIgnored, autoReason, categoryOf, brl } from './model.js';
import { fullDate, monthYear } from './dates.js';
import { source } from './sources.js';
import { sign, chooseCategory } from './categories.js';
import { askScope, forAll } from './scope.js';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';

/** The original name, for entries that were renamed. */
export const original = e => (nameOf(state, e) === e.raw ? '' : `<div class="o">${esc(e.raw)}</div>`);

/** Leaves an entry out of the totals or counts it again. value: true to leave it out. done(text) runs after. */
export function askIgnore(e, value, done) {
  askScope(e, value ? 'Ignore' : 'Count in the totals', (all, n) => { setIgnored(state, e, value, all); done(`${value ? 'Left out of the totals' : 'Counted in the totals'}${forAll(n)}`); });
}

export function openEntry(e, { src, refresh }) {
  const name = nameOf(state, e), off = isIgnored(state, e), reason = autoReason(state, e), category = categoryOf(state, e);
  const chosen = e.id in state.ignored || nameOf(state, e).trim().toLowerCase() in state.ignoredNames;
  const line = (t, v) => (v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '');
  const form = openSheet(`<label for="name">Name this ${e.total ? 'purchase' : 'entry'}</label>
    <input class="field" id="name" value="${esc(name)}" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
    ${name === e.raw ? '' : `<p>Originally ${esc(e.raw)}. <button type="button" class="link" data-do="reset">Use the original name</button></p>`}
    <button type="button" class="catrow" data-do="category">${sign(category)}<span><small>Category</small>${category ? esc(category.name) : 'None'}</span>${icon.chevron}</button>
    <div class="acts two"><button type="button" class="btn soft" data-do="ignore">${off ? 'Count it' : 'Ignore'}</button><button class="btn">Save name</button></div>
    <p class="hint">${off ? esc(reason && !chosen ? `${reason}, so it isn’t in the totals.` : 'You left it out of the totals.') : e.total ? 'Ignoring leaves all its installments out of the totals.' : 'Ignoring leaves it out of the totals.'}</p>
    <dl class="more">${line('On the file', [e.raw, e.place].filter(Boolean).join(', '))}${e.type && e.type !== e.raw ? line('Type', e.type) : ''}
      ${line(e.total ? 'Bought' : 'Date', fullDate(e.date))}
      ${line('From', `${source(src).name}${e.card ? `, ${e.holder}, ending ${e.card}` : ''}`)}${line('Listed under', e.category === 'Compras parceladas' ? '' : e.category)}${line('Counted in', src === 'card_bb' ? `${monthYear(e.month)}, on the card statement` : '')}
      ${line(e.total ? 'Full price' : 'Value', e.total ? `${e.total} × ${brl(e.cents)} = ${brl(e.cents * e.total)}` : brl(e.cents))}</dl>`, {
    submit: () => rename(typed(), (changed, text) => { if (changed) done(text); else closeSheet(); }),
    reset: () => rename(e.raw, (changed, text) => done(text)),
    category: () => rename(typed(), () => { refresh(); chooseCategory(e, refresh); }),
    ignore: () => rename(typed(), () => { refresh(); askIgnore(e, !off, done); }),
  }, 'Entry');
  // An empty box means the original name.
  const typed = () => form.querySelector('#name').value.trim() || e.raw;
  /** Keeps a name, if it changed. next(changed, text) runs after. */
  function rename(to, next) {
    if (to === name) { next(false); return; }
    askScope(e, to === e.raw ? 'Use the original name' : `Rename to ${to}`, (all, n) => {
      setName(state, e, to === e.raw ? '' : to, all); save();
      next(true, `${to === e.raw ? 'Using the original name' : 'Name saved'}${forAll(n)}`);
    });
  }
  const done = text => { save(); closeSheet(); refresh(); toast(text); };
  const input = form.querySelector('#name');
  input.focus(); input.select();
}
