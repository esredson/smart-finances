// Keeps this phone and the shared file in Google Drive the same: when the app starts or comes back, soon after every
// change, and every minute while it's open, to receive what someone else changed.
import { phone } from '../bridge.js';
import { state, replace, onSave } from '../store.js';
import { defaults } from '../state.js';
import { sheetOpen, openSheet, closeSheet, toast, esc, icon } from '../ui.js';
import { items, stamp, merge, read, write, SharedFileError } from './merge.js';
import * as drive from './drive.js';
import { CLIENT_ID } from './config.js';

export const available = !!CLIENT_ID;
/** What this phone keeps: { refresh, id, name, email, revision, stamps, dirty, at, waiting } */
let link = {};
let before = null; // the items as they were at the last save, to know what each save changed
let status = 'ready', problem = '', refreshScreen = () => {}, replacing = false;

const keep = () => phone.saveSync(JSON.stringify(link));
export const connected = () => available && !!link.id;
export const details = () => ({ ...link, status, problem });

export function start(refresh) {
  refreshScreen = refresh;
  if (!available) return;
  try { link = JSON.parse(phone.loadSync() || '{}'); } catch { link = {}; }
  before = items(state);
  onSave(filled => {
    const after = items(state);
    if (connected() && !replacing) {
      const s = stamp(before, after, link.stamps, undefined, filled);
      if (s.changed) { link.stamps = s.stamps; link.dirty = true; keep(); soon(); }
    }
    before = after;
  });
  sync();
  setInterval(() => { if (!document.hidden) sync(true); }, 60000);
}

let timer = null;
function soon() { show('syncing'); clearTimeout(timer); timer = setTimeout(() => sync(), 1500); }

const messages = {
  offline: 'No connection. It will try again by itself.', signin: 'Google needs you to sign in again.', gone: 'The shared file was deleted, or isn’t shared with you anymore.',
  denied: 'You can see the shared file but not change it. Ask its owner to make you an editor.', setup: 'The Google Drive API isn’t turned on in the Google Cloud project.', busy: 'Google Drive is busy. It will try again by itself.',
  damaged: 'The shared file is damaged. In Google Drive, go back to an earlier version of it.', newer: 'Someone is using a newer version of the app. Update yours.', other: 'Something went wrong. It will try again by itself.',
};
const kindOf = e => { if (!(e instanceof drive.DriveError || e instanceof SharedFileError)) console.error(e); return messages[e.kind] ? e.kind : 'other'; };

/** Never changes the data under an open panel, except the one that is waiting for it. */
let awaited = false;
const free = () => new Promise(done => { const look = () => (sheetOpen() && !awaited ? setTimeout(look, 300) : done()); look(); });

/** Receives what's new before something that depends on it. Without a connection, or if it takes long, goes on without it. */
export async function catchUp(most = 12000) {
  if (!connected()) return;
  awaited = true;
  const done = async () => { if (!running) sync(true); while (running) await new Promise(r => setTimeout(r, 100)); };
  await Promise.race([done(), new Promise(r => setTimeout(r, most))]);
  awaited = false;
}

let running = false, again = false;
/** quiet: only shows that it's syncing if there's something to do. */
export async function sync(quiet = false) {
  if (!connected()) return;
  if (running) { again ||= !quiet; return; }
  running = true;
  const id = link.id;
  try {
    if (!quiet) show('syncing');
    const file = await drive.info(link.refresh, id);
    if (file.revision !== link.revision || link.dirty) {
      show('syncing');
      const theirs = read(await drive.download(link.refresh, id));
      await free();
      if (link.id !== id) return; // disconnected meanwhile
      const joined = merge({ state, stamps: link.stamps }, theirs);
      link.stamps = joined.stamps; link.dirty = joined.forThem; link.revision = file.revision; link.name = file.name;
      apply(joined.state, joined.forMe);
      if (joined.forThem) {
        const sent = JSON.stringify(link.stamps), revision = await drive.upload(link.refresh, id, write({ state: joined.state, stamps: joined.stamps }));
        if (link.id !== id) return;
        link.revision = revision;
        // Something may have changed while it was being sent.
        link.dirty = JSON.stringify(link.stamps) !== sent;
        if (link.dirty) again = true;
      }
    }
    link.at = Date.now(); keep(); show('ready');
  } catch (e) { if (link.id === id) show('failed', kindOf(e)); }
  finally {
    running = false;
    if (again) { again = false; sync(); }
  }
}
function apply(next, changed) {
  keep();
  if (!changed) return;
  replacing = true;
  try { replace(next); } finally { replacing = false; }
  refreshScreen();
}

// Connecting

/** how: 'start' in a folder, 'join' a file, or 'again' to renew the permission for the same file. */
export async function connect(how) {
  link.waiting = { how, ...(await drive.signIn(how === 'start' ? 'folder' : how === 'join' ? 'file' : null)) };
  keep();
}

export async function signedIn(uri) {
  if (!available || !link.waiting) return;
  const { how, ...question } = link.waiting;
  delete link.waiting; keep();
  openSheet('<h2>Connecting to Google Drive</h2><p>This takes a few seconds.</p>', {}, 'Connecting');
  try {
    const answer = await drive.finishSignIn(uri, question);
    if (!answer) { closeSheet(); toast('Google Drive not connected'); return; }
    if (how === 'again') { link.refresh = answer.refresh; keep(); closeSheet(); sync(); return; }
    if (!answer.picked) { stop(how === 'start' ? 'You didn’t choose a folder.' : 'You didn’t choose a file.', how); return; }
    const chosen = await drive.info(answer.refresh, answer.picked), email = await drive.about(answer.refresh).catch(() => '');
    let id = chosen.id;
    if (how === 'start') {
      if (!chosen.folder) { stop('That isn’t a folder.', how); return; }
      id = await drive.findIn(answer.refresh, chosen.id);
      if (!id) {
        const file = await drive.create(answer.refresh, chosen.id, write({ state, stamps: {} }));
        connectTo({ ...file, refresh: answer.refresh, email }, {});
        closeSheet(); refreshScreen(); show('ready');
        openSheet(`<h2>Syncing with Google Drive</h2><p>Your data is in “${esc(file.name)}”, in the folder “${esc(chosen.name)}”.</p>
          <p>To use the app with someone else, share that folder with them in Google Drive, as an editor. Then, in their app, they choose <b>Join shared data</b> and pick this file.</p>
          <div class="acts"><button type="button" class="btn" data-do="close">Done</button></div>`, {}, 'Syncing with Google Drive');
        return;
      }
    }
    const file = await drive.info(answer.refresh, id);
    if (file.folder) { stop('That’s a folder. Choose the file inside it.', how); return; }
    if (!file.canEdit) throw new drive.DriveError('denied');
    const theirs = read(await drive.download(answer.refresh, id));
    const join = both => {
      connectTo({ ...file, refresh: answer.refresh, email }, both ? {} : theirs.stamps);
      // Leaving the revision out makes the next sync join both copies.
      if (both) { link.revision = null; keep(); } else apply(theirs.state, true);
      closeSheet(); refreshScreen(); sync();
      toast('Syncing with Google Drive');
    };
    if (!hasData()) { join(false); return; }
    openSheet(`<h2>This phone already has data</h2><p>Use only what’s in the shared file, or add this phone’s data to it? If both have the same thing, like a name, the shared one stays.</p>
      <div class="acts"><button type="button" class="btn" data-do="only">Use only the shared data</button><button type="button" class="btn soft" data-do="both">Add this phone’s data</button><button type="button" class="btn plainbtn" data-do="cancel">Cancel</button></div>`,
      { only: () => join(false), both: () => join(true), cancel: () => { drive.forget(answer.refresh); closeSheet(); } }, 'This phone already has data');
  } catch (e) {
    const kind = kindOf(e);
    stop(kind === 'denied' && how === 'start' ? 'The app can’t save in that folder. Choose one where you’re an editor.' : e.kind === 'other' && e instanceof SharedFileError ? 'That isn’t a Smart Finances file.'
      : kind === 'offline' ? 'There’s no connection.' : kind === 'busy' || kind === 'other' ? 'Something went wrong. Try again in a moment.' : messages[kind], how);
  }
}
const hasData = () => { const empty = items(defaults()); return stamp(empty, items(state), {}).changed; };
function stop(why, how) {
  openSheet(`<h2>Google Drive not connected</h2><p>${esc(why)}</p><div class="acts"><button type="button" class="btn" data-do="retry">Try again</button><button type="button" class="btn soft" data-do="close">Close</button></div>`,
    { retry: () => { closeSheet(); connect(how); } }, 'Google Drive not connected');
}
function connectTo({ id, name, revision, refresh, email }, stamps) {
  link = { id, name, revision, refresh, email, stamps, dirty: false, at: Date.now() };
  before = items(state); keep();
}
/** Stops syncing. The data stays on this phone and in Google Drive. */
export function disconnect() {
  const { refresh } = link;
  link = {}; keep(); clearTimeout(timer); drive.forget(refresh);
}

// The sign at the top of the screens

const signs = { syncing: ['Syncing', icon.syncing], ready: ['Synced', icon.synced], failed: ['Not synced', icon.unsynced] };
function show(next, why = '') {
  if (!connected() || (status === next && problem === why)) return;
  status = next; problem = why;
  document.querySelectorAll('.syncbtn').forEach(b => { b.outerHTML = button(); });
  document.querySelectorAll('.syncbtn').forEach(wireButton);
  document.dispatchEvent(new Event('syncstatus'));
}
export const button = () => (connected() ? `<button class="syncbtn ${status}" aria-label="Google Drive: ${signs[status][0]}">${signs[status][1]}</button>` : '');
const wireButton = b => { b.onclick = openStatus; };
export const wireSync = el => el.querySelectorAll('.syncbtn').forEach(wireButton);

export function statusText() {
  if (status === 'failed') return messages[problem];
  if (status === 'syncing') return 'Syncing now';
  const d = new Date(link.at), today = new Date().toDateString() === d.toDateString();
  return `Last synced ${today ? 'today' : `on ${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}`} at ${d.toTimeString().slice(0, 5)}`;
}
export function openStatus() {
  const signin = problem === 'signin';
  openSheet(`<h2>${signs[status][0]}</h2><p>${esc(statusText())}</p><dl class="more"><div><dt>File</dt><dd>${esc(link.name)}</dd></div>${link.email ? `<div><dt>Google account</dt><dd>${esc(link.email)}</dd></div>` : ''}</dl>
    <div class="acts"><button type="button" class="btn" data-do="go">${signin ? 'Sign in again' : 'Sync now'}</button><button type="button" class="btn soft" data-do="close">Close</button></div>`,
    { go: () => { closeSheet(); if (signin) connect('again'); else sync(); } }, 'Google Drive');
}
