import { state, save, replace, defaults, latest, reminderText } from '../store.js';
import { phone } from '../bridge.js';
import { addDays } from '../dates.js';
import { sources, source, badge } from '../sources.js';
import { esc, icon, openSheet, closeSheet, toast } from '../ui.js';
import { exportBackup, importBackup } from '../backup.js';

export const settings = {
  id: 'settings', label: 'Settings', icon: icon.settings,
  render(el, { restart, refresh }) {
    const about = s => {
      const { due, edited } = state.sources[s.id];
      if (!s.parse) return 'Coming later';
      return !due ? 'Not set' : edited ? 'Set by you' : 'From statement';
    };
    el.innerHTML = `<header class="head"><h1>Settings</h1></header><div class="set">
      <h2>Next due dates</h2>
      ${sources.map(s => `<label class="row">${badge(s.id, 24)}<div>${esc(s.name)}<small>${about(s)}</small></div><input type="date" data-due="${s.id}" value="${state.sources[s.id].due || ''}"${latest(s.id) ? ` min="${addDays(latest(s.id).closing, 1)}"` : ''}></label>`).join('')}
      <p class="note">The due date is the day a statement closes. If its file isn’t attached, you’re reminded at 9 am on the day after. Files marked “Coming later” can’t be read yet, so they have no reminders.</p>
      ${phone.canNotify() ? '<button class="row" id="test"><div>Send a test notification</div></button>'
        : '<button class="row" id="allow"><div>Turn on notifications<small>They’re off, so reminders only show inside the app</small></div></button>'}
      <h2>Backup</h2>
      <button class="row" id="export"><div>Export backup<small>Saves your statements, names and settings to a file</small></div></button>
      <button class="row" id="import"><div>Import backup<small>Replaces everything in the app with a backup file</small></div></button>
      <p class="note">Everything is saved on this phone as you go. The app has no internet access.</p>
      <button class="btn bad" id="erase">Erase everything</button></div>`;

    el.querySelectorAll('[data-due]').forEach(n => { n.onchange = () => {
      const id = n.dataset.due, last = latest(id), v = n.value;
      if (v && last && v <= last.closing) { refresh(); return; }
      state.sources[id] = v ? { due: v, edited: !last || v !== last.nextClosing } : { due: last ? last.nextClosing : null, edited: false };
      save(); refresh(); toast(v ? 'Due date saved' : last ? 'Using the date on your statement' : 'Due date removed');
    }; });
    const on = (id, fn) => { const n = el.querySelector('#' + id); if (n) n.onclick = fn; };
    on('test', () => { phone.testNotification(...reminderText(source('card_bb').name)); toast('Test sent. Check your notifications.'); });
    on('allow', () => phone.askToNotify());
    on('export', exportBackup);
    on('import', importBackup);
    on('erase', () => openSheet(`<h2>Erase everything?</h2><p>Your statements, the names you gave to purchases and your settings will be removed from this phone. To keep a copy, export a backup first.</p>
      <div class="acts"><button type="button" class="btn" data-do="close">Keep my data</button><button type="button" class="btn bad" data-do="erase">Erase everything</button></div>`,
      { erase: () => { replace(defaults()); closeSheet(); restart(); toast('Everything erased'); } }, 'Erase everything'));
  },
};
