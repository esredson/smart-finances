import { phone } from './bridge.js';
import { toMillis, addDays, monthOf, todayIso } from './dates.js';
import { defaults, clean } from './state.js';
import { identify, incomplete, followNames, needed, nextClosing } from './model.js';
import { readable } from './sources.js';

export { defaults };
export let state = defaults();

export function init() {
  const saved = phone.load();
  if (saved) state = clean(JSON.parse(saved));
  save();
}
const listeners = [];
export const onSave = fn => listeners.push(fn);
/** Saves everything on the phone and brings the reminders up to date. */
let filled = []; // entries whose category came from a rule in this save, not from the person
export function save() { phone.save(JSON.stringify(state)); syncReminders(); listeners.forEach(fn => fn(filled)); filled = []; }
export function replace(next) { state = next; save(); }
export const pending = () => needed(state, todayIso());

export const reminderText = name => [`Your ${name} file is ready to attach`, 'Attach it to keep your numbers up to date.'];

// One reminder at 9 am on the day after each closing date, for the next year.
function syncReminders() {
  const today = todayIso();
  const list = readable.flatMap(src => {
    const last = latest(src.id), dates = Array.from({ length: 12 }, (_, n) => nextClosing(state, src, today, n)).filter(Boolean);
    // A month attached before it ended needs its file again.
    if (last && src.closes === 'month-end' && incomplete(src, last)) dates.unshift(last.closing);
    const [title, text] = reminderText(src.name);
    return dates.map(d => ({ at: toMillis(addDays(d, 1), '09:00'), title, text }));
  }).sort((a, b) => a.at - b.at);
  // Two files due on the same day become one reminder.
  const merged = list.filter((r, i) => !i || r.at !== list[i - 1].at).map(r => {
    const same = list.filter(x => x.at === r.at);
    return same.length > 1 ? { ...r, title: `${same.length} files are ready to attach` } : r;
  });
  phone.schedule(JSON.stringify(merged));
}

export const latest = id => Object.values(state.statements[id]).sort((a, b) => (a.closing < b.closing ? 1 : -1))[0];
export const statementFor = (id, closing) => state.statements[id][monthOf(closing)];

export function addStatement(id, { entries, check, ...statement }, file) {
  const mine = state.statements[id];
  const known = Object.values(mine).sort((a, b) => (a.closing < b.closing ? 1 : -1)).flatMap(s => s.entries);
  const added = { ...statement, full: true, file, importedAt: todayIso(), entries: identify(id, entries, known) };
  const next = clean({ ...state, statements: { ...state.statements, [id]: { ...mine, [monthOf(statement.closing)]: added } } });
  const old = new Set(known.map(e => e.id));
  filled = followNames(next, added.entries.filter(e => !old.has(e.id)));
  replace(next);
}
