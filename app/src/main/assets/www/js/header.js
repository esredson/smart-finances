// The top of a screen: its title, the sign of Google Drive if it's connected, and the button for files, which turns into the alert when one is needed.
import { pending } from './store.js';
import { esc, icon } from './ui.js';
import { openFiles } from './files.js';
import { button, wireSync } from './sync/sync.js';

export function header(title) {
  const late = pending();
  return `<header class="head"><h1>${esc(title)}</h1><div class="heads">${button()}${late.length
    ? `<button class="slot due">${icon.clip}Attach<span class="what">${late.length === 1 ? esc(late[0].src.name) : `${late.length} files`}</span></button>`
    : `<button class="slot" aria-label="Files and closing dates">${icon.clip}</button>`}</div></header>`;
}
export const wireHeader = el => { el.querySelector('.slot').onclick = openFiles; wireSync(el); };
