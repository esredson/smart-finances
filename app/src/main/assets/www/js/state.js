// The shape of the saved data, which is also the backup file. Anything read from outside goes through clean().
//
// statements[source][closing month] = { closing, nextClosing, due, month, from, to, total, full, file, importedAt, entries }
//   month: the month its entries count in. full: false for card files read by versions up to 1.3, which kept only installments.
// entry = { id, key, date, raw, type, place, category, cents, flow, auto, card, holder, current, total }
//   id: this entry; an installment purchase has the same id in every statement, which links all screens.
//   key: what is recognized as the same thing in other statements, used for names.
//   flow: 'in', 'out' or 'refund'. auto: why it isn't counted unless the person says so (see model.js).
//   current, total: only for installments.
// names[key] = [{ from, name }], each name valid from a month on; null goes back to the original.
// ignored[id] = true or false, chosen by the person.
import { monthOf } from './dates.js';

const IDS = ['card_bb', 'account_bb', 'account_bradesco'];
const FLOWS = ['in', 'out', 'refund'], AUTOS = ['savings', 'pays-card', 'card-paid'];
const SORTS = { sort: ['remaining', 'installment', 'total'], flowSort: ['date', 'value'] };
export const defaults = () => ({
  app: 'smart-finances', v: 3,
  statements: Object.fromEntries(IDS.map(id => [id, {}])),
  names: {}, ignored: {}, settings: { sort: { by: 'remaining', dir: 'asc' }, flowSort: { by: 'date', dir: 'desc' } },
});

const date = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : null;
const need = v => { if (v === null || v === undefined || v === '') throw new Error('invalid data'); return v; };
const int = (v, min) => { if (!Number.isInteger(v) || v < min) throw new Error('invalid data'); return v; };
const one = (v, list) => need(list.includes(v) ? v : null);
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

function cleanEntry(e) {
  const out = { id: need(text(e.id, 400)), key: need(text(e.key, 400)), date: need(date(e.date)), raw: text(e.raw), cents: int(e.cents, 1), flow: one(e.flow, FLOWS) };
  for (const k of ['type', 'place', 'category', 'card', 'holder']) if (text(e[k])) out[k] = text(e[k]);
  if (e.auto) out.auto = one(e.auto, AUTOS);
  if (e.total) { out.current = int(e.current, 1); out.total = int(e.total, e.current); }
  return out;
}

export function clean(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('invalid data');
  if (raw.v === 1) raw = fromV1(raw);
  if (raw.v === 2) raw = fromV2(raw);
  if (raw.v !== 3 || raw.app !== 'smart-finances') throw new Error('invalid data');
  const out = defaults();
  for (const id of IDS) for (const st of Object.values(raw.statements?.[id] || {})) {
    const closing = need(date(st.closing));
    out.statements[id][monthOf(closing)] = {
      closing, month: int(st.month, 1), full: !!st.full, file: text(st.file), importedAt: date(st.importedAt),
      ...(id === 'card_bb' ? { nextClosing: need(date(st.nextClosing)), due: date(st.due), total: st.total ? int(st.total, 0) : null } : { from: need(date(st.from)), to: need(date(st.to)) }),
      entries: st.entries.map(cleanEntry),
    };
  }
  for (const [key, list] of Object.entries(raw.names || {})) {
    const rules = list.map(r => ({ from: int(r.from, 0), name: r.name === null ? null : need(text(r.name, 60)) })).sort((a, b) => a.from - b.from);
    if (rules.length) out.names[key] = rules;
  }
  for (const [id, v] of Object.entries(raw.ignored || {})) if (typeof v === 'boolean') out.ignored[id] = v;
  for (const [k, allowed] of Object.entries(SORTS)) {
    const s = raw.settings?.[k];
    if (s && allowed.includes(s.by)) out.settings[k] = { by: s.by, dir: s.dir === 'desc' ? 'desc' : 'asc' };
  }
  return out;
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
