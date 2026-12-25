// The panel for one entry, the same on every screen: rename it, or leave it out of the totals.
import { state, save } from './store.js';
import { nameOf, setName, isIgnored, setIgnored, autoReason, brl } from './model.js';
import { fullDate, monthYear } from './dates.js';
import { source } from './sources.js';
import { esc, openSheet, closeSheet, toast } from './ui.js';

/** month: the one being looked at. nameFrom: the first month a new name is for. others: every entry of that month. */
export function openEntry(e, { month, nameFrom = month, others = [], src, refresh }) {
  const name = nameOf(state, e, month), off = isIgnored(state, e, month), reason = autoReason(state, e, month);
  const alike = e.total ? [] : others.filter(o => o.key === e.key && o.id !== e.id);
  const line = (t, v) => (v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '');
  const form = openSheet(`<label for="name">Name this ${e.total ? 'purchase' : 'entry'}</label>
    <input class="field" id="name" value="${esc(name)}" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
    ${alike.length ? `<label class="check"><input type="checkbox" id="alike" checked>Also the ${alike.length === 1 ? 'other one' : `other ${alike.length}`} like it in ${monthYear(month)}</label>` : ''}
    <p>The name is used from ${monthYear(nameFrom)} on. Earlier months don’t change.${name !== e.raw ? ' <button type="button" class="link" data-do="reset">Use the original name</button>' : ''}</p>
    <div class="acts two"><button type="button" class="btn soft" data-do="ignore">${off ? 'Count it' : 'Ignore'}</button><button class="btn">Save name</button></div>
    <p class="hint">${off ? esc(reason && state.ignored[e.id] === undefined ? `${reason}, so it isn’t in the totals.` : 'You left it out of the totals.') : e.total ? 'Ignoring leaves all its installments out of the totals, on both screens.' : 'Ignoring leaves it out of the totals.'}</p>
    <dl class="more">${line('On the file', [e.raw, e.place].filter(Boolean).join(', '))}${e.type && e.type !== e.raw ? line('Type', e.type) : ''}
      ${line(e.total ? 'Bought' : 'Date', fullDate(e.date))}
      ${line('From', `${source(src).name}${e.card ? `, ${e.holder}, ending ${e.card}` : ''}`)}${line('Category', e.category === 'Compras parceladas' ? '' : e.category)}
      ${line(e.total ? 'Full price' : 'Value', e.total ? `${e.total} × ${brl(e.cents)} = ${brl(e.cents * e.total)}` : brl(e.cents))}</dl>`, {
    submit: f => {
      const v = f.querySelector('#name').value.trim(), all = !alike.length || f.querySelector('#alike').checked;
      if (v === name) { closeSheet(); return; }
      rename(v === e.raw ? null : v || null, all);
    },
    reset: f => rename(null, !alike.length || f.querySelector('#alike').checked),
    ignore: () => { setIgnored(state, e, month, !off); done(off ? 'Counted in the totals' : 'Left out of the totals'); },
  }, 'Entry');
  const done = text => { save(); closeSheet(); refresh(); toast(text); };
  const rename = (v, all) => { setName(state, e, nameFrom, v, all, alike); done(v ? 'Name saved' : 'Using the original name'); };
  const input = form.querySelector('#name');
  input.focus(); input.select();
}
