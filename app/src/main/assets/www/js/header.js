// The top of the main screen: search, the sign of Google Drive if it's connected, the files, which turn into an alert
// when one is needed, and the settings.
import { pending } from './store.js';
import { esc, icon } from './ui.js';
import { openFiles } from './files.js';
import { button, wireSync } from './sync/sync.js';

/** search: with a button to search the screen. */
export function header(title, search = false) {
  const late = pending();
  return `<header class="head"><h1>${esc(title)}</h1><div class="heads">${search ? `<button class="findbtn" aria-label="Search">${icon.search}</button>` : ''}${button()}${late.length
    ? `<button class="slot due" aria-label="Attach ${late.length === 1 ? esc(late[0].src.name) : `${late.length} files`}">${icon.clip}<span>Attach</span></button>`
    : `<button class="slot" aria-label="Files and closing dates">${icon.clip}</button>`}<button class="gear" aria-label="Settings">${icon.settings}</button></div></header>`;
}
export function wireHeader(el, { onSearch, go }) {
  el.querySelector('.gear').onclick = () => go('settings');
  el.querySelector('.slot').onclick = openFiles;
  if (onSearch) el.querySelector('.findbtn').onclick = onSearch;
  wireSync(el);
}
