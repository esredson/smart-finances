// The calendar of due dates, with the button that attaches files.
import { state, pending } from './store.js';
import { dueDates } from './model.js';
import { sources, source, badge } from './sources.js';
import { iso, addDays, addMonths, monthOf, yearOf, monthYear, todayIso, fullDate, dayMonth, daysBetween } from './dates.js';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';
import { attach } from './attach.js';

export function openCalendar(month) {
  const today = todayIso(), late = pending();
  if (month === undefined) month = monthOf(late.length ? late[0].date : today);
  const y = yearOf(month), m = month % 12 + 1, first = iso(y, m, 1), end = addDays(addMonths(first, 1), -1);
  const between = (a, b) => sources.flatMap(s => dueDates(state, s, a, b, today)).sort((p, q) => (p.date < q.date ? -1 : 1));
  const dues = between(first, end), byDay = new Map();
  dues.forEach(d => byDay.set(d.date, [...(byDay.get(d.date) || []), d]));

  const blanks = new Date(y, m - 1, 1).getDay(), days = +end.slice(8);
  let cells = '<span></span>'.repeat(blanks);
  for (let d = 1; d <= days; d++) {
    const date = iso(y, m, d), list = byDay.get(date), now = date === today ? ' today' : '';
    cells += list
      ? `<button type="button" class="day ${worst(list)}${now}" data-date="${date}" aria-label="${fullDate(date)}, ${list.map(x => `${source(x.id).name} ${x.status}`).join(', ')}"><b>${d}</b><span>${list.map(x => badge(x.id, 14)).join('')}</span>${marks[worst(list)] || ''}</button>`
      : `<span class="day${now}"><b>${d}</b></span>`;
  }
  const next = between(today, addMonths(today, 13)).find(d => d.status === 'upcoming' && source(d.id).parse);
  const form = openSheet(`<div class="scroll"><div class="cal-head"><button type="button" class="round" data-do="prev" aria-label="Previous month">${icon.left}</button><h2 aria-live="polite">${monthYear(month)}</h2><button type="button" class="round" data-do="next" aria-label="Next month">${icon.right}</button></div>
    <div class="week" aria-hidden="true">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span>${x}</span>`).join('')}</div>
    <div class="grid">${cells}</div>
    <div class="dues">${dues.map(d => dueRow(d, today)).join('')}
      ${dues.length ? '' : '<p>Nothing closes this month.</p>'}
      ${next && monthOf(next.date) !== month ? `<button type="button" class="jump" data-do="jump">${badge(next.id, 16)}Next one closes on ${fullDate(next.date)}</button>` : ''}</div></div>
    <div class="foot"><button type="button" class="btn" data-do="attach">${icon.file}Attach file</button><small>The app finds out which file it is and its month</small></div>`,
  { attach: () => { closeSheet(); attach(); }, prev: () => openCalendar(month - 1), next: () => openCalendar(month + 1), jump: () => openCalendar(monthOf(next.date)) }, 'Closing dates');
  form.classList.add('tall');

  // Tapping a due date is a shortcut for the button.
  form.querySelectorAll('[data-date]').forEach(b => { b.onclick = () => {
    const list = byDay.get(b.dataset.date);
    if (list.some(d => source(d.id).parse)) { closeSheet(); attach(); }
    else toast(`${list.map(d => source(d.id).name).join(' and ')} can’t be read yet`);
  }; });
}

const marks = { attached: `<i class="mark">${icon.check}</i>`, pending: `<i class="mark">${icon.bang}</i>` };
const worst = list => ['pending', 'upcoming', 'attached'].find(s => list.some(d => d.status === s));

function dueRow(d, today) {
  const s = source(d.id), n = daysBetween(today, d.date);
  const when = n === 0 ? 'closes today' : n === 1 ? 'closes tomorrow' : n > 0 ? `closes in ${n} days` : `closed ${-n} ${n === -1 ? 'day' : 'days'} ago`;
  const text = !s.parse ? 'can’t be read yet' : d.status === 'attached' ? 'attached' : d.status === 'pending' ? `pending, ${when}` : when;
  return `<div class="due-row">${badge(d.id, 24)}<div><b>${esc(s.name)}</b><small class="${s.parse ? d.status : ''}">${dayMonth(d.date)}, ${text}</small></div></div>`;
}
