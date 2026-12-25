// Reads a Banco do Brasil Ourocard statement ("fatura").
import { iso, monthOf, addMonths, yearOf } from '../dates.js';
import { toCents, brDate } from './common.js';

const CLOSED = /Fatura fechada em (\d{2}\/\d{2}\/\d{4})/;
const INSTALLMENT = /^(\d{2})\/(\d{2}) (.+?) ?PARC (\d{2})\/(\d{2})\b ?(.*?) ?R\$ ?([\d.]+,\d{2})$/;
const ENTRY = /^(\d{2})\/(\d{2}) (.+?)(?: ([A-Z]{2}))? ?R\$ ?(-?)([\d.]+,\d{2})$/;
const HOLDER = /^(.+?) \(Cart[aã]o (\d{4})\)/;
// The merchant is printed in 23 columns, with the city right after it.
const MERCHANT = 23;

const joined = lines => lines.map(l => l.text).join('\n');
export const isCard = lines => CLOSED.test(joined(lines)) && /ourocard|bb\.com\.br/i.test(joined(lines));

export function parseCard(lines) {
  const text = joined(lines);
  const find = re => { const m = text.match(re); return m && m[1]; };
  const closing = brDate(find(CLOSED));
  const next = find(/Fechamento da pr[oó]xima fatura (\d{2}\/\d{2}\/\d{4})/);
  const dueText = find(/Vencimento[\s\S]{0,120}?(\d{2}\/\d{2}\/\d{4})/);
  const due = dueText ? brDate(dueText) : null;
  const month = monthOf(due || closing);
  const cities = [...new Set(lines.filter(l => l.items.length === 5).map(l => l.items[2].s.trim()))].filter(c => /^[A-Z]/i.test(c)).sort((a, b) => b.length - a.length);

  let holder = '', card = '', category = '', sum = 0;
  const entries = [];
  for (const { text: line, items } of lines) {
    const h = line.match(HOLDER);
    if (h) { holder = h[1].split(' ')[0]; card = h[2]; category = ''; continue; }
    if (!card) continue;

    const p = line.match(INSTALLMENT);
    // The card's yearly fee is written like an installment, but it's a charge refunded on the same statement.
    if (p && !/ANUI?D/i.test(p[3]) && +p[4] >= 1 && +p[4] <= +p[5]) {
      const [, d, m, raw, current, total, place, value] = p;
      entries.push({
        date: purchaseDate(+d, +m, month - (+current - 1), closing), raw: raw.trim(), place: place.replace(/ ?[A-Z]{2}$/, '').trim(),
        cents: toCents(value), flow: 'out', category, card, holder, current: +current, total: +total,
      });
      sum += toCents(value);
      continue;
    }
    const e = line.match(ENTRY);
    if (e) {
      const [, d, m, words, , minus, value] = e, cents = toCents(value), y = +closing.slice(0, 4), day = iso(y, +m, +d);
      if (!cents) continue;
      const [raw, place] = split(words.trim(), cities);
      // Paying the previous statement isn't income; other credits are refunds.
      const paid = minus && /^(PGTO|PAGAMENTO|PAGTO)/i.test(raw);
      entries.push({
        date: day <= closing ? day : iso(y - 1, +m, +d), raw, place, cents,
        flow: paid ? 'in' : minus ? 'refund' : 'out', ...(paid ? { auto: 'card-paid' } : {}), category: minus ? '' : category, card, holder,
      });
      sum += minus ? -cents : cents;
      continue;
    }
    if (items.length === 1 && line.length < 40 && !/\d|\*/.test(line)) category = line;
  }
  const total = find(/Total da Fatura R\$ ?([\d.]+,\d{2})/), before = find(/SALDO FATURA ANTERIOR.*?R\$ ?([\d.]+,\d{2})/);
  return {
    closing, nextClosing: next ? brDate(next) : addMonths(closing, 1), due, month,
    total: total ? toCents(total) : null, entries,
    check: total ? { read: sum + (before ? toCents(before) : 0), stated: toCents(total) } : null,
  };
}

/** Separates "MERCHANT CITY". Short merchants come apart in the file; long ones run into the city. */
function split(words, cities) {
  if (/^(PGTO|IOF|DESC AUTOMATICO|ANUIDADE)/i.test(words)) return [words, ''];
  const city = cities.find(c => words.length > c.length && words.endsWith(c));
  if (city) return [words.slice(0, -city.length).trim(), city];
  if (words.length <= MERCHANT) return [words, ''];
  const n = words[MERCHANT - 2] === ' ' ? MERCHANT - 1 : MERCHANT;
  return [words.slice(0, n).trim(), words.slice(n).trim()];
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
