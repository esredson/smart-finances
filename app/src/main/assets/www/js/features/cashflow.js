// Income and expenses, month by month, from every attached file and what was added by hand.
import { state } from '../store.js';
import { cashFlow, totals, cardStatements, nameOf, categoryOf, brl, compact } from '../model.js';
import { todayIso, monthOf, monthShort, monthYear, yearOf, dayMonth, weekday } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { control, wire, sorted } from '../sort.js';
import { openEntry, original } from '../entry.js';
import { tile, sign, wireTiles, byCategory } from '../categories.js';
import { categoryChart, dayChart, ranked, wireBreakdown } from '../breakdown.js';
import { attach } from '../attach.js';
import { openManual, dayFor } from '../manual.js';
import { search } from '../search.js';

let selected = null;
const slide = slider(), kept = { day: null }, finder = search();

// Two levels: entries are grouped, then sorted inside every group. Each grouping remembers its own sorting,
// and doesn't offer the one that would do nothing.
const groupings = { category: { label: 'Category', first: 'desc', fixed: true }, day: { label: 'Day', first: 'desc' } };
const byDate = { label: 'Date', first: 'desc', value: e => e.day }, byValue = { label: 'Value', first: 'desc', value: e => e.cents };
const sorting = () => (state.settings.group.by === 'day'
  ? { where: 'sortInDay', options: { value: byValue, category: byCategory } }
  : { where: 'sortInCategory', options: { date: byDate, value: byValue } });

export const cashflow = {
  id: 'cashflow', label: 'Cash flow', icon: icon.flow,
  reset() { selected = null; kept.day = null; slide.reset(); finder.reset(); },
  back: refresh => finder.close(refresh),
  leave: () => finder.reset(),
  render(el, { refresh }) {
    const months = cashFlow(state), today = monthOf(todayIso());
    let shown = today;
    const changed = month => { selected = month; kept.day = null; refresh(); };
    const open = (box, entries) => box.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => {
      const e = entries.find(x => x.id === b.dataset.id && x.day === b.dataset.day); // an installment has the same id every month
      if (state.manual[e.id]) openManual(state.manual[e.id], e.day, changed); else openEntry(e, { src: e.src.id, day: e.day, refresh });
    }; });
    if (finder.on) {
      const all = months.flatMap(m => m.entries).filter(e => !e.expected);
      finder.render(el, { refresh, hint: 'Search every month by name, original name or value.', find: (match, limit) => found(all, match, limit), wire: box => open(box, all) });
      return;
    }
    const add = `<div class="addroom"></div><button class="add" aria-label="Add an entry">${icon.add}</button>`;
    if (!months.length) {
      const again = cardStatements(state).length;
      el.innerHTML = `${header('Cash flow', months.length > 0)}<section class="empty"><h2>See what comes in and goes out</h2><p>${again
        ? 'Attach your Cartão BB file again: until now the app only kept its installments. You can also attach your Extratos.'
        : 'Attach a Cartão BB, Extrato BB, Extrato Bradesco or Extrato Caixa file in PDF. It’s read here, on your phone.'}</p><button class="btn" data-attach>${icon.file}Attach file</button><p>You can also add entries by hand with the + button.</p></section>${add}`;
    } else {
      const current = (months.find(m => m.month === today) || months[months.length - 1]).month;
      const m = months.find(x => x.month === selected) || months.find(x => x.month === current);
      el.innerHTML = header('Cash flow', true) + top(m) + chart(months, m, current) + facts(m) + list(m) + add;
      shown = m.month;
      slide.attach(el.querySelector('.chart'));
      pickMonth(el, refresh, v => { selected = v; kept.day = null; });
      wire(el, groupings, 'group', refresh);
      const { where, options } = sorting();
      wire(el, options, where, refresh);
      if (!m.empty) wireList(el, m);
      wireTiles(el, m.entries, refresh);
      open(el, m.entries);
    }
    el.querySelectorAll('[data-attach]').forEach(b => { b.onclick = attach; });
    el.querySelector('.add').onclick = () => openManual(null, dayFor(shown), changed);
    wireHeader(el, months.length && (() => finder.open(refresh)));
  },
};

function top(m) {
  return `<section class="month" aria-live="polite"><h2>${monthYear(m.month)}</h2><dl class="pair">
    <div><dt><i class="dot in"></i>Income</dt><dd>${m.empty || m.forecast ? '–' : brl(m.income)}</dd></div>
    <div><dt><i class="dot out"></i>Expenses</dt><dd>${m.empty ? '–' : brl(m.expenses)}</dd></div></dl></section>`;
}

function chart(months, sel, current) {
  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expenses]));
  const bar = (kind, v) => `<span class="bar ${kind}"><b>${compact(v)}</b><i style="height:${(Math.max(0, v) / max * 150).toFixed(1)}px"></i></span>`;
  return `<section class="chart" aria-label="Income and expenses per month"><i class="gap"></i>${months.map(m =>
    `<button class="step two${m.month === current ? ' current' : ''}${m.forecast ? ' forecast' : ''}" data-month="${m.month}" aria-pressed="${m === sel}" aria-label="${monthYear(m.month)}, ${m.empty ? 'nothing' : m.forecast ? `${brl(m.expenses)} in expected installments` : `income ${brl(m.income)}, expenses ${brl(m.expenses)}`}">
      <span class="bars">${m.empty ? '<em>Nothing</em>' : (m.forecast ? '' : bar('in', m.income)) + bar('out', m.expenses)}</span><span class="name">${monthShort(m.month)}${m.month % 12 === 0 ? `<small>${yearOf(m.month)}</small>` : ''}</span></button>`).join('')}<i class="gap"></i></section>`;
}

function facts(m) {
  if (m.forecast) return '<div class="gaps ahead"><p>Expected: only the installments you still have to pay, from your newest card statement. Your files for this month will complete it.</p></div>';
  const missing = m.gaps.length ? `<div class="gaps"><p>${m.gaps.map(esc).join('<br>')}</p><button class="link" data-attach>Attach file</button></div>` : '';
  return m.empty ? missing : `<dl class="facts"><div class="key"><dt>Balance</dt><dd class="${m.balance > 0 ? 'up' : ''}">${brl(m.balance)}</dd></div>${m.expected ? `<div><dt>Expected installments included</dt><dd>${brl(m.expected)}</dd></div>` : ''}</dl>${missing}`;
}

// Left out by the app: together at the end. Left out by the person: grey, in their place.
const isAuto = e => e.reason && e.off;

function list(m) {
  if (m.empty) return '';
  const auto = m.entries.filter(isAuto), groups = grouped(m), byDay = state.settings.group.by === 'day', { where, options } = sorting();
  const rows = entries => sorted(entries, options, where).map(e => row(e)).join('');
  return `<section id="entries">${control('Group by', groupings, 'group')}
    ${byDay ? dayChart(groups, m) : categoryChart(groups, m)}
    ${byDay || groups.some(g => g.key) ? '' : '<p class="tip">Tap an entry below to give it a category.</p>'}
    ${control('Sort by', options, where)}
    <div class="groups">${groups.map(g => group(g.key, g.sign, g.title, '', rows(g.entries))).join('')}
    ${auto.length ? group('auto', '', 'Not counted', 'To avoid counting money twice', rows(auto)) : ''}</div></section>
    <button class="top" aria-label="Back to the chart">${icon.toTop}</button>`;
}

function grouped(m) {
  const { by, dir } = state.settings.group, map = new Map();
  for (const e of m.entries.filter(x => !isAuto(x))) {
    const key = by === 'day' ? e.day : categoryOf(state, e)?.id || '';
    map.set(key, [...(map.get(key) || []), e]);
  }
  const groups = [...map].map(([key, entries]) => {
    const c = by === 'category' && state.categories.find(x => x.id === key);
    return { key, entries, ...totals(entries), title: by === 'day' ? `${weekday(key)}, ${dayMonth(key)}` : c ? c.name : 'Uncategorized', sign: by === 'day' ? '' : c ? sign(c) : '<span class="tile none"></span>' };
  });
  if (by === 'day') return groups.sort((a, b) => (a.key < b.key ? -1 : 1) * (dir === 'asc' ? 1 : -1));
  // The same order as the chart, with uncategorized entries at the end.
  const order = [...ranked(groups, 'expenses'), ...ranked(groups, 'income'), ...groups];
  return groups.sort((a, b) => !a.key - !b.key || order.indexOf(a) - order.indexOf(b));
}

const group = (key, mark, title, about, rows) => `<section class="grp" data-key="${esc(key)}">
  <h3>${mark}<span>${esc(title)}${about ? `<small>${about}</small>` : ''}</span></h3>${rows}</section>`;

function wireList(el, m) {
  const view = document.getElementById('view'), section = el.querySelector('#entries'), up = el.querySelector('.top');
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  wireBreakdown(el, grouped(m), m, kept, key => {
    const g = [...el.querySelectorAll('.grp')].find(x => x.dataset.key === key);
    g.scrollIntoView({ block: 'start', behavior: smooth });
    g.classList.remove('found'); void g.offsetWidth; g.classList.add('found');
  });
  // The way back, once the chart is out of sight above.
  const chartBox = el.querySelector('.breakdown');
  new IntersectionObserver(([x]) => { up.classList.toggle('on', !x.isIntersecting && x.boundingClientRect.top < 0); }, { root: view, rootMargin: '-64px 0px 0px 0px' }).observe(chartBox);
  up.onclick = () => section.scrollIntoView({ block: 'start', behavior: smooth });
}

/** Newest first, with the month of each one. Everything found is added up, except what isn't counted. */
function found(all, match, limit) {
  const list = all.filter(e => match(e, [e.cents])).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  const { income, expenses } = totals(list), months = new Map();
  for (const e of list.slice(0, limit)) months.set(monthOf(e.day), [...(months.get(monthOf(e.day)) || []), e]);
  return {
    count: list.length,
    about: `${list.length} ${list.length === 1 ? 'entry' : 'entries'}${income ? `, ${brl(income)} in` : ''}${expenses ? `, ${brl(expenses)} out` : ''}`,
    html: `<div class="groups">${[...months].map(([month, entries]) => group(String(month), '', monthYear(month), '', entries.map(e => row(e, false)).join(''))).join('')}</div>`,
  };
}

/** byDay: under the heading of its day, so without the date and with its category. */
function row(e, byDay = state.settings.group.by === 'day') {
  const name = esc(nameOf(state, e)), out = e.flow === 'out', value = `${out ? '' : '+'}${brl(e.cents)}`;
  const about = [byDay ? '' : dayMonth(e.day), e.flow === 'refund' ? 'Refund' : '', e.expected ? 'Expected' : '', e.src.name, e.type && e.type !== e.raw ? e.type : e.place, e.holder, e.total ? `${e.current} of ${e.total}` : ''].filter(Boolean).join(', ');
  return `<div class="item slim${byDay ? '' : ' bare'}${e.off ? ' off' : ''}">${byDay ? tile(e) : ''}<button class="body" data-id="${esc(e.id)}" data-day="${e.day}" aria-label="${name}, ${value}, ${esc(about)}${e.off ? ', not counted' : ''}">
    <div class="r"><div class="n"><span>${name}</span></div><div class="v${out ? '' : ' plus'}">${value}</div></div>${original(e)}
    <div class="s">${esc(e.off && e.reason ? `${byDay ? '' : `${dayMonth(e.day)}, `}${e.reason}` : about)}</div></button></div>`;
}
