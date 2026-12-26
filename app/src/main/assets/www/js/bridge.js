// The phone side (Bridge.java). In a desktop browser it falls back to local storage, for previewing.
const native = window.Bridge;
let requests = 0;
const waiting = new Map();
/** Called by the phone when a request has its answer ready to collect. */
export async function answered(id, status) {
  const done = waiting.get(id);
  waiting.delete(id);
  if (done) done(status ? { status, text: await (await fetch(`answer?id=${id}`)).text() } : { status: 0, text: '' });
}
export const phone = {
  load: () => native ? native.load() : localStorage.getItem('state') || '',
  save: json => native ? native.save(json) : localStorage.setItem('state', json),
  dark: () => native ? native.isDark() : matchMedia('(prefers-color-scheme: dark)').matches,
  insets: () => native ? native.insets() : '0,0',
  /** kind: 'pdf' or 'backup'. The file arrives through app.picked(kind). */
  pick: kind => native ? native.pick(kind) : window.previewPick && window.previewPick(kind),
  /** Writes the saved data to a file the person chooses, then calls app.exported(ok). */
  exportBackup: name => native ? native.exportBackup(name) : window.previewExport && window.previewExport(name),
  schedule: json => native ? native.schedule(json) : void (window.previewReminders = json),
  canNotify: () => native ? native.canNotify() : true,
  askToNotify: () => native && native.askToNotify(),
  testNotification: (title, text) => native && native.testNotification(title, text),
  loadSync: () => native ? native.loadSync() : localStorage.getItem('sync') || '',
  saveSync: json => native ? native.saveSync(json) : localStorage.setItem('sync', json),
  openSignIn: url => native ? native.openSignIn(url) : window.previewSignIn && window.previewSignIn(url),
  /** Resolves to { status, text }, with status 0 when there's no connection. */
  http: (method, url, headers, body) => native ? new Promise(done => {
    const id = `r${++requests}`;
    waiting.set(id, done);
    native.http(id, method, url, JSON.stringify(headers), body);
  }) : window.previewHttp ? window.previewHttp(method, url, headers, body) : Promise.resolve({ status: 0, text: '' }),
  launchAction: () => native ? native.launchAction() : '',
};
