import { phone } from './bridge.js';
import { toMillis, addDays, addMonths, monthOf, todayIso } from './dates.js';
import { defaults, clean } from './state.js';
import { dueDates, withIds } from './model.js';
import { sources } from './sources.js';

export { defaults };
export let state = defaults();

export function init() {
  const saved = phone.load();
  if (saved) state = clean(JSON.parse(saved));
  save();
}
/** Saves everything on the phone and brings the reminders up to date. */
export function save() { phone.save(JSON.stringify(state)); syncReminders(); }
export function replace(next) { state = next; save(); }

/** Files that can be read, were due before today and haven't been attached. */
export function pending() {
  const today = todayIso();
  return sources.filter(s => s.parse && state.sources[s.id].due)
    .flatMap(s => dueDates(state, s.id, state.sources[s.id].due, addDays(today, -1), today).filter(d => d.status === 'pending'));
}

export const reminderText = name => [`Your ${name} file is ready to attach`, 'Open the calendar and add it to update your installments.'];

// One reminder at 9 am on the day after each due date, for the next year.
function syncReminders() {
  const list = sources.filter(s => s.parse && state.sources[s.id].due).flatMap(s => Array.from({ length: 12 }, (_, n) => {
    const [title, text] = reminderText(s.name);
    return { at: toMillis(addDays(addMonths(state.sources[s.id].due, n), 1), '09:00'), title, text };
  })).sort((a, b) => a.at - b.at);
  phone.schedule(JSON.stringify(list));
}

export function addStatement(id, { purchases, bankFutureCents, periodStart, ...statement }, file) {
  const mine = state.statements[id], key = monthOf(statement.closing);
  const known = Object.values(mine).sort((a, b) => (a.closing < b.closing ? 1 : -1)).flatMap(s => s.purchases);
  const newest = Object.values(mine).every(s => s.closing <= statement.closing || monthOf(s.closing) === key);
  const again = !!mine[key];
  mine[key] = { ...statement, file, importedAt: todayIso(), purchases: withIds(purchases, known) };
  // The newest statement says when the next one closes, unless that date was changed by hand since.
  if (newest && !(again && state.sources[id].edited)) state.sources[id] = { due: statement.nextClosing, edited: false };
  save();
}
export const latest = id => Object.values(state.statements[id]).sort((a, b) => (a.closing < b.closing ? 1 : -1))[0];
