// The top of a screen: its title, the sign of Google Drive if it's connected, and the button for files, which turns into the alert when one is needed.
import { pending } from './store.js';
import { esc, icon } from './ui.js';
import { openFiles } from './files.js';
import { button, wireSync } from './sync/sync.js';

/** search: with a button to search the screen. */
export function header(title, search = false) {
  const late = pending();
  return `<header class="head"><h1>${esc(title)}</h1><div class="heads">${search ? `<button class="findbtn" aria-label="Search">${icon.search}</button>` : ''}${button()}${late.length
    ? `<button class="slot due">${icon.clip}Attach<span class="what">${late.length === 1 ? esc(late[0].src.name) : `${late.length} files`}</span></button>`
    : `<button class="slot" aria-label="Files and closing dates">${icon.clip}</button>`}</div></header>`;
}
export function wireHeader(el, onSearch) {
  el.querySelector('.slot').onclick = openFiles;
  if (onSearch) el.querySelector('.findbtn').onclick = onSearch;
  wireSync(el);
}
