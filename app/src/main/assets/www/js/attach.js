// Attaching a file: from the calendar to the updated screen.
import { phone } from './bridge.js';
import { pdfLines, PasswordNeeded } from './pdf.js';
import { StatementError } from './parsers/common.js';
import { namesOf, readable } from './sources.js';
import { brl, transfers } from './model.js';
import { state, addStatement, statementFor } from './store.js';
import { catchUp } from './sync/sync.js';
import { fullDate, monthYear } from './dates.js';
import { openSheet, closeSheet, toast, esc } from './ui.js';

/** Any supported file: its kind and month are read from the file itself. */
export const attach = () => phone.pick('pdf');

export async function fetchPicked() {
  const res = await fetch(`picked?t=${Date.now()}`);
  if (!res.ok) throw new StatementError('This file couldn’t be opened. Try again.');
  return { bytes: new Uint8Array(await res.arrayBuffer()), name: decodeURIComponent(res.headers.get('X-File-Name') || 'file') };
}

/** Called once a PDF has been chosen. `done` refreshes the screen. */
export async function onPdf(done) {
  try {
    openSheet('<h2>Reading your file</h2><p>This takes a few seconds.</p>', {}, 'Reading file');
    const { bytes, name } = await fetchPicked();
    await catchUp(); // so it's compared with what's in Google Drive, even if this phone hasn't synced for long
    await read(bytes, name, undefined, done);
  } catch (e) { fail(e); }
}

async function read(bytes, file, password, done) {
  let lines;
  try { lines = await pdfLines(bytes.slice(), password); }
  catch (e) {
    if (!(e instanceof PasswordNeeded)) throw e;
    const form = openSheet(`<label for="pw">This file has a password</label>
      <input class="field" id="pw" type="password" autocomplete="off">
      <p>${e.wrong ? 'That password didn’t open the file. Try again.' : 'It’s used once to open the file and isn’t saved.'}</p>
      <div class="acts"><button class="btn">Open file</button></div>`,
      { submit: f => read(bytes, file, f.querySelector('#pw').value, done).catch(fail) }, 'File password');
    form.querySelector('#pw').focus();
    return;
  }
  const kind = readable.find(s => s.detect(lines));
  if (!kind) throw new StatementError(`The app can’t read this file. It reads ${namesOf(readable)} files in PDF, as downloaded from the bank.`);
  const parsed = kind.parse(lines), before = statementFor(kind.id, parsed.closing);
  const apply = () => {
    // Fewer days than the one it replaces, because the person said so: see covers() in sync/merge.js.
    const less = before?.to > parsed.to ? { replaces: before.to } : {};
    addStatement(kind.id, { ...parsed, ...less }, file);
    closeSheet(); done();
    const { check } = parsed;
    if (check && check.read !== check.stated) {
      openSheet(`<h2>Check this file</h2><p>It was attached, but its entries add up to ${brl(check.read)} and the bank’s own total is ${brl(check.stated)}. Some entries may not have been read.</p>
        <div class="acts"><button type="button" class="btn" data-do="close">OK</button></div>`, {}, 'Check this file');
    } else {
      const moved = transfers(state), n = statementFor(kind.id, parsed.closing).entries.filter(e => moved.has(e.id)).length;
      toast(`${kind.name}, ${monthYear(parsed.month)} ${before ? 'replaced' : 'attached'}${n ? `. ${n} ${n === 1 ? 'transfer' : 'transfers'} between accounts left out of the totals` : ''}`);
    }
  };
  if (!before || !before.to || parsed.to >= before.to) { apply(); return; }
  openSheet(`<h2>This file covers fewer days</h2><p>The ${kind.name} you attached for ${monthYear(parsed.month)} goes to ${fullDate(before.to)}. This one stops on ${fullDate(parsed.to)}.</p>
    <div class="acts"><button type="button" class="btn" data-do="close">Keep the one I have</button><button type="button" class="btn soft" data-do="use">Replace it</button></div>`,
    { use: apply }, 'This file covers fewer days');
}

function fail(e) {
  if (!(e instanceof StatementError)) console.error(e);
  openSheet(`<h2>File not attached</h2><p>${esc(e instanceof StatementError ? e.message : 'Something in this file couldn’t be read. Your data hasn’t changed.')}</p>
    <div class="acts"><button type="button" class="btn" data-do="again">Choose another file</button><button type="button" class="btn soft" data-do="close">Close</button></div>`,
    { again: () => { closeSheet(); attach(); } }, 'File not attached');
}
