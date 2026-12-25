// Income and expenses, month by month, from every attached file.
import { state } from '../store.js';
import { cashFlow, totals, cardStatements, nameOf, categoryOf, brl, compact } from '../model.js';
import { todayIso, monthOf, monthShort, monthYear, yearOf, dayMonth, weekday } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { control, wire, sorted } from '../sort.js';
import { openEntry, original } from '../entry.js';
import { tile, sign, wireTiles, byCategory } from '../categories.js';
import { attach } from '../attach.js';

let selected = null;
const slide = slider();

// Two levels: entries are grouped, then sorted inside every group.
const groupings = { day: { label: 'Day', first: 'desc' }, category: { label: 'Category', first: 'desc' } };
const allSorts = {
  category: byCategory,
  date: { label: 'Date', first: 'desc', value: e => e.day },
  value: { label: 'Value', first: 'desc', value: e => e.cents },
};
/** Sorting inside a group by what the group already is would do nothing. */
const sortsFor = by => { const { [by === 'day' ? 'date' : 'category']: _, ...rest } = allSorts; return rest; };

// Which groups are open: all or none, except the ones opened or closed one by one.
let allOpen = false;
const except = new Set();
const isOpen = key => allOpen !== except.has(key);

export const cashflow = {
  id: 'cashflow', label: 'Cash flow', icon: icon.flow,
  reset() { selected = null; slide.reset(); },
  render(el, { refresh }) {
    const months = cashFlow(state), today = monthOf(todayIso());
    if (!months.length) {
      const again = cardStatements(state).length;
      el.innerHTML = `${header('Cash flow')}<section class="empty"><h2>See what comes in and goes out</h2><p>${again
        ? 'Attach your Cartão BB file again: until now the app only kept its installments. You can also attach an Extrato BB.'
        : 'Attach a Cartão BB or Extrato BB file in PDF. It’s read here, on your phone.'}</p><button class="btn" data-attach>${icon.file}Attach file</button></section>`;
    } else {
      const current = (months.find(m => m.month === today) || months[months.length - 1]).month;
      const m = months.find(x => x.month === selected) || months.find(x => x.month === current);
      el.innerHTML = header('Cash flow') + top(m) + chart(months, m, current) + facts(m) + list(m);
      slide.attach(el.querySelector('.chart'));
      pickMonth(el, refresh, v => { selected = v; });
      const by = state.settings.group.by;
      wire(el, groupings, 'group', refresh, () => {
        const { group, flowSort } = state.settings;
        if (!sortsFor(group.by)[flowSort.by]) state.settings.flowSort = { by: 'value', dir: 'desc' };
      });
      wire(el, sortsFor(by), 'flowSort', refresh);
      wireGroups(el);
      wireTiles(el, m.entries, refresh);
      el.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => {
        const e = m.entries.find(x => x.id === b.dataset.id);
        openEntry(e, { src: e.src.id, day: e.day, refresh });
      }; });
    }
    el.querySelectorAll('[data-attach]').forEach(b => { b.onclick = attach; });
    wireHeader(el);
  },
};

function top(m) {
  return `<section class="month" aria-live="polite"><h2>${monthYear(m.month)}</h2><dl class="pair">
    <div><dt><i class="dot in"></i>Income</dt><dd>${m.empty ? '–' : brl(m.income)}</dd></div>
    <div><dt><i class="dot out"></i>Expenses</dt><dd>${m.empty ? '–' : brl(m.expenses)}</dd></div></dl></section>`;
}

function chart(months, sel, current) {
  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expenses]));
  const bar = (kind, v) => `<span class="bar ${kind}"><b>${compact(v)}</b><i style="height:${(Math.max(0, v) / max * 150).toFixed(1)}px"></i></span>`;
  return `<section class="chart" aria-label="Income and expenses per month"><i class="gap"></i>${months.map(m =>
    `<button class="step two${m.month === current ? ' current' : ''}" data-month="${m.month}" aria-pressed="${m === sel}" aria-label="${monthYear(m.month)}, ${m.empty ? 'no files' : `income ${brl(m.income)}, expenses ${brl(m.expenses)}`}">
      <span class="bars">${m.empty ? '<em>No files</em>' : bar('in', m.income) + bar('out', m.expenses)}</span><span class="name">${monthShort(m.month)}${m.month % 12 === 0 ? `<small>${yearOf(m.month)}</small>` : ''}</span></button>`).join('')}<i class="gap"></i></section>`;
}

function facts(m) {
  const missing = m.gaps.length ? `<div class="gaps"><p>${m.gaps.map(esc).join('<br>')}</p><button class="link" data-attach>Attach file</button></div>` : '';
  return m.empty ? missing : `<dl class="facts"><div class="key"><dt>Balance</dt><dd class="${m.balance > 0 ? 'up' : ''}">${brl(m.balance)}</dd></div></dl>${missing}`;
}

function list(m) {
  if (m.empty) return '';
  // Left out by the app: together at the end. Left out by the person: grey, in their place.
  const auto = m.entries.filter(e => e.reason && e.off), main = m.entries.filter(e => !auto.includes(e));
  const off = main.filter(e => e.off).length, n = main.length - off;
  const groups = grouped(main), options = sortsFor(state.settings.group.by);
  const show = list => sorted(list, options, 'flowSort').map(row).join('');
  return `<section><div class="group"><h3>${count(n)}${off ? `, ${off} ignored` : ''}</h3><button class="link" data-all></button></div>
    ${control('Group by', groupings, 'group')}${control('Sort by', options, 'flowSort')}
    ${state.settings.group.by === 'category' && !main.some(e => categoryOf(state, e)) ? `<p class="tip">Tap the + beside an entry to give it a category. Others with the same name follow.</p>` : ''}
    <div class="groups">${groups.map(g => group(g.key, `${g.sign || ''}`, g.title, count(g.entries.length), g, shares(g, m), show(g.entries))).join('')}
    ${auto.length ? group('auto', '', 'Not counted', `${count(auto.length)}, to avoid counting money twice`, null, '', show(auto)) : ''}</div></section>`;
}
const count = n => `${n} ${n === 1 ? 'entry' : 'entries'}`;

function grouped(entries) {
  const { by, dir } = state.settings.group, map = new Map(), sgn = dir === 'asc' ? 1 : -1;
  for (const e of entries) {
    const key = by === 'day' ? e.day : categoryOf(state, e)?.id || '';
    map.set(key, [...(map.get(key) || []), e]);
  }
  const groups = [...map].map(([key, list]) => {
    const c = by === 'category' ? state.categories.find(x => x.id === key) : null;
    return { key, entries: list, ...totals(list), title: by === 'day' ? `${weekday(key).slice(0, 3)}, ${dayMonth(key)}` : c ? c.name : 'Uncategorized', sign: by !== 'category' ? '' : c ? sign(c) : '<span class="tile none"></span>' };
  });
  // Days in order; categories by size, with uncategorized always at the end.
  return groups.sort(by === 'day' ? (a, b) => sgn * (a.key < b.key ? -1 : 1) : (a, b) => !a.key - !b.key || sgn * (Math.abs(a.balance) - Math.abs(b.balance)));
}

/** How much of the month's expenses and income a group is. */
function shares(g, m) {
  const bar = (kind, part, whole, word) => {
    if (part <= 0 || whole <= 0) return '';
    const p = part / whole * 100, text = p < 1 ? 'under 1%' : `${Math.round(p)}%`;
    return `<span class="share ${kind}"><span><i style="width:${Math.min(100, p).toFixed(1)}%"></i></span><small>${text} of ${word}</small></span>`;
  };
  return bar('out', g.expenses, m.expenses, 'expenses') + bar('in', g.income, m.income, 'income');
}

function group(key, mark, title, about, sums, bars, rows) {
  const open = isOpen(key), id = `g-${esc(key || 'none')}`;
  const value = sums ? `<span class="v${sums.balance > 0 ? ' plus' : ''}">${sums.balance > 0 ? '+' : ''}${brl(sums.balance)}</span>` : '';
  return `<section class="grp"><h4><button class="ghead" data-group-key="${esc(key)}" aria-expanded="${open}" aria-controls="${id}">${mark}
    <span class="gmain"><span class="r"><b>${esc(title)}</b>${value}</span><small>${about}</small>${bars}</span>${icon.fold}</button></h4>
    <div class="gbody" id="${id}"${open ? '' : ' hidden'}>${rows}</div></section>`;
}

/** Groups open and close in place, so nothing else on the screen moves. */
function wireGroups(el) {
  const heads = [...el.querySelectorAll('.ghead')], all = el.querySelector('[data-all]');
  const paint = () => {
    for (const h of heads) {
      const open = isOpen(h.dataset.groupKey);
      h.setAttribute('aria-expanded', open);
      h.closest('.grp').querySelector('.gbody').hidden = !open;
    }
    all.textContent = heads.every(h => isOpen(h.dataset.groupKey)) ? 'Collapse all' : 'Expand all';
  };
  heads.forEach(h => { h.onclick = () => {
    const key = h.dataset.groupKey, box = h.closest('.grp'), view = document.getElementById('view');
    if (except.has(key)) except.delete(key); else except.add(key);
    paint();
    // Closing from a heading stuck to the top: stay on that group instead of jumping past it.
    if (box.getBoundingClientRect().top < view.getBoundingClientRect().top) box.scrollIntoView({ block: 'start' });
  }; });
  all.onclick = () => { allOpen = !heads.every(h => isOpen(h.dataset.groupKey)); except.clear(); paint(); };
  paint();
}

function row(e) {
  const name = esc(nameOf(state, e)), out = e.flow === 'out', value = `${out ? '' : '+'}${brl(e.cents)}`, byDay = state.settings.group.by === 'day';
  const about = [byDay ? '' : dayMonth(e.day), e.flow === 'refund' ? 'Refund' : '', e.type && e.type !== e.raw ? e.type : e.type ? e.place || e.src.name : e.src.name, e.holder, e.total ? `${e.current} of ${e.total}` : ''].filter(Boolean).join(', ');
  return `<div class="item slim${e.off ? ' off' : ''}">${tile(e)}<button class="body" data-id="${esc(e.id)}" aria-label="${name}, ${value}, ${esc(about)}${e.off ? ', not counted' : ''}">
    <div class="r"><div class="n"><span>${name}</span></div><div class="v${out ? '' : ' plus'}">${value}</div></div>${original(e)}
    <div class="s">${esc(e.off && e.reason ? `${byDay ? '' : `${dayMonth(e.day)}, `}${e.reason}` : about)}</div></button></div>`;
}
