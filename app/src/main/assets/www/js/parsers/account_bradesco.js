// Reads a Bradesco checking account statement, as shared by the Bradesco app ("Bradesco Celular").
import { addDays, addMonths, iso, monthOf } from '../dates.js';
import { StatementError, toCents, brDate, person } from './common.js';

const AMOUNT = /^-?[\d.]+,\d{2}-?$/;
const HEAD = /^Data Hist[oó]rico Docto\./;
const signed = s => (s.includes('-') ? -1 : 1) * toCents(s.replace(/-/g, ''));
// Descriptions whose second line says nothing about who was paid.
const PLAIN = /^(RENDIMENTOS|TRANSF SALDO|SAQUE|DEP[OÓ]SITO|DEP |TARIFA|IOF|ENCARGO)/i;

export const isBradesco = lines => {
  const text = lines.map(l => l.text).join('\n');
  return /^Bradesco/m.test(text) && /^Extrato de: Ag[eê]ncia/m.test(text) && lines.some(l => HEAD.test(l.text));
};

export function parseBradesco(lines) {
  const find = re => { for (const l of lines) { const m = l.text.match(re); if (m) return m[1]; } return null; };
  const made = brDate(find(/^Data: (\d{2}\/\d{2}\/\d{4})/)), owner = find(/^Nome: (.+)$/) || '';

  const columns = lines.find(l => HEAD.test(l.text)).items, at = re => columns.find(i => re.test(i.s)).x;
  const words = at(/^Hist/) - 5, docs = at(/^Docto/) - 8, credit = at(/^Cr[eé]dito/) - 30, debit = at(/^D[eé]bito/) - 12, saldo = at(/^Saldo/) - 25;
  const top = page => lines.find(l => l.page === page && HEAD.test(l.text))?.y ?? 0;
  const body = lines.filter(l => l.y < top(l.page) - 2);

  // Each row has its values on one line, and its description centered beside it on lines of their own.
  // Only the first row of a day has the date.
  const rows = [];
  let date = null, totals = null;
  for (const l of body) {
    const first = l.items[0].s.trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(first)) date = brDate(first);
    const values = l.items.filter(i => i.x >= credit && AMOUNT.test(i.s.trim()));
    const cell = (a, b) => { const i = values.find(v => v.x >= a && v.x < b); return i ? signed(i.s.trim()) : null; };
    const row = { page: l.page, y: l.y, date, in: cell(credit, debit), out: cell(debit, saldo), balance: cell(saldo, Infinity), words: [], doc: '' };
    if (/^Total/.test(first)) { totals = row; break; }
    if (row.in === null && row.out === null) continue;
    row.doc = l.items.find(i => i.x >= docs && i.x < credit)?.s.trim() || '';
    rows.push(row);
  }
  if (!rows.length) throw new StatementError('This Extrato Bradesco has no entries.');
  for (const l of body) for (const i of l.items) {
    if (i.x < words || i.x >= docs) continue;
    const near = rows.filter(r => r.page === l.page && Math.abs(r.y - l.y) < 14).sort((a, b) => Math.abs(a.y - l.y) - Math.abs(b.y - l.y))[0];
    if (near) near.words.push({ y: l.y, s: i.s.trim() });
  }

  const month = monthOf(rows[0].date), start = iso(Math.floor(month / 12), month % 12 + 1, 1), end = addDays(addMonths(start, 1), -1);
  const entries = [];
  let sum = rows[0].balance === null ? 0 : rows[0].balance - (rows[0].in || 0) + Math.abs(rows[0].out || 0), balance = null;
  for (const r of rows) {
    const out = r.out !== null, cents = Math.abs(out ? r.out : r.in);
    sum += out ? -cents : cents;
    if (r.balance !== null) balance = r.balance;
    if (monthOf(r.date) !== month) {
      // Made on a weekend at the end of the month, it's already dated on the next one, whose file will have it.
      if (r.date > made) continue;
      throw new StatementError('This Extrato Bradesco covers more than one month. Download one file for each month and attach them one at a time.');
    }
    if (!cents) continue;
    const [type = '', ...rest] = r.words.sort((a, b) => b.y - a.y).map(w => w.s);
    const detail = rest.join(' ').replace(/^(DES|REM): ?/i, '').replace(/ \d{2}\/\d{2}$/, ''), plain = PLAIN.test(type);
    const who = plain ? { id: '', name: '' } : person(detail);
    entries.push({
      date: r.date, doc: r.doc, type, raw: who.name || type, place: plain ? detail : '', ...(who.id ? { party: who.id } : {}),
      cents, flow: out ? 'out' : 'in',
      ...(/(APLIC|RESGATE|BX).*(INVEST|POUP)/i.test(type) ? { auto: 'savings' } : {}),
    });
  }
  // The file doesn't state its period: the app gives one month, up to the day the file was made.
  return {
    closing: end, month, from: start, to: made >= start && made < end ? made : end, owner, entries,
    check: totals && totals.in !== null && balance === sum
      ? { read: rows.reduce((s, r) => s + (r.in || 0) - Math.abs(r.out || 0), 0), stated: totals.in - Math.abs(totals.out || 0) }
      : balance === null ? null : { read: sum, stated: balance },
  };
}
