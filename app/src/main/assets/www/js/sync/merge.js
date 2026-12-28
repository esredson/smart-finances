// Joining two copies of the data, item by item. Pure calculations.
//
// Each item (a file, a name, a category, an entry's category...) has a stamp: when it last changed. The later one wins,
// so two people can change different things at the same time and keep both. A stamp without its item means it was removed.
// Items from before syncing have no stamp and lose to any that has.
//
// Two things don't go by the time, since a phone may be out of sync for long and then receive an old download:
// - A bank statement that covers more days wins, unless the person chose to replace it with one that covers fewer.
// - A category that came from a rule has the lowest stamp, so it never undoes what someone chose.
import { clean, defaults } from '../state.js';
import { everyEntry, followNames } from '../model.js';

const MAPS = ['names', 'categoryOf', 'sameName', 'ignored', 'ignoredNames', 'manual'];

/** { section: { key: item as text } } */
export function items(state) {
  const text = map => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, JSON.stringify(v)]));
  const out = { categories: text(Object.fromEntries(state.categories.map(c => [c.id, c]))) };
  for (const m of MAPS) out[m] = text(state[m]);
  for (const [src, files] of Object.entries(state.statements)) out[`files ${src}`] = text(files);
  return out;
}
function fromItems(all) {
  const values = map => Object.fromEntries(Object.entries(map || {}).map(([k, v]) => [k, JSON.parse(v)]));
  const state = { ...defaults(), categories: Object.values(values(all.categories)) };
  for (const m of MAPS) state[m] = values(all[m]);
  for (const src of Object.keys(state.statements)) state.statements[src] = values(all[`files ${src}`]);
  return clean(state);
}

const latest = stamps => Object.values(stamps).reduce((m, s) => Object.values(s).reduce((a, b) => Math.max(a, b), m), 0);
const BY_RULE = 1;
/**
 * Marks what differs between two moments as changed now. Always later than any stamp seen, even if a clock is wrong.
 * filled: entries whose category came from a rule.
 */
export function stamp(before, after, stamps, now = Date.now(), filled = []) {
  const out = Object.fromEntries(Object.entries(stamps).map(([k, v]) => [k, { ...v }])), t = Math.max(now, latest(stamps) + 1), rule = new Set(filled);
  let changed = false;
  for (const section of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[section] || {}, b = after[section] || {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[key] !== b[key]) {
      const map = out[section] ??= {};
      map[key] = section === 'categoryOf' && rule.has(key) ? map[key] || BY_RULE : t;
      changed = true;
    }
  }
  return { stamps: out, changed };
}

/** Two categories with the same name become one, the same one on every phone. */
function joinCategories(state) {
  const kept = new Map(), moved = new Map();
  for (const c of state.categories.slice().sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const name = c.name.trim().toLowerCase();
    if (kept.has(name)) moved.set(c.id, kept.get(name).id); else kept.set(name, c);
  }
  if (!moved.size) return state;
  const follow = map => Object.fromEntries(Object.entries(map).map(([k, id]) => [k, moved.get(id) || id]));
  return { ...state, categories: state.categories.filter(c => !moved.has(c.id)), categoryOf: follow(state.categoryOf), sameName: follow(state.sameName) };
}

/** Whether a bank statement has at least the days of another one of the same month, or was chosen over it. */
function covers(a, b) {
  const x = JSON.parse(a), y = JSON.parse(b);
  return !x.to || !y.to || x.to >= y.to || x.replaces >= y.to;
}

/** Rules may have been made on one phone and entries added on another. What someone left without a category stays so. */
function fillNew(state, mine, theirs, stamps) {
  const ids = s => new Set(everyEntry(s).map(e => e.id)), a = ids(mine), b = ids(theirs);
  return followNames(state, everyEntry(state).filter(e => !(a.has(e.id) && b.has(e.id)) && !stamps.categoryOf?.[e.id]));
}

const same = (a, b) => !stamp(a, b, {}).changed;
/** mine and theirs: { state, stamps }. Returns the joined copy and who has something new to receive. */
export function merge(mine, theirs) {
  const a = items(mine.state), b = items(theirs.state), all = {}, stamps = {};
  for (const section of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const am = a[section] || {}, bm = b[section] || {}, as = mine.stamps[section] || {}, bs = theirs.stamps[section] || {};
    all[section] = {}; stamps[section] = {};
    for (const key of new Set([...Object.keys(am), ...Object.keys(bm), ...Object.keys(as), ...Object.keys(bs)])) {
      const at = as[key] || 0, bt = bs[key] || 0;
      // On a tie the shared copy wins, unless it doesn't have the item.
      let value = at > bt ? am[key] : bt > at ? bm[key] : bm[key] ?? am[key];
      if (section.startsWith('files ') && am[key] && bm[key] && covers(am[key], bm[key]) !== covers(bm[key], am[key])) value = covers(am[key], bm[key]) ? am[key] : bm[key];
      if (value !== undefined) all[section][key] = value;
      if (at || bt) stamps[section][key] = Math.max(at, bt);
    }
  }
  const state = joinCategories(fromItems(all)), filled = fillNew(state, mine.state, theirs.state, stamps), result = items(state);
  // Joining can leave things pointing nowhere, like an entry in a category the other person deleted. Tidying that is a change too.
  const final = stamp(all, result, stamps, undefined, filled).stamps;
  return { state, stamps: final, forMe: !same(a, result), forThem: !same(b, result) || JSON.stringify(sorted(final)) !== JSON.stringify(sorted(theirs.stamps)) };
}
const sorted = stamps => Object.keys(stamps).sort().map(s => [s, Object.entries(stamps[s]).sort(([x], [y]) => (x < y ? -1 : 1))]).filter(([, l]) => l.length);

// The shared file

export class SharedFileError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

export function write({ state, stamps }) {
  return JSON.stringify({ app: 'smart-finances-sync', v: 1, data: state, stamps });
}
export function read(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new SharedFileError('damaged'); }
  if (raw?.app !== 'smart-finances-sync') throw new SharedFileError('other');
  if (raw.v > 1 || raw.data?.v > defaults().v) throw new SharedFileError('newer');
  try {
    const stamps = {};
    for (const [section, map] of Object.entries(raw.stamps || {})) {
      stamps[section] = {};
      for (const [k, t] of Object.entries(map)) if (Number.isSafeInteger(t) && t > 0) stamps[section][k] = t;
    }
    return { state: clean(raw.data), stamps };
  } catch { throw new SharedFileError('damaged'); }
}
