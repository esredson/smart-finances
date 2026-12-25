// Attaching a file: from the calendar to the updated screen.
import { phone } from './bridge.js';
import { pdfLines, PasswordNeeded } from './pdf.js';
import { StatementError } from './parser.js';
import { sources } from './sources.js';
import { addStatement } from './store.js';
import { monthYear } from './dates.js';
import { openSheet, closeSheet, toast, esc } from './ui.js';

/** Any supported file: its kind and month are read from the file itself. */
export const attach = () => phone.pick('pdf');

export async function fetchPicked() {
  const res = await fetch(`picked?t=${Date.now()}`);
  if (!res.ok) throw new StatementError('This file couldn’t be opened. Try choosing it again.');
  return { bytes: new Uint8Array(await res.arrayBuffer()), name: decodeURIComponent(res.headers.get('X-File-Name') || 'file') };
}

/** Called once a PDF has been chosen. `done` refreshes the screen. */
export async function onPdf(done) {
  try {
    openSheet('<h2>Reading your statement</h2><p>This takes a few seconds.</p>', {}, 'Reading statement');
    const { bytes, name } = await fetchPicked();
    await read(bytes, name, undefined, done);
  } catch (e) { fail(e); }
}

async function read(bytes, file, password, done) {
  let lines;
  try { lines = await pdfLines(bytes.slice(), password); }
  catch (e) {
    if (!(e instanceof PasswordNeeded)) throw e;
    const form = openSheet(`<label for="pw">This statement has a password</label>
      <input class="field" id="pw" type="password" autocomplete="off">
      <p>${e.wrong ? 'That password didn’t open the file. Try again.' : 'It’s used once to open the file and isn’t saved.'}</p>
      <div class="acts"><button class="btn">Open statement</button></div>`,
      { submit: f => read(bytes, file, f.querySelector('#pw').value, done).catch(fail) }, 'Statement password');
    form.querySelector('#pw').focus();
    return;
  }
  const kind = sources.find(s => s.detect && s.detect(lines));
  if (!kind) {
    throw new StatementError(lines.some(l => /extrato/i.test(l))
      ? 'This looks like an account statement (extrato). The app can’t read those yet.'
      : `This isn’t a file the app can read. For now it reads ${sources.filter(s => s.parse).map(s => s.name).join(', ')} statements in PDF.`);
  }
  const parsed = kind.parse(lines);
  const replaced = addStatement(kind.id, parsed, file);
  closeSheet(); done();
  toast(`${kind.name}, ${monthYear(parsed.month)} ${replaced ? 'replaced' : 'attached'}`);
}

function fail(e) {
  if (!(e instanceof StatementError)) console.error(e);
  openSheet(`<h2>Statement not attached</h2><p>${esc(e instanceof StatementError ? e.message : 'Something in this file couldn’t be read. Your installments haven’t changed.')}</p>
    <div class="acts"><button type="button" class="btn" data-do="again">Choose another file</button><button type="button" class="btn soft" data-do="close">Close</button></div>`,
    { again: () => { closeSheet(); attach(); } }, 'Statement not attached');
}
