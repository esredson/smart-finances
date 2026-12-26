// The chart above the entries: how the month divides by category or by day. Touching it leads to those entries.
import { brl } from './model.js';
import { iso, yearOf, dayMonth, weekday } from './dates.js';
import { esc, icon } from './ui.js';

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

const daysIn = month => new Date(Date.UTC(yearOf(month), month % 12 + 1, 0)).getUTCDate();

export function dayChart(groups, m) {
  const n = daysIn(m.month), by = new Map(groups.map(g => [+g.key.slice(8), g]));
  const panel = (kind, dot, word) => {
    const max = Math.max(1, ...groups.map(g => g[kind]));
    return `${head(dot, word, m[kind])}<div class="plot ${dot}">${Array.from({ length: n }, (_, i) => {
      const v = Math.max(0, by.get(i + 1)?.[kind] || 0);
      return `<i data-d="${i + 1}" style="height:${v ? Math.max(2.5, v / max * 100).toFixed(1) : 0}%"></i>`;
    }).join('')}</div>`;
  };
  return `<div class="breakdown"><div class="days" style="--n:${n}" role="slider" tabindex="0" aria-label="Day" aria-valuemin="1" aria-valuemax="${n}">
    ${panel('expenses', 'out', 'Expenses')}${panel('income', 'in', 'Income')}
    <div class="axis" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<span>${i === 0 || ((i + 1) % 5 === 0 && n - i > 3) || i + 1 === n ? i + 1 : ''}</span>`).join('')}<b class="big" data-jump hidden></b></div></div>
    <div class="picked"><p>Touch or slide to pick a day</p></div></div>`;
}

/** kept: { day }, the picked day, so it survives when the screen is drawn again. jump: goes to a group. */
export function wireBreakdown(el, groups, m, kept, jump) {
  el.querySelectorAll('[data-go-group]').forEach(b => { b.onclick = () => jump(b.dataset.goGroup); });
  const box = el.querySelector('.days');
  if (!box) return;
  const days = groups.map(g => +g.key.slice(8)).sort((a, b) => a - b), n = daysIn(m.month);
  const big = box.querySelector('.big'), card = el.querySelector('.picked');
  const key = d => iso(yearOf(m.month), m.month % 12 + 1, d);
  const go = () => jump(key(kept.day));

  function pick(d) {
    kept.day = d;
    const g = groups.find(x => x.key === key(d));
    box.classList.add('chosen');
    box.querySelectorAll('.plot i').forEach(i => i.classList.toggle('on', +i.dataset.d === d));
    box.querySelectorAll('.axis span').forEach((x, i) => x.classList.toggle('under', Math.abs(i + 1 - d) < 4 || (d < 3 && i < 5) || (d > n - 2 && i > n - 6)));
    big.hidden = false; big.textContent = d;
    // Over its day, without leaving the chart at either end.
    big.style.left = `clamp(0px, calc(${(d - 0.5) / n * 100}% - 20px), calc(100% - 40px))`;
    const amounts = [g.expenses ? `<span class="out">${g.expenses < 0 ? '+' : ''}${brl(-g.expenses)}</span>` : '', g.income ? `<span class="plus">+${brl(g.income)}</span>` : ''].join('') || '<span>Nothing counted</span>';
    card.innerHTML = `<button data-jump><span><b>${weekday(g.key).slice(0, 3)}, ${dayMonth(g.key)}</b><small>See entries</small></span><span class="amounts">${amounts}</span>${icon.fold}</button>`;
    card.firstChild.onclick = go;
    box.setAttribute('aria-valuenow', d);
    box.setAttribute('aria-valuetext', `${dayMonth(g.key)}, expenses ${brl(g.expenses)}, income ${brl(g.income)}`);
  }
  const closest = x => {
    const r = box.getBoundingClientRect(), d = (x - r.left) / r.width * n + 0.5;
    return days.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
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
    const at = days.indexOf(kept.day), step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
    if (step) { ev.preventDefault(); pick(days[at < 0 ? 0 : Math.min(days.length - 1, Math.max(0, at + step))]); }
    else if (ev.key === 'Enter' && at >= 0) go();
  };
  if (days.includes(kept.day)) pick(kept.day); else kept.day = null;
}
