/* ---------- Dropbox sync ----------
   No server: the page talks to Dropbox directly. Dropbox holds two files in this app's own folder,
   personal.json and professional.json. Each device merges them with its copy, newest change first,
   and writes back only when something differs. A write names the version it read, so if another
   device got there first Dropbox refuses it, and we read, merge and try again. */
const CFG = window.BUILDING_HABITS || {}, APPKEY = String(CFG.dropboxAppKey || '').trim();
const WEB = /^https?:$/.test(location.protocol), SKEY = KEY + '.sync', PKEY = KEY + '.connecting';
const HOME = location.origin + location.pathname.replace(/index\.html$/, '');
const API = 'https://api.dropboxapi.com/', CONTENT = 'https://content.dropboxapi.com/2/files/';
let link = null, syncing = null, syncAgain = false, syncErr = null, syncTimer = 0, installer = null;
try { link = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { /* not connected */ }
if (!WEB || !APPKEY) link = null;
const connected = () => !!(link && link.refresh);
function soloPro() { return !demo && connected() && link.scope === 'professional'; } // this device holds only the professional side
function saveLink() { try { if (link) localStorage.setItem(SKEY, JSON.stringify(link)); else localStorage.removeItem(SKEY); } catch (e) { storageOk = false; } }

class SyncError extends Error { constructor(kind, text) { super(text); this.kind = kind; } }
const b64url = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const asciiJson = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
async function reach(url, opt) { try { return await fetch(url, { cache: 'no-store', ...opt }); } catch (e) { throw new SyncError('offline', 'No connection to Dropbox right now. Changes are saved on this device and go up when the connection is back.'); } }

/* Connecting: Dropbox asks for your permission on its own page, then sends back a one-time code. */
async function startLink(scope, byCode) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  localStorage.setItem(PKEY, JSON.stringify({ verifier, state, scope, byCode, at: Date.now() }));
  const q = new URLSearchParams({ client_id: APPKEY, response_type: 'code', token_access_type: 'offline', code_challenge: challenge, code_challenge_method: 'S256' });
  if (!byCode) { q.set('redirect_uri', HOME); q.set('state', state); }
  return 'https://www.dropbox.com/oauth2/authorize?' + q;
}
async function token(body) {
  const r = await reach(API + 'oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: APPKEY, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new SyncError(r.status >= 500 || r.status === 429 ? 'busy' : 'signin', body.code ? "Dropbox didn't accept the code. Connect again to get a new one." : 'Dropbox no longer accepts this connection. Connect again. Nothing here was lost.');
  return j;
}
async function finishLink(code) {
  let p = null; try { p = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { /* none */ }
  if (!p) throw new SyncError('signin', 'This connection was started somewhere else. Connect again from here.');
  const t = await token({ grant_type: 'authorization_code', code, code_verifier: p.verifier, ...(p.byCode ? {} : { redirect_uri: HOME }) });
  localStorage.removeItem(PKEY);
  link = { refresh: t.refresh_token, access: t.access_token, exp: Date.now() + (t.expires_in || 0) * 1000, scope: 'all', name: '', last: 0 }; saveLink(); syncErr = null;
  try { const r = await reach(API + '2/users/get_current_account', { method: 'POST', headers: { Authorization: 'Bearer ' + link.access } }); if (r.ok) { const a = await r.json(); link.name = a.email || (a.name && a.name.display_name) || ''; saveLink(); } } catch (e) { /* the name is only for show */ }
  if (p.scope === 'professional') await goPro(); else await syncNow();
}
/* Professional only: if this device has a personal side, it goes to Dropbox first and only then leaves the device. */
const hasPersonal = () => state.tasks.concat(state.habits, state.seasons, state.todos).some(t => t.space === 'personal') || state.joys.length > 0 || Object.keys(state.moments).length > 0 || !!state.letter.text;
async function goPro() {
  if (hasPersonal()) {
    if (!(await syncNow()) || demo || !connected()) return false;
    state = readImport(syncFile(state, 'professional', today())); store();
  }
  link.scope = 'professional'; saveLink(); ui.space = 'professional'; saveUi(); ver++; render();
  return syncNow();
}

/* Reading and writing one file */
async function call(url, headers, body, again) {
  const me = link, same = () => { if (link !== me) throw new SyncError('moved', ''); }; // connected to something else meanwhile: drop this one
  if (Date.now() > link.exp - 60000) { const t = await token({ grant_type: 'refresh_token', refresh_token: link.refresh }); same(); link.access = t.access_token; link.exp = Date.now() + (t.expires_in || 0) * 1000; saveLink(); }
  const r = await reach(url, { method: 'POST', headers: { Authorization: 'Bearer ' + link.access, ...headers }, body }); same();
  if (r.ok) return r;
  const text = await r.text(); same();
  if (r.status === 401 && /missing_scope/.test(text)) throw new SyncError('scope', 'The Dropbox app may not read or write files yet. In its Permissions tab, turn on files.content.read and files.content.write, then disconnect and connect here again.');
  if (r.status === 401 && !again) { link.exp = 0; return call(url, headers, body, true); }
  if (r.status === 401) throw new SyncError('signin', 'Dropbox no longer accepts this connection. Connect again. Nothing here was lost.');
  if (r.status === 409 && /not_found/.test(text)) return null;
  if (r.status === 409 && /conflict/.test(text)) throw new SyncError('conflict', '');
  if (r.status === 409 && /insufficient_space/.test(text)) throw new SyncError('full', 'Your Dropbox is full, so changes stay on this device for now.');
  throw new SyncError('busy', `Dropbox answered with an error (${r.status}). The app tries again in a few minutes.`);
}
async function pull(scope) {
  const r = await call(CONTENT + 'download', { 'Dropbox-API-Arg': asciiJson({ path: `/${scope}.json` }) });
  if (!r) return null;
  const meta = JSON.parse(r.headers.get('Dropbox-API-Result') || '{}'); let raw, data;
  try { raw = JSON.parse(await r.text()); if (!(raw.version > VERSION)) data = readImport(raw); } catch (e) { throw new SyncError('unreadable', `The file ${scope}.json in Dropbox can't be read, so the app left it alone. Restore an earlier version of it on dropbox.com, then sync again.`); }
  if (!data) throw new SyncError('newer', 'Another device uses a newer version of the app. Reload this page to update, then it syncs again.');
  return { rev: meta.rev, data };
}
const push = (scope, file, rev) => call(CONTENT + 'upload', { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': asciiJson({ path: `/${scope}.json`, mode: rev ? { '.tag': 'update', update: rev } : 'add', autorename: false, mute: true }) }, JSON.stringify(file));
async function syncOne(scope, stop) {
  for (let i = 0; i < 5; i++) {
    const there = await pull(scope); if (stop()) return;
    if (there) {
      const base = link.scope === 'professional' ? dropMoved(state, there.data) : state, next = mergeState(base, there.data).state;
      if (canonData(next) !== canonData(state)) { state = next; store(); ver++; render(); }
    }
    const file = syncFile(state, scope, today());
    if (there && canonData(readImport(file)) === canonData(there.data)) return;
    try { await push(scope, file, there && there.rev); return; } catch (e) { if (e.kind !== 'conflict') throw e; }
  }
  throw new SyncError('busy', 'Another device keeps writing at the same time. The app tries again in a few minutes.');
}
async function syncPass() {
  const mine = link, was = link.scope, stop = () => demo || link !== mine || link.scope !== was, scopes = was === 'professional' ? ['professional'] : ['personal', 'professional'];
  const run = async () => { for (const s of scopes) { await syncOne(s, stop); if (stop()) return false; } return true; };
  try {
    if (!(await (navigator.locks ? navigator.locks.request(SKEY, run) : run()))) return false; // one tab at a time
    syncErr = null; link.last = Date.now(); saveLink(); if (!syncAgain) ui.dirtySince = 0; saveUi(); return true;
  } catch (e) { if (link === mine) syncErr = e instanceof SyncError ? e : new SyncError('busy', 'Something went wrong while syncing. The app tries again in a few minutes.'); return false; }
}
function syncNow() {
  clearTimeout(syncTimer); syncTimer = 0;
  if (!connected() || demo || !storageOk || broken) return Promise.resolve(false);
  if (syncing) { syncAgain = true; return syncing; }
  syncing = (async () => { let ok, me; do { syncAgain = false; me = link; ok = await syncPass(); } while (syncAgain && connected() && !demo && (ok || link !== me)); return ok; })().finally(() => { syncing = null; showSync(); });
  showSync(); return syncing;
}
function syncSoon() { if (connected() && !demo) { clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 2500); } }
async function unlink() {
  const t = link; link = null; saveLink(); syncErr = null; clearTimeout(syncTimer);
  try { await fetch(API + '2/auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + t.access } }); } catch (e) { /* gone here either way */ }
}

/* What you see of it: a small cloud next to the purse, and a card in Settings */
const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${plural(m, 'minute')} ago` : m < 1440 ? `${plural(Math.floor(m / 60), 'hour')} ago` : `on ${new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`; };
const syncWords = () => (syncing ? 'Syncing with Dropbox' : syncErr ? (syncErr.kind === 'offline' ? 'Offline, changes are saved here' : 'Sync needs a look') : link.last ? `Synced ${ago(link.last)}` : 'Not synced yet');
function showSync() {
  const el = $('#cloud'), on = connected() && !demo; el.hidden = !on;
  if (on) { el.className = 'cloud ' + (syncing ? 'busy' : syncErr ? (syncErr.kind === 'offline' ? 'off' : 'err') : 'fine'); el.title = syncWords(); el.setAttribute('aria-label', syncWords() + '. Open Settings'); }
  const st = $('#syncst'); if (st && on) st.innerHTML = syncStatus();
}
const syncStatus = () => `<b class="${syncErr && syncErr.kind !== 'offline' ? 'lost' : syncErr ? 'due' : 'good'}">${syncWords()}.</b>${syncErr && !syncing ? ` ${esc(syncErr.message)}` : ''}`;
function syncCard() {
  const head = '<h3>Your devices</h3>';
  if (demo) return '';
  if (!WEB) return `<section class="card">${head}<p>This copy is a file on your computer. Sync and the phone version work in the web version. Until then, move your data with a file, below.</p></section>`;
  if (!APPKEY) return `<section class="card">${head}<p><b>Dropbox sync isn't set up yet.</b> The person who published this page has to put the Dropbox app key in <b>config.js</b>. This is the redirect address to register in the Dropbox app:</p><p><code>${esc(HOME)}</code></p><p>Everything else already works, and is saved on this device.</p></section>`;
  if (connected()) {
    const again = syncErr && ['signin', 'scope'].includes(syncErr.kind);
    return `<section class="card">${head}<p>Connected to Dropbox${link.name ? ` as <b>${esc(link.name)}</b>` : ''}. ${link.scope === 'professional' ? 'Only Professional is on this device.' : 'Both sides are on this device.'}</p><p id="syncst" role="status">${syncStatus()}</p>
    <div class="foot">${again ? '<button class="btn main" data-act="link">Connect again</button>' : '<button class="btn main" data-act="sync">Sync now</button>'}${link.scope === 'professional' ? '<button class="btn" data-act="scopeall">Bring Personal here too</button>' : '<button class="btn" data-act="scopepro">Keep only Professional here</button>'}<button class="btn danger push" data-act="unlink">Disconnect</button></div>
    <p class="hint">It syncs a few seconds after each change, when you open the app, and every two minutes while it is open.</p></section>`;
  }
  return `<section class="card">${head}<p>Connect Dropbox and your phone and computers stay in step. It is free, there is no other server in between, and the app only sees its own folder.</p>
    <fieldset class="f"><legend>What goes on this device?</legend><div class="pick kinds"><label><input type="radio" name="scope" value="all" checked><span class="o">Everything<em>Your phone and your own computer</em></span></label><label><input type="radio" name="scope" value="professional"><span class="o">Professional only<em>A work computer. Personal goals and private notes stay off it</em></span></label></div></fieldset>
    <div class="foot"><button class="btn main" data-act="link">Connect Dropbox</button><button class="link" data-act="linkcode">Use a code instead</button></div>
    <p class="hint">Use a code if Dropbox doesn't bring you back here, which can happen in an app opened from the iPhone home screen.</p></section>`;
}
function phoneCard() {
  if (!WEB || demo || matchMedia('(display-mode: standalone)').matches || navigator.standalone) return '';
  return `<section class="card"><h3>Put it on your phone</h3><p>It opens like an app, full screen, and works offline.</p>${installer ? '<p><button class="btn main" data-act="install">Install it on this device</button></p>' : ''}<ul class="rules"><li><b>iPhone:</b> open this page in Safari, tap Share, then Add to Home Screen. Connect Dropbox from the home screen app, because it keeps its own data.</li><li><b>Android:</b> open this page in Chrome, tap the three dots, then Add to Home screen.</li></ul></section>`;
}
const PROWORDS = 'Your personal goals, tasks, plans, good moments and note are saved to Dropbox first, and then removed from this device. Your other devices keep them.';
function pickScope(go) {
  const scope = connected() ? link.scope : ($('input[name=scope]:checked') || {}).value || 'all';
  if (scope === 'professional' && hasPersonal()) return confirmDlg('Keep only Professional here?', PROWORDS, 'Go on to Dropbox', () => go(scope), false, 'Cancel');
  return go(scope);
}
Object.assign(ACT, {
  sync: () => syncNow().then(ok => { if (ok) toast('Everything is up to date.'); }),
  link: () => pickScope(async scope => { try { location.assign(await startLink(scope, false)); } catch (e) { toast("This browser can't start the connection. Open the page over https, outside a private window."); } }),
  linkcode: () => pickScope(async scope => {
    let url; try { url = await startLink(scope, true); } catch (e) { return toast("This browser can't start the connection. Open the page over https, outside a private window."); }
    openDlg('code', {}, `<div class="dh"><h2 id="dlgt">Connect with a code</h2>${closeBtn}</div><div class="db"><p style="margin-bottom:12px">Open Dropbox, allow the app, copy the code it shows and paste it here.</p><p style="margin-bottom:16px"><a class="btn main" href="${esc(url)}" target="_blank" rel="noopener">Open Dropbox</a></p><form data-form="code" novalidate><label class="f"><span>Code from Dropbox</span><input type="text" name="code" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="err" role="alert"></p><button class="btn main">Connect</button></form></div>`);
  }),
  unlink: () => confirmDlg('Disconnect this device?', 'What is on this device stays here, and the copy in Dropbox stays there. They stop updating each other.', 'Disconnect', () => { unlink(); render(); toast('Disconnected.'); }, true, 'Stay connected'),
  scopepro: () => confirmDlg('Keep only Professional here?', PROWORDS, 'Save and remove', async () => { const ok = await goPro(); render(); toast(ok ? 'Only Professional is on this device now.' : 'Dropbox could not be reached, so nothing was removed.'); }, false, 'Cancel'),
  scopeall: () => confirmDlg('Bring Personal here too?', 'Your personal goals, good moments and note to yourself will be on this device. Not a good idea on a computer other people use.', 'Bring it here', async () => { link.scope = 'all'; saveLink(); await syncNow(); render(); }, false, 'Cancel'),
  install: async () => { const p = installer; installer = null; if (p) { p.prompt(); await p.userChoice; } render(); }
});
FORM.code = async f => {
  const code = f.elements.code.value.trim(), err = $('.err', f); if (!code) { err.textContent = 'Paste the code first.'; return f.elements.code.focus(); }
  const b = $('.btn.main', f); b.disabled = true; err.textContent = '';
  try { await finishLink(code); closeDlg(); render(); toast('Connected to Dropbox.'); } catch (e) { b.disabled = false; err.textContent = e.message; }
};
async function bootSync() {
  if (!WEB) return;
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => { /* still works online */ });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (ui.view === 'settings' && !$('#dlg').open) render(); });
  if (navigator.storage && navigator.storage.persist && (matchMedia('(display-mode: standalone)').matches || connected())) navigator.storage.persist().catch(() => { /* optional */ });
  addEventListener('online', () => syncNow());
  addEventListener('focus', () => { if (connected() && Date.now() - link.last > 20000) syncNow(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden ? syncTimer : connected() && Date.now() - link.last > 20000) syncNow(); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 120000);
  setInterval(() => { if (!document.hidden) showSync(); }, 30000);
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return syncNow();
  history.replaceState(null, '', HOME); // the one-time code doesn't stay in the address
  let p = null; try { p = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { /* none */ }
  ui.view = 'settings'; render();
  if (q.has('error')) { localStorage.removeItem(PKEY); toast('Dropbox was not connected.'); return syncNow(); }
  if (!p || p.state !== q.get('state')) return toast('This connection was started somewhere else. Connect again from here.');
  toast('Connecting to Dropbox…', null, 20000);
  try { await finishLink(q.get('code')); render(); toast(syncErr ? 'Connected, but the first sync has to wait. Settings shows why.' : 'Connected. This device and Dropbox now hold the same data.'); } catch (e) { render(); toast(esc(e.message), null, 8000); }
}
