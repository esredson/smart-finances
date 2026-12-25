// The top of a screen: its title and the button for files, which turns into the alert when one is needed.
import { pending } from './store.js';
import { esc, icon } from './ui.js';
import { openFiles } from './files.js';

export function header(title) {
  const late = pending();
  return `<header class="head"><h1>${esc(title)}</h1>${late.length
    ? `<button class="slot due">${icon.alert}Attach ${late.length === 1 ? esc(late[0].src.name) : `${late.length} files`}</button>`
    : `<button class="slot" aria-label="Files and closing dates">${icon.files}</button>`}</header>`;
}
export const wireHeader = el => { el.querySelector('.slot').onclick = openFiles; };
