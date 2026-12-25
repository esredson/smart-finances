import { state } from '../store.js';
import { timeline, cardStatements, nameOf, brl, compact } from '../model.js';
import { todayIso, monthShort, monthYear, yearOf } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { sortControl, wireSort, sorted } from '../sort.js';
import { openEntry } from '../entry.js';
import { attach } from '../attach.js';

let selected = null; // month number; null means the current month
const slide = slider();

const sorts = {
  remaining: { label: 'Remaining', hint: 'installments remaining', first: 'asc', value: p => p.total - p.at },
  installment: { label: 'Installment', hint: 'installment value', first: 'desc', value: p => p.cents },
  total: { label: 'Total', hint: 'total purchase value', first: 'desc', value: p => p.cents * p.total },
};

export const installments = {
  id: 'installments', label: 'Installments', icon: icon.steps,
  /** Back to the current month, after the data changes. */
  reset() { selected = null; slide.reset(); },
  render(el, { refresh }) {
    const { months, current } = timeline(state, todayIso());
    const head = header('Installments');
    if (!months.length) {
      el.innerHTML = `${head}<section class="empty"><h2>Attach your first statement</h2><p>Choose a Cartão BB statement in PDF. It’s read here, on your phone.</p><button class="btn" id="first">${icon.file}Attach statement</button></section>`;
      el.querySelector('#first').onclick = () => attach();
    } else {
      const m = months.find(x => x.month === selected) || months.find(x => x.month === current);
      el.innerHTML = head + monthBlock(m) + chart(months, m, current) + facts(m) + list(m);
      slide.attach(el.querySelector('.chart'));
      pickMonth(el, refresh, v => { selected = v; });
      wireSort(el, sorts, 'sort', refresh);
      // Months after the last statement are projections of it, so a name given there starts on that statement.
      const nameFrom = Math.min(m.month, cardStatements(state).pop().month);
      el.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => openEntry(m.active.find(p => p.id === b.dataset.id), { month: m.month, nameFrom, src: 'card_bb', refresh }); });
    }
    wireHeader(el);
  },
};

function monthBlock(m) {
  return `<section class="month" aria-live="polite"><div class="sum">${brl(m.total)}</div><h2>${monthYear(m.month)}</h2></section>`;
}

function chart(months, sel, current) {
  const max = Math.max(1, ...months.map(m => m.total));
  return `<section class="chart" aria-label="Installments per month"><i class="gap"></i>${months.map(m =>
    `<button class="step${m.past ? ' past' : ''}${m.month === current ? ' current' : ''}" data-month="${m.month}" aria-pressed="${m === sel}" aria-label="${monthYear(m.month)}, ${brl(m.total)}"><b>${compact(m.total)}</b><i style="height:${(m.total / max * 150).toFixed(1)}px"></i><span class="name">${monthShort(m.month)}${m.month % 12 === 0 ? `<small>${yearOf(m.month)}</small>` : ''}</span></button>`).join('')}<i class="gap"></i></section>`;
}

function facts(m) {
  if (m.partialFrom) return `<p class="facts partial">Worked out from the ${monthYear(m.partialFrom)} statement. Purchases that ended before it aren’t included, so the real amount may be higher.</p>`;
  const line = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  return `<dl class="facts">
    ${line('Ending this month', brl(m.ending))}
    ${m.attached ? line('Starting this month', brl(m.starting)) : ''}
    <div class="key"><dt>Balance<small>${m.balance < 0 ? 'More started than ended' : m.balance > 0 ? 'Freed up from the next month on' : 'No change for the next month'}</small></dt><dd class="${m.balance > 0 ? 'up' : ''}">${brl(m.balance)}</dd></div>
    ${line('Left to pay after this month', brl(m.after))}</dl>`;
}

/** Every purchase with an installment in the selected month. */
function list(m) {
  if (!m.active.length) return `<section><h3 class="group">No installments in ${monthYear(m.month)}</h3></section>`;
  const off = m.active.filter(p => p.off).length, n = m.active.length - off;
  const holders = new Set(m.active.map(p => p.holder)).size > 1, most = Math.max(...m.active.map(p => p.total));
  return `<section><h3 class="group">${n} ${n === 1 ? 'purchase' : 'purchases'} in ${monthYear(m.month)}${off ? `, ${off} ignored` : ''}</h3>
    ${sortControl(sorts, 'sort')}${sorted(m.active, sorts, 'sort').map(p => row(p, m, holders, most)).join('')}</section>`;
}

// Bars have the same size for every purchase: the one with the most installments (`most`) fills the width.
// They are aligned to the right, so the installments still to go line up.
function row(p, m, holders, most) {
  const left = p.total - p.at, name = esc(nameOf(state, p, m.month));
  return `<button class="item${p.off ? ' off' : ''}" data-id="${esc(p.id)}" aria-label="${name}, ${brl(p.cents)}, installment ${p.at} of ${p.total}, ${brl(p.cents * p.total)} in total${p.off ? ', ignored' : ''}">
    <div class="r"><div class="n"><span>${name}</span>${icon.pencil}</div><div class="v">${brl(p.cents)}</div></div>
    <div class="r s"><span>${p.at} of ${p.total}, ${left ? `${left} to go` : 'last one'}${holders ? `, ${esc(p.holder)}` : ''}</span><span>${brl(p.cents * p.total)} total</span></div>
    <div class="track${most > 24 ? ' tight' : ''}" style="--n:${most};--first:${most - p.total + 1}">${Array.from({ length: p.total }, (_, i) => `<i${i < p.at ? ' class="on"' : ''}></i>`).join('')}</div></button>`;
}
