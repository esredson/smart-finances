// The chart above the entries: how the month divides by category or by day. Touching it leads to those entries.
import { brl } from './model.js';
import { iso, yearOf, dayMonth, weekday, addDays, addMonths, daysBetween } from './dates.js';
import { esc } from './ui.js';

/** The group, in the chart by day, of what was bought before the days it shows. */
export const EARLIER = 'earlier';
const head = (kind, word, total) => `<h3><i class="dot ${kind}"></i>${word}<b>${brl(total)}</b></h3>`;

// By category: ranked bars, since names are long and what matters is comparing sizes.
// Expenses and income each have their own scale. A category with both appears in both.

export const ranked = (groups, kind) => groups.filter(g => g[kind] !== 0).sort((a, b) => !a.key - !b.key || b[kind] - a[kind]);

export function categoryChart(groups, m) {
  const part = (kind, dot, word) => {
    const list = ranked(groups, kind), max = Math.max(1, ...list.map(g => g[kind]));
    if (!list.length) return '';
    return `<section class="ranks ${dot}">${head(dot, word, m[kind])}${list.map(g => {
      const p = m[kind] > 0 ? g[kind] / m[kind] * 100 : 0, share = p <= 0 ? '' : p < 1 ? '<1%' : `${Math.round(p)}%`;
      return `<button class="rank" data-go-group="${esc(g.key)}" aria-label="${esc(g.title)}, ${brl(g[kind])}, ${share} of ${word.toLowerCase()}. Go to its entries">${g.sign}
        <span><span class="r"><b>${esc(g.title)}</b><small>${esc(share)}</small><em>${brl(g[kind])}</em></span><i style="width:${(Math.max(0, g[kind]) / max * 100).toFixed(1)}%"></i></span></button>`;
    }).join('')}</section>`;
  };
  return `<div class="breakdown">${part('expenses', 'out', 'Expenses')}${part('income', 'in', 'Income')}</div>`;
}

// By day: bars in time order, one panel for expenses and one for income, because one big payment
// would flatten everything else on a shared scale. Days are too narrow to tap precisely, so touching
// or dragging picks the closest one, which is shown large. A second tap, on it, goes to its entries.

/** The first and the last day of a month's chart. A card statement brings days of the month before. */
export function daysOf(m) {
  const first = iso(yearOf(m.month), m.month % 12 + 1, 1), last = addDays(addMonths(first, 1), -1);
  // Installments keep the day of a purchase that may be from long ago, and a refund may be late.
  const dates = m.entries.filter(e => !e.total && e.date >= addDays(first, -31)).map(e => e.date).sort();
  return { from: dates[0] < first ? dates[0] : first, to: dates[dates.length - 1] > last ? dates[dates.length - 1] : last, first };
}

export function dayChart(groups, m) {
  const { from, to, first } = daysOf(m), n = daysBetween(from, to) + 1, by = new Map(groups.map(g => [g.key, g])), early = by.get(EARLIER);
  const days = Array.from({ length: n }, (_, i) => addDays(from, i));
  const panel = (kind, dot, word) => {
    const max = Math.max(1, ...days.map(d => by.get(d)?.[kind] || 0));
    return `${head(dot, word, m[kind])}<div class="plot ${dot}">${days.map(d => {
      const v = Math.max(0, by.get(d)?.[kind] || 0);
      return `<i data-d="${d}" style="height:${v ? Math.max(2.5, v / max * 100).toFixed(1) : 0}%"></i>`;
    }).join('')}</div>`;
  };
  // Every fifth day, the ends, and the name of the month where a new one starts.
  const start = days.indexOf(first), label = (d, i) => {
    const day = +d.slice(8);
    if (i === start) return start ? `<b>${dayMonth(d).slice(2)}</b>` : '1';
    if (i === 0) return dayMonth(d);
    return i === n - 1 || (day % 5 === 0 && n - i > 3 && Math.abs(i - start) > 2 && i > (start ? 7 : 0)) ? day : '';
  };
  const plots = days.some(d => by.has(d)) ? `<div class="days" style="--n:${n}" role="slider" tabindex="0" aria-label="Day" aria-valuemin="1" aria-valuemax="${n}">
    ${panel('expenses', 'out', 'Expenses')}${panel('income', 'in', 'Income')}
    <div class="axis" aria-hidden="true">${days.map((d, i) => `<span>${label(d, i)}</span>`).join('')}<b class="big" data-jump hidden></b></div></div>
    <div class="picked"><p>Touch or slide to pick a day</p></div>` : head('out', 'Expenses', m.expenses);
  return `<div class="breakdown">${plots}${early ? `<button class="rank early" data-go-group="${EARLIER}">${early.sign}<span><span class="r"><b>${esc(early.title)}</b><em>${brl(early.expenses - early.income)}</em></span></span></button>` : ''}</div>`;
}

/** kept: { day }, the picked day, so it survives when the screen is drawn again. jump: goes to a group. */
export function wireBreakdown(el, groups, m, kept, jump) {
  el.querySelectorAll('[data-go-group]').forEach(b => { b.onclick = () => jump(b.dataset.goGroup); });
  const box = el.querySelector('.days');
  if (!box) return;
  const { from, to } = daysOf(m), n = daysBetween(from, to) + 1, at = d => daysBetween(from, d) + 1;
  const days = groups.map(g => g.key).filter(k => k !== EARLIER).sort();
  const big = box.querySelector('.big'), card = el.querySelector('.picked');
  const go = () => jump(kept.day);

  function pick(d) {
    kept.day = d;
    const g = groups.find(x => x.key === d), i = at(d);
    box.classList.add('chosen');
    box.querySelectorAll('.plot i').forEach(x => x.classList.toggle('on', x.dataset.d === d));
    const near = Math.ceil(n / 9); // the days its label hides
    box.querySelectorAll('.axis span').forEach((x, k) => x.classList.toggle('under', Math.abs(k + 1 - i) < near || (i < 3 && k <= near) || (i > n - 2 && k > n - near - 2)));
    big.hidden = false; big.textContent = +d.slice(8);
    // Over its day, without leaving the chart at either end.
    big.style.left = `clamp(0px, calc(${(i - 0.5) / n * 100}% - 20px), calc(100% - 40px))`;
    const amounts = [g.expenses ? `<span class="out">${g.expenses < 0 ? '+' : ''}${brl(-g.expenses)}</span>` : '', g.income ? `<span class="plus">+${brl(g.income)}</span>` : ''].join('') || '<span>Nothing counted</span>';
    card.innerHTML = `<button data-jump><span><b>${weekday(g.key).slice(0, 3)}, ${dayMonth(g.key)}</b><small>See entries</small></span><span class="amounts">${amounts}</span></button>`;
    card.firstChild.onclick = go;
    box.setAttribute('aria-valuenow', i);
    box.setAttribute('aria-valuetext', `${dayMonth(g.key)}, expenses ${brl(g.expenses)}, income ${brl(g.income)}`);
  }
  const closest = x => {
    const r = box.getBoundingClientRect(), i = (x - r.left) / r.width * n + 0.5;
    return days.reduce((a, b) => (Math.abs(at(b) - i) < Math.abs(at(a) - i) ? b : a));
  };
  let sliding = false;
  box.onpointerdown = ev => {
    if (ev.target.closest('[data-jump]')) return;
    sliding = true; box.setPointerCapture(ev.pointerId); pick(closest(ev.clientX));
  };
  box.onpointermove = ev => { if (sliding) { const d = closest(ev.clientX); if (d !== kept.day) pick(d); } };
  box.onpointerup = box.onpointercancel = () => { sliding = false; };
  big.onclick = go;
  box.onkeydown = ev => {
    const now = days.indexOf(kept.day), step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
    if (step) { ev.preventDefault(); pick(days[now < 0 ? 0 : Math.min(days.length - 1, Math.max(0, now + step))]); }
    else if (ev.key === 'Enter' && now >= 0) go();
  };
  if (days.includes(kept.day)) pick(kept.day); else kept.day = null;
}
