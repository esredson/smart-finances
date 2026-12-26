import { state, replace, defaults, reminderText } from '../store.js';
import { phone } from '../bridge.js';
import { source } from '../sources.js';
import { icon, openSheet, closeSheet, toast } from '../ui.js';
import { manageCategories } from '../categories.js';
import { exportBackup, importBackup } from '../backup.js';

export const settings = {
  id: 'settings', label: 'Settings', icon: icon.settings,
  render(el, { restart, refresh }) {
    el.innerHTML = `<header class="head"><h1>Settings</h1></header><div class="set">
      <button class="row" id="categories"><div>Categories<small>${state.categories.length ? `${state.categories.length} created` : 'Create categories and choose their icons'}</small></div>${icon.chevron}</button>
      <h2>Reminders</h2>
      <p class="note">If a file isn’t attached, you’re reminded at 9 am on the day after it closes. Cartão BB closing dates come from your last statement. The Extratos close on the last day of the month.</p>
      ${phone.canNotify() ? '<button class="row" id="test"><div>Send a test notification</div></button>'
        : '<button class="row" id="allow"><div>Turn on notifications<small>They’re off, so reminders only show inside the app</small></div></button>'}
      <h2>Backup</h2>
      <button class="row" id="export"><div>Export backup<small>Saves your files, names, categories and settings to one file</small></div></button>
      <button class="row" id="import"><div>Import backup<small>Replaces everything in the app with a backup file</small></div></button>
      <p class="note">Everything is saved on this phone as you go. The app has no internet access.</p>
      <button class="btn bad" id="erase">Erase everything</button></div>`;

    const on = (id, fn) => { const n = el.querySelector('#' + id); if (n) n.onclick = fn; };
    on('categories', () => manageCategories(refresh));
    on('test', () => { phone.testNotification(...reminderText(source('card_bb').name)); toast('Test sent. Check your notifications.'); });
    on('allow', () => phone.askToNotify());
    on('export', exportBackup);
    on('import', importBackup);
    on('erase', () => openSheet(`<h2>Erase everything?</h2><p>Your files, names, categories, ignored entries and settings will be removed from this phone. To keep a copy, export a backup first.</p>
      <div class="acts"><button type="button" class="btn" data-do="close">Keep my data</button><button type="button" class="btn bad" data-do="erase">Erase everything</button></div>`,
      { erase: () => { replace(defaults()); closeSheet(); restart(); toast('Everything erased'); } }, 'Erase everything'));
  },
};
