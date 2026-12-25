import { state, save, pending } from '../store.js';
import { timeline, nameOf, brl, compact } from '../model.js';
import { todayIso, monthShort, monthYear, yearOf, fullDate } from '../dates.js';
import { esc, icon, openSheet, closeSheet, toast } from '../ui.js';
import { attach } from '../attach.js';
import { source } from '../sources.js';
import { openCalendar } from '../calendar.js';

let selected = null; // month number; null means the current month
let slid = null;     // how far the chart has been slid; null centers the current month

// First tap sorts in the order given here; tapping the same one again reverses it.
const sorts = {
  remaining: { label: 'Remaining', hint: 'installments remaining', first: 'asc', value: p => p.total - p.at },
  installment: { label: 'Installment', hint: 'installment value', first: 'desc', value: p => p.cents },
  total: { label: 'Total', hint: 'total purchase value', first: 'desc', value: p => p.cents * p.total },
};

export const installments = {
  id: 'installments', label: 'Installments', icon: icon.steps,
  /** Back to the current month, after the data changes. */
  reset() { selected = null; slid = null; },
  render(el, { refresh }) {
    const { months, current } = timeline(state, todayIso());
    const head = `<header class="head"><h1>Installments</h1>${slot()}</header>`;
    if (!months.length) {
      el.innerHTML = `${head}<section class="empty"><h2>Attach your first statement</h2><p>Choose a Cartão BB statement in PDF. It’s read here, on your phone.</p><button class="btn" id="first">${icon.file}Attach statement</button></section>`;
      el.querySelector('#first').onclick = () => attach();
    } else {
      const m = months.find(x => x.month === selected) || months.find(x => x.month === current);
      el.innerHTML = head + monthBlock(m) + chart(months, m, current) + facts(m) + list(m);
      slide(el.querySelector('.chart'));
      el.querySelectorAll('[data-month]').forEach(b => { b.onclick = () => {
        selected = +b.dataset.month; refresh();
        const now = document.querySelector(`[data-month="${selected}"]`);
        now.focus({ preventScroll: true }); now.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
      }; });
      el.querySelectorAll('[data-sort]').forEach(b => { b.onclick = () => {
        const by = b.dataset.sort, now = state.settings.sort;
        state.settings.sort = { by, dir: now.by !== by ? sorts[by].first : now.dir === 'asc' ? 'desc' : 'asc' };
        save(); refresh(); document.querySelector(`[data-sort="${by}"]`).focus({ preventScroll: true });
      }; });
      el.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => rename(m.active.find(p => p.id === b.dataset.id), refresh); });
    }
    el.querySelector('.slot').onclick = () => openCalendar();
  },
};

// The calendar button and the alert share this one place.
function slot() {
  const late = pending();
  return late.length
    ? `<button class="slot due">${icon.alert}Attach ${late.length === 1 ? esc(source(late[0].id).name) : `${late.length} files`}</button>`
    : `<button class="slot" aria-label="Calendar of closing dates">${icon.calendar}</button>`;
}

function monthBlock(m) {
  return `<section class="month" aria-live="polite"><div class="sum">${brl(m.total)}</div><h2>${monthYear(m.month)}</h2></section>`;
}

function chart(months, sel, current) {
  const max = Math.max(1, ...months.map(m => m.total));
  return `<section class="chart" aria-label="Installments per month"><i class="gap"></i>${months.map(m =>
    `<button class="step${m.past ? ' past' : ''}${m.month === current ? ' current' : ''}" data-month="${m.month}" aria-pressed="${m === sel}" aria-label="${monthYear(m.month)}, ${brl(m.total)}"><b>${compact(m.total)}</b><i style="height:${(m.total / max * 150).toFixed(1)}px"></i><span>${monthShort(m.month)}${m.month % 12 === 0 ? `<small>${yearOf(m.month)}</small>` : ''}</span></button>`).join('')}<i class="gap"></i></section>`;
}

/** Centers the current month, or keeps the chart where it was slid to. */
function slide(el) {
  const now = el.querySelector('.current'), [before, after] = el.querySelectorAll('.gap');
  const half = (el.clientWidth - now.offsetWidth) / 2, start = now.offsetLeft, end = el.scrollWidth - start - now.offsetWidth;
  before.style.width = `${Math.max(0, half - start)}px`;
  after.style.width = `${Math.max(0, half - end)}px`;
  el.scrollLeft = slid === null ? now.offsetLeft - half : slid;
  el.onscroll = () => { slid = el.scrollLeft; };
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
  const { by, dir } = state.settings.sort, { value } = sorts[by], sign = dir === 'asc' ? 1 : -1;
  const ps = m.active.slice().sort((a, b) => sign * (value(a) - value(b)) || b.cents - a.cents);
  const holders = new Set(m.active.map(p => p.holder)).size > 1;
  return `<section><h3 class="group">${ps.length} ${ps.length === 1 ? 'purchase' : 'purchases'} in ${monthYear(m.month)}</h3>
    <div class="sort"><span>Sort by</span><div class="seg">${Object.entries(sorts).map(([id, o]) =>
      `<button data-sort="${id}" aria-pressed="${id === by}" aria-label="Sort by ${o.hint}${id === by ? (dir === 'asc' ? ', lowest first' : ', highest first') : ''}">${o.label}${id === by ? (dir === 'asc' ? icon.up : icon.down) : ''}</button>`).join('')}</div></div>
    ${ps.map(p => row(p, holders, Math.max(...ps.map(x => x.total)))).join('')}</section>`;
}

// Bars have the same size for every purchase: the one with the most installments (`most`) fills the width.
// They are aligned to the right, so the installments still to go line up.
function row(p, holders, most) {
  const left = p.total - p.at, name = esc(nameOf(state, p));
  return `<button class="item" data-id="${esc(p.id)}" aria-label="Rename ${name}, ${brl(p.cents)}, installment ${p.at} of ${p.total}, ${brl(p.cents * p.total)} in total">
    <div class="r"><div class="n"><span>${name}</span>${icon.pencil}</div><div class="v">${brl(p.cents)}</div></div>
    <div class="r s"><span>${p.at} of ${p.total}, ${left ? `${left} to go` : 'last one'}${holders ? `, ${esc(p.holder)}` : ''}</span><span>${brl(p.cents * p.total)} total</span></div>
    <div class="track${most > 24 ? ' tight' : ''}" style="--n:${most};--first:${most - p.total + 1}">${Array.from({ length: p.total }, (_, i) => `<i${i < p.at ? ' class="on"' : ''}></i>`).join('')}</div></button>`;
}

function rename(p, refresh) {
  const custom = state.names[p.id];
  const form = openSheet(`<label for="name">Name this purchase</label>
    <input class="field" id="name" value="${esc(nameOf(state, p))}" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
    <p>Used in every month of this purchase.</p>
    <div class="acts ${custom ? 'two' : ''}">${custom ? '<button type="button" class="btn soft" data-do="reset">Undo rename</button>' : ''}<button class="btn">Save name</button></div>
    <dl class="more"><div><dt>On the statement</dt><dd>${esc(p.raw)}${p.place ? `, ${esc(p.place)}` : ''}</dd></div>
      <div><dt>Bought</dt><dd>${fullDate(p.date)}</dd></div>
      <div><dt>Card</dt><dd>${esc(p.holder)}, ending ${esc(p.card)}</dd></div>
      <div><dt>Full price</dt><dd>${p.total} × ${brl(p.cents)} = ${brl(p.cents * p.total)}</dd></div></dl>`, {
    submit: f => {
      const v = f.querySelector('#name').value.trim();
      if (!v || v === p.raw) delete state.names[p.id]; else state.names[p.id] = v;
      done(v && v !== p.raw ? 'Name saved' : 'Using the statement name');
    },
    reset: () => { delete state.names[p.id]; done('Using the statement name'); },
  }, 'Rename purchase');
  const done = text => { save(); closeSheet(); refresh(); toast(text); };
  const input = form.querySelector('#name');
  input.focus(); input.select();
}
