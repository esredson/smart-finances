// Entries the person adds by hand: the form to create, change or delete one.
import { state, save } from './store.js';
import { isIgnored, setIgnored, categoryOf, followNames, brl } from './model.js';
import { addDays, addMonths, iso, monthOf, todayIso, yearOf } from './dates.js';
import { sign, pickCategory } from './categories.js';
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
  const d = draft || (entry
    ? { flow: entry.flow, amount: brl(entry.cents).replace('R$', ''), name: entry.raw, date: entry.date, category: categoryOf(state, entry)?.id || '' }
    : { flow: 'out', amount: '', name: '', date: day, category: '' });
  const today = todayIso(), off = entry && isIgnored(state, entry), category = state.categories.find(c => c.id === d.category) || null;
  const min = addMonths(today, -120), max = addMonths(today, 24);
  const form = openSheet(`<h2>${entry ? 'Change entry' : 'New entry'}</h2>
    <div class="seg flow" role="group" aria-label="Kind">${[['out', 'Expense'], ['in', 'Income']].map(([id, t]) => `<button type="button" data-flow="${id}" aria-pressed="${d.flow === id}">${t}</button>`).join('')}</div>
    <label for="amount">Value</label><div class="money"><span aria-hidden="true">R$</span><input class="field" id="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(d.amount)}"></div>
    <label for="mname">Name</label><input class="field" id="mname" maxlength="60" autocomplete="off" autocapitalize="sentences" value="${esc(d.name)}">
    <label for="mdate">Date</label><input class="field" id="mdate" type="date" min="${min}" max="${max}" value="${d.date}">
    <button type="button" class="catrow" data-do="category">${sign(category)}<span><small>Category</small>${category ? esc(category.name) : 'None'}</span>${icon.chevron}</button>
    <p class="wrong" id="wrong" role="alert"></p>
    <button class="btn">${entry ? 'Save changes' : 'Add entry'}</button>
    ${entry ? `<div class="acts two"><button type="button" class="btn soft" data-do="ignore">${off ? 'Count it' : 'Ignore'}</button><button type="button" class="btn bad" data-do="remove">Delete</button></div>` : ''}`,
  { submit, remove, category: () => { const now = typed(); pickCategory(now.category, id => openManual(entry, day, done, { ...now, category: id }), () => openManual(entry, day, done, now)); },
    ignore: () => { setIgnored(state, entry, !off, false); finish(monthOf(entry.date), off ? 'Counted in the totals' : 'Left out of the totals'); } }, entry ? 'Change entry' : 'New entry');
  const $ = id => form.querySelector('#' + id);
  const typed = () => ({ ...d, amount: $('amount').value, name: $('mname').value, date: $('mdate').value });
  form.querySelectorAll('[data-flow]').forEach(b => { b.onclick = () => {
    d.flow = b.dataset.flow;
    form.querySelectorAll('[data-flow]').forEach(x => x.setAttribute('aria-pressed', x === b));
  }; });
  // Shows the value as it was understood.
  $('amount').onblur = () => { const v = toAmount($('amount').value); if (v) $('amount').value = brl(v).replace('R$', ''); };
  if (!entry && !draft) $('amount').focus();

  function submit() {
    const now = typed(), cents = toAmount(now.amount), name = now.name.trim();
    const wrong = !cents ? 'Type a value, like 25.90.' : !name ? 'Give it a name.' : !now.date || now.date < min || now.date > max ? 'Choose a date from the last ten years to the next two.' : '';
    $('wrong').textContent = wrong;
    if (wrong) { (!cents ? $('amount') : !name ? $('mname') : $('mdate')).focus(); return; }
    const id = entry?.id || `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const e = { id, key: `manual|${id}`, date: now.date, raw: name, cents, flow: now.flow };
    state.manual[id] = e;
    if (now.category) state.categoryOf[id] = now.category; else delete state.categoryOf[id];
    // Without a category, it takes the one always used for its name.
    if (!now.category && (!entry || entry.raw !== name)) followNames(state, [e]);
    finish(monthOf(e.date), entry ? 'Entry changed' : `${now.flow === 'in' ? 'Income' : 'Expense'} added`);
  }
  function remove() {
    openSheet(`<h2>Delete ${esc(entry.raw)}?</h2><p>${brl(entry.cents)}. This can’t be undone.</p>
      <div class="acts"><button type="button" class="btn" data-do="close">Keep it</button><button type="button" class="btn bad" data-do="yes">Delete entry</button></div>`, { yes: () => {
      for (const map of [state.manual, state.categoryOf, state.ignored]) delete map[entry.id];
      finish(monthOf(entry.date), 'Entry deleted');
    } }, 'Delete entry');
  }
  function finish(month, text) { save(); closeSheet(); done(month); toast(text); }
}
