// The panel for one entry, the same on every screen: rename it, give it a category, or leave it out of the totals.
import { state, save } from './store.js';
import { nameOf, setName, namedLike, isIgnored, setIgnored, autoReason, categoryOf, brl } from './model.js';
import { fullDate } from './dates.js';
import { source } from './sources.js';
import { sign, chooseCategory } from './categories.js';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';

/** The original name, for entries that were renamed. */
export const original = e => (nameOf(state, e) === e.raw ? '' : `<div class="o">${esc(e.raw)}</div>`);

/** day: when an installment is charged. */
export function openEntry(e, { src, day, refresh }) {
  const name = nameOf(state, e), off = isIgnored(state, e), reason = autoReason(state, e), category = categoryOf(state, e);
  const chosen = e.id in state.ignored || nameOf(state, e).trim().toLowerCase() in state.ignoredNames;
  const line = (t, v) => (v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '');
  const form = openSheet(`<label for="name">Name this ${e.total ? 'purchase' : 'entry'}</label>
    <input class="field" id="name" value="${esc(name)}" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
    <p>${name === e.raw ? 'The name is used everywhere it appears.' : `Originally ${esc(e.raw)}. <button type="button" class="link" data-do="reset">Use the original name</button>`}</p>
    <button type="button" class="catrow" data-do="category">${sign(category)}<span><small>Category</small>${category ? esc(category.name) : 'None'}</span>${icon.chevron}</button>
    <div class="acts two"><button type="button" class="btn soft" data-do="ignore">${off ? 'Count it' : 'Ignore'}</button><button class="btn">Save name</button></div>
    <p class="hint">${off ? esc(reason && !chosen ? `${reason}, so it isn’t in the totals.` : 'You left it out of the totals.') : e.total ? 'Ignoring leaves all its installments out of the totals, on both screens.' : 'Ignoring leaves it out of the totals.'}</p>
    <dl class="more">${line('On the file', [e.raw, e.place].filter(Boolean).join(', '))}${e.type && e.type !== e.raw ? line('Type', e.type) : ''}
      ${line(e.total ? 'Bought' : 'Date', fullDate(e.date))}${e.total ? line('Charged this month', fullDate(day)) : ''}
      ${line('From', `${source(src).name}${e.card ? `, ${e.holder}, ending ${e.card}` : ''}`)}${line('Listed under', e.category === 'Compras parceladas' ? '' : e.category)}
      ${line(e.total ? 'Full price' : 'Value', e.total ? `${e.total} × ${brl(e.cents)} = ${brl(e.cents * e.total)}` : brl(e.cents))}</dl>`, {
    submit: () => { if (rename()) done('Name saved'); else closeSheet(); },
    reset: () => { rename(e.raw); done('Using the original name'); },
    category: () => { rename(); refresh(); chooseCategory(e, refresh); },
    ignore: () => { rename(); refresh(); askIgnore(); },
  }, 'Entry');
  /** Keeps what was typed. An empty box means the original name. Returns whether it changed. */
  function rename(v = form.querySelector('#name').value.trim()) {
    if ((v || e.raw) === name) return false;
    setName(state, e, v);
    save();
    return true;
  }
  /** For this entry only, or for everything with its name. Without others there's nothing to ask. */
  function askIgnore() {
    const now = nameOf(state, e), n = namedLike(state, now).length;
    const apply = all => { setIgnored(state, e, !off, all); done(`${off ? 'Counted in the totals' : 'Left out of the totals'}${all ? `, ${n} entries` : ''}`); };
    if (n < 2) { apply(false); return; }
    openSheet(`<h2>${off ? 'Count' : 'Ignore'} ${esc(now)}</h2><p>${n} entries have this name. If you choose all, new ones in future files follow too.</p>
      <div class="acts"><button type="button" class="btn" data-do="one">Only this one</button><button type="button" class="btn soft" data-do="all">All ${n} with this name</button><button type="button" class="btn plainbtn" data-do="close">Cancel</button></div>`,
      { one: () => apply(false), all: () => apply(true) }, off ? 'Count' : 'Ignore');
  }
  const done = text => { save(); closeSheet(); refresh(); toast(text); };
  const input = form.querySelector('#name');
  input.focus(); input.select();
}
