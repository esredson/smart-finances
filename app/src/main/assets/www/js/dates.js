// Dates are plain 'YYYY-MM-DD' strings; months are a single number (year * 12 + month 0-11).
const SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const pad = n => String(n).padStart(2, '0');

export const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const parts = s => s.split('-').map(Number);
export const todayIso = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
export const monthOf = s => { const [y, m] = parts(s); return y * 12 + m - 1; };
export const monthShort = i => SHORT[((i % 12) + 12) % 12];
export const monthLong = i => LONG[((i % 12) + 12) % 12];
export const yearOf = i => Math.floor(i / 12);
export const monthYear = i => `${monthLong(i)} ${yearOf(i)}`;

export function addDays(s, n) {
  const [y, m, d] = parts(s);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
/** Same day n months later, clamped to the length of that month. */
export function addMonths(s, n) {
  const [, , d] = parts(s);
  const i = monthOf(s) + n, y = yearOf(i), m = (i % 12) + 1;
  return iso(y, m, Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate()));
}
export function daysBetween(a, b) {
  const u = s => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d); };
  return Math.round((u(b) - u(a)) / 864e5);
}
export const dayMonth = s => { const [, m, d] = parts(s); return `${d} ${SHORT[m - 1]}`; };
export const fullDate = s => { const [y, m, d] = parts(s); return `${d} ${LONG[m - 1]} ${y}`; };
export const weekday = s => { const [y, m, d] = parts(s); return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(y, m - 1, d).getDay()]; };
/** Local wall-clock time as epoch milliseconds. */
export function toMillis(s, time) {
  const [y, m, d] = parts(s), [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
}
