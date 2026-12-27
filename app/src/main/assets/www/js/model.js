// Pure calculations: no screen code, no storage.
import { addDays, addMonths, dayMonth, iso, monthOf, parts } from './dates.js';
import { readable } from './sources.js';

const list = (state, id) => Object.values(state.statements[id]).sort((a, b) => (a.closing < b.closing ? -1 : 1));
const sum = entries => entries.reduce((s, e) => s + e.cents, 0);

// Ids and keys

/** Prepares what a file's reader found to be saved. known: entries already saved for this source. */
export function identify(src, entries, known) {
  const seen = new Map();
  const bought = withIds(entries.filter(e => e.total), known.filter(e => e.total))[Symbol.iterator]();
  return entries.map(({ doc, party, ...e }) => {
    if (e.total) { const p = bought.next().value; return { ...p, key: `p|${p.id}` }; }
    const stem = [src, e.date, doc || e.card || '', e.type || '', e.raw, e.flow, e.cents].join('|'), n = (seen.get(stem) || 0) + 1;
    seen.set(stem, n);
    return { ...e, id: n > 1 ? `${stem}#${n}` : stem, key: [src, e.type || '', party || e.raw].join('|') };
  });
}

// An installment purchase keeps its id from one statement to the next.
// The first installment can differ by a few cents, so amounts are matched loosely.
function withIds(purchases, known) {
  const base = p => [p.card, p.date, p.raw, p.total].join('|');
  const free = [...new Map(known.map(p => [p.id, p])).values()], taken = new Set(free.map(p => p.id));
  return purchases.map(p => {
    const near = free
      .filter(o => base(o) === base(p) && Math.abs(o.cents - p.cents) <= Math.max(100, p.cents * 0.02))
      .sort((a, b) => Math.abs(a.cents - p.cents) - Math.abs(b.cents - p.cents))[0];
    let id;
    if (near) { free.splice(free.indexOf(near), 1); id = near.id; }
    else {
      const stem = `${base(p)}|${p.cents}`;
      id = stem;
      for (let n = 2; taken.has(id); n++) id = `${stem}#${n}`;
    }
    taken.add(id);
    return { ...p, id };
  });
}

// Names and categories

export const nameOf = (state, e) => state.names[e.key] || e.raw;
export function setName(state, e, name) {
  const before = plain(nameOf(state, e));
  if (name && name !== e.raw) state.names[e.key] = name; else delete state.names[e.key];
  // What was extended to the old name goes on with the new one, unless that one has its own.
  const after = plain(nameOf(state, e));
  if (state.sameName[before]) state.sameName[after] ??= state.sameName[before];
  if (before in state.ignoredNames) state.ignoredNames[after] ??= state.ignoredNames[before];
  if (!namedLike(state, before).length) { delete state.sameName[before]; delete state.ignoredNames[before]; }
  followNames(state, namedLike(state, nameOf(state, e)));
}

const everyEntry = state => [...Object.values(state.statements).flatMap(Object.values).flatMap(st => st.entries), ...Object.values(state.manual)];
const plain = name => name.trim().toLowerCase();
/** Every entry, in any month, that is shown with this name. */
export function namedLike(state, name) {
  return [...new Map(everyEntry(state).filter(e => plain(nameOf(state, e)) === plain(name)).map(e => [e.id, e])).values()];
}
export const categoryOf = (state, e) => state.categories.find(c => c.id === state.categoryOf[e.id]) || null;

/**
 * Puts an entry in a category, or in none with an empty id. all: also every other entry with the same name,
 * whatever category they had, and the ones in files still to come. Returns how many entries it was for.
 */
export function setCategory(state, e, id, all) {
  const name = nameOf(state, e), entries = all ? namedLike(state, name) : [e];
  for (const x of entries) if (id) state.categoryOf[x.id] = id; else delete state.categoryOf[x.id];
  if (all) { if (id) state.sameName[plain(name)] = id; else delete state.sameName[plain(name)]; }
  return entries.length;
}
/** Gives these entries, if they have none, the category the person extended to their name. */
export function followNames(state, entries) {
  for (const e of entries) {
    const id = state.sameName[plain(nameOf(state, e))];
    if (id && !state.categoryOf[e.id]) state.categoryOf[e.id] = id;
  }
}

// What counts

const reasons = {
  'card-paid': 'Payment of the previous card statement',
  'pays-card': 'Its purchases are already counted from Cartão BB',
};
/** Why an entry isn't counted unless the person asks for it, or null. */
export function autoReason(state, e) {
  if (!e.auto) return null;
  // Paying the card only repeats its purchases if that statement is attached.
  if (e.auto === 'pays-card' && !list(state, 'card_bb').some(s => s.full && (s.month === monthOf(e.date) || s.total === e.cents))) return null;
  return reasons[e.auto];
}
export const isIgnored = (state, e) => state.ignored[e.id] ?? state.ignoredNames[plain(nameOf(state, e))] ?? !!autoReason(state, e);
/** all: for every entry with the same name, now and in files still to come. */
export function setIgnored(state, e, value, all) {
  const name = nameOf(state, e), rule = plain(name), entries = all ? namedLike(state, name) : [e];
  for (const x of entries) delete state.ignored[x.id];
  if (all) {
    delete state.ignoredNames[rule];
    if (entries.some(x => isIgnored(state, x) !== value)) state.ignoredNames[rule] = value;
  } else if (isIgnored(state, e) !== value) state.ignored[e.id] = value;
}

// Which days a card statement covers

export const cardStatements = state => list(state, 'card_bb');
/** A card statement can't list anything bought on this day or before, except installments. Some slack, since closing days move. */
const tooEarly = st => addDays(addMonths(st.closing, -1), -4);

/** Days covered by a file: [first, last]. */
function covers(state, src, st) {
  if (src.closes === 'month-end') return [st.from, st.to];
  const files = list(state, src.id), before = files[files.indexOf(st) - 1];
  if (before && monthOf(st.closing) - monthOf(before.closing) === 1) return [addDays(before.closing, 1), st.closing];
  // The first purchase tells when the period started, since the statement doesn't.
  const days = st.entries.filter(e => !e.total && e.flow === 'out' && e.date > tooEarly(st)).map(e => e.date).sort();
  return [days[0] || addDays(addMonths(st.closing, -1), 1), st.closing];
}
/** What the files of a source cover in a month: null for nothing, or { from, to, all }. */
function covered(state, src, month) {
  const start = iso(Math.floor(month / 12), month % 12 + 1, 1), end = monthEnd(start);
  const parts = list(state, src.id).filter(s => s.full || src.closes === 'statement').map(s => covers(state, src, s))
    .map(([a, b]) => [a > start ? a : start, b < end ? b : end]).filter(([a, b]) => a <= b).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!parts.length) return null;
  let to = parts[0][1], hole = false;
  for (const [a, b] of parts.slice(1)) { if (a > addDays(to, 1)) hole = true; if (b > to) to = b; }
  return { from: parts[0][0], to, hole, all: !hole && parts[0][0] === start && to === end };
}

// Installments

/**
 * Every month from the first installment to the last, by the card statement each one is on: what's on December's
 * statement is in December, whatever the day of the purchase.
 * Installments that no statement lists are worked out from the statements that list the purchase.
 */
export function timeline(state, today) {
  const files = cardStatements(state);
  if (!files.length) return { months: [], current: null };
  const byMonth = new Map(), seen = new Map();
  for (const st of files) for (const e of st.entries) if (e.total) seen.set(e.id, [...(seen.get(e.id) || []), { e, st }]);
  for (const found of seen.values()) {
    const first = found[0], last = found[found.length - 1], off = isIgnored(state, last.e);
    for (let n = 1; n <= last.e.total; n++) {
      const listed = found.find(f => f.e.current === n), from = listed || (n < first.e.current ? first : last);
      const m = from.st.month + n - from.e.current;
      // Missing from a later statement that should have it: the purchase was canceled or paid off.
      if (n > last.e.current && files.some(s => s.month === m)) break;
      byMonth.set(m, [...(byMonth.get(m) || []), { ...from.e, at: n, invoice: m, off }]);
    }
  }
  const current = monthOf(today), known = [...byMonth.keys(), current];
  const newest = files[files.length - 1].month, months = [];
  for (let month = Math.min(...known); month <= Math.max(...known); month++) {
    const active = byMonth.get(month) || [], counted = active.filter(p => !p.off), covered = files.some(s => s.month === month);
    const ending = sum(counted.filter(p => p.at === p.total)), starting = sum(counted.filter(p => p.at === 1));
    months.push({
      month, active, total: sum(counted), ending, starting, balance: ending - starting,
      after: counted.reduce((s, p) => s + p.cents * (p.total - p.at), 0),
      covered, past: month < current,
      // Purchases that ended before the first statement, or between two, are unknown.
      partial: !covered && month < newest,
    });
  }
  return { months, current };
}

// Cash flow

export const byHand = { id: 'manual', name: 'Added by hand' };
/**
 * Everything listed on the attached files or added by hand, by the day it happened, or for installments by the month of their statement.
 * After the newest card statement, the installments still to be paid are included too, marked as expected.
 */
export function cashFlow(state) {
  const byMonth = new Map();
  for (const src of readable) for (const st of list(state, src.id)) {
    if (!st.full) continue;
    for (const e of st.entries) {
      // Statements show installments with the day of the purchase only: each one counts on that day, in the month of its statement.
      const date = e.total ? addMonths(e.date, st.month - monthOf(e.date)) : e.date, m = monthOf(date);
      byMonth.set(m, [...(byMonth.get(m) || []), { ...e, day: date, src, ...(src.closes === 'statement' ? { invoice: st.month } : {}), off: isIgnored(state, e), reason: autoReason(state, e) }]);
    }
  }
  for (const e of Object.values(state.manual)) {
    const m = monthOf(e.date);
    byMonth.set(m, [...(byMonth.get(m) || []), { ...e, day: e.date, src: byHand, off: isIgnored(state, e), reason: null }]);
  }
  const newest = cardStatements(state).pop(), card = readable.find(s => s.id === 'card_bb');
  if (newest) for (const { month, active } of timeline(state, newest.closing).months) if (month > newest.month) {
    const entries = active.map(p => ({ ...p, current: p.at, day: addMonths(p.date, month - monthOf(p.date)), src: card, reason: null, expected: true }));
    byMonth.set(month, [...(byMonth.get(month) || []), ...entries]);
  }
  const all = [...byMonth.keys()], months = [];
  if (!all.length) return [];
  for (let month = Math.min(...all); month <= Math.max(...all); month++) {
    const entries = byMonth.get(month) || [];
    const expected = entries.filter(e => e.expected);
    // forecast: there's nothing else in it yet.
    months.push({ month, entries, ...totals(entries), empty: !entries.length, gaps: gaps(state, month), expected: totals(expected).expenses, forecast: entries.length > 0 && expected.length === entries.length });
  }
  return months;
}
export function totals(entries) {
  const total = flow => sum(entries.filter(e => !e.off && e.flow === flow));
  const income = total('in'), expenses = total('out') - total('refund');
  return { income, expenses, balance: income - expenses };
}

/** What is missing from a month, in words. */
function gaps(state, month) {
  return readable.flatMap(src => {
    const c = covered(state, src, month);
    if (!c) return [`${src.name}: no file`];
    return c.all ? [] : [`${src.name}: only ${c.from === c.to ? '' : `${+c.from.slice(8)} to `}${dayMonth(c.to)}`];
  });
}

// Closing dates

const monthStart = date => { const [y, m] = parts(date); return iso(y, m, 1); };
export const monthEnd = date => addDays(addMonths(monthStart(date), 1), -1);

/** Why an attached file doesn't have everything, or null. */
export function incomplete(src, st) {
  if (src.closes === 'month-end') return st.from > monthStart(st.closing) || st.to < st.closing ? `covers only ${+st.from.slice(8)} to ${dayMonth(st.to)}` : null;
  return st.full ? null : 'has only installments, attach it again';
}

/** The first closing date without a file, n months on. Null when nothing says when that is. */
export function nextClosing(state, src, today, n = 0) {
  const last = list(state, src.id).pop();
  if (src.closes === 'statement') return last ? addMonths(last.nextClosing, n) : null;
  return monthEnd(addMonths(monthStart(last ? last.closing : today), n + (last ? 1 : 0)));
}

/** Every file attached or expected, up to the next one of each kind. */
export function closings(state, today) {
  return readable.flatMap(src => {
    const files = list(state, src.id), out = [];
    const expect = date => out.push({ src, date, status: date < today ? 'overdue' : 'pending' });
    files.forEach((s, i) => {
      const why = incomplete(src, s);
      out.push({ src, date: s.closing, status: why ? 'incomplete' : 'attached', why, statement: s });
      const until = files[i + 1];
      for (let n = 0; until && n < monthOf(until.closing) - monthOf(s.closing) - 1; n++) {
        expect(src.closes === 'statement' ? addMonths(s.nextClosing, n) : monthEnd(addMonths(monthStart(s.closing), n + 1)));
      }
    });
    for (let n = 0, d = nextClosing(state, src, today); d; d = nextClosing(state, src, today, ++n)) { expect(d); if (d >= today) break; }
    return out;
  }).sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
}

/** Files that closed and still need to be attached: the latest expected ones, and months attached before they ended. */
export function needed(state, today) {
  return closings(state, today).filter(c => (c.status === 'overdue' && c.date >= nextClosing(state, c.src, today))
    || (c.status === 'incomplete' && c.src.closes === 'month-end' && c.date < today && c.statement === list(state, c.src.id).pop()));
}

const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const brl = c => `${c < 0 ? '−' : ''}R$${money.format(Math.abs(c) / 100)}`;
export const compact = c => Math.abs(c) >= 1e5 ? `${(c / 1e5).toFixed(1)}k` : String(Math.round(c / 100));
