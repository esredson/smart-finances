import { phone, answered } from './bridge.js';
import { init, pending } from './store.js';
import { closeSheet, sheetOpen } from './ui.js';
import { onPdf } from './attach.js';
import { onBackup, onExported } from './backup.js';
import { openFiles } from './files.js';
import * as drive from './sync/sync.js';
import { cashflow } from './features/cashflow.js';
import { installments } from './features/installments.js';
import { settings } from './features/settings.js';

// To add a feature: create a file in features/ and list it here, before settings.
// Up to three features share the bar with Settings.
const features = [cashflow, installments, settings];

let current = features[0];
// The header stays in sight; a line under it shows when something is behind it.
document.getElementById('view').addEventListener('scroll', e => e.target.classList.toggle('scrolled', e.target.scrollTop > 4), { passive: true });
const view = document.getElementById('view'), nav = document.getElementById('nav');

function refresh() {
  const top = view.scrollTop;
  view.innerHTML = '<div class="page"></div>';
  current.render(view.firstChild, { go, refresh, restart });
  view.scrollTop = top;
  nav.innerHTML = `<div>${features.map(f => `<button data-go="${f.id}"${f === current ? ' aria-current="page"' : ''}>${f.icon}${f.label}</button>`).join('')}</div>`;
  nav.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
}
/** After the data changes: every screen goes back to the current month. */
function restart() { features.forEach(f => f.reset && f.reset()); go(current === settings ? features[0].id : current.id); }
function go(id) { current.leave?.(); current = features.find(f => f.id === id); refresh(); view.scrollTop = 0; }

document.documentElement.dataset.theme = phone.dark() ? 'dark' : 'light';
init();

// Called from MainActivity.java
window.app = {
  insets(top, bottom) {
    document.documentElement.style.setProperty('--top', top + 'px');
    document.documentElement.style.setProperty('--bottom', bottom + 'px');
  },
  back() { if (sheetOpen()) { closeSheet(); return true; } if (current.back?.(refresh)) return true; if (current !== features[0]) { go(features[0].id); return true; } return false; },
  resumed() { if (!sheetOpen()) refresh(); drive.sync(true); },
  answered,
  signedIn(uri) { drive.signedIn(uri); },
  picked(kind) { if (kind === 'backup') onBackup(restart); else onPdf(restart); },
  exported(ok) { onExported(ok); },
  reminderTapped() { go(features[0].id); openFiles(); },
};
app.insets(...phone.insets().split(',').map(Number));
drive.start(refresh); // before the first drawing, which shows its sign
refresh();
setInterval(() => { if (!sheetOpen() && current !== settings && !!pending().length !== !!document.querySelector('.slot.due')) refresh(); }, 30000);
const action = phone.launchAction();
if (action.startsWith('picked')) app.picked(action.split(':')[1]); else if (action === 'reminder') app.reminderTapped();
else if (action.startsWith('signedin:')) app.signedIn(action.slice(9));
else if (action === 'exported' || action === 'failed') app.exported(action === 'exported');
