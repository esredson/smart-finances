// Entries the person adds by hand: the form to create, change or delete one.
import { state, save } from './store.js';
import { isIgnored, categoryOf, changeEntry, followNames, brl } from './model.js';
import { addDays, addMonths, iso, monthOf, todayIso, yearOf } from './dates.js';
import { sign, pickCategory } from './categories.js';
import { newDraft, changes, offBox, askDiscard } from './scope.js';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';

/** "1.234,56", "1,234.56", "1234,5" or "1234": the last mark followed by one or two digits starts the cents. Null if it isn't a value. */
export function toAmount(text) {
  const s = text.replace(/R\$|\s/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const [, whole, cents = ''] = s.match(/^(.*?)(?:[.,](\d{1,2}))?$/);
  const v = Number(whole.replace(/[.,]/g, '') || 0) * 100 + Number(cents.padEnd(2, '0'));
  return v > 0 && v < 1e11 ? v : null;
}

/** Today, if it's in the month being looked at, or the closest day of that month. */
export function dayFor(month) {
  const today = todayIso(), now = monthOf(today), first = iso(yearOf(month), month % 12 + 1, 1);
  return month === now ? today : month < now ? addDays(addMonths(first, 1), -1) : first;
}

/** entry: the one to change, or null for a new one on `day`. done: runs after a change, with the month to show. */
export function openManual(entry, day, done, draft = null) {
  const was = entry
    ? { flow: entry.flow, amount: brl(entry.cents).replace('R$', ''), name: entry.raw, date: entry.date, category: categoryOf(state, entry)?.id || '', off: isIgnored(state, entry) }
    : { flow: 'out', amount: '', name: '', date: day, category: '', off: false };
  const d = draft || newDraft(was), c = changes(entry, was, d), again = () => openManual(entry, day, done, d);
  const today = todayIso(), category = state.categories.find(x => x.id === d.category) || null;
  const min = addMonths(today, -120), max = addMonths(today, 24), title = entry ? 'Change entry' : 'New entry';
  const form = openSheet(`<h2>${title}</h2>
    <div class="seg flow" role="group" aria-label="Kind">${[['out', 'Expense'], ['in', 'Income']].map(([id, t]) => `<button type="button" data-flow="${id}">${t}</button>`).join('')}</div>
    <label for="amount">Value</label><div class="money"><span aria-hidden="true">R$</span><input class="field" id="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(d.amount)}"></div>
    <label for="mdate">Date</label><input class="field" id="mdate" type="date" min="${min}" max="${max}" value="${d.date}">
    <label for="mname">Name</label><input class="field" id="mname" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" value="${esc(d.name)}">
    ${entry && c.shared > 1 ? c.choice('name') : ''}
    <div class="part"><button type="button" class="catrow" data-do="category">${sign(category)}<span><small>Category</small>${category ? esc(category.name) : 'None'}</span>${icon.chevron}</button>${entry ? c.choice('category') : ''}</div>
    ${entry ? `<div class="part">${offBox('')}${c.choice('off')}</div>${c.note}` : ''}
    <p class="wrong" id="wrong" role="alert"></p>
    <div class="keep${entry ? ' pairbtn' : ''}">${entry ? '<button type="button" class="btn bad" data-do="remove">Delete</button>' : ''}<button class="btn" id="save"></button></div>`,
  { submit, remove, leave: () => (c.any() ? askDiscard(again) : true),
    category: () => pickCategory(d.category, id => { d.category = id; d.touched.category = true; again(); }, again) }, title);
  const $ = id => form.querySelector('#' + id), button = $('save');
  for (const [id, field] of [['amount', 'amount'], ['mname', 'name'], ['mdate', 'date']]) {
    $(id).oninput = () => { d[field] = $(id).value; update(); };
    $(id).onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $(id).blur(); } }; // hides the keyboard
  }
  form.querySelectorAll('[data-flow]').forEach(b => { b.onclick = () => { d.flow = b.dataset.flow; update(); }; });
  // Shows the value as it was understood.
  $('amount').onblur = () => { const v = toAmount(d.amount); if (v) { d.amount = $('amount').value = brl(v).replace('R$', ''); update(); } };
  c.wire(form, update);
  update();
  if (!entry && !draft) $('amount').focus();

  function update() {
    form.querySelectorAll('[data-flow]').forEach(b => b.setAttribute('aria-pressed', b.dataset.flow === d.flow));
    c.show(form);
    const idle = entry && !c.any();
    button.textContent = !entry ? 'Add entry' : idle ? 'Close' : 'Save';
    button.classList.toggle('soft', !!idle);
  }
  function submit() {
    if (entry && !c.any()) { closeSheet(); return; }
    const cents = toAmount(d.amount), name = d.name.trim();
    const wrong = !cents ? 'Type a value, like 25.90.' : !name ? 'Give it a name.' : !d.date || d.date < min || d.date > max ? 'Choose a date from the last ten years to the next two.' : '';
    $('wrong').textContent = wrong;
    if (wrong) { (!cents ? $('amount') : !name ? $('mname') : $('mdate')).focus(); return; }
    const n = entry ? c.reach() : 1, id = entry?.id || `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    if (entry) changeEntry(state, entry, { name: name === entry.raw ? null : { value: name, all: !!d.all.name }, category: c.of('category'), off: c.of('off') });
    const e = { id, key: `manual|${id}`, date: d.date, raw: name, cents, flow: d.flow };
    state.manual[id] = e;
    if (!entry && d.category) state.categoryOf[id] = d.category;
    // Without a category, it takes the one always used for its name.
    if (!entry && !d.category) followNames(state, [e]);
    finish(monthOf(e.date), entry ? `Saved${n > 1 ? ` for ${n} entries` : ''}` : `${d.flow === 'in' ? 'Income' : 'Expense'} added`);
  }
  function remove() {
    openSheet(`<h2>Delete ${esc(entry.raw)}?</h2><p>${brl(entry.cents)}. This can’t be undone.</p>
      <div class="acts"><button type="button" class="btn" data-do="back">Keep it</button><button type="button" class="btn bad" data-do="yes">Delete entry</button></div>`, { back: again, leave: () => { again(); return false; }, yes: () => {
      for (const map of [state.manual, state.categoryOf, state.ignored]) delete map[entry.id];
      finish(monthOf(entry.date), 'Entry deleted');
    } }, 'Delete entry');
  }
  function finish(month, text) { save(); closeSheet(); done(month); toast(text); }
}
