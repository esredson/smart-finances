// Reads a Banco do Brasil checking account statement ("Extrato de Conta Corrente").
import { addDays, addMonths, iso, monthOf } from '../dates.js';
import { StatementError, toCents, brDate } from './common.js';

const PERIOD = /Per[ií]odo: (\d{2})(?:\/(\d{2}))?(?:\/(\d{4}))? a (\d{2})\/(\d{2})\/(\d{4})/;
const VALUE = /^([\d.]+,\d{2}) \(([+-])\)$/;
const END = /^(Informa[cç][oõ]es Adicionais|Lan[cç]amentos Futuros)/;

export const isAccount = lines => {
  const text = lines.map(l => l.text).join('\n');
  return /Extrato de Conta Corrente/i.test(text) && PERIOD.test(text) && /Lote Documento Hist[oó]rico/.test(text);
};

export function parseAccount(lines) {
  const [, d1, m1, y1, d2, m2, y2] = lines.map(l => l.text.match(PERIOD)).find(Boolean);
  const to = iso(+y2, +m2, +d2), from = iso(+(y1 || y2), +(m1 || m2), +d1);
  if (monthOf(from) !== monthOf(to)) throw new StatementError('This Extrato BB covers more than one month. Download one file for each month and attach them one at a time.');

  // The description is centered beside its row and may take several lines, so each line goes to the closest row.
  const end = lines.findIndex(l => END.test(l.text)), body = end < 0 ? lines : lines.slice(0, end);
  const rows = body.filter(l => /^\d{2}\/\d{2}\/\d{4}$/.test(l.items[0].s.trim()) && VALUE.test(l.items[l.items.length - 1].s.trim()))
    .map(l => ({ page: l.page, y: l.y, date: brDate(l.items[0].s.trim()), value: l.items[l.items.length - 1].s.trim().match(VALUE), words: [], doc: '' }));
  const column = lines.flatMap(l => l.items).find(i => /^Hist[oó]rico/.test(i.s)).x - 5;
  const docs = lines.flatMap(l => l.items).find(i => /^Documento/.test(i.s)).x - 5;
  const top = page => body.find(l => l.page === page && /^Dia .*Valor/.test(l.text))?.y ?? 0;
  for (const l of body.filter(x => x.y < top(x.page))) for (const i of l.items) {
    if (VALUE.test(i.s.trim()) || i.x < docs) continue;
    const near = rows.filter(r => r.page === l.page && Math.abs(r.y - l.y) < 24).sort((a, b) => Math.abs(a.y - l.y) - Math.abs(b.y - l.y))[0];
    if (!near) continue;
    if (i.x >= column) near.words.push({ y: l.y, s: i.s.trim() });
    else if (Math.abs(near.y - l.y) < 2.5) near.doc = i.s.trim();
  }

  const entries = [];
  let sum = 0, balance = null;
  for (const r of rows) {
    const [type, ...rest] = r.words.sort((a, b) => b.y - a.y).map(w => w.s);
    const cents = toCents(r.value[1]), signed = r.value[2] === '-' ? -cents : cents;
    if (/^(Saldo|S A L D O)/.test(type)) {
      if (balance === null) sum = signed; // what the account had before
      balance = signed;
      continue;
    }
    sum += signed;
    if (!cents) continue;
    const who = person(rest.join(' ')), cash = /^(Dep|Saque)/i.test(type);
    entries.push({
      date: r.date, doc: r.doc, type, raw: cash || !who.name ? type : who.name, place: cash ? who.name : '',
      ...(who.id ? { party: who.id } : {}), cents, flow: signed < 0 ? 'out' : 'in',
      ...(/Rende F[aá]cil/i.test(type) ? { auto: 'savings' } : /^Pagto cart[aã]o/i.test(type) ? { auto: 'pays-card' } : {}),
    });
  }
  return {
    closing: addDays(addMonths(iso(+y2, +m2, 1), 1), -1), month: monthOf(to), from, to, entries,
    check: balance === null ? null : { read: sum, stated: balance },
  };
}

/** "01/12 07:12 00000000000 NAME" has a time and a document number before the name, which may be cut short. */
function person(s) {
  s = s.replace(/^\d{2}\/\d{2} \d{2}:\d{2} ?/, '');
  const m = s.match(/^(\d{2}\.\d{3}\.\d{3}(?:\/\d{4}-\d{2})?|\d{9,14}) (.*)$/);
  return m ? { id: m[1].replace(/\D/g, '').replace(/^0+/, ''), name: m[2].trim() } : { id: '', name: s.trim() };
}
