// Attaching a file: from the calendar to the updated screen.
import { phone } from './bridge.js';
import { pdfLines, PasswordNeeded } from './pdf.js';
import { StatementError } from './parser.js';
import { source } from './sources.js';
import { addStatement } from './store.js';
import { fullDate, monthOf, monthYear } from './dates.js';
import { openSheet, closeSheet, toast, esc } from './ui.js';

let target = { id: 'card_bb', date: null };

/** date: the due date chosen on the calendar, or null when any statement will do. */
export function attach(id, date = null) {
  target = { id, date };
  phone.pick('pdf');
}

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
  const { id, date } = target, parsed = source(id).parse(lines);
  const apply = () => {
    addStatement(id, parsed, file);
    closeSheet(); done();
    toast(`${source(id).name}, ${monthYear(parsed.month)} attached`);
  };
  if (!date || monthOf(date) === monthOf(parsed.closing)) { apply(); return; }
  openSheet(`<h2>This file is for another date</h2>
    <p>You chose ${fullDate(date)}, but this statement closed on ${fullDate(parsed.closing)}.</p>
    <div class="acts"><button type="button" class="btn" data-do="again">Choose another file</button>
    <button type="button" class="btn soft" data-do="use">Attach to ${fullDate(parsed.closing)}</button></div>`,
    { again: () => { closeSheet(); attach(id, date); }, use: apply }, 'File for another date');
}

function fail(e) {
  if (!(e instanceof StatementError)) console.error(e);
  openSheet(`<h2>Statement not attached</h2><p>${esc(e instanceof StatementError ? e.message : 'Something in this file couldn’t be read. Your installments haven’t changed.')}</p>
    <div class="acts"><button type="button" class="btn" data-do="again">Choose another file</button><button type="button" class="btn soft" data-do="close">Close</button></div>`,
    { again: () => { closeSheet(); attach(target.id, target.date); } }, 'Statement not attached');
}
