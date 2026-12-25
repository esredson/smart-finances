// Reads the text of a Banco do Brasil Ourocard statement ("fatura").
import { iso, monthOf, addMonths, addDays, yearOf } from './dates.js';

const toCents = s => Math.round(parseFloat(s.replace(/\./g, '').replace(',', '.')) * 100);
const brDate = s => { const [d, m, y] = s.split('/').map(Number); return iso(y, m, d); };

const INSTALLMENT = /^(\d{2})\/(\d{2}) (.+?) ?PARC (\d{2})\/(\d{2})\b ?(.*?) ?R\$ ?(-?[\d.]+,\d{2})$/;
const PURCHASE = /^(\d{2})\/(\d{2}) .+ R\$ ?(-?[\d.]+,\d{2})$/;
const HOLDER = /^(.+?) \(Cart[aã]o (\d{4})\)/;

export class StatementError extends Error {}

const tidy = lines => lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
const CLOSED = /Fatura fechada em (\d{2}\/\d{2}\/\d{4})/;

export const isStatement = lines => { const text = tidy(lines).join('\n'); return CLOSED.test(text) && /ourocard|bb\.com\.br/i.test(text); };

export function parseStatement(lines) {
  lines = tidy(lines);
  const text = lines.join('\n');
  const find = re => { const m = text.match(re); return m && m[1]; };

  const closing = brDate(find(CLOSED));
  const next = find(/Fechamento da pr[oó]xima fatura (\d{2}\/\d{2}\/\d{4})/);
  const nextClosing = next ? brDate(next) : addMonths(closing, 1);
  const dueText = find(/Vencimento[\s\S]{0,120}?(\d{2}\/\d{2}\/\d{4})/);
  const due = dueText ? brDate(dueText) : null;
  const month = monthOf(due || closing);
  const future = find(/futuras\s*R\$ ?([\d.]+,\d{2})/);

  let holder = '', card = '', periodStart = null;
  const purchases = [];
  for (const line of lines) {
    const h = line.match(HOLDER);
    if (h) { holder = h[1]; card = h[2]; continue; }

    const p = line.match(INSTALLMENT);
    if (p) {
      const [, d, m, rawName, cur, tot, place, value] = p;
      // The card's yearly fee is listed as an installment but refunded on the same statement.
      if (/ANUI?D/i.test(rawName)) continue;
      const cents = toCents(value), current = +cur, total = +tot;
      if (cents <= 0 || current < 1 || current > total) continue;
      purchases.push({
        raw: rawName.trim(), place: place.replace(/ [A-Z]{2}$/, '').trim(),
        date: purchaseDate(+d, +m, month - (current - 1), closing),
        current, total, cents, card, holder: holder.split(' ')[0],
      });
      continue;
    }
    const q = line.match(PURCHASE);
    if (q && !/PARC \d\d\/\d\d|IOF|PGTO/.test(line)) {
      const date = nearestPast(+q[1], +q[2], closing);
      if (date > addDays(closing, -45) && (!periodStart || date < periodStart)) periodStart = date;
    }
  }
  return {
    closing, nextClosing, due, month, periodStart: periodStart || addDays(addMonths(closing, -1), 1),
    bankFutureCents: future ? toCents(future) : null, purchases,
  };
}

function nearestPast(d, m, closing) {
  const y = +closing.slice(0, 4), s = iso(y, m, d);
  return s <= closing ? s : iso(y - 1, m, d);
}
// Statements print day and month only; the year is the one closest to the first installment.
function purchaseDate(d, m, firstMonth, closing) {
  let best = null;
  for (let y = yearOf(firstMonth) - 1; y <= yearOf(firstMonth) + 1; y++) {
    const s = iso(y, m, d);
    if (s > closing) continue;
    if (!best || Math.abs(monthOf(s) - firstMonth) < Math.abs(monthOf(best) - firstMonth)) best = s;
  }
  return best;
}
