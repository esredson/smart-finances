// Finding entries: the header turns into a box, and the buttons beside it go from one entry found to the next,
// in any month, without leaving the list.
import { state } from './store.js';
import { nameOf } from './model.js';
import { monthLong, monthYear, parts } from './dates.js';
import { esc, icon } from './ui.js';

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** 0 to 11 for "nov", "novem" or "november", or -1. */
const monthNamed = w => (w.length < 3 ? -1 : Array.from({ length: 12 }, (_, i) => monthLong(i).toLowerCase()).findIndex(m => m.startsWith(w)));

/**
 * What to look for. A date can be "6 Nov", "Nov 6", "6/11" or "Nov 2026", with or without the year. Of what's left, each word
 * has to be in the name the person gave or the original one, or be a value or a month.
 * Values match from their first digit, so "45,9" finds 45.90 and "1.234" finds 1,234.00. Commas and points are the same.
 */
export function matcher(text) {
  let rest = ` ${plain(text).replace(/r\$/g, ' ').replace(/\s+/g, ' ').trim()} `, when = null;
  const take = (pattern, read) => {
    const found = !when && rest.match(pattern), date = found && read(found);
    if (!date || date.m < 0 || date.m > 11 || date.d < 1 || date.d > 31) return;
    when = date; rest = rest.replace(found[0], ' ');
  };
  const year = y => (y ? 2000 + y % 100 : undefined);
  take(/ (\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?= )/, ([, d, m, y]) => ({ d: +d, m: m - 1, y: year(y) }));
  take(/ (\d{1,2}) ?([a-z]{3,9})\.?(?: (\d{4}))?(?= )/, ([, d, m, y]) => ({ d: +d, m: monthNamed(m), y: year(y) }));
  take(/ ([a-z]{3,9})\.? (\d{1,2})(?: (\d{4}))?(?= )/, ([, m, d, y]) => ({ d: +d, m: monthNamed(m), y: year(y) }));
  take(/ ([a-z]{3,9})\.? (\d{4})(?= )/, ([, m, y]) => ({ m: monthNamed(m), y: year(y) }));

  const words = rest.split(' ').filter(Boolean).map(word => {
    const s = word.replace(/^[-+−]/, '');
    let value = null;
    if (/^\d[\d.,]*$/.test(s)) {
      const [, whole, cents] = s.match(/^(.*?)(?:[.,](\d{0,2}))?$/);
      value = whole.replace(/[.,]/g, '') + (cents === undefined ? '' : `.${cents}`);
    }
    return { word, value, month: monthNamed(word) };
  });
  return (e, amounts) => {
    if (!when && !words.length) return false;
    const [y, m, d] = parts(e.date), name = plain(`${nameOf(state, e)} ${e.raw}`);
    if (when && (when.m !== m - 1 || (when.d && when.d !== d) || (when.y && when.y !== y))) return false;
    return words.every(w => name.includes(w.word) || w.month === m - 1 || (w.value !== null && amounts.some(c => (c / 100).toFixed(2).startsWith(w.value))));
  };
}

const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** It remembers what was typed, and which entry is the current one, while the screen is drawn again. */
export function search() {
  let text = null, hits = [], index = -1; // index: a whole number, or a half if the current one isn't found anymore
  const at = () => hits[index], same = (a, b) => a.id === b.id && a.month === b.month;
  const items = () => [...document.querySelectorAll('.item [data-id]')].map(b => ({ b, id: b.dataset.id, month: +b.dataset.in }));
  const itemOf = e => e && items().find(x => same(x, e))?.b.parentNode;
  function mark() {
    for (const x of items()) { const item = x.b.parentNode; item.classList.toggle('match', hits.some(h => same(h, x))); item.classList.toggle('hit', !!at() && same(at(), x)); }
    const say = !text.trim() ? 'Like “market”, “45.90” or “6 Nov”' : !hits.length ? 'Nothing found' : !at() ? `${hits.length} found` : `${index + 1} of ${hits.length}, ${monthYear(at().month)}`;
    document.getElementById('said').textContent = say;
    document.querySelectorAll('.finding .go').forEach(b => { b.disabled = !hits.length; });
  }
  return {
    get on() { return text !== null; },
    open(refresh) { text = ''; hits = []; index = -1; refresh(); document.getElementById('find').focus({ preventScroll: true }); },
    /** Stays where the search led to. Returns whether there was something to close. */
    close(refresh) {
      if (text === null) return false;
      const last = at();
      text = null; hits = []; index = -1; refresh();
      itemOf(last)?.classList.add('lit');
      return true;
    },
    reset() { text = null; hits = []; index = -1; },
    header: () => `<header class="head finding"><button class="round" id="done" aria-label="Close search">${icon.left}</button>
      <div><input id="find" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Name, value or date" aria-label="Search by name, value or date" aria-describedby="said" value="${esc(text)}"><p id="said" role="status"></p></div>
      <button class="round go" data-step="-1" aria-label="Previous">${icon.up}</button><button class="round go" data-step="1" aria-label="Next">${icon.down}</button></header>`,
    /**
     * find(match): what matches, in the order of the list. month(): the one on screen. show(month): draws another one.
     */
    wire(el, { refresh, find, month, show }) {
      const input = el.querySelector('#find');
      const look = () => { hits = text.trim() ? find(matcher(text)) : []; };
      function go(to) {
        index = to;
        const e = at();
        if (!e) { mark(); return; }
        const other = e.month !== month();
        if (other) show(e.month);
        mark();
        // Far away it goes straight there, instead of rushing past everything in between.
        const item = itemOf(e), far = Math.abs(item.getBoundingClientRect().top - innerHeight / 2) > innerHeight * 1.5;
        item.scrollIntoView({ block: 'center', behavior: other || far ? 'auto' : smooth() });
      }
      let timer;
      input.oninput = () => {
        text = input.value;
        clearTimeout(timer);
        // After a pause in typing, so the list doesn't jump at every letter.
        timer = setTimeout(() => {
          if (text === null || !input.isConnected) return;
          const now = at();
          look();
          const kept = now ? hits.findIndex(h => same(h, now)) : -1, here = hits.findIndex(h => h.month === month()), older = hits.findIndex(h => h.month < month());
          go(kept >= 0 ? kept : here >= 0 ? here : older >= 0 ? older : hits.length ? 0 : -1);
        }, 250);
      };
      input.onkeydown = e => { if (e.key === 'Enter') input.blur(); }; // hides the keyboard
      el.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => {
        const step = +b.dataset.step, n = hits.length, next = Number.isInteger(index) ? index + step : index + step / 2;
        go((next + n) % n);
      }; });
      el.querySelector('#done').onclick = () => this.close(refresh);
      // Drawn again after a change, like a new name: the current one may not match anymore.
      const now = at(), was = index;
      look();
      index = now ? hits.findIndex(h => same(h, now)) : -1;
      if (now && index < 0) index = hits.length ? Math.min(was, hits.length) - 0.5 : -1;
      mark();
    },
  };
}
