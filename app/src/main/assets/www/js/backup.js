// Saving everything to a file and bringing it back.
import { phone } from './bridge.js';
import { clean } from './state.js';
import { replace } from './store.js';
import { fetchPicked } from './attach.js';
import { todayIso } from './dates.js';
import { connected } from './sync/sync.js';
import { openSheet, closeSheet, toast } from './ui.js';

export const exportBackup = () => phone.exportBackup(`Smart Finances backup ${todayIso()}.json`);
export const importBackup = () => phone.pick('backup');
export const onExported = ok => toast(ok ? 'Backup exported' : 'Backup not exported. Try another folder.');

export async function onBackup(done) {
  let next;
  try { next = clean(JSON.parse(new TextDecoder().decode((await fetchPicked()).bytes))); }
  catch {
    openSheet(`<h2>Backup not imported</h2><p>This isn’t a Smart Finances backup, or it’s damaged. Your data hasn’t changed.</p>
      <div class="acts"><button type="button" class="btn" data-do="again">Choose another file</button><button type="button" class="btn soft" data-do="close">Close</button></div>`,
      { again: () => { closeSheet(); importBackup(); } }, 'Backup not imported');
    return;
  }
  const all = Object.values(next.statements).flatMap(Object.values), names = Object.keys(next.names).length;
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  openSheet(`<h2>Replace your data with this backup?</h2><p>It has ${count(all.length, 'attached file')}, ${count(names, 'custom name')} and ${next.categories.length} ${next.categories.length === 1 ? 'category' : 'categories'}. Everything in the app now will be replaced${connected() ? ', and also the shared data in Google Drive' : ''}.</p>
    <div class="acts"><button type="button" class="btn" data-do="use">Replace with backup</button><button type="button" class="btn soft" data-do="close">Keep current data</button></div>`,
    { use: () => { replace(next); closeSheet(); done(); toast('Backup imported'); } }, 'Import backup');
}
