// The shape of the saved data, which is also the backup file. Anything read from outside goes through clean().
//
// statements[source][closing month] = { closing, nextClosing, due, month, from, to, total, full, file, importedAt, entries }
//   month: the month the card statement is paid in, used to call it by a name. full: false for card files read by
//   versions up to 1.3, which kept only installments.
// entry = { id, key, date, raw, type, place, category, cents, flow, auto, card, holder, current, total }
//   id: this entry; an installment purchase has the same id in every statement, which links all screens.
//   key: what is recognized as the same thing in other statements. category: as printed on the file.
//   date: for installments, the day of the purchase. What's on a card statement counts in its month (see model.js).
//   flow: 'in', 'out' or 'refund'. auto: why it isn't counted unless the person says so (see model.js).
//   current, total: only for installments.
// names[rule] = the name the person gave. The rule is 'e|' + entry id for a single entry (for an installment purchase, its key),
//   'raw|' + the original name in lower case for all with it, or, from versions up to 1.17, the key of what it's for.
// categories = [{ id, name, icon }], and categoryOf[entry id] = category id.
// sameName[name in lower case] = category id, for new entries with that name. Only for names the person asked to extend.
// ignored[id] = true or false, chosen by the person. ignoredNames[name in lower case]: the same, for every entry with that name.
// manual[id] = an entry added by hand: { id, key, date, raw, cents, flow }, where raw is the name the person typed.
import { monthOf } from './dates.js';
import { hasIcon } from './icons.js';

const IDS = ['card_bb', 'account_bb', 'account_bradesco'];
const FLOWS = ['in', 'out', 'refund'], AUTOS = ['pays-card', 'card-paid'];
const SORTS = { sort: ['remaining', 'installment', 'total'], groupInstallments: ['category', 'none'], group: ['category', 'day'], sortInCategory: ['date', 'value'], sortInDay: ['value', 'category'] };
export const defaults = () => ({
  app: 'smart-finances', v: 7,
  statements: Object.fromEntries(IDS.map(id => [id, {}])),
  names: {}, categories: [], categoryOf: {}, sameName: {}, ignored: {}, ignoredNames: {}, manual: {},
  settings: {
    sort: { by: 'remaining', dir: 'asc' }, groupInstallments: { by: 'category', dir: 'desc' }, group: { by: 'category', dir: 'desc' },
    sortInCategory: { by: 'date', dir: 'desc' }, sortInDay: { by: 'value', dir: 'desc' },
  },
});

const date = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : null;
const need = v => { if (v === null || v === undefined || v === '') throw new Error('invalid data'); return v; };
const int = (v, min) => { if (!Number.isInteger(v) || v < min) throw new Error('invalid data'); return v; };
const one = (v, list) => need(list.includes(v) ? v : null);
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

function cleanEntry(e) {
  const out = { id: need(text(e.id, 400)), key: need(text(e.key, 400)), date: need(date(e.date)), raw: text(e.raw), cents: int(e.cents, 1), flow: one(e.flow, FLOWS) };
  for (const k of ['type', 'place', 'category', 'card', 'holder']) if (text(e[k])) out[k] = text(e[k]);
  // Up to 1.10, savings were left out automatically too.
  if (e.auto && e.auto !== 'savings') out.auto = one(e.auto, AUTOS);
  if (e.total) { out.current = int(e.current, 1); out.total = int(e.total, e.current); }
  return out;
}

export function clean(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('invalid data');
  if (raw.v === 1) raw = fromV1(raw);
  if (raw.v === 2) raw = fromV2(raw);
  if (raw.v === 3) raw = fromV3(raw);
  // Version 1.5 had other defaults for the cash flow. Everything else is the same.
  if (raw.v === 4) raw = { ...raw, v: 5, settings: { sort: raw.settings?.sort } };
  // Version 1.14 (v7) could also have Extrato Caixa files, which aren't read anymore.
  if (raw.v === 5 || raw.v === 6) raw = { ...raw, v: 7 };
  if (raw.v !== 7 || raw.app !== 'smart-finances') throw new Error('invalid data');
  const out = defaults();
  for (const id of IDS) for (const st of Object.values(raw.statements?.[id] || {})) {
    const closing = need(date(st.closing));
    out.statements[id][monthOf(closing)] = {
      closing, month: int(st.month, 1), full: !!st.full, file: text(st.file), importedAt: date(st.importedAt),
      ...(id === 'card_bb' ? { nextClosing: need(date(st.nextClosing)), due: date(st.due), total: st.total ? int(st.total, 0) : null } : { from: need(date(st.from)), to: need(date(st.to)) }),
      entries: st.entries.map(cleanEntry),
    };
  }
  for (const [key, name] of Object.entries(raw.names || {})) if (text(name)) out.names[key] = text(name, 60);
  for (const c of raw.categories || []) out.categories.push({ id: need(text(c.id, 40)), name: need(text(c.name, 40)), icon: hasIcon(c.icon) ? c.icon : 'tag' });
  const ids = new Set(out.categories.map(c => c.id));
  for (const [id, c] of Object.entries(raw.categoryOf || {})) if (ids.has(c)) out.categoryOf[id] = c;
  for (const [name, c] of Object.entries(raw.sameName || {})) if (ids.has(c)) out.sameName[name] = c;
  for (const k of ['ignored', 'ignoredNames']) for (const [id, v] of Object.entries(raw[k] || {})) if (typeof v === 'boolean') out[k][id] = v;
  for (const [id, e] of Object.entries(raw.manual || {})) {
    out.manual[id] = { id, key: `manual|${id}`, date: need(date(e.date)), raw: need(text(e.raw, 60)), cents: int(e.cents, 1), flow: one(e.flow, ['in', 'out']) };
  }
  for (const [k, allowed] of Object.entries(SORTS)) {
    const s = raw.settings?.[k];
    if (s && allowed.includes(s.by)) out.settings[k] = { by: s.by, dir: s.dir === 'desc' ? 'desc' : 'asc' };
  }
  return out;
}

// Version 1.4 kept names by the month they started on. Now the last one is used everywhere.
function fromV3(old) {
  const names = {}, entries = Object.values(old.statements || {}).flatMap(Object.values).flatMap(st => st.entries);
  const last = rules => [...rules].sort((a, b) => a.from - b.from).pop()?.name;
  for (const [key, rules] of Object.entries(old.names || {})) if (!key.startsWith('only|') && last(rules)) names[key] = last(rules);
  for (const [key, rules] of Object.entries(old.names || {})) {
    const e = key.startsWith('only|') && entries.find(x => `only|${x.id}` === key);
    if (e && last(rules)) names[e.key] ??= last(rules);
  }
  return { ...old, v: 4, names, settings: { sort: old.settings?.sort } };
}

// Versions 1.2 and 1.3 kept only the card's installments.
function fromV2(old) {
  return {
    ...old, v: 3, ignored: {},
    names: Object.fromEntries(Object.entries(old.names || {}).map(([id, name]) => [`p|${id}`, [{ from: 0, name }]])),
    statements: {
      card_bb: Object.fromEntries(Object.entries(old.statements?.card_bb || {}).map(([k, { purchases, ...st }]) =>
        [k, { ...st, full: false, entries: purchases.map(p => ({ ...p, key: `p|${p.id}`, flow: 'out' })) }])),
    },
  };
}

// Versions 1.0 and 1.1 kept a single card statement.
function fromV1(old) {
  return {
    app: 'smart-finances', v: 2, names: old.names, settings: { sort: old.settings?.sort },
    statements: { card_bb: old.statement ? { only: { ...old.statement, purchases: old.purchases } } : {} },
  };
}
