// Categories: the sign beside each entry, choosing one, and creating or changing them.
import { state, save } from './store.js';
import { nameOf, categoryOf, setCategory, namedLike, brl } from './model.js';
import { drawIcon, findIcons } from './icons.js';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';

const count = (n, word) => `${n} ${n === 1 ? word : word.replace(/y$/, 'ie') + 's'}`;
const byName = () => state.categories.slice().sort((a, b) => a.name.localeCompare(b.name));
const uses = c => Object.values(state.categoryOf).filter(id => id === c.id).length;

export const sign = c => (c ? `<span class="tile">${drawIcon(c.icon)}</span>` : `<span class="tile none">${icon.plus}</span>`);
/** The button beside an entry: shows its category and changes it. */
export function tile(e) {
  const c = categoryOf(state, e);
  return `<button class="tilebtn" data-cat="${esc(e.id)}" aria-label="Category of ${esc(nameOf(state, e))}: ${c ? esc(c.name) : 'none'}">${sign(c)}</button>`;
}
export function wireTiles(el, entries, refresh) {
  el.querySelectorAll('[data-cat]').forEach(b => { b.onclick = () => chooseCategory(entries.find(e => e.id === b.dataset.cat), refresh); });
}

/** Sorting by category: alphabetical, with uncategorized entries always at the end. */
export const byCategory = { label: 'Category', first: 'asc', value: e => (categoryOf(state, e)?.name || '').toLowerCase(), last: e => !categoryOf(state, e) };

const choices = now => `<div class="cats">${byName().map(c => `<button type="button" data-pick="${esc(c.id)}" aria-pressed="${c === now}">${sign(c)}<span>${esc(c.name)}</span></button>`).join('')}
      ${now ? `<button type="button" data-pick="">${sign(null)}<span>No category</span></button>` : ''}</div>
    ${state.categories.length ? '' : '<p>You have no categories yet. Create the first one here, or start from the suggestions in Settings.</p>'}`;

/** Only chooses, without applying it to anything. id: the one chosen now, or empty. */
export function pickCategory(id, done, back) {
  const form = openSheet(`<div class="scroll"><div class="edithead"><button type="button" class="round" data-do="back" aria-label="Back">${icon.left}</button><h2>Choose a category</h2></div>
    ${choices(state.categories.find(c => c.id === id) || null)}</div>
    <div class="foot"><button type="button" class="btn soft" data-do="add">${icon.plus}New category</button></div>`,
  { back, add: () => editCategory(null, c => done(c.id), () => pickCategory(id, done, back)) }, 'Choose a category');
  form.classList.add('tall');
  form.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => done(b.dataset.pick); });
}

export function chooseCategory(e, refresh, extend = false) {
  const now = categoryOf(state, e), name = nameOf(state, e), others = namedLike(state, name).length - 1;
  const form = openSheet(`<div class="scroll"><h2>Choose a category</h2><p>${esc(name)}, ${brl(e.cents)}</p>
    <label class="extend"><input type="checkbox" id="extend"${extend ? ' checked' : ''}><span>Use it for everything with this name<small>${others ? `${others} more now, even in another category, and` : 'For now this is the only one, but also'} new ones in future files</small></span></label>
    ${choices(now)}</div>
    <div class="foot"><button type="button" class="btn soft" data-do="add">${icon.plus}New category</button></div>`,
  { add: () => { const all = wanted(); editCategory(null, c => pick(c.id, all), () => chooseCategory(e, refresh, all)); } }, 'Choose a category');
  form.classList.add('tall');
  const wanted = () => form.querySelector('#extend').checked;
  form.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => pick(b.dataset.pick, wanted()); });

  function pick(id, all) {
    const n = setCategory(state, e, id, all), c = categoryOf(state, e);
    save(); closeSheet(); refresh();
    toast(`${c ? c.name : 'Category removed'}${n > 1 ? `, ${n} entries` : ''}`);
  }
}

// Managing them, from Settings

const suggestions = [['Groceries', 'shopping-cart'], ['Eating out', 'utensils'], ['Transport', 'car'], ['Travel', 'plane'], ['Health', 'heart-pulse'], ['Pharmacy', 'pill'], ['Personal care', 'scissors'],
  ['Clothing', 'shirt'], ['Home', 'house'], ['Bills', 'receipt'], ['Subscriptions', 'repeat'], ['Leisure', 'popcorn'], ['Education', 'graduation-cap'], ['Pets', 'paw-print'], ['Donations', 'hand-heart'], ['Fees and taxes', 'landmark'], ['Salary', 'banknote'], ['Transfers', 'arrow-left-right']];
const newId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function manageCategories(refresh) {
  const again = () => { refresh(); manageCategories(refresh); };
  const form = openSheet(`<div class="scroll"><h2>Categories</h2>
    ${state.categories.length ? `<div class="catlist">${byName().map(c => `<button type="button" data-edit="${esc(c.id)}">${sign(c)}<span><b>${esc(c.name)}</b><small>${count(uses(c), 'entry')}</small></span>${icon.chevron}</button>`).join('')}</div>`
      : `<p>Create your own, each with its icon. Or start from ${suggestions.length} common ones and change what you like.</p><div class="acts"><button type="button" class="btn soft" data-do="suggest">Add suggested categories</button></div>`}</div>
    <div class="foot"><button type="button" class="btn" data-do="add">${icon.plus}New category</button></div>`,
  { add: () => editCategory(null, again, again),
    suggest: () => { state.categories = suggestions.map(([name, i]) => ({ id: newId(), name, icon: i })); save(); again(); } }, 'Categories');
  form.classList.add('tall');
  form.querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => editCategory(state.categories.find(c => c.id === b.dataset.edit), again, again); });
}

/** category: the one to change, or null for a new one. */
function editCategory(category, done, back) {
  let chosen = category?.icon || null;
  const form = openSheet(`<div class="scroll"><div class="edithead"><button type="button" class="round" data-do="back" aria-label="Back">${icon.left}</button><h2>${category ? 'Change category' : 'New category'}</h2></div>
    <div class="namerow"><span id="preview"></span><input class="field" id="catname" aria-label="Category name" placeholder="Category name" value="${esc(category?.name || '')}" maxlength="40" autocomplete="off" autocapitalize="sentences"></div>
    <p class="wrong" id="wrong" role="alert"></p>
    ${category ? '<div id="names"></div><h3 class="iconhead">Icon</h3>' : ''}
    <input class="field small" id="find" type="search" aria-label="Search icons" placeholder="Search icons, like “car” or “food”" autocomplete="off">
    <div id="icons"></div></div>
    <div class="foot ${category ? 'pairbtn' : ''}">${category ? '<button type="button" class="btn bad" data-do="remove">Delete</button>' : ''}<button class="btn">${category ? 'Save changes' : 'Create category'}</button></div>`,
  { back, submit, remove }, category ? 'Change category' : 'New category');
  form.classList.add('tall');
  const $ = id => form.querySelector('#' + id);
  const preview = () => { $('preview').innerHTML = chosen ? `<span class="tile big">${drawIcon(chosen, 28)}</span>` : `<span class="tile big none"></span>`; };
  const show = () => {
    const found = findIcons($('find').value);
    $('icons').innerHTML = found.map(([group, names]) => `<h3>${esc(group)}</h3><div class="icons">${names.map(n => `<button type="button" data-icon="${n}" aria-label="${n.replace(/-/g, ' ')}" aria-pressed="${n === chosen}">${drawIcon(n, 24)}</button>`).join('')}</div>`).join('') || '<p>No icons found. Try another word.</p>';
  };
  $('icons').onclick = ev => {
    const b = ev.target.closest('[data-icon]');
    if (!b) return;
    chosen = b.dataset.icon; $('wrong').textContent = ''; preview();
    form.querySelectorAll('[data-icon]').forEach(x => x.setAttribute('aria-pressed', x === b));
  };
  $('find').oninput = show;
  // Enter in the search box hides the keyboard instead of saving.
  $('find').onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('find').blur(); } };
  // Names whose new entries come straight here. Removing one is saved right away and leaves existing entries as they are.
  const showNames = () => {
    const names = Object.keys(state.sameName).filter(n => state.sameName[n] === category.id).map(n => {
      const like = namedLike(state, n);
      return { n, shown: like.length ? nameOf(state, like[0]) : n, count: like.length };
    }).sort((a, b) => a.shown.localeCompare(b.shown));
    $('names').innerHTML = `<h3>Names that always get this category</h3>${names.length
      ? names.map(x => `<div class="nameitem"><span>${esc(x.shown)}<small>${count(x.count, 'entry')}</small></span><button type="button" class="round" data-name="${esc(x.n)}" aria-label="Remove ${esc(x.shown)}">${icon.remove}</button></div>`).join('')
      : '<p>None. To add one, choose this category for an entry and check “Use it for everything with this name”.</p>'}`;
    $('names').querySelectorAll('[data-name]').forEach(b => { b.onclick = () => {
      delete state.sameName[b.dataset.name];
      save(); showNames(); toast('Removed. Entries already in this category stay.');
    }; });
  };
  if (category) showNames();
  preview(); show();
  if (!category) $('catname').focus();

  function submit() {
    const name = $('catname').value.trim();
    const wrong = !name ? 'Give the category a name.' : state.categories.some(c => c !== category && c.name.toLowerCase() === name.toLowerCase()) ? 'You already have a category with this name.' : !chosen ? 'Choose an icon.' : '';
    $('wrong').textContent = wrong;
    if (wrong) { form.querySelector('.scroll').scrollTop = 0; return; }
    const c = category || { id: newId() };
    c.name = name; c.icon = chosen;
    if (!category) state.categories.push(c);
    save(); done(c);
  }
  function remove() {
    const n = uses(category);
    openSheet(`<h2>Delete ${esc(category.name)}?</h2><p>${n ? `${n === 1 ? 'The entry in it becomes' : `The ${n} entries in it become`} uncategorized.` : 'No entries use it.'}</p>
      <div class="acts"><button type="button" class="btn" data-do="keep">Keep it</button><button type="button" class="btn bad" data-do="yes">Delete category</button></div>`, {
      keep: () => editCategory(category, done, back),
      yes: () => {
        state.categories = state.categories.filter(c => c !== category);
        for (const [id, c] of Object.entries(state.categoryOf)) if (c === category.id) delete state.categoryOf[id];
        for (const [n, c] of Object.entries(state.sameName)) if (c === category.id) delete state.sameName[n];
        save(); done();
      } }, 'Delete category');
  }
}
