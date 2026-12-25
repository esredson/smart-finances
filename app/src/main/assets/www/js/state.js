// The shape of the saved data, which is also the backup file. Anything read from outside goes through clean().
import { monthOf } from './dates.js';

const IDS = ['card_bb', 'account_bb', 'account_bradesco'];
export const defaults = () => ({
  app: 'smart-finances', v: 2,
  sources: Object.fromEntries(IDS.map(id => [id, { due: null, edited: false }])),
  statements: Object.fromEntries(IDS.map(id => [id, {}])),
  names: {}, settings: { sort: { by: 'remaining', dir: 'asc' } },
});

const date = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : null;
const need = v => { if (v === null || v === undefined) throw new Error('invalid data'); return v; };
const int = (v, min) => { if (!Number.isInteger(v) || v < min) throw new Error('invalid data'); return v; };
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

export function clean(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('invalid data');
  if (raw.v === 1) raw = fromV1(raw);
  if (raw.v !== 2 || raw.app !== 'smart-finances') throw new Error('invalid data');
  const out = defaults();
  for (const id of IDS) {
    const s = raw.sources?.[id];
    if (s) out.sources[id] = { due: date(s.due), edited: !!s.edited };
    for (const st of Object.values(raw.statements?.[id] || {})) {
      const closing = need(date(st.closing));
      out.statements[id][monthOf(closing)] = {
        closing, nextClosing: need(date(st.nextClosing)), due: date(st.due), month: int(st.month, 1),
        file: text(st.file), importedAt: date(st.importedAt),
        purchases: st.purchases.map(p => ({
          id: need(text(p.id, 400) || null), raw: text(p.raw), place: text(p.place), date: need(date(p.date)),
          current: int(p.current, 1), total: int(p.total, p.current), cents: int(p.cents, 1), card: text(p.card, 10), holder: text(p.holder, 60),
        })),
      };
    }
  }
  for (const [id, name] of Object.entries(raw.names || {})) if (text(name)) out.names[id] = text(name, 60);
  const sort = raw.settings?.sort;
  if (sort && ['remaining', 'installment', 'total'].includes(sort.by)) out.settings.sort = { by: sort.by, dir: sort.dir === 'desc' ? 'desc' : 'asc' };
  return out;
}

// Versions 1.0 and 1.1 kept a single card statement.
function fromV1(old) {
  const out = defaults();
  out.names = old.names; out.settings.sort = old.settings?.sort;
  if (old.statement) {
    out.sources.card_bb = { due: old.settings.closing, edited: old.settings.closingEdited };
    out.statements.card_bb.only = { ...old.statement, purchases: old.purchases };
  }
  return out;
}
