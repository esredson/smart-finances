// Reads a Caixa checking account statement ("Extrato por período"). The file is a picture, so its text comes from
// ocr.js and may have mistakes. Every row has the balance after it, which is used to confirm each value.
import { addDays, addMonths, iso, monthOf, yearOf } from '../dates.js';
import { StatementError, brDate } from './common.js';

const DATE = /^\d{2}\/\d{2}\/\d{4}/, PERIOD = /(\d{2}\/\d{2}\/\d{4})\s*\D{1,6}\s*(\d{2}\/\d{2}\/\d{4})/;
const unread = () => new StatementError('Some of this Extrato Caixa couldn’t be recognized, so it wasn’t attached. Download it again from the bank’s app and try once more.');

export const isCaixa = lines => {
  const text = lines.map(l => l.text).join('\n');
  return /Extrato por per.odo/i.test(text) && /Favorecido.*CPF.*Valor.*Saldo/i.test(text) && PERIOD.test(text);
};

/** "1.234,56 D" is -123456. A "C" is sometimes seen as "€", and a comma may be missing, but the last two digits are always cents. */
function money(s) {
  const m = s.replace(/€ ?C?/g, 'C').match(/(\d[\d., ]*\d{2}) ?([CD])/);
  return m ? Number(m[1].replace(/\D/g, '')) * (m[2] === 'D' ? -1 : 1) : null;
}
/** What was read for an amount, and how many times: Map(cents → times). */
function readings(items) {
  const out = new Map();
  for (const s of items.length === 1 ? items[0].all || [items[0].s] : [items.map(i => i.s).join(' ')]) { const v = money(s); if (v !== null) out.set(v, (out.get(v) || 0) + 1); }
  return out;
}
/**
 * From the oldest entry on, each value has to lead from one balance to the next. Of everything that was read, this finds
 * the values that fit the most balances. Returns the value of each row, or null if one couldn't be read at all.
 */
function solve(rows, opening) {
  let paths = [...opening].map(([sum, n]) => ({ sum, score: n, values: [] }));
  for (const { value, balance } of rows) {
    const next = new Map();
    for (const p of paths) {
      const options = value.size ? [...value] : [...balance.keys()].map(b => [b - p.sum, 0]);
      for (const [v, n] of options) {
        const sum = p.sum + v, score = p.score + n + 2 * (balance.get(sum) || 0);
        if (!(next.get(sum)?.score >= score)) next.set(sum, { sum, score, values: [...p.values, v] });
      }
    }
    paths = [...next.values()].sort((x, y) => y.score - x.score).slice(0, 80);
  }
  return paths[0] || null;
}

/** The dates read the most times that go in order, from the oldest. Null if there are none. */
function inOrder(rows) {
  let paths = [{ last: '', score: 0, dates: [] }];
  for (const { dates } of rows) {
    const next = [];
    for (const [date, n] of dates) {
      const p = paths.filter(x => x.last <= date).sort((x, y) => y.score - x.score)[0];
      if (p) next.push({ last: date, score: p.score + n, dates: [...p.dates, date] });
    }
    paths = next;
  }
  return paths.sort((x, y) => y.score - x.score)[0]?.dates || null;
}

export function parseCaixa(lines) {
  const [from, to] = lines.map(l => l.text.match(PERIOD)).find(Boolean).slice(1).map(brDate);
  if (monthOf(from) !== monthOf(to)) throw new StatementError('This Extrato Caixa covers more than one month. Download one file for each month and attach them one at a time.');
  const head = lines.find(l => /Favorecido/i.test(l.text) && /Valor/i.test(l.text)), at = re => head?.items.find(i => re.test(i.s))?.x;
  const starts = [['doc', at(/^Nr/i)], ['type', at(/^Hist/i)], ['name', at(/^Favor/i)], ['person', at(/^CPF/i)], ['value', at(/^Valor/i)], ['balance', at(/^Saldo/i)]];
  if (starts.some(([, x]) => x === undefined)) throw unread();
  const column = x => [...starts].reverse().find(([, s]) => x >= s - 6)?.[0];

  // Long names may take more than one line, so what isn't on a dated line goes to the closest one.
  const body = lines.filter(l => l.page > head.page || (l.page === head.page && l.y < head.y));
  const rows = body.map(l => {
    const dates = new Map();
    for (const s of l.items[0].all || [l.text]) { const d = DATE.test(s) && brDate(s.slice(0, 10)); if (d && d >= from && d <= to) dates.set(d, (dates.get(d) || 0) + 1); }
    return { page: l.page, y: l.y, dates, dated: DATE.test(l.text) || dates.size > 0, cells: {} };
  }).filter(r => r.dated);
  for (const l of [...body].sort((a, b) => a.page - b.page || b.y - a.y)) {
    const row = rows.filter(r => r.page === l.page && Math.abs(r.y - l.y) < 9).sort((a, b) => Math.abs(a.y - l.y) - Math.abs(b.y - l.y))[0];
    if (row) for (const i of l.items) { const c = column(i.x); if (c) (row.cells[c] ??= []).push(i); }
  }

  // The newest come first.
  const before = lines.find(l => /SALDO ANTERIOR/i.test(l.text)), text = (r, c) => (r.cells[c] || []).map(i => i.s).join(' ').trim();
  const list = rows.reverse().map(r => ({ dates: r.dates, type: text(r, 'type'), name: text(r, 'name'), doc: text(r, 'doc').replace(/\D/g, ''), value: readings(r.cells.value || []), balance: readings(r.cells.balance || []) }));
  const opening = before ? readings([{ s: before.text }]) : new Map([...(list[0]?.balance || [])].flatMap(([b]) => [...list[0].value.keys()].map(v => [b - v, 1])));
  const dates = inOrder(list), best = solve(list, list.length ? opening : new Map([[0, 0]]));
  if (!dates || !best) throw unread();

  const entries = list.map((r, i) => ({ ...r, date: dates[i], cents: best.values[i] })).filter(r => r.cents && !/^SALDO/i.test(r.type))
    .map(({ date, doc, type, name, cents }) => ({ date, doc, type, raw: name || type || 'Caixa', place: '', cents: Math.abs(cents), flow: cents < 0 ? 'out' : 'in' }));
  // The bank's own total is the newest balance, as it was read most often.
  const newest = list[list.length - 1]?.balance || new Map(), stated = newest.has(best.sum) || !newest.size ? best.sum : [...newest].sort((x, y) => y[1] - x[1])[0][0];
  const month = monthOf(to);
  return {
    closing: addDays(addMonths(iso(yearOf(month), month % 12 + 1, 1), 1), -1), month, from, to, entries,
    check: { read: best.sum, stated },
  };
}
