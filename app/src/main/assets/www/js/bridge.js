// The phone side (Bridge.java). In a desktop browser it falls back to local storage, for previewing.
const native = window.Bridge;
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
  launchAction: () => native ? native.launchAction() : '',
};
