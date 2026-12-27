// What the person decided about names, listed in Settings so it can be checked and undone: the names they gave,
// and what they leave out of the totals. Removing something here is saved right away.
import { state, save } from './store.js';
import { nameOf, nameRules, removeName, namedLike, entryById, brl } from './model.js';
import { source } from './sources.js';
import { dayMonth, monthOf, yearOf } from './dates.js';
import { esc, icon, openSheet, toast } from './ui.js';

const count = n => `${n} ${n === 1 ? 'entry' : 'entries'}`;
const single = e => `${dayMonth(e.date)} ${yearOf(monthOf(e.date))}, ${e.total ? `${e.total} × ` : ''}${brl(e.cents)}`;

/** sections() gives [{ title, items: [{ id, name, about }], remove(id) }]. */
function manage(title, intro, none, sections, refresh) {
  const form = openSheet(`<div class="scroll"><h2>${title}</h2><p>${intro}</p><div id="kept"></div></div>
    <div class="foot"><button type="button" class="btn soft" data-do="close">Close</button></div>`, {}, title);
  form.classList.add('tall');
  const box = form.querySelector('#kept');
  const show = () => {
    const all = sections().filter(s => s.items.length);
    box.innerHTML = all.length ? all.map((s, n) => `${s.title ? `<h3>${s.title}</h3>` : ''}${s.items.sort((a, b) => a.name.localeCompare(b.name)).map(x =>
      `<div class="nameitem"><span>${esc(x.name)}${x.about.map(t => `<small>${esc(t)}</small>`).join('')}</span><button type="button" class="round" data-n="${n}" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">${icon.remove}</button></div>`).join('')}`).join('') : `<p class="none">${none}</p>`;
    box.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => { const said = all[b.dataset.n].remove(b.dataset.id); save(); refresh(); show(); toast(said); }; });
  };
  show();
}

export function manageNames(refresh) {
  manage('Names', 'The names you gave, with the original below. Remove one to go back to the original.', 'You haven’t renamed anything yet. To do it, tap an entry.', () => [{
    items: nameRules(state).map(({ key, kind, entries }) => {
      const e = entries[0], [src, type] = key.split('|');
      const about = !e ? 'Not on any file now' : kind === 'one' ? `Only this one: ${single(e)}` : kind === 'type' ? `${count(entries.length)}, ${source(src).name}${type ? `, ${type}` : ''}` : count(entries.length);
      return { id: key, name: state.names[key], about: [e ? e.raw : key.split('|').pop(), about] };
    }),
    remove(key) { const n = removeName(state, key); return `Original name back${n > 1 ? `, ${count(n)}` : ''}`; },
  }], refresh);
}

export function manageIgnored(refresh) {
  const say = v => (v ? 'ignored' : 'counted');
  manage('Ignored entries', 'What you leave out of the totals. Remove something to go back to the usual.', 'You aren’t ignoring anything. To do it, tap an entry.', () => [
    {
      title: 'Every entry with this name',
      items: Object.entries(state.ignoredNames).map(([rule, v]) => { const like = namedLike(state, rule); return { id: rule, name: like.length ? nameOf(state, like[0]) : rule, about: [`${count(like.length)}, always ${say(v)}`] }; }),
      remove(rule) { delete state.ignoredNames[rule]; return 'Removed from the list'; },
    },
    {
      title: 'Only this one',
      items: Object.entries(state.ignored).flatMap(([id, v]) => { const e = entryById(state, id); return e ? [{ id, name: nameOf(state, e), about: [`${single(e)}, ${say(v)}`] }] : []; }),
      remove(id) { delete state.ignored[id]; return 'Removed from the list'; },
    },
  ], refresh);
}

/** For the rows in Settings. */
export const namesText = () => (Object.keys(state.names).length ? `${Object.keys(state.names).length} given by you` : 'See and undo the names you give');
export function ignoredText() {
  const names = Object.keys(state.ignoredNames).length, ones = Object.keys(state.ignored).filter(id => entryById(state, id)).length;
  return [names && `${names} ${names === 1 ? 'name' : 'names'}`, ones && `${ones} single ${ones === 1 ? 'entry' : 'entries'}`].filter(Boolean).join(', ') || 'See and undo what you leave out of the totals';
}
