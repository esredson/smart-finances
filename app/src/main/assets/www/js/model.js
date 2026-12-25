// Pure calculations: no screen code, no storage.
import { addDays, addMonths, iso, monthOf, parts } from './dates.js';

const base = p => [p.card, p.date, p.raw, p.total].join('|');

/**
 * Gives every purchase a stable id, so a custom name is shared by all statements.
 * The first installment can differ by a few cents, so amounts are matched loosely.
 */
export function withIds(purchases, known = []) {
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

export const nameOf = (state, p) => state.names[p.id] || p.raw;

/** Card statements, oldest first. */
export const cardStatements = state => Object.values(state.statements.card_bb).sort((a, b) => a.month - b.month);

/**
 * Every month with something to show. Months with an attached statement use exactly what it lists.
 * Others are worked out from the closest ones: counting installments forwards, or backwards for the past.
 */
export function timeline(state, today) {
  const all = cardStatements(state);
  if (!all.length) return { months: [], current: null };
  const first = all[0], last = all[all.length - 1];
  const current = Math.max(last.month, monthOf(today));
  const from = first.purchases.reduce((m, p) => Math.min(m, first.month - p.current + 1), first.month);
  const to = last.purchases.reduce((m, p) => Math.max(m, last.month + p.total - p.current), current);
  const shifted = (st, month) => st.purchases.map(p => ({ ...p, at: p.current + month - st.month })).filter(p => p.at >= 1 && p.at <= p.total);

  const months = [];
  for (let month = from; month <= to; month++) {
    const st = all.find(s => s.month === month);
    let active;
    if (st || month > last.month) active = shifted(st || last, month);
    else {
      const next = all.find(s => s.month > month), prev = all.filter(s => s.month < month).pop();
      active = shifted(next, month);
      if (prev) {
        const seen = new Set(next.purchases.map(p => p.id));
        active.push(...shifted(prev, month).filter(p => !seen.has(p.id) && prev.month + p.total - p.current < next.month));
      }
    }
    const sum = list => list.reduce((s, p) => s + p.cents, 0);
    const ending = sum(active.filter(p => p.at === p.total)), starting = sum(active.filter(p => p.at === 1));
    months.push({
      month, active, total: sum(active), ending, starting, balance: ending - starting,
      after: active.reduce((s, p) => s + p.cents * (p.total - p.at), 0),
      attached: !!st, past: month < current,
      // For a month before a statement, purchases that had already ended are unknown.
      partialFrom: !st && month < last.month ? all.find(s => s.month > month).month : null,
    });
  }
  return { months, current };
}

const monthEnd = date => { const [y, m] = parts(date); return addDays(addMonths(iso(y, m, 1), 1), -1); };

/** The first due date without a file, n months on. Null when nothing says when that is. */
export function nextDue(state, { id, closes, parse }, today, n = 0) {
  const last = Object.values(state.statements[id]).sort((a, b) => (a.closing < b.closing ? 1 : -1))[0];
  if (closes === 'statement') return last ? addMonths(last.nextClosing, n) : null;
  // Month ends. With nothing attached yet, start from the latest one that could be, or from this month's.
  const from = last ? addMonths(iso(...parts(last.closing).slice(0, 2), 1), 1) : addMonths(iso(...parts(today).slice(0, 2), 1), parse ? -1 : 0);
  return monthEnd(addMonths(from, n));
}

/** Due dates of one source between two dates, each one attached, pending or upcoming. */
export function dueDates(state, src, from, to, today) {
  const { id, closes } = src;
  const attached = Object.values(state.statements[id]).sort((a, b) => (a.closing < b.closing ? -1 : 1));
  const out = attached.map(s => ({ id, date: s.closing, status: 'attached', statement: s }));
  const add = date => out.push({ id, date, status: date < today ? 'pending' : 'upcoming' });
  attached.slice(1).forEach((s, i) => {
    const before = attached[i], missing = monthOf(s.closing) - monthOf(before.closing) - 1;
    for (let n = 0; n < missing; n++) add(closes === 'statement' ? addMonths(before.nextClosing, n) : monthEnd(addMonths(before.closing, n + 1)));
  });
  for (let n = 0, d = nextDue(state, src, today); d && d <= to; d = nextDue(state, src, today, ++n)) add(d);
  return out.filter(d => d.date >= from && d.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
}

const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const brl = c => `${c < 0 ? '−' : ''}R$${money.format(Math.abs(c) / 100)}`;
export const compact = c => c >= 1e5 ? `${(c / 1e5).toFixed(1)}k` : String(Math.round(c / 100));
