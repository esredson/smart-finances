// Income and expenses, month by month, from every attached file and what was added by hand. It can also show only the
// card's installments, in every month they have.
import { state } from '../store.js';
import { cashFlow, installments, totals, cardStatements, nameOf, categoryOf, brl, compact } from '../model.js';
import { todayIso, monthOf, monthShort, monthYear, yearOf, dayMonth, weekday } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { control, wire, sorted } from '../sort.js';
import { openEntry, original } from '../entry.js';
import { tile, sign, wireTiles, byCategory } from '../categories.js';
import { categoryChart, dayChart, daysOf, ranked, wireBreakdown, EARLIER } from '../breakdown.js';
import { attach } from '../attach.js';
import { openManual, dayFor } from '../manual.js';
import { search } from '../search.js';

let selected = null, only = false; // only: just the installments
const slide = slider(), kept = { day: null }, finder = search();

// Two levels: entries are grouped, then sorted inside every group. Each grouping remembers its own sorting,
// and doesn't offer the one that would do nothing. Installments have their own.
const category = { label: 'Category', first: 'desc', fixed: true };
const byDate = { label: 'Date', first: 'desc', value: e => e.date }, byValue = { label: 'Value', first: 'desc', value: e => e.cents };
const grouping = () => (only
  ? { where: 'groupInstallments', options: { category, none: { label: 'None', first: 'desc', fixed: true } } }
  : { where: 'group', options: { category, day: { label: 'Day', first: 'desc' } } });
const groupedBy = () => state.settings[grouping().where].by;
const sorting = () => {
  if (only) return { where: 'sort', options: {
    remaining: { label: 'Remaining', first: 'asc', value: e => e.total - e.current },
    installment: { label: 'Installment', first: 'desc', value: e => e.cents },
    total: { label: 'Total', first: 'desc', value: e => e.cents * e.total },
  } };
  return groupedBy() === 'day' ? { where: 'sortInDay', options: { value: byValue, category: byCategory } } : { where: 'sortInCategory', options: { date: byDate, value: byValue } };
};

export const cashflow = {
  id: 'cashflow',
  reset() { selected = null; kept.day = null; slide.reset(); finder.reset(); },
  back: refresh => finder.close(refresh),
  leave: () => finder.reset(),
  render(el, { refresh, go }) {
    const today = todayIso(), now = monthOf(today), months = only ? installments(state, today) : cashFlow(state);
    if (only && !months.length) { only = false; this.render(el, { refresh, go }); return; }
    let shown = now;
    const changed = month => { selected = month; kept.day = null; only = false; refresh(); };
    const open = (box, entries) => box.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => {
      const e = entries.find(x => x.id === b.dataset.id && x.month === +b.dataset.in); // an installment has the same id every month
      if (state.manual[e.id]) openManual(state.manual[e.id], e.date, changed); else openEntry(e, { src: e.src.id, refresh });
    }; });
    if (finder.on) {
      const all = months.flatMap(m => m.entries).filter(e => !e.expected);
      finder.render(el, { refresh, hint: `Search ${only ? 'your installments' : 'every month'} by name, original name or value.`, find: (match, limit) => found(all, match, limit), wire: box => open(box, all) });
      return;
    }
    const add = `<div class="addroom"></div><button class="add" aria-label="Add an entry">${icon.add}</button>`, title = header('Cash flow', months.length > 0);
    if (!months.length) {
      el.innerHTML = `${title}<section class="empty"><h2>See what comes in and goes out</h2><p>${cardStatements(state).length
        ? 'Attach your Cartão BB file again: until now the app only kept its installments. You can also attach your Extratos.'
        : 'Attach a Cartão BB, Extrato BB or Extrato Bradesco file in PDF. It’s read here, on your phone.'}</p><button class="btn" data-attach>${icon.file}Attach file</button><p>You can also add entries by hand with the + button.</p></section>${add}`;
    } else {
      const current = (months.find(m => m.month === now) || months[months.length - 1]).month;
      const m = months.find(x => x.month === selected) || months.find(x => x.month === current);
      el.innerHTML = title + top(m) + chart(months, m, current) + facts(m) + list(m) + add;
      shown = m.month;
      slide.attach(el.querySelector('.chart'));
      pickMonth(el, refresh, v => { selected = v; kept.day = null; });
      const toggle = el.querySelector('.only');
      if (toggle) toggle.onclick = () => {
        only = !only; selected = m.month; kept.day = null; slide.reset(); refresh();
        document.querySelector('.only').focus({ preventScroll: true });
        document.querySelector('.step[aria-pressed=true]').scrollIntoView({ inline: 'nearest', block: 'nearest' });
      };
      for (const { where, options } of [grouping(), sorting()]) wire(el, options, where, refresh);
      if (!m.empty) wireList(el, m);
      wireTiles(el, m.entries, refresh);
      open(el, m.entries);
    }
    el.querySelectorAll('[data-attach]').forEach(b => { b.onclick = attach; });
    el.querySelector('.add').onclick = () => openManual(null, dayFor(shown), changed);
    wireHeader(el, { onSearch: months.length && (() => finder.open(refresh)), go });
  },
};

function top(m) {
  const figure = (kind, t, v) => `<div><dt><i class="dot ${kind}"></i>${t}</dt><dd>${v}</dd></div>`;
  const filter = cardStatements(state).length ? `<button class="only" role="checkbox" aria-checked="${only}"><i>${icon.check}</i>Only installments</button>` : '';
  return `<section class="month" aria-live="polite"><div class="monthline"><h2>${monthYear(m.month)}</h2>${filter}</div><dl class="pair">${only
    ? figure('out', 'Installments', brl(m.expenses)) + figure('left', 'Left to pay after', brl(m.after))
    : figure('in', 'Income', m.empty || m.forecast ? '–' : brl(m.income)) + figure('out', 'Expenses', m.empty ? '–' : brl(m.expenses))}</dl></section>`;
}

function chart(months, sel, current) {
  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expenses]));
  const bar = (kind, v) => `<span class="bar ${kind}"><b>${compact(v)}</b><i style="height:${(Math.max(0, v) / max * 150).toFixed(1)}px"></i></span>`;
  const say = m => (m.empty ? 'nothing' : only || m.forecast ? `${brl(m.expenses)} in ${m.forecast ? 'estimated ' : ''}installments` : `income ${brl(m.income)}, expenses ${brl(m.expenses)}`);
  return `<section class="chart" aria-label="${only ? 'Installments' : 'Income and expenses'} per month"><i class="gap"></i>${months.map(m =>
    `<button class="step two${only ? ' single' : ''}${m.month === current ? ' current' : ''}${m.forecast ? ' forecast' : ''}" data-month="${m.month}" aria-pressed="${m === sel}" aria-label="${monthYear(m.month)}, ${say(m)}">
      <span class="bars">${m.empty ? '<em>Nothing</em>' : (only || m.forecast ? '' : bar('in', m.income)) + bar('out', m.expenses)}</span><span class="name">${monthShort(m.month)}${m.month % 12 === 0 ? `<small>${yearOf(m.month)}</small>` : ''}</span></button>`).join('')}<i class="gap"></i></section>`;
}

const line = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;

function facts(m) {
  if (only) return installmentFacts(m);
  const past = m.month < monthOf(todayIso());
  if (m.forecast && past) return '<div class="gaps ahead"><p>Estimated: only the installments, worked out from your other card statements. Attach this month’s files to see everything.</p><button class="link" data-attach>Attach file</button></div>';
  if (m.forecast) return '<div class="gaps ahead"><p>Expected: only the installments you still have to pay, from your newest card statement. Your files for this month will complete it.</p></div>';
  const missing = m.gaps.length ? `<div class="gaps"><p>${m.gaps.map(esc).join('<br>')}</p><button class="link" data-attach>Attach file</button></div>` : '';
  return m.empty ? missing : `<dl class="facts"><div class="key"><dt>Balance</dt><dd class="${m.balance > 0 ? 'up' : ''}">${brl(m.balance)}</dd></div>${m.expected ? line(`${past ? 'Estimated' : 'Expected'} installments included`, brl(m.expected)) : ''}</dl>${missing}`;
}

function installmentFacts(m) {
  if (m.partial) return '<p class="facts partial">Worked out from your later card statements, since this month’s isn’t attached. Purchases that ended before them aren’t included, so the real amount may be higher.</p>';
  const next = m.balance < 0 ? 'More started than ended' : m.balance > 0 ? 'Freed up from the next month on' : 'No change for the next month';
  return `<dl class="facts">${line('Ending this month', brl(m.ending))}${m.covered ? `${line('Starting this month', brl(m.starting))}
    <div class="key"><dt>Balance<small>${next}</small></dt><dd class="${m.balance > 0 ? 'up' : ''}">${brl(m.balance)}</dd></div>` : ''}</dl>`;
}

// Left out by the app: together at the end. Left out by the person: grey, in their place.
const isAuto = e => e.reason && e.off;

function list(m) {
  if (m.empty) return '';
  const auto = m.entries.filter(isAuto), by = groupedBy(), groups = grouped(m), group1 = grouping(), { where, options } = sorting();
  const rows = entries => sorted(entries, options, where).map(e => row(e, by !== 'category')).join('');
  return `<section id="entries">${control('Group by', group1.options, group1.where)}
    ${by === 'none' ? '' : by === 'day' ? dayChart(groups, m) : categoryChart(groups, m)}
    ${by !== 'category' || groups.some(g => g.key) ? '' : '<p class="tip">Tap an entry below to give it a category.</p>'}
    ${control('Sort by', options, where)}
    ${by === 'none' ? `<div class="flat">${rows(m.entries)}</div>` : `<div class="groups">${groups.map(g => group(g.key, g.sign, g.title, '', rows(g.entries))).join('')}
    ${auto.length ? group('auto', '', 'Not counted', 'To avoid counting money twice', rows(auto)) : ''}</div>`}</section>
    <button class="top" aria-label="Back to the chart">${icon.toTop}</button>`;
}

function grouped(m) {
  const by = groupedBy(), { dir } = state.settings.group, map = new Map(), entries = m.entries.filter(x => !isAuto(x)), { from } = daysOf(m);
  const key = e => (by === 'day' ? (e.date < from ? EARLIER : e.date) : categoryOf(state, e)?.id || '');
  for (const e of entries) map.set(key(e), [...(map.get(key(e)) || []), e]);
  const heading = (k, list) => {
    if (k === EARLIER) return { title: list.every(e => e.total) ? 'Earlier installments' : 'Earlier entries', sign: `<span class="tile">${icon.steps}</span>` };
    if (by === 'day') return { title: `${weekday(k)}, ${dayMonth(k)}`, sign: '' };
    const c = state.categories.find(x => x.id === k);
    return c ? { title: c.name, sign: sign(c) } : { title: 'Uncategorized', sign: '<span class="tile none"></span>' };
  };
  const groups = [...map].map(([k, list]) => ({ key: k, entries: list, ...totals(list), ...heading(k, list) }));
  if (by === 'day') return groups.sort((a, b) => ((a.key === EARLIER ? '' : a.key) < (b.key === EARLIER ? '' : b.key) ? -1 : 1) * (dir === 'asc' ? 1 : -1));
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
  const above = el.querySelector('.breakdown') || el.querySelector('.sort');
  new IntersectionObserver(([x]) => { up.classList.toggle('on', !x.isIntersecting && x.boundingClientRect.top < 0); }, { root: view, rootMargin: '-64px 0px 0px 0px' }).observe(above);
  up.onclick = () => section.scrollIntoView({ block: 'start', behavior: smooth });
}

/** Newest first, with the month each one counts in. Everything found is added up, except what isn't counted. */
function found(all, match, limit) {
  const list = all.filter(e => match(e, only ? [e.cents, e.cents * e.total] : [e.cents])).sort((a, b) => b.month - a.month || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const { income, expenses } = totals(list), months = new Map();
  for (const e of list.slice(0, limit)) months.set(e.month, [...(months.get(e.month) || []), e]);
  return {
    count: list.length,
    about: `${list.length} ${list.length === 1 ? 'entry' : 'entries'}${income ? `, ${brl(income)} in` : ''}${expenses ? `, ${brl(expenses)} out` : ''}`,
    html: `<div class="groups">${[...months].map(([month, entries]) => group(String(month), '', monthYear(month), '', entries.map(e => row(e, false, true)).join(''))).join('')}</div>`,
  };
}

/** The entry's own date, with its year if it isn't the one of the month it counts in. */
const dated = e => `${dayMonth(e.date)}${yearOf(monthOf(e.date)) === yearOf(e.month) ? '' : ` ${yearOf(monthOf(e.date))}`}`;

/** tiled: with its category, when it isn't under its heading. alone: with its date even if grouped by day. */
function row(e, tiled, alone = false) {
  const name = esc(nameOf(state, e)), out = e.flow === 'out', value = `${out ? '' : '+'}${brl(e.cents)}`;
  const date = groupedBy() === 'day' && !alone && !e.total ? '' : dated(e), left = e.total - e.current;
  const about = (only
    ? [date, `${e.current} of ${e.total}`, left ? `${left} to go` : 'last one', e.holder]
    : [date, e.flow === 'refund' ? 'Refund' : '', e.expected ? (e.month < monthOf(todayIso()) ? 'Estimated' : 'Expected') : '', e.src.name, e.type && e.type !== e.raw ? e.type : e.place, e.holder, e.total ? `${e.current} of ${e.total}` : '']).filter(Boolean).join(', ');
  const small = esc(e.off && e.reason ? [date, e.reason].filter(Boolean).join(', ') : about), full = only ? `${brl(e.cents * e.total)} total` : '';
  return `<div class="item slim${tiled ? '' : ' bare'}${e.off ? ' off' : ''}">${tiled ? tile(e) : ''}<button class="body" data-id="${esc(e.id)}" data-in="${e.month}" aria-label="${name}, ${value}, ${esc(about)}${full ? `, ${full}` : ''}${e.off ? ', not counted' : ''}">
    <div class="r"><div class="n"><span>${name}</span></div><div class="v${out ? '' : ' plus'}">${value}</div></div>${original(e)}
    ${full ? `<div class="r s"><span>${small}</span><span>${full}</span></div>` : `<div class="s">${small}</div>`}</button></div>`;
}
