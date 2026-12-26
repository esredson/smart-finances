// Talking to Google: signing in, choosing a folder or file, and reading and writing the one shared file.
// The permission asked for (drive.file) only reaches what the person chooses and what the app creates.
import { phone } from '../bridge.js';
import { CLIENT_ID } from './config.js';

const REDIRECT = 'com.smartfinances.app:/oauth2redirect';
const FILES = 'https://www.googleapis.com/drive/v3/files', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,mimeType,headRevisionId,trashed,capabilities(canEdit)', FOLDER = 'application/vnd.google-apps.folder';
export const FILE_NAME = 'Smart Finances data.json';

/** kind: offline, signin, gone, denied, setup, busy or other */
export class DriveError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

const code = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const random = () => code(crypto.getRandomValues(new Uint8Array(32)));
const form = o => new URLSearchParams(o).toString();

/** choose: 'folder', 'file', or null to only sign in again. Returns what has to be remembered until the person comes back. */
export async function signIn(choose) {
  const state = random(), verifier = random();
  const challenge = code(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  phone.openSignIn(`https://accounts.google.com/o/oauth2/v2/auth?${form({
    client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: 'code', scope: 'https://www.googleapis.com/auth/drive.file',
    code_challenge: challenge, code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent',
    ...(choose ? { trigger_onepick: 'true', ...(choose === 'folder' ? { allow_folder_selection: 'true', mimetypes: FOLDER } : { mimetypes: 'application/json' }) } : {}),
  })}`);
  return { state, verifier };
}
/** uri: where Google sent the person back to. Returns null if they gave up or it isn't an answer to our question. */
export async function finishSignIn(uri, { state, verifier }) {
  const q = new URLSearchParams(uri.split('?')[1] || '');
  if (q.get('state') !== state || !q.get('code')) return null;
  const t = await token({ code: q.get('code'), code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: REDIRECT });
  if (!t.refresh_token) throw new DriveError('signin');
  return { refresh: t.refresh_token, picked: (q.get('picked_file_ids') || '').split(',')[0] };
}

let access = null; // { refresh, value, until }
async function token(fields) {
  const { status, text } = await phone.http('POST', 'https://oauth2.googleapis.com/token', { 'Content-Type': 'application/x-www-form-urlencoded' }, form({ client_id: CLIENT_ID, ...fields }));
  if (!status) throw new DriveError('offline');
  if (status === 400 || status === 401) throw new DriveError('signin');
  if (status !== 200) throw new DriveError('busy');
  const t = JSON.parse(text);
  access = { refresh: t.refresh_token || fields.refresh_token, value: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
  return t;
}
export function forget(refresh) {
  access = null;
  if (refresh) phone.http('POST', 'https://oauth2.googleapis.com/revoke', { 'Content-Type': 'application/x-www-form-urlencoded' }, form({ token: refresh }));
}

async function call(refresh, method, url, type, body, again = true) {
  if (access?.refresh !== refresh || Date.now() > access.until) await token({ refresh_token: refresh, grant_type: 'refresh_token' });
  const { status, text } = await phone.http(method, url, { Authorization: `Bearer ${access.value}`, ...(type ? { 'Content-Type': type } : {}) }, body || '');
  if (status >= 200 && status < 300) return text;
  if (status === 401 && again) { access = null; return call(refresh, method, url, type, body, false); }
  let reason = '';
  try { reason = JSON.parse(text).error.errors[0].reason; } catch { /* no details */ }
  throw new DriveError(!status ? 'offline' : status === 401 ? 'signin' : status === 404 ? 'gone'
    : reason === 'accessNotConfigured' ? 'setup' : status === 429 || status >= 500 || /rateLimit/i.test(reason) ? 'busy' : status === 403 ? 'denied' : 'other');
}

export const about = async refresh => JSON.parse(await call(refresh, 'GET', 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).user.emailAddress;
export async function info(refresh, id) {
  const f = JSON.parse(await call(refresh, 'GET', `${FILES}/${encodeURIComponent(id)}?${form({ fields: FIELDS, supportsAllDrives: 'true' })}`));
  if (f.trashed) throw new DriveError('gone');
  return { id: f.id, name: f.name, revision: f.headRevisionId, folder: f.mimeType === FOLDER, canEdit: f.capabilities?.canEdit !== false };
}
export const download = (refresh, id) => call(refresh, 'GET', `${FILES}/${encodeURIComponent(id)}?${form({ alt: 'media', supportsAllDrives: 'true' })}`);
/** The shared file this app already made in a folder, if any. */
export async function findIn(refresh, folder) {
  const q = `'${folder.replace(/['\\]/g, '')}' in parents and name = '${FILE_NAME}' and trashed = false`;
  const list = JSON.parse(await call(refresh, 'GET', `${FILES}?${form({ q, fields: 'files(id)', orderBy: 'modifiedTime desc', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' })}`)).files;
  return list[0]?.id || null;
}
export async function create(refresh, folder, content) {
  const cut = `part${random()}`, part = (type, s) => `--${cut}\r\nContent-Type: ${type}; charset=UTF-8\r\n\r\n${s}\r\n`;
  const body = part('application/json', JSON.stringify({ name: FILE_NAME, mimeType: 'application/json', parents: [folder] })) + part('application/json', content) + `--${cut}--`;
  const f = JSON.parse(await call(refresh, 'POST', `${UPLOAD}?${form({ uploadType: 'multipart', supportsAllDrives: 'true', fields: 'id,name,headRevisionId' })}`, `multipart/related; boundary=${cut}`, body));
  return { id: f.id, name: f.name, revision: f.headRevisionId };
}
export async function upload(refresh, id, content) {
  return JSON.parse(await call(refresh, 'PATCH', `${UPLOAD}/${encodeURIComponent(id)}?${form({ uploadType: 'media', supportsAllDrives: 'true', fields: 'headRevisionId' })}`, 'application/json; charset=UTF-8', content)).headRevisionId;
}
