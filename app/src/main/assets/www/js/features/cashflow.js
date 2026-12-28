// Income and expenses, month by month, from every attached file and what was added by hand. It can also show only the
// card's installments, in every month they have.
import { state } from '../store.js';
import { cashFlow, installments, totals, cardStatements, nameOf, categoryOf, brl, compact } from '../model.js';
import { todayIso, monthOf, monthShort, monthYear, yearOf, dayMonth } from '../dates.js';
import { esc, icon } from '../ui.js';
import { header, wireHeader } from '../header.js';
import { slider, pickMonth } from '../chart.js';
import { openEntry, original } from '../entry.js';
import { sign } from '../categories.js';
import { categoryChart, ranked } from '../breakdown.js';
import { attach } from '../attach.js';
import { openManual, dayFor } from '../manual.js';
import { search } from '../search.js';

let selected = null, only = false; // only: just the installments
const slide = slider(), finder = search();

export const cashflow = {
  id: 'cashflow',
  reset() { selected = null; slide.reset(); finder.reset(); },
  back: refresh => finder.close(refresh),
  leave: () => finder.reset(),
  render(el, { refresh, go }) {
    const today = todayIso(), now = monthOf(today), months = only ? installments(state, today) : cashFlow(state);
    if (only && !months.length) { only = false; this.render(el, { refresh, go }); return; }
    const changed = month => { selected = month; only = false; refresh(); };
    const add = `<div class="addroom"></div><button class="add" aria-label="Add an entry">${icon.add}</button>`;
    if (!months.length) {
      el.innerHTML = `${header('Smart Finances', 'Finances')}<section class="empty"><h2>See what comes in and goes out</h2><p>${cardStatements(state).length
        ? 'Attach your Cartão BB file again: until now the app only kept its installments. You can also attach your Extratos.'
        : 'Attach a Cartão BB, Extrato BB or Extrato Bradesco file in PDF, or share it with this app from the bank’s. It’s read here, on your phone.'}</p><button class="btn" data-attach>${icon.file}Attach file</button><p>You can also add entries by hand with the + button.</p></section>${add}`;
      el.querySelector('[data-attach]').onclick = attach;
      el.querySelector('.add').onclick = () => openManual(null, today, changed);
      wireHeader(el, { go });
      return;
    }
    const current = (months.find(m => m.month === now) || months[months.length - 1]).month;
    const shown = () => months.find(x => x.month === selected) || months.find(x => x.month === current);
    el.innerHTML = `${finder.on ? finder.header() : header(monthYear(shown().month), `${monthShort(shown().month)} ${yearOf(shown().month)}`, true)}<div id="month"></div>`;
    draw();
    if (finder.on) {
      finder.wire(el, {
        refresh, month: () => shown().month,
        show(month) { selected = month; draw(); el.querySelector('.step[aria-pressed=true]').scrollIntoView({ inline: 'nearest', block: 'nearest' }); },
        // Newest month first, each in the order of its list. What's only estimated isn't on any file.
        find: match => months.slice().reverse().flatMap(m => (m.empty ? [] : sections(m).flatMap(g => g.entries))).filter(e => !e.expected && match(e, only ? [e.cents, e.cents * e.total] : [e.cents])),
      });
    } else wireHeader(el, { onSearch: () => finder.open(refresh), go });

    /** Everything under the header, which a search keeps in place while it goes from month to month. */
    function draw() {
      const m = shown(), box = el.querySelector('#month');
      box.innerHTML = figures(m) + chart(months, m, current) + facts(m) + list(m) + (finder.on ? '' : add);
      slide.attach(box.querySelector('.chart'));
      pickMonth(box, refresh, v => { selected = v; });
      const toggle = box.querySelector('.only');
      if (toggle) toggle.onclick = () => {
        only = !only; selected = m.month; slide.reset(); refresh();
        document.querySelector('.only').focus({ preventScroll: true });
        document.querySelector('.step[aria-pressed=true]').scrollIntoView({ inline: 'nearest', block: 'nearest' });
      };
      box.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => {
        const e = m.entries.find(x => x.id === b.dataset.id);
        if (state.manual[e.id]) openManual(state.manual[e.id], e.date, changed); else openEntry(e, { src: e.src.id, refresh });
      }; });
      box.querySelectorAll('[data-attach]').forEach(b => { b.onclick = attach; });
      if (!m.empty) wireList(box);
      if (!finder.on) box.querySelector('.add').onclick = () => openManual(null, dayFor(m.month), changed);
    }
  },
};

function figures(m) {
  const figure = (kind, t, v) => `<div><dt><i class="dot ${kind}"></i>${t}</dt><dd>${v}</dd></div>`;
  const filter = cardStatements(state).length ? `<button class="only" role="checkbox" aria-checked="${only}"><i>${icon.check}</i>Only installments</button>` : '';
  return `<section class="month"><dl class="pair">${only
    ? figure('out', 'Installments', brl(m.expenses)) + figure('left', 'Left to pay after', brl(m.after))
    : figure('in', 'Income', m.empty || m.forecast ? '–' : brl(m.income)) + figure('out', 'Expenses', m.empty ? '–' : brl(m.expenses))}</dl></section>${filter}`;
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
  const groups = sections(m);
  return `<section id="entries">${categoryChart(groups.filter(g => g.key !== AUTO), m)}
    ${groups.some(g => g.key && g.key !== AUTO) ? '' : '<p class="tip">Tap an entry below to give it a category.</p>'}
    <div class="groups">${groups.map(g => `<section class="grp" data-key="${esc(g.key)}">
      <h3>${g.sign}<span>${esc(g.title)}${g.about ? `<small>${g.about}</small>` : ''}</span>${g.key === AUTO ? '' : `<b${g.balance > 0 ? ' class="up"' : ''} aria-label="Balance ${brl(g.balance)}">${brl(g.balance)}</b>`}</h3>${g.entries.map(row).join('')}</section>`).join('')}</div></section>
    ${finder.on ? '' : `<button class="top" aria-label="Back to the chart">${icon.toTop}</button>`}`;
}

/** A group for each category, in the order of the chart, then the ones without any, and what the app leaves out. Newest first in all. */
const AUTO = 'auto';
function sections(m) {
  const map = new Map(), newest = m.entries.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.cents - a.cents));
  for (const e of newest) { const k = isAuto(e) ? AUTO : categoryOf(state, e)?.id || ''; map.set(k, [...(map.get(k) || []), e]); }
  const heading = k => {
    if (k === AUTO) return { title: 'Not counted', about: 'To avoid counting money twice', sign: '' };
    const c = state.categories.find(x => x.id === k);
    return c ? { title: c.name, sign: sign(c) } : { title: 'Uncategorized', sign: '<span class="tile none"></span>' };
  };
  const groups = [...map].map(([key, entries]) => ({ key, entries, ...totals(entries), ...heading(key) }));
  const order = [...ranked(groups, 'expenses'), ...ranked(groups, 'income'), ...groups], place = g => (g.key === AUTO ? 2 : g.key ? 0 : 1);
  return groups.sort((a, b) => place(a) - place(b) || order.indexOf(a) - order.indexOf(b));
}

function wireList(box) {
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', up = box.querySelector('.top');
  box.querySelectorAll('[data-go-group]').forEach(b => { b.onclick = () => {
    const g = [...box.querySelectorAll('.grp')].find(x => x.dataset.key === b.dataset.goGroup);
    g.scrollIntoView({ block: 'start', behavior: smooth });
    g.classList.remove('found'); void g.offsetWidth; g.classList.add('found');
  }; });
  if (!up) return;
  // The way back, once the chart is out of sight above.
  new IntersectionObserver(([x]) => { up.classList.toggle('on', !x.isIntersecting && x.boundingClientRect.top < 0); }, { root: document.getElementById('view'), rootMargin: '-64px 0px 0px 0px' }).observe(box.querySelector('.breakdown'));
  up.onclick = () => box.querySelector('#entries').scrollIntoView({ block: 'start', behavior: smooth });
}

/** The entry's own date, with its year if it isn't the one of the month it counts in. */
const dated = e => `${dayMonth(e.date)}${yearOf(monthOf(e.date)) === yearOf(e.month) ? '' : ` ${yearOf(monthOf(e.date))}`}`;

function row(e) {
  const name = esc(nameOf(state, e)), out = e.flow === 'out', value = `${out ? '' : '+'}${brl(e.cents)}`, date = dated(e), left = e.total - e.current;
  const about = (only
    ? [date, `${e.current} of ${e.total}`, left ? `${left} to go` : 'last one', e.holder]
    : [date, e.flow === 'refund' ? 'Refund' : '', e.expected ? (e.month < monthOf(todayIso()) ? 'Estimated' : 'Expected') : '', e.src.name, e.type && e.type !== e.raw ? e.type : e.place, e.holder, e.total ? `${e.current} of ${e.total}` : '']).filter(Boolean).join(', ');
  const small = esc(e.off && e.reason ? `${date}, ${e.reason}` : about), full = only ? `${brl(e.cents * e.total)} total` : '';
  return `<div class="item${e.off ? ' off' : ''}"><button class="body" data-id="${esc(e.id)}" data-in="${e.month}" aria-label="${name}, ${value}, ${esc(about)}${full ? `, ${full}` : ''}${e.off ? ', not counted' : ''}">
    <div class="r"><div class="n"><span>${name}</span></div><div class="v${out ? '' : ' plus'}">${value}</div></div>${original(e)}
    ${full ? `<div class="r s"><span>${small}</span><span>${full}</span></div>` : `<div class="s">${small}</div>`}</button></div>`;
}
