import { state, replace, defaults, reminderText } from '../store.js';
import { phone } from '../bridge.js';
import { source } from '../sources.js';
import { esc, icon, openSheet, closeSheet, toast } from '../ui.js';
import { manageCategories } from '../categories.js';
import { manageNames, manageIgnored, namesText, ignoredText } from '../names.js';
import { exportBackup, importBackup } from '../backup.js';
import * as drive from '../sync/sync.js';

function driveSection() {
  if (!drive.available) return '';
  const d = drive.details();
  return `<h2>Google Drive</h2>${drive.connected() ? `
      <button class="row" id="status"><div>${esc(d.email || d.name)}<small>${esc(drive.statusText())}</small></div>${icon.chevron}</button>
      <button class="row" id="stop"><div>Stop syncing</div></button>` : `
      <button class="row" id="start"><div>Start syncing<small>Choose a folder to keep your data in. Share that folder to use the app with someone else.</small></div></button>
      <button class="row" id="join"><div>Join shared data<small>Choose the file “Smart Finances data” in a folder shared with you</small></div></button>`}`;
}

export const settings = {
  id: 'settings',
  render(el, { restart, refresh, go }) {
    el.innerHTML = `<header class="head sub"><button class="round" id="back" aria-label="Back">${icon.left}</button><h1>Settings</h1></header><div class="set">
      <button class="row" id="categories"><div>Categories<small>${state.categories.length ? `${state.categories.length} created` : 'Create categories and choose their icons'}</small></div>${icon.chevron}</button>
      <button class="row" id="given"><div>Names<small>${namesText()}</small></div>${icon.chevron}</button>
      <button class="row" id="left"><div>Ignored entries<small>${ignoredText()}</small></div>${icon.chevron}</button>
      ${driveSection()}
      <h2>Reminders</h2>
      <p class="note">If a file isn’t attached, you’re reminded at 9 am on the day after it closes. Cartão BB closing dates come from your last statement. The Extratos close on the last day of the month.</p>
      ${phone.canNotify() ? '<button class="row" id="test"><div>Send a test notification</div></button>'
        : '<button class="row" id="allow"><div>Turn on notifications<small>They’re off, so reminders only show inside the app</small></div></button>'}
      <h2>Backup</h2>
      <button class="row" id="export"><div>Export backup<small>Saves your files, names, categories and settings to one file</small></div></button>
      <button class="row" id="import"><div>Import backup<small>Replaces everything in the app with a backup file</small></div></button>
      <p class="note">Everything is saved on this phone as you go. ${drive.available ? 'The app only goes online to sync with Google Drive, if you connect it.' : 'The app doesn’t send anything to the internet.'}</p>
      <button class="btn bad" id="erase">Erase everything</button></div>`;

    const on = (id, fn) => { const n = el.querySelector('#' + id); if (n) n.onclick = fn; };
    on('back', () => go('cashflow'));
    on('categories', () => manageCategories(refresh));
    on('given', () => manageNames(refresh));
    on('left', () => manageIgnored(refresh));
    on('start', () => drive.connect('start'));
    on('join', () => drive.connect('join'));
    on('status', drive.openStatus);
    on('stop', () => openSheet(`<h2>Stop syncing?</h2><p>Your data stays on this phone and in Google Drive, but changes won’t go from one to the other.</p>
      <div class="acts"><button type="button" class="btn" data-do="close">Keep syncing</button><button type="button" class="btn bad" data-do="stop">Stop syncing</button></div>`,
      { stop: () => { drive.disconnect(); closeSheet(); refresh(); } }, 'Stop syncing'));
    const line = el.querySelector('#status small');
    if (line) document.addEventListener('syncstatus', function update() { if (line.isConnected) line.textContent = drive.statusText(); else document.removeEventListener('syncstatus', update); });
    on('test', () => { phone.testNotification(...reminderText(source('card_bb').name)); toast('Test sent. Check your notifications.'); });
    on('allow', () => phone.askToNotify());
    on('export', exportBackup);
    on('import', importBackup);
    on('erase', () => openSheet(`<h2>Erase everything?</h2><p>Your files, names, categories, ignored entries and settings will be removed from this phone. To keep a copy, export a backup first.${drive.connected() ? ' Syncing will stop, and the data in Google Drive stays as it is.' : ''}</p>
      <div class="acts"><button type="button" class="btn" data-do="close">Keep my data</button><button type="button" class="btn bad" data-do="erase">Erase everything</button></div>`,
      { erase: () => { if (drive.connected()) drive.disconnect(); replace(defaults()); closeSheet(); restart(); toast('Everything erased'); } }, 'Erase everything'));
  },
};
