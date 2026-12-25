// Income and expenses, month by month, from every attached file.
import { state } from '../store.js';
import { cashFlow, cardStatements, nameOf, brl, compact } from '../model.js';
import { todayIso, monthOf, monthShort, monthYear, yearOf, dayMonth } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { sortControl, wireSort, sorted } from '../sort.js';
import { openEntry } from '../entry.js';
import { attach } from '../attach.js';

let selected = null, open = false;
const slide = slider();
const sorts = {
  date: { label: 'Date', hint: 'date', first: 'desc', value: e => e.date },
  value: { label: 'Value', hint: 'value', first: 'desc', value: e => e.cents },
};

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
      wireSort(el, sorts, 'flowSort', refresh);
      el.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => {
        const e = m.entries.find(x => x.id === b.dataset.id);
        openEntry(e, { month: m.month, others: m.entries, src: e.src.id, refresh });
      }; });
      const auto = el.querySelector('details'); if (auto) auto.ontoggle = () => { open = auto.open; };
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
  // Left out by the app: at the end and folded. Left out by the person: grey, in their place.
  const auto = m.entries.filter(e => e.reason && e.off), main = m.entries.filter(e => !auto.includes(e));
  const off = main.filter(e => e.off).length, n = main.length - off;
  return `<section><h3 class="group">${n} ${n === 1 ? 'entry' : 'entries'} in ${monthYear(m.month)}${off ? `, ${off} ignored` : ''}</h3>
    ${sortControl(sorts, 'flowSort')}${sorted(main, sorts, 'flowSort').map(e => row(e, m)).join('')}
    ${auto.length ? `<details${open ? ' open' : ''}><summary>${auto.length} not counted, to avoid counting money twice${icon.down}</summary>${sorted(auto, sorts, 'flowSort').map(e => row(e, m)).join('')}</details>` : ''}</section>`;
}

function row(e, m) {
  const name = esc(nameOf(state, e, m.month)), out = e.flow === 'out', value = `${out ? '' : '+'}${brl(e.cents)}`;
  const about = [dayMonth(e.date), e.flow === 'refund' ? 'Refund' : '', e.type && e.type !== e.raw ? e.type : e.type ? e.place || e.src.name : e.src.name, e.holder, e.total ? `${e.current} of ${e.total}` : ''].filter(Boolean).join(', ');
  return `<button class="item slim${e.off ? ' off' : ''}" data-id="${esc(e.id)}" aria-label="${name}, ${value}, ${esc(about)}${e.off ? ', not counted' : ''}">
    <div class="r"><div class="n"><span>${name}</span>${icon.pencil}</div><div class="v${out ? '' : ' plus'}">${value}</div></div>
    <div class="s">${esc(e.off && e.reason ? `${dayMonth(e.date)}, ${e.reason}` : about)}</div></button>`;
}
