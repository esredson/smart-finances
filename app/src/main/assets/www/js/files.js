// The list of files: when each one closes and whether it was attached.
import { state } from './store.js';
import { closings } from './model.js';
import { sources } from './sources.js';
import { monthOf, monthYear, todayIso, fullDate, daysBetween } from './dates.js';
import { esc, icon, openSheet, closeSheet } from './ui.js';
import { attach } from './attach.js';

const labels = { pending: 'Pending', overdue: 'Overdue', attached: 'Attached', incomplete: 'Incomplete' };

export function openFiles() {
  const today = todayIso(), months = new Map();
  for (const c of closings(state, today)) {
    const m = monthOf(c.date);
    months.set(m, [...(months.get(m) || []), c]);
  }
  const later = sources.filter(s => !s.parse).map(s => s.name).join(', ');
  const form = openSheet(`<div class="scroll"><h2>Files</h2>
    ${[...months].map(([m, list]) => `<section class="files"><h3>${monthYear(m)}</h3>${list.map(c => row(c, today)).join('')}</section>`).join('')}
    ${later ? `<p class="hint">${esc(later)} can’t be read yet.</p>` : ''}</div>
    <div class="foot"><button type="button" class="btn" data-do="attach">${icon.file}Attach file</button><small>The app finds out which file it is and its month</small></div>`,
  { attach: () => { closeSheet(); attach(); } }, 'Files');
  form.classList.add('tall');
}

function row(c, today) {
  const n = daysBetween(today, c.date);
  const when = n === 0 ? 'Closes today' : n === 1 ? 'Closes tomorrow' : n > 0 ? `Closes on ${fullDate(c.date)}` : `Closed on ${fullDate(c.date)}`;
  return `<div class="file"><div><b>${esc(c.src.name)}</b><small>${when}</small>${c.why ? `<small>${esc(c.why[0].toUpperCase() + c.why.slice(1))}</small>` : ''}</div>
    <span class="status ${c.status}">${c.status === 'attached' ? icon.check : c.status === 'pending' ? icon.clock : icon.bang}${labels[c.status]}</span></div>`;
}
