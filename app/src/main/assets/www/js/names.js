// What the person decided for every entry with a name, now and in files still to come, listed in Settings so it can be checked
// and undone: the names they gave, and what they leave out of the totals. What was only for one entry isn't here, since
// that's changed in the entry itself. Removing something is saved right away.
import { state, save } from './store.js';
import { nameOf, nameRules, removeName, namedLike } from './model.js';
import { source } from './sources.js';
import { esc, icon, openSheet, toast } from './ui.js';

const count = n => `${n} ${n === 1 ? 'entry' : 'entries'}`;

/** items() gives [{ id, name, about }]. remove(id) returns what to say. */
function manage(title, intro, none, items, remove, refresh) {
  const form = openSheet(`<div class="scroll"><h2>${title}</h2><p>${intro}</p><div id="kept"></div></div>
    <div class="foot"><button type="button" class="btn soft" data-do="close">Close</button></div>`, {}, title);
  form.classList.add('tall');
  const box = form.querySelector('#kept');
  const show = () => {
    box.innerHTML = items().sort((a, b) => a.name.localeCompare(b.name)).map(x =>
      `<div class="nameitem"><span>${esc(x.name)}${x.about.map(t => `<small>${esc(t)}</small>`).join('')}</span><button type="button" class="round" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">${icon.remove}</button></div>`).join('') || `<p class="none">${none}</p>`;
    box.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => { const said = remove(b.dataset.id); save(); refresh(); show(); toast(said); }; });
  };
  show();
}

export function manageNames(refresh) {
  manage('Names', 'The names you gave to all entries alike, with the original below. New entries get them too. Remove one to go back to the original.',
    'None. To add one, rename an entry and pick “future ones” below it.',
    () => nameRules(state).map(({ key, entries }) => {
      const e = entries[0], [src, type] = key.split('|');
      const about = !e ? 'Not on any file now' : key.startsWith('raw|') ? count(entries.length) : `${count(entries.length)}, ${source(src).name}${type ? `, ${type}` : ''}`;
      return { id: key, name: state.names[key], about: [e ? e.raw : key.split('|').pop(), about] };
    }),
    key => { const n = removeName(state, key); return `Original name back${n > 1 ? `, ${count(n)}` : ''}`; }, refresh);
}

export function manageIgnored(refresh) {
  manage('Ignored names', 'Every entry with one of these names is left out of the totals, and new ones will be too. Remove a name to go back to the usual.',
    'None. To add one, tap an entry, leave it out of the totals and pick “future ones” below it.',
    () => Object.entries(state.ignoredNames).map(([rule, v]) => {
      const like = namedLike(state, rule);
      return { id: rule, name: like.length ? nameOf(state, like[0]) : rule, about: [`${count(like.length)}${v ? '' : ', always counted'}`] };
    }),
    rule => { delete state.ignoredNames[rule]; return 'Removed from the list'; }, refresh);
}

/** For the rows in Settings. */
const listed = (n, none) => (n ? `${n} ${n === 1 ? 'name' : 'names'}` : none);
export const namesText = () => listed(nameRules(state).length, 'See and undo the names you give to all entries alike');
export const ignoredText = () => listed(Object.keys(state.ignoredNames).length, 'See and undo the names you always leave out');
