// Pure calculations: no screen code, no storage.
import { addDays, addMonths, dayMonth, daysBetween, iso, monthOf, parts, yearOf } from './dates.js';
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

const plain = name => name.trim().toLowerCase();
const byHandKey = e => e.key.startsWith('manual|'); // its name is its own, changed in its form
/**
 * A name can be for one entry, for everything recognized as the same thing (e.key, the only way up to 1.17),
 * or for everything with the same original name. The first of these that has one is used.
 */
const own = e => (e.total ? e.key : `e|${e.id}`), general = e => `raw|${plain(e.raw)}`;
const nameRule = (state, e) => (byHandKey(e) ? undefined : [own(e), e.key, general(e)].find(k => k in state.names));
export function nameOf(state, e) { const rule = nameRule(state, e); return rule ? state.names[rule] : e.raw; }

/** The name it has when it wasn't given one only for it. */
const usual = (state, e) => { const rule = byHandKey(e) ? undefined : [e.total ? '' : e.key, general(e)].find(k => k in state.names); return rule ? state.names[rule] : e.raw; };
/**
 * The entries that a change to this one can be extended to: the ones with the same name and, if it has a name only for it,
 * also the ones with the name it would have otherwise, which is the one it will have in files still to come.
 */
export function sharing(state, e) {
  const names = [...new Map([nameOf(state, e), usual(state, e)].map(n => [plain(n), n])).values()];
  return { names, entries: [...new Map(names.flatMap(n => namedLike(state, n)).map(x => [x.id, x])).values()] };
}

/** name: empty to go back to the original of each one. all: for everything it's shared with, now and in files still to come. */
function setName(state, e, name, all) {
  const entries = all ? sharing(state, e).entries : [e];
  const whole = all || (nameRule(state, e) === own(e) && namedLike(state, nameOf(state, e)).length === 1);
  const alike = x => plain(x.raw) === plain(e.raw);
  const shared = x => (!x.total && x.key in state.names ? x.key : general(x));
  const rules = new Map(entries.map(x => [x, byHandKey(x) ? null : !all ? own(x) : alike(x) ? shared(x) : nameRule(state, x) || general(x)]));
  changeNames(state, entries, whole, () => {
    if (all) for (const x of entries) if (alike(x)) delete state.names[own(x)];
    for (const [x, rule] of rules) {
      const wanted = name || x.raw;
      if (!rule) { state.manual[x.id].raw = wanted; continue; }
      delete state.names[rule];
      if (nameOf(state, x) !== wanted) state.names[rule] = wanted;
    }
  });
}
/** Every name given: { key, kind: 'one', 'type' or 'all', entries that use it }. */
export function nameRules(state) {
  const using = new Map(Object.keys(state.names).map(k => [k, []]));
  for (const e of new Map(everyEntry(state).map(e => [e.id, e])).values()) using.get(nameRule(state, e))?.push(e);
  return [...using].map(([key, entries]) => ({ key, kind: /^[ep]\|/.test(key) ? 'one' : key.startsWith('raw|') ? 'all' : 'type', entries }));
}
/** Goes back to the name the entries had without it. Returns how many entries it was for. */
export function removeName(state, key) {
  const { entries } = nameRules(state).find(r => r.key === key);
  changeNames(state, entries, true, () => { delete state.names[key]; });
  return entries.length;
}
/** What was extended to the old name goes on with the new one, unless that one has its own. whole: the old name is given up. */
function changeNames(state, entries, whole, change) {
  const old = entries.map(e => ({ e, name: plain(nameOf(state, e)), off: isIgnored(state, e) }));
  change();
  for (const { e, name, off } of old) {
    const now = plain(nameOf(state, e));
    if (now === name) continue;
    if (whole) {
      if (state.sameName[name]) state.sameName[now] ??= state.sameName[name];
      if (name in state.ignoredNames) state.ignoredNames[now] ??= state.ignoredNames[name];
    } else if (!(now in state.ignoredNames) && isIgnored(state, e) !== off) state.ignored[e.id] = off;
  }
  if (whole) for (const name of new Set(old.map(o => o.name))) if (!namedLike(state, name).length) { delete state.sameName[name]; delete state.ignoredNames[name]; }
  followNames(state, entries);
}

export const everyEntry = state => [...Object.values(state.statements).flatMap(Object.values).flatMap(st => st.entries), ...Object.values(state.manual)];
export const entryById = (state, id) => everyEntry(state).find(e => e.id === id);
/** Every entry, in any month, that is shown with this name. */
export function namedLike(state, name) {
  return [...new Map(everyEntry(state).filter(e => plain(nameOf(state, e)) === plain(name)).map(e => [e.id, e])).values()];
}
export const categoryOf = (state, e) => state.categories.find(c => c.id === state.categoryOf[e.id]) || null;

/**
 * Puts an entry in a category, or in none with an empty id. all: also everything it's shared with,
 * whatever category they had, and the ones in files still to come.
 */
function setCategory(state, e, id, all) {
  const { names, entries } = all ? sharing(state, e) : { names: [], entries: [e] };
  for (const x of entries) if (id) state.categoryOf[x.id] = id; else delete state.categoryOf[x.id];
  for (const n of names) if (id) state.sameName[plain(n)] = id; else delete state.sameName[plain(n)];
}
/** Gives these entries, if they have none, the category the person extended to their name. */
export function followNames(state, entries) {
  const filled = [];
  for (const e of entries) {
    const id = state.sameName[plain(nameOf(state, e))];
    if (id && !state.categoryOf[e.id]) { state.categoryOf[e.id] = id; filled.push(e.id); }
  }
  return filled; // the ones that got a category
}

// What counts

const reasons = {
  'card-paid': 'Payment of the previous card statement',
  'pays-card': 'Its purchases are already counted from Cartão BB',
};
/** Why an entry isn't counted unless the person asks for it, or null. */
export function autoReason(state, e) {
  if (!e.auto) return transfers(state).get(e.id) || null;
  // Paying the card only repeats its purchases if that statement is attached.
  if (e.auto === 'pays-card' && !list(state, 'card_bb').some(s => s.full && (s.month === monthOf(e.date) || s.total === e.cents))) return null;
  return reasons[e.auto];
}
export const isIgnored = (state, e) => state.ignored[e.id] ?? state.ignoredNames[plain(nameOf(state, e))] ?? !!autoReason(state, e);
/** all: for everything it's shared with, now and in files still to come. */
function setIgnored(state, e, value, all) {
  const { names, entries } = all ? sharing(state, e) : { names: [], entries: [e] };
  for (const x of entries) delete state.ignored[x.id];
  for (const n of names) ignoreName(state, n, value);
  if (!all && isIgnored(state, e) !== value) state.ignored[e.id] = value;
}
function ignoreName(state, name, value) {
  delete state.ignoredNames[plain(name)];
  // Counting is the usual, so it only needs a rule for what the app leaves out by itself.
  if (value || namedLike(state, name).some(x => isIgnored(state, x))) state.ignoredNames[plain(name)] = value;
}

/** Several changes to an entry at once. Each is null or { value, all }, where all is for everything it's shared with before any of them. */
export function changeEntry(state, e, { name, category, off }) {
  if (category) setCategory(state, e, category.value, category.all);
  if (off) setIgnored(state, e, off.value, off.all);
  if (!name) return;
  setName(state, e, name.value === e.raw ? '' : name.value, name.all);
  if (!name.all) return;
  // The ones in files still to come will have the new name, so what was chosen for all goes with it, even if that name had something else.
  if (category?.all) { if (category.value) state.sameName[plain(name.value)] = category.value; else delete state.sameName[plain(name.value)]; }
  if (off?.all) ignoreName(state, name.value, off.value);
}

// Transfers between the attached accounts

const found = new WeakMap(); // worked out once for each set of files, which is replaced and never changed
const letters = s => s.normalize('NFD').replace(/[^A-Za-z ]/g, '').replace(/ +/g, ' ').trim().toUpperCase();
/** Banks cut names short, each at its own length: "MARIA DE" is "MARIA DE SOUZA". One word isn't enough. */
const isOwner = (name, owner) => {
  const a = letters(name), b = letters(owner);
  return a.length >= 8 && a.includes(' ') && b.length >= 8 && (b.startsWith(a) || a.startsWith(b));
};
/**
 * Entries that only move money from one attached account to another, and why each one isn't counted: entry id -> reason.
 * Both sides have to be attached: the same amount, out of one and into the other, each naming the owner of the other.
 * Money to or from an account that isn't in the app counts, even if it's the person's own.
 */
export function transfers(state) {
  if (found.has(state.statements)) return found.get(state.statements);
  const accounts = readable.filter(s => s.closes === 'month-end').map(src => {
    const files = list(state, src.id);
    return { src, owner: files.map(f => f.owner).filter(Boolean).pop(),
      // A salary account (C/SAL) isn't one of these.
      entries: files.flatMap(f => f.entries).filter(e => !e.auto && /\b(PIX|TED|DOC|TRANSF)/i.test(e.type || '') && !/C\/SAL/i.test(e.type)) };
  });
  const out = new Map(), pairs = [];
  for (const a of accounts) for (const b of accounts) if (a !== b) {
    // Banks move weekends and holidays to the next working day. Files attached up to 1.22 have no owner, so without both names it has to be the same day.
    const most = a.owner && b.owner ? 4 : 0, why = `Moved from ${a.src.name} to ${b.src.name}`;
    for (const o of a.entries) if (o.flow === 'out' && (!b.owner || isOwner(o.raw, b.owner))) {
      for (const i of b.entries) if (i.flow === 'in' && i.cents === o.cents && (!a.owner || isOwner(i.raw, a.owner))) {
        const days = Math.abs(daysBetween(o.date, i.date));
        if (days <= most) pairs.push({ o, i, days, why });
      }
    }
  }
  // Closest dates first, and each entry in only one pair.
  for (const { o, i, why } of pairs.sort((x, y) => x.days - y.days)) if (!out.has(o.id) && !out.has(i.id)) { out.set(o.id, why); out.set(i.id, why); }
  found.set(state.statements, out);
  return out;
}

export const cardStatements = state => list(state, 'card_bb');

/** What the bank statements of an account cover in a month: null for nothing, or { from, to, all }. */
function covered(state, src, month) {
  const start = iso(yearOf(month), month % 12 + 1, 1), end = monthEnd(start);
  const parts = list(state, src.id).map(s => [s.from > start ? s.from : start, s.to < end ? s.to : end]).filter(([a, b]) => a <= b);
  if (!parts.length) return null;
  const [from, to] = parts[0]; // each month has one file
  return { from, to, all: from === start && to === end };
}

// Installments

/**
 * Every month from the first installment to the last, by the card statement each one is on: what's on December's
 * statement is in December, whatever the day of the purchase.
 * Installments that no statement lists are worked out from the statements that list the purchase.
 */
export function timeline(state, today) {
  const files = cardStatements(state);
  if (!files.length) return { months: [] };
  const byMonth = new Map(), seen = new Map();
  for (const st of files) for (const e of st.entries) if (e.total) seen.set(e.id, [...(seen.get(e.id) || []), { e, st }]);
  for (const found of seen.values()) {
    const first = found[0], last = found[found.length - 1], off = isIgnored(state, last.e);
    for (let n = 1; n <= last.e.total; n++) {
      const listed = found.find(f => f.e.current === n), from = listed || (n < first.e.current ? first : last);
      const m = from.st.month + n - from.e.current;
      // Missing from a later statement that should have it: the purchase was canceled or paid off.
      if (n > last.e.current && files.some(s => s.month === m)) break;
      byMonth.set(m, [...(byMonth.get(m) || []), { ...from.e, current: n, month: m, off }]);
    }
  }
  const current = monthOf(today), known = [...byMonth.keys(), current];
  const newest = files[files.length - 1].month, months = [];
  for (let month = Math.min(...known); month <= Math.max(...known); month++) {
    const active = byMonth.get(month) || [], counted = active.filter(p => !p.off), covered = files.some(s => s.month === month);
    const ending = sum(counted.filter(p => p.current === p.total)), starting = sum(counted.filter(p => p.current === 1));
    months.push({
      month, active, total: sum(counted), ending, starting, balance: ending - starting,
      after: counted.reduce((s, p) => s + p.cents * (p.total - p.current), 0),
      covered,
      // Purchases that ended before the first statement, or between two, are unknown.
      partial: !covered && month < newest,
    });
  }
  return { months };
}

// Cash flow

export const byHand = { id: 'manual', name: 'Added by hand' };
/**
 * Everything listed on the attached files or added by hand. What's on a card statement belongs to its month, as a whole,
 * since that's when it's paid. Everything else belongs to the month it happened. Every entry keeps its own date.
 * Months without a card statement have the installments worked out from the others, marked as expected.
 */
export function cashFlow(state) {
  const byMonth = new Map(), put = (month, e) => byMonth.set(month, [...(byMonth.get(month) || []), { ...e, month }]);
  for (const src of readable) for (const st of list(state, src.id)) {
    if (!st.full) continue;
    for (const e of st.entries) put(src.closes === 'statement' ? st.month : monthOf(e.date), { ...e, src, off: isIgnored(state, e), reason: autoReason(state, e) });
  }
  for (const e of Object.values(state.manual)) put(monthOf(e.date), { ...e, src: byHand, off: isIgnored(state, e), reason: null });
  const cards = cardStatements(state);
  if (cards.length) for (const m of installments(state, cards[cards.length - 1].closing)) {
    // The statement itself, or a payment of the card in that month, already has them.
    if (!cards.some(s => s.full && s.month === m.month) && !(byMonth.get(m.month) || []).some(e => e.auto === 'pays-card' && !e.off)) m.entries.forEach(e => put(m.month, { ...e, expected: true }));
  }
  const all = [...byMonth.keys()], months = [];
  if (!all.length) return [];
  for (let month = Math.min(...all); month <= Math.max(...all); month++) {
    const entries = byMonth.get(month) || [], expected = entries.filter(e => e.expected);
    // forecast: there's nothing else in it yet.
    months.push({ month, entries, ...totals(entries), empty: !entries.length, gaps: gaps(state, month), expected: totals(expected).expenses, forecast: entries.length > 0 && expected.length === entries.length });
  }
  return months;
}
/** The same months with only the card's installments, also going back to the first one of every purchase. */
export function installments(state, today) {
  const card = readable.find(s => s.id === 'card_bb');
  return timeline(state, today).months.map(({ active, total, covered, ...m }) => ({
    ...m, entries: active.map(p => ({ ...p, src: card, reason: null, expected: !covered })), income: 0, expenses: total, empty: !active.length, covered, forecast: !covered && active.length > 0,
  }));
}
export function totals(entries) {
  const total = flow => sum(entries.filter(e => !e.off && e.flow === flow));
  const income = total('in'), expenses = total('out') - total('refund');
  return { income, expenses, balance: income - expenses };
}

/** What is missing from a month, in words. */
function gaps(state, month) {
  return readable.flatMap(src => {
    if (src.closes === 'statement') return list(state, src.id).some(s => s.full && s.month === month) ? [] : [`${src.name}: no file`];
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
