// Searching a screen: the header turns into a box, and what's found takes the place of the screen until it's closed.
import { state } from './store.js';
import { nameOf } from './model.js';
import { esc, icon } from './ui.js';

const LIMIT = 150;
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * What a search looks for: every word in the name the person gave or in the original one, or a value.
 * Values match from their first digit, so "45,9" finds 45.90 and "1.234" finds 1,234.00. Commas and points are the same.
 */
export function matcher(text) {
  const words = plain(text).split(/\s+/).filter(Boolean), s = text.replace(/R\$|\s|[-+−]/gi, '');
  let value = null;
  if (/^\d[\d.,]*$/.test(s)) {
    const [, whole, cents] = s.match(/^(.*?)(?:[.,](\d{0,2}))?$/);
    value = whole.replace(/[.,]/g, '') + (cents === undefined ? '' : `.${cents}`);
  }
  return (e, amounts) => {
    if (!words.length) return false;
    if (value !== null && amounts.some(c => (c / 100).toFixed(2).startsWith(value))) return true;
    const name = plain(`${nameOf(state, e)} ${e.raw}`);
    return words.every(w => name.includes(w));
  };
}

/** One for each screen. It remembers what was typed while the screen is drawn again. */
export function search() {
  let text = null, top = 0;
  const view = () => document.getElementById('view');
  return {
    get on() { return text !== null; },
    open(refresh) { top = view().scrollTop; text = ''; refresh(); view().scrollTop = 0; document.getElementById('find').focus(); },
    /** Returns whether there was something to close. */
    close(refresh) { if (text === null) return false; text = null; refresh(); view().scrollTop = top; return true; },
    reset() { text = null; },
    /** find(match) returns { html, count, about }. wire(box) makes it work. */
    render(el, { refresh, hint, find, wire }) {
      el.innerHTML = `<header class="head finding"><button class="round" id="done" aria-label="Close search">${icon.left}</button>
        <input id="find" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Name or value" aria-label="Search by name or value" value="${esc(text)}">
        <button class="round" id="clear" aria-label="Clear">${icon.remove}</button></header><div id="found"></div>`;
      const box = el.querySelector('#found'), input = el.querySelector('#find'), clear = el.querySelector('#clear');
      const show = () => {
        clear.hidden = !text;
        if (!text.trim()) { box.innerHTML = `<p class="tip">${hint}</p>`; return; }
        const { html, count, about } = find(matcher(text), LIMIT);
        box.innerHTML = count ? `<p class="tip" role="status">${about}${count > LIMIT ? `. Showing the first ${LIMIT}: type more to narrow it down` : ''}</p>${html}` : `<p class="tip" role="status">Nothing found for “${esc(text.trim())}”.</p>`;
        wire(box);
      };
      input.oninput = () => { text = input.value; view().scrollTop = 0; show(); };
      input.onkeydown = e => { if (e.key === 'Enter') input.blur(); }; // hides the keyboard
      clear.onclick = () => { input.value = text = ''; show(); input.focus(); };
      el.querySelector('#done').onclick = () => this.close(refresh);
      show();
    },
  };
}
