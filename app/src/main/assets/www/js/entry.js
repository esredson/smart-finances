// The panel for one entry: its name, its category, and whether it's in the totals. Everything is saved together.
import { state, save } from './store.js';
import { nameOf, isIgnored, autoReason, categoryOf, changeEntry, brl } from './model.js';
import { fullDate, monthYear } from './dates.js';
import { source } from './sources.js';
import { sign, pickCategory } from './categories.js';
import { newDraft, changes, offBox, askDiscard } from './scope.js';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';

/** The original name, for entries that were renamed. */
export const original = e => (nameOf(state, e) === e.raw ? '' : `<div class="o">${esc(e.raw)}</div>`);

export function openEntry(e, { src, refresh }, draft = null) {
  const was = { name: nameOf(state, e), category: categoryOf(state, e)?.id || '', off: isIgnored(state, e) }, d = draft || newDraft(was);
  const c = changes(e, was, d), again = () => openEntry(e, { src, refresh }, d), category = state.categories.find(x => x.id === d.category) || null;
  const line = (t, v) => (v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '');
  const form = openSheet(`<label for="name">Name</label>
    <input class="field" id="name" value="${esc(d.name)}" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
    <p class="origin" id="origin">Originally ${esc(e.raw)}. <button type="button" class="link" data-do="reset">Use the original name</button></p>
    ${c.choice('name')}
    <div class="part"><button type="button" class="catrow" data-do="category">${sign(category)}<span><small>Category</small>${category ? esc(category.name) : 'None'}</span>${icon.chevron}</button>${c.choice('category')}</div>
    <div class="part">${offBox(autoReason(state, e) || (e.total ? 'With all its installments' : ''))}${c.choice('off')}</div>
    ${c.note}
    <div class="keep"><button class="btn" id="save"></button></div>
    <dl class="more">${line('On the file', [e.raw, e.place].filter(Boolean).join(', '))}${e.type && e.type !== e.raw ? line('Type', e.type) : ''}
      ${line(e.total ? 'Bought' : 'Date', fullDate(e.date))}
      ${line('From', `${source(src).name}${e.card ? `, ${e.holder}, ending ${e.card}` : ''}`)}${line('Listed under', e.category === 'Compras parceladas' ? '' : e.category)}${line('Counted in', src === 'card_bb' ? `${monthYear(e.month)}, on the card statement` : '')}
      ${line(e.total ? 'Full price' : 'Value', e.total ? `${e.total} × ${brl(e.cents)} = ${brl(e.cents * e.total)}` : brl(e.cents))}</dl>`, {
    submit,
    leave: () => (c.any() ? askDiscard(again) : true),
    reset: () => { input.value = e.raw; update(); },
    category: () => pickCategory(d.category, id => { d.category = id; d.touched.category = true; again(); }, again),
  }, 'Entry');
  const input = form.querySelector('#name'), button = form.querySelector('#save');
  input.oninput = update;
  input.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } }; // hides the keyboard
  c.wire(form, update);
  update();

  function update() {
    d.name = input.value.trim() || e.raw; // an empty box means the original name
    form.querySelector('#origin').hidden = d.name === e.raw;
    c.show(form);
    button.textContent = c.any() ? 'Save' : 'Close';
    button.classList.toggle('soft', !c.any());
  }
  function submit() {
    if (!c.any()) { closeSheet(); return; }
    const n = c.reach();
    changeEntry(state, e, { name: c.of('name'), category: c.of('category'), off: c.of('off') });
    save(); closeSheet(); refresh(); toast(`Saved${n > 1 ? ` for ${n} entries` : ''}`);
  }
}
