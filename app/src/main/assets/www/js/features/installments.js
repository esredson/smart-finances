import { state } from '../store.js';
import { timeline, nameOf, brl, compact } from '../model.js';
import { todayIso, monthShort, monthYear, yearOf } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { control, wire, sorted } from '../sort.js';
import { openEntry, original } from '../entry.js';
import { tile, wireTiles, byCategory } from '../categories.js';
import { attach } from '../attach.js';
import { search } from '../search.js';

let selected = null; // month number; null means the current month
const slide = slider(), finder = search();

const sorts = {
  remaining: { label: 'Remaining', first: 'asc', value: p => p.total - p.at },
  installment: { label: 'Installment', first: 'desc', value: p => p.cents },
  total: { label: 'Total', first: 'desc', value: p => p.cents * p.total },
  category: byCategory,
};

export const installments = {
  id: 'installments', label: 'Installments', icon: icon.steps,
  /** Back to the current month, after the data changes. */
  reset() { selected = null; slide.reset(); finder.reset(); },
  back: refresh => finder.close(refresh),
  leave: () => finder.reset(),
  render(el, { refresh }) {
    const { months, current } = timeline(state, todayIso());
    const open = (box, list) => box.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => openEntry(list.find(x => x.id === b.dataset.id), { src: 'card_bb', refresh }); });
    if (finder.on) {
      const all = purchases(months, current);
      finder.render(el, { refresh, hint: 'Search all your installment purchases by name, original name or value.', find: (match, limit) => found(all, match, limit), wire: box => { open(box, all); wireTiles(box, all, refresh); } });
      return;
    }
    const head = header('Installments', months.length > 0);
    if (!months.length) {
      el.innerHTML = `${head}<section class="empty"><h2>Attach your first statement</h2><p>Choose a Cartão BB statement in PDF. It’s read here, on your phone.</p><button class="btn" id="first">${icon.file}Attach statement</button></section>`;
      el.querySelector('#first').onclick = () => attach();
    } else {
      const m = months.find(x => x.month === selected) || months.find(x => x.month === current);
      el.innerHTML = head + monthBlock(m) + chart(months, m, current) + facts(m) + list(m);
      slide.attach(el.querySelector('.chart'));
      pickMonth(el, refresh, v => { selected = v; });
      wire(el, sorts, 'sort', refresh);
      wireTiles(el, m.active, refresh);
      open(el, m.active);
    }
    wireHeader(el, months.length && (() => finder.open(refresh)));
  },
};

/** Each purchase once, with the installment of the current month, or else its last one or its first one. */
function purchases(months, current) {
  const out = new Map();
  for (const m of months) for (const p of m.active) if (!out.has(p.id) || m.month <= current) out.set(p.id, p);
  return [...out.values()].map(p => ({ ...p, when: p.invoice })).sort((a, b) => b.when - a.when || (a.date < b.date ? 1 : -1));
}

function found(all, match, limit) {
  const list = all.filter(p => match(p, [p.cents, p.cents * p.total])), holders = new Set(all.map(p => p.holder)).size > 1, months = new Map();
  for (const p of list.slice(0, limit)) months.set(p.when, [...(months.get(p.when) || []), p]);
  return {
    count: list.length, about: `${list.length} ${list.length === 1 ? 'purchase' : 'purchases'}`,
    html: [...months].map(([month, rows]) => `<h3 class="group">${monthYear(month)}</h3>${rows.map(p => row(p, holders)).join('')}`).join(''),
  };
}

function monthBlock(m) {
  return `<section class="month" aria-live="polite"><div class="sum">${brl(m.total)}</div><h2>${monthYear(m.month)}</h2></section>`;
}

function chart(months, sel, current) {
  const max = Math.max(1, ...months.map(m => m.total));
  return `<section class="chart" aria-label="Installments per month"><i class="gap"></i>${months.map(m =>
    `<button class="step${m.past ? ' past' : ''}${m.month === current ? ' current' : ''}" data-month="${m.month}" aria-pressed="${m === sel}" aria-label="${monthYear(m.month)}, ${brl(m.total)}"><b>${compact(m.total)}</b><i style="height:${(m.total / max * 150).toFixed(1)}px"></i><span class="name">${monthShort(m.month)}${m.month % 12 === 0 ? `<small>${yearOf(m.month)}</small>` : ''}</span></button>`).join('')}<i class="gap"></i></section>`;
}

function facts(m) {
  if (m.partial) return `<p class="facts partial">You haven’t attached the Cartão BB statement of this month. Purchases that ended before your next statement aren’t included, so the real amount may be higher.</p>`;
  const line = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  return `<dl class="facts">
    ${line('Ending this month', brl(m.ending))}
    ${m.covered ? line('Starting this month', brl(m.starting)) : ''}
    <div class="key"><dt>Balance<small>${m.balance < 0 ? 'More started than ended' : m.balance > 0 ? 'Freed up from the next month on' : 'No change for the next month'}</small></dt><dd class="${m.balance > 0 ? 'up' : ''}">${brl(m.balance)}</dd></div>
    ${line('Left to pay after this month', brl(m.after))}</dl>`;
}

/** Every purchase with an installment in the selected month. */
function list(m) {
  if (!m.active.length) return `<section><h3 class="group">No installments in ${monthYear(m.month)}</h3></section>`;
  const off = m.active.filter(p => p.off).length, n = m.active.length - off;
  const holders = new Set(m.active.map(p => p.holder)).size > 1;
  return `<section><h3 class="group">${n} ${n === 1 ? 'purchase' : 'purchases'} in ${monthYear(m.month)}${off ? `, ${off} ignored` : ''}</h3>
    ${control('Sort by', sorts, 'sort')}${sorted(m.active, sorts, 'sort').map(p => row(p, holders)).join('')}</section>`;
}

function row(p, holders) {
  const left = p.total - p.at, name = esc(nameOf(state, p));
  return `<div class="item${p.off ? ' off' : ''}">${tile(p)}<button class="body" data-id="${esc(p.id)}" aria-label="${name}, ${brl(p.cents)}, installment ${p.at} of ${p.total}, ${brl(p.cents * p.total)} in total${p.off ? ', ignored' : ''}">
    <div class="r"><div class="n"><span>${name}</span></div><div class="v">${brl(p.cents)}</div></div>${original(p)}
    <div class="r s"><span>${p.at} of ${p.total}, ${left ? `${left} to go` : 'last one'}${holders ? `, ${esc(p.holder)}` : ''}</span><span>${brl(p.cents * p.total)} total</span></div></button></div>`;
}
