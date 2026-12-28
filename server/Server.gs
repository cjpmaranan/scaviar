/**
 * Scaviar — SERVER (lives in Drive › Scaviar folder as "Server.gs")
 * The Apps Script loader always runs the newest copy of this file,
 * so changes made here go live within about 1 minute — no redeploying.
 * Do not paste this into Apps Script; paste the loader (Code.gs) instead.
 */
const SERVER_VERSION = 'v26.12.29-0500';
const APP_URL = 'https://cjpmaranan.github.io/scaviar/';
const ROOT_FOLDER_NAME = 'Scaviar';
const USER_FOLDERS = ['Gallery', 'Scans', 'Documents', 'Designs', 'Videos', 'Audio']; // inside each person's own folder
const DEFAULT_USER = 'cjpmaranan';  // owner of everything made before accounts existed
const SEED_USERS = null;            // first-time accounts are created from a private copy only — never put passwords here
let USER = null;                    // the signed-in person for this request
const TOKEN_DAYS = 90;
const MAX_FAILED_LOGINS = 5;      // then locked for 10 minutes; 20 wrong tries in 6 hours lock strangers out for 6 hours
const MIN_PASSWORD = 8;

/* ---------------- setup ---------------- */

function setupLogin(username, password) { // optional: add or reset an account from the Apps Script editor
  if (!username || !password) throw new Error('Type a username and password first.');
  const U = users_(), u = String(username).trim().toLowerCase(), salt = Utilities.getUuid();
  U[u] = Object.assign(U[u] || { n: u.charAt(0).toUpperCase() + u.slice(1) }, { s: salt, h: hash_(salt + password) });
  saveUsers_(U); return 'Login saved for "' + u + '".';
}

// Prepares the Drive folders. Safe to run any time.
function setup() { return topRoot_().getUrl(); }

function systemStatus(loaderVersion) {
  return 'Scaviar server ' + SERVER_VERSION + ' (loader ' + loaderVersion + ') · folder: ' + topRoot_().getUrl();
}

/* ---------------- web entry points ---------------- */

function doGet() {
  return json_({ ok: true, app: 'Scaviar', version: SERVER_VERSION, message: 'Scaviar server is running.' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }
  try {
    if (req.action === 'login') return json_(login_(req));
    // public actions: people you send a link to (signers, share viewers) use these without signing in
    switch (req.action) {
      case 'shareGet': return json_(shareGet_(req));
      case 'envGet':   return json_(envGet_(req));
      case 'envSign':  { const r = envSign_(req); signPush_(req, r, 'sign'); return json_(r); }
      case 'envFinal': return json_(envFinal_(req, false));
      case 'envAsk':   return json_(envAsk_(req, false)); // a question to the sender
      case 'envPass':  return json_(envPass_(req));       // "someone else should sign this"
      case 'pfGet':    return json_(pfGet_(req));         // open signing links: anyone types a name, then signs
      case 'pfStart':  return json_(pfStart_(req));
      case 'envDecline': { const r = envDecline_(req); signPush_(req, r, 'no'); return json_(r); }
      case 'pushPeek':   return json_(pushPeek_(req));
      case 'formGet':    return json_(formGet_(req));    // the public form page (no sign-in)
      case 'formSubmit': return json_(formSubmit_(req)); // the phone asks what to show after a notification arrives (no sign-in on that path)
      case 'dropGet':    return json_(dropGet_(req));    // upload links: people you invite add files to one folder (no sign-in)
      case 'dropStart':  return json_(dropStart_(req));
      case 'dropChunk':  { const r = dropChunk_(req); if (r.done) dropPush_(r); delete r.s; delete r.who; return json_(r); }
    }
    USER = checkToken_(req.token);
    if (!USER) return json_({ ok: false, error: 'AUTH', message: 'Please sign in again.' });
    migrate_(); try { envCare_(); } catch (e) { console.log('care ' + e); }

    switch (req.action) {
      case 'ping':        return json_({ ok: true, version: SERVER_VERSION, rootUrl: getRoot_().getUrl(), username: USER, name: (users_()[USER] || {}).n || USER });
      case 'changePassword': return json_(changePassword_(req));
      case 'upStart':     return json_(upStart_(req));
      case 'upChunk':     return json_(upChunk_(req));
      case 'upStatus':    return json_(upStatus_(req));
      case 'fileChunk':   return json_(fileChunk_(req));
      case 'people':      return json_(people_());
      case 'notesSync':   return json_(notesSync_(req));
      case 'pushStatus':  return json_(pushStatus_());
      case 'ai':          return json_(ai_(req));
      case 'webGet':      return json_(webGet_(req));
      case 'formSave':    return json_(formSave_(req));
      case 'formList':    return json_(formList_());
      case 'formLoad':    return json_(formLoad_(req));
      case 'formResponses': return json_(formResponses_(req));
      case 'formDelete':  return json_(formDelete_(req));
      case 'formRespDelete': return json_(formRespDelete_(req));
      case 'errReport':   return json_(errReport_(req));
      case 'pushSave':    return json_(pushSave_(req));
      case 'pushRemove':  return json_(pushRemove_(req));
      case 'pushTest':    return json_(pushTest_(req));
      case 'recSync':     return json_(recSync_(req));
      case 'storage':     return json_({ ok: true, used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() });
      case 'storageInfo': return json_(storageInfo_(req));
      case 'folderOp':    return json_(folderOp_(req));
      case 'folderTree':  return json_({ ok: true, paths: walkFolders_(getRoot_(), '', 6, []).map(function (x) { return x[1]; }).sort() });
      case 'categories':  return json_({ ok: true, categories: listCategories_(), rootUrl: getRoot_().getUrl() });
      case 'addCategory': return json_(addCategory_(req.name));
      case 'uploadFile':  return json_(uploadFile_(req));
      case 'saveDoc':     return json_(saveDoc_(req));
      case 'list':        return json_(listFiles_(req));
      case 'media':       return json_(media_(req));
      case 'places':      return json_(places_(req));
      case 'thumbs':      return json_(thumbs_(req));
      case 'rename':      return json_(renameFile_(req));
      case 'move':        return json_(moveFile_(req));
      case 'trash':       return json_(trashFile_(req));
      case 'fileData':    return json_(fileData_(req));
      case 'translate':   return json_(translate_(req));
      case 'trashList':   return json_(trashList_(req));
      case 'restore':     return json_(restore_(req));
      case 'deleteForever': return json_(deleteForever_(req));
      case 'setTags':     return json_(setTags_(req));
      case 'officePdf':   return json_(officePdf_(req));
      case 'shareCreate': return json_(shareCreate_(req));
      case 'dropCreate':  return json_(dropCreate_(req));
      case 'dropList':    return json_(dropList_(req));
      case 'dropRevoke':  return json_(dropRevoke_(req));
      case 'shareList':   return json_(shareList_());
      case 'shareRevoke': return json_(shareRevoke_(req));
      case 'envCreate':   return json_(envCreate_(req));
      case 'envList':     return json_(envList_());
      case 'envOwner':    return json_(envOwner_(req));
      case 'envCancel':   return json_(envCancel_(req));
      case 'envReply':    return json_(envAsk_(req, true));
      case 'envEdit':     return json_(envEdit_(req));
      case 'envHere':     return json_(envHere_(req));
      case 'envVerify':   return json_(envVerify_(req));
      case 'sealKey':     return json_(sealKey_(req));
      case 'brand':       return json_(brand_(req));
      case 'tplSave':     return json_(tplSave_(req));
      case 'tplList':     return json_(tplList_());
      case 'tplGet':      return json_(tplGet_(req));
      case 'tplEdit':     return json_(tplEdit_(req));
      case 'envRemind':   return json_(envRemind_(req));
      case 'envFinalize': return json_(envFinal_(req, true));
      case 'sessions':    return json_(sessions_(req));
      case 'sessionEnd':  return json_(sessionEnd_(req));
      case 'bkList':      return json_(bkList_(req));
      case 'bkPut':       return json_(bkPut_(req));
      case 'bkGet':       return json_(bkGet_(req));
      case 'bkGone':      return json_(bkGone_(req));
      case 'logout':      PropertiesService.getScriptProperties().deleteProperty('tok_' + req.token); return json_({ ok: true });
      default:            return json_({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------------- auth ---------------- */

function users_() { // { username: { n: display name, s: salt, h: hash, f: folder id } }
  const props = PropertiesService.getScriptProperties(); let U = {};
  try { U = JSON.parse(props.getProperty('USERS') || '{}') || {}; } catch (e) { U = {}; }
  if (Object.keys(U).some(function (u) { return u !== DEFAULT_USER; })) { // one owner only: other accounts are closed and signed out (their Drive folders are left untouched)
    const gone = Object.keys(U).filter(function (u) { return u !== DEFAULT_USER; }); gone.forEach(function (u) { delete U[u]; props.deleteProperty('inbox_' + u); }); props.setProperty('USERS', JSON.stringify(U));
    const all = props.getProperties(); Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0) { try { const t = JSON.parse(all[k]); if (t.u && gone.indexOf(t.u) >= 0) props.deleteProperty(k); } catch (e) {} } }); }
  if (SEED_USERS) Object.keys(SEED_USERS).forEach(function (u) { if (!U[u]) { const s = Utilities.getUuid(); U[u] = { n: SEED_USERS[u].name, s: s, h: hash_(s + SEED_USERS[u].pass) }; props.setProperty('USERS', JSON.stringify(U)); } });
  return U;
}
function saveUsers_(U) { PropertiesService.getScriptProperties().setProperty('USERS', JSON.stringify(U)); }

function login_(req) {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const user = String(req.username || '').trim().toLowerCase(), known = devKnown_(req.dk); // a phone or computer that signed in before has its own counter
  const fk = known ? 'failsk_' + String(req.dk).slice(0, 12) : 'fails_' + user.replace(/[^a-z0-9]/g, '').slice(0, 40), fails = Number(cache.get(fk) || 0), day = known ? 0 : Number(cache.get('failsd') || 0);
  if (fails >= MAX_FAILED_LOGINS) return { ok: false, error: 'Too many tries. Wait 10 minutes and try again.' };
  if (day >= 20) return { ok: false, error: 'Too many tries from new devices. Use a phone or computer that has signed in before, or wait 6 hours.' };
  const U = users_(), rec = user === DEFAULT_USER ? U[user] : null;
  if (!rec || hash_(rec.s + String(req.password || '')) !== rec.h) {
    cache.put(fk, String(fails + 1), 600);
    if (!known) { cache.put('failsd', String(day + 1), 21600);
      if (day + 1 === MAX_FAILED_LOGINS) { try { pushSend_(pushDevs_(), { title: 'Someone tried to sign in to Scaviar', body: 'Five wrong passwords from a new device. They did not get in.', tag: 'signin', url: './' }, 'high'); } catch (e) {} } }
    return { ok: false, error: 'Wrong username or password.' };
  }
  cache.remove(fk); if (!known) cache.remove('failsd');
  USER = user; migrate_();

  // clean expired tokens
  const now = Date.now();
  const all = props.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0 && tokExp_(all[k]) < now) props.deleteProperty(k); });

  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('tok_' + token, JSON.stringify({ e: now + TOKEN_DAYS * 86400000, u: user, d: devName_(req.device), c: now, l: now }));
  return { ok: true, token: token, dk: known ? undefined : devAdd_(), username: user, name: rec.n, rootUrl: getRoot_().getUrl(), categories: listCategories_() };
}

function tokExp_(v) { if (/^\d+$/.test(String(v))) return Number(v); try { return Number(JSON.parse(v).e) || 0; } catch (e) { return 0; } }

function checkToken_(token) { // returns the username, or null
  if (!token) return null;
  const v = PropertiesService.getScriptProperties().getProperty('tok_' + token);
  if (!v || tokExp_(v) < Date.now()) return null;
  if (/^\d+$/.test(String(v))) return DEFAULT_USER; // sessions from before accounts belong to the first owner
  try { const t = JSON.parse(v), u = t.u; if (!users_()[u]) return null;
    if (Date.now() - (t.l || 0) > 6 * 3600000) { t.l = Date.now(); try { PropertiesService.getScriptProperties().setProperty('tok_' + token, JSON.stringify(t)); } catch (e) {} } // when this device was last used
    return u; } catch (e) { return null; }
}

/* devices that have signed in with the right password (only a fingerprint of each key is kept) */
function devName_(d) { return cleanName_(String(d || '')).slice(0, 40); }
function devList_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('DEV_KEYS') || '[]'); } catch (e) { return []; } }
function devKnown_(k) { k = String(k || ''); return k.length > 20 && devList_().indexOf(hash_(k).slice(0, 32)) >= 0; }
function devAdd_() { const k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); PropertiesService.getScriptProperties().setProperty('DEV_KEYS', JSON.stringify(devList_().concat([hash_(k).slice(0, 32)]).slice(-20))); return k; }
function sessions_(req) { // where you are signed in; the real sign-in keys are never sent back
  const all = PropertiesService.getScriptProperties().getProperties(), out = [], now = Date.now();
  Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') !== 0 || tokExp_(all[k]) < now) return; let t = {}; try { t = JSON.parse(all[k]); } catch (e) {} if (typeof t !== 'object') t = {}; if ((t.u || DEFAULT_USER) !== USER) return;
    out.push({ id: hash_(k).slice(0, 16), device: t.d || '', since: t.c || 0, last: t.l || 0, me: k === 'tok_' + req.token }); });
  out.sort(function (a, b) { return (b.me - a.me) || (b.last - a.last); }); return { ok: true, sessions: out, dk: req.needKey ? devAdd_() : undefined };
}
function sessionEnd_(req) { // sign out one device, or every device but this one
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(); let n = 0;
  Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') !== 0 || k === 'tok_' + req.token) return; if (req.others || hash_(k).slice(0, 16) === String(req.id || '')) { props.deleteProperty(k); n++; } });
  if (req.others) props.deleteProperty('DEV_KEYS'); // the other devices are strangers again
  return { ok: true, ended: n, dk: req.others ? devAdd_() : undefined };
}

function changePassword_(req) {
  const U = users_(), rec = U[USER]; if (!rec) return { ok: false, error: 'Account not found.' };
  if (hash_(rec.s + String(req.old || '')) !== rec.h) return { ok: false, error: 'Your current password is not right.' };
  const nw = String(req.password || ''); if (nw.length < MIN_PASSWORD) return { ok: false, error: 'Use at least ' + MIN_PASSWORD + ' characters.' }; if (/^(.)\1+$/.test(nw) || /^(12345678|password|qwerty)/i.test(nw) || nw.toLowerCase().indexOf(USER) >= 0) return { ok: false, error: 'That password is too easy to guess. Try three or four words together.' };
  rec.s = Utilities.getUuid(); rec.h = hash_(rec.s + nw); saveUsers_(U);
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(); // sign out this person's other phones
  Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0 && k !== 'tok_' + req.token) { try { if ((JSON.parse(all[k]).u || DEFAULT_USER) === USER) props.deleteProperty(k); } catch (e) { if (USER === DEFAULT_USER) props.deleteProperty(k); } } });
  return { ok: true };
}

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* ---------------- folders ---------------- */

function topRoot_() { // My Drive › Scaviar (holds one folder per person, plus the server and hidden system folders)
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ROOT_ID');
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {}
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const it = DriveApp.getRootFolder().getFoldersByName(ROOT_FOLDER_NAME);
    const folder = it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(ROOT_FOLDER_NAME);
    props.setProperty('ROOT_ID', folder.getId());
    return folder;
  } finally { lock.releaseLock(); }
}

function getRoot_() { // the signed-in person's own folder: Scaviar › Christian (only they can reach it from the app)
  if (!USER) throw new Error('Please sign in again.');
  return userRoot_(USER);
}
function userRoot_(who) {
  const U = users_(), rec = U[who]; if (!rec) throw new Error('Please sign in again.');
  if (rec.f) { try { const f = DriveApp.getFolderById(rec.f); if (!f.isTrashed()) return f; } catch (e) {} }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const top = topRoot_(), name = cleanName_(rec.n || who), it = top.getFoldersByName(name);
    const f = it.hasNext() ? it.next() : top.createFolder(name);
    USER_FOLDERS.forEach(function (c) { if (!f.getFoldersByName(c).hasNext()) f.createFolder(c); });
    const U2 = users_(); U2[who].f = f.getId(); saveUsers_(U2);
    return f;
  } finally { lock.releaseLock(); }
}

function migrate_() { // once: the old shared folders become the first owner's own; empty old default folders go to the trash
  const props = PropertiesService.getScriptProperties(); if (props.getProperty('MIGRATED_USERS')) return;
  const keep = USER; USER = users_()[DEFAULT_USER] ? DEFAULT_USER : USER; if (!USER) return;
  try {
    const mine = getRoot_(), names = {}, U = users_(); Object.keys(U).forEach(function (u) { names[cleanName_(U[u].n || u)] = 1; });
    const it = topRoot_().getFolders(), OLD = ['Receipts', 'IDs', 'Work', 'Personal', 'Bills', 'Notes'];
    while (it.hasNext()) { const f = it.next(), n = f.getName(); if (n.charAt(0) === '.' || names[n] || f.getId() === mine.getId()) continue;
      const empty = !f.getFiles().hasNext() && !f.getFolders().hasNext();
      if (empty && OLD.indexOf(n) >= 0) { f.setTrashed(true); continue; }
      const same = mine.getFoldersByName(n);
      if (same.hasNext()) { const t = same.next(), fi = f.getFiles(); while (fi.hasNext()) fi.next().moveTo(t); const fo = f.getFolders(); while (fo.hasNext()) fo.next().moveTo(t); f.setTrashed(true); }
      else f.moveTo(mine); }
    props.setProperty('MIGRATED_USERS', String(Date.now()));
  } finally { USER = keep; }
}

function cleanName_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function cleanPath_(s) { // a folder path like "Work/Receipts 2026" — each level cleaned, at most 8 deep
  return String(s || '').split('/').map(cleanName_).filter(String).slice(0, 8).join('/');
}
function getCategory_(name) { // the folder at this path inside the person's Scaviar folder; any missing level is made
  const path = cleanPath_(name) || 'Personal', parts = path.split('/');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    let f = getRoot_();
    for (let i = 0; i < parts.length; i++) { const it = f.getFoldersByName(parts[i]); f = it.hasNext() ? it.next() : f.createFolder(parts[i]); }
    return f;
  } finally { lock.releaseLock(); }
}
function findFolder_(path) { // the folder at this path, or null (never creates)
  path = cleanPath_(path); if (!path) return null; let f = getRoot_();
  const parts = path.split('/'); for (let i = 0; i < parts.length; i++) { const it = f.getFoldersByName(parts[i]); if (!it.hasNext()) return null; f = it.next(); } return f;
}
function walkFolders_(folder, path, depth, out) { // every folder under this one (hidden system folders skipped)
  const it = folder.getFolders();
  while (it.hasNext()) { const f = it.next(), n = f.getName(); if (n.charAt(0) === '.') continue; const p = path ? path + '/' + n : n; out.push([f, p]); if (depth > 1) walkFolders_(f, p, depth - 1, out); }
  return out;
}
function subfolders_(folder, path) {
  const out = [], it = folder.getFolders();
  while (it.hasNext()) { const f = it.next(), n = f.getName(); if (n.charAt(0) === '.') continue; let count = 0, size = 0; const fi = f.getFiles(); while (fi.hasNext() && count < 999) { const x = fi.next(); count++; try { size += x.getSize(); } catch (e) {} } let subs = 0; const si = f.getFolders(); while (si.hasNext()) { if (si.next().getName().charAt(0) !== '.') subs++; }
    out.push({ name: n, path: path + '/' + n, id: f.getId(), count: count, size: size, subs: subs }); }
  out.sort(function (a, b) { return a.name.localeCompare(b.name); }); return out;
}
function folderOp_(req) { // rename or delete (to Drive's trash) a folder or subfolder
  const path = cleanPath_(req.path), f = findFolder_(path); if (!f) return { ok: false, error: 'Folder not found.' };
  if (req.op === 'rename') { const n = cleanName_(req.name); if (!n) return { ok: false, error: 'Folder name is empty.' }; f.setName(n); const parts = path.split('/'); parts[parts.length - 1] = n; return { ok: true, path: parts.join('/'), categories: listCategories_() }; }
  if (req.op === 'trash') { f.setTrashed(true); return { ok: true, categories: listCategories_() }; }
  return { ok: false, error: 'Unknown folder action.' };
}
function storageInfo_(req) { // what the Scaviar folder holds, by kind and by top folder — kept for 6 hours (a big Drive takes a while to count)
  const cache = CacheService.getUserCache(), key = 'scv_store_' + getRoot_().getId(), hit = req && req.fresh ? null : cache.get(key); if (hit) { const o = JSON.parse(hit); o.cached = true; return o; }
  const kinds = { photos: 0, videos: 0, audio: 0, documents: 0, other: 0 }, counts = { photos: 0, videos: 0, audio: 0, documents: 0, other: 0 }, top = {}, big = [], t0 = Date.now(); let n = 0, partial = false;
  const all = walkFolders_(getRoot_(), '', 8, []);
  for (let i = 0; i < all.length && !partial; i++) { const fo = all[i][0], p = all[i][1], tp = p.split('/')[0], it = fo.getFiles();
    while (it.hasNext()) { if (Date.now() - t0 > 22000) { partial = true; break; } const f = it.next(); let sz = 0, m = ''; try { sz = f.getSize(); m = f.getMimeType(); } catch (e) {} const k = /^image\//.test(m) ? 'photos' : /^video\//.test(m) ? 'videos' : /^audio\//.test(m) ? 'audio' : /pdf|document|sheet|presentation|word|excel|powerpoint|text\/|json/.test(m) ? 'documents' : 'other';
      kinds[k] += sz; counts[k]++; top[tp] = (top[tp] || 0) + sz; n++; if (sz > 20 * 1048576) big.push({ id: f.getId(), name: f.getName(), size: sz, mime: m, category: p }); } }
  big.sort(function (a, b) { return b.size - a.size; });
  const o = { ok: true, used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit(), scaviar: Object.keys(kinds).reduce(function (a, k) { return a + kinds[k]; }, 0), kinds: kinds, counts: counts, folders: Object.keys(top).map(function (k) { return { name: k, size: top[k] }; }).sort(function (a, b) { return b.size - a.size; }), big: big.slice(0, 30), files: n, partial: partial, at: Date.now() };
  try { if (!partial) cache.put(key, JSON.stringify(o), 21600); } catch (e) {} return o;
}

function listCategories_() {
  const out = [];
  const it = getRoot_().getFolders();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().charAt(0) === '.') continue; // system folders (signing data) stay hidden
    let count = 0; const fi = f.getFiles();
    while (fi.hasNext() && count < 999) { fi.next(); count++; }
    out.push({ name: f.getName(), id: f.getId(), url: f.getUrl(), count: count });
  }
  out.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return out;
}

function addCategory_(name) {
  name = cleanPath_(name);
  if (!name) return { ok: false, error: 'Folder name is empty.' };
  getCategory_(name);
  return { ok: true, categories: listCategories_() };
}

/* ---------------- files ---------------- */

function uploadFile_(req) {
  const folder = getCategory_(req.category);
  const name = cleanName_(req.name) || 'Scan';
  const bytes = Utilities.base64Decode(req.data);
  const blob = Utilities.newBlob(bytes, req.mime || 'application/octet-stream', name);
  const file = folder.createFile(blob);
  if (req.description) file.setDescription(String(req.description).slice(0, 4000));
  return { ok: true, file: fileInfo_(file, cleanPath_(req.category) || 'Personal') };
}

function saveDoc_(req) {
  const folder = getCategory_(req.category);
  const doc = DocumentApp.create(cleanName_(req.name) || 'Scan text');
  const body = doc.getBody();
  body.setText(String(req.text || ''));
  doc.saveAndClose();
  const file = DriveApp.getFileById(doc.getId());
  file.moveTo(folder);
  return { ok: true, file: fileInfo_(file, cleanPath_(req.category) || 'Personal') };
}

function fileInfo_(file, category) {
  let tags = [];
  let taken = 0, created = 0;
  try { const d = file.getDescription() || ''; const m = d.match(/^Tags: (.*)$/m); if (m) tags = m[1].split(',').map(function (t) { return t.trim(); }).filter(String); const tk = d.match(/^Taken: (\d{10,13})$/m); if (tk) taken = Number(tk[1]); } catch (e) {}
  try { created = file.getDateCreated().getTime(); } catch (e) {}
  return {
    tags: tags,
    taken: taken || undefined,
    created: created || undefined,
    id: file.getId(),
    name: file.getName(),
    url: file.getUrl(),
    mime: file.getMimeType(),
    size: file.getSize(),
    date: file.getLastUpdated().getTime(),
    category: category
  };
}

function thumbs_(req) { // small Google-made previews, only for files inside the Scaviar folder
  const out = {};
  (req.ids || []).slice(0, 30).forEach(function (id) {
    try { const b = ownFile_(String(id)).file.getThumbnail(); if (b) out[id] = 'data:' + (b.getContentType() || 'image/png') + ';base64,' + Utilities.base64Encode(b.getBytes()); } catch (e) {}
  });
  return { ok: true, thumbs: out };
}


function listFiles_(req) {
  const q = String(req.q || '').trim().replace(/\\/g, '').replace(/'/g, "\\'");
  let query = q ? "(title contains '" + q + "' or fullText contains '" + q + "') and trashed = false" : 'trashed = false';
  const A = req.adv || {}, TY = { photo: "mimeType contains 'image/'", video: "mimeType contains 'video/'", audio: "mimeType contains 'audio/'", pdf: "mimeType = 'application/pdf'",
    doc: "(mimeType contains 'wordprocessing' or mimeType = 'application/msword' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'text/plain' or mimeType = 'application/rtf')",
    sheet: "(mimeType contains 'spreadsheet' or mimeType = 'application/vnd.ms-excel' or mimeType = 'text/csv' or mimeType = 'application/vnd.google-apps.spreadsheet')",
    slide: "(mimeType contains 'presentation' or mimeType = 'application/vnd.ms-powerpoint' or mimeType = 'application/vnd.google-apps.presentation')", zip: "(mimeType contains 'zip' or mimeType contains 'compressed')" };
  if (A.type && TY[A.type]) query += ' and ' + TY[A.type];
  if (A.after) query += " and modifiedDate > '" + new Date(Number(A.after)).toISOString() + "'";
  if (A.before) query += " and modifiedDate < '" + new Date(Number(A.before)).toISOString() + "'";
  let folders = [], subs = null;
  if (req.category) { const p = cleanPath_(req.category) || 'Personal', fo = getCategory_(p); folders.push([fo, p]); subs = subfolders_(fo, p); }
  else folders = walkFolders_(getRoot_(), '', 6, []);

  const out = [];
  folders.forEach(function (pair) {
    const it = pair[0].searchFiles(query);
    let n = 0;
    while (it.hasNext() && n < 300) { out.push(fileInfo_(it.next(), pair[1])); n++; }
  });
  let res = out; if (A.minSize) res = res.filter(function (f) { return (f.size || 0) >= Number(A.minSize); }); if (A.maxSize) res = res.filter(function (f) { return (f.size || 0) <= Number(A.maxSize); });
  res = res.filter(function (f) { return !/^Locked(\/|$)/.test(f.category || '') || req.category; }); /* the Locked folder never shows up in search */
  res.sort(function (a, b) { return b.date - a.date; });
  return { ok: true, files: res.slice(0, Number(req.limit) || 200), folders: subs || undefined };
}

function media_(req) { // every photo and video in the Scaviar folder, page by page (for the Photos tab)
  const pairs = walkFolders_(getRoot_(), '', 6, []), PATH = {}; pairs.forEach(function (x) { PATH[x[0].getId()] = x[1]; }); const folders = pairs.map(function (x) { return x[0]; }); // photos in subfolders count too
  folders.sort(function (a, b) { return a.getId() < b.getId() ? -1 : 1; });
  const st = req.cont ? JSON.parse(req.cont) : { i: 0, t: null }, out = [], t0 = Date.now(), max = Math.min(600, Number(req.page) || 400);
  const q = "(mimeType contains 'image/' or mimeType contains 'video/') and trashed = false";
  while (st.i < folders.length && out.length < max && Date.now() - t0 < 20000) {
    const fo = folders[st.i], iter = st.t ? DriveApp.continueFileIterator(st.t) : fo.searchFiles(q);
    while (iter.hasNext() && out.length < max) out.push(fileInfo_(iter.next(), PATH[fo.getId()] || fo.getName()));
    if (iter.hasNext()) { st.t = iter.getContinuationToken(); break; }
    st.i++; st.t = null;
  }
  return { ok: true, files: out, next: st.i < folders.length ? JSON.stringify(st) : null };
}


function places_(req) { // photos that have a GPS location (read by Google Drive from the photo's EXIF), for the map in Photos
  const folders = walkFolders_(getRoot_(), '', 6, []).map(function (x) { return x[0]; }); // subfolders too
  folders.sort(function (a, b) { return a.getId() < b.getId() ? -1 : 1; });
  const st = req.cont ? JSON.parse(req.cont) : { i: 0, tok: null }, out = [], t0 = Date.now(); let scanned = 0;
  while (st.i < folders.length && Date.now() - t0 < 20000) {
    const fo = folders[st.i], q = "'" + fo.getId() + "' in parents and trashed = false and mimeType contains 'image/'";
    const url = 'https://www.googleapis.com/drive/v3/files?pageSize=1000&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,createdTime,imageMediaMetadata(location,time))') + '&q=' + encodeURIComponent(q) + (st.tok ? '&pageToken=' + encodeURIComponent(st.tok) : '');
    let r; try { r = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }); }
    catch (e) { if (/permission|authoriz|UrlFetchApp/i.test(String(e))) return { ok: false, error: 'NEEDS_UPDATE', message: 'The map needs the one-time server update (Code.gs) first.' }; throw e; }
    if (r.getResponseCode() !== 200) return { ok: false, error: 'Drive said ' + r.getResponseCode() };
    const j = JSON.parse(r.getContentText());
    (j.files || []).forEach(function (f) { scanned++; const m = f.imageMediaMetadata || {}, L = m.location; if (L && isFinite(L.latitude) && isFinite(L.longitude) && !(L.latitude === 0 && L.longitude === 0)) out.push({ id: f.id, name: f.name, mime: f.mimeType, lat: Math.round(L.latitude * 1e5) / 1e5, lng: Math.round(L.longitude * 1e5) / 1e5, t: m.time || f.createdTime, category: fo.getName() }); });
    if (j.nextPageToken) st.tok = j.nextPageToken; else { st.i++; st.tok = null; }
  }
  return { ok: true, places: out, scanned: scanned, next: st.i < folders.length ? JSON.stringify(st) : null };
}

function ownFile_(id) { // the file must sit somewhere inside the person's Scaviar folder (any depth); returns its folder and that folder's path
  const file = DriveApp.getFileById(id), rootId = getRoot_().getId(), parents = file.getParents();
  while (parents.hasNext()) {
    const p = parents.next(), names = [p.getName()]; let cur = p;
    for (let d = 0; d < 10; d++) { const pp = cur.getParents(); if (!pp.hasNext()) break; const up = pp.next(); if (up.getId() === rootId) return { file: file, folder: p, path: names.reverse().join('/') }; names.push(up.getName()); cur = up; }
  }
  throw new Error('That file is not in your Scaviar folder.');
}

function renameFile_(req) {
  const o = ownFile_(req.id);
  const name = cleanName_(req.name);
  if (!name) return { ok: false, error: 'Name is empty.' };
  o.file.setName(name);
  return { ok: true, file: fileInfo_(o.file, o.path) };
}

function moveFile_(req) {
  const o = ownFile_(req.id);
  const folder = getCategory_(req.category);
  o.file.moveTo(folder);
  return { ok: true, file: fileInfo_(o.file, cleanPath_(req.category) || 'Personal') };
}



function fileData_(req) { // the bytes of one of your own Scaviar files (for merging several files on the phone)
  const o = ownFile_(req.id), b = o.file.getBlob();
  if (b.getBytes().length > 25 * 1024 * 1024) return { ok: false, error: o.file.getName() + ' is over 25 MB.' };
  return { ok: true, name: o.file.getName(), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
}

function trashFile_(req) {
  const o = ownFile_(req.id);
  o.file.setTrashed(true);
  return { ok: true };
}

function trashList_(req) { // files in Drive's trash that came from the Scaviar folder ("Recently deleted")
  const out = [], all = walkFolders_(getRoot_(), '', 6, []), t0 = Date.now(); // subfolders too
  for (let i = 0; i < all.length && Date.now() - t0 < 20000; i++) { const fo = all[i][0]; const fi = fo.searchFiles('trashed = true'); while (fi.hasNext() && out.length < 500) { const f = fi.next(); if (f.isTrashed()) { const o = fileInfo_(f, all[i][1]); o.trashedAt = f.getLastUpdated().getTime(); out.push(o); } } }
  const gone = [], look = function (folder, path) { try { const it = folder.searchFolders('trashed = true'); while (it.hasNext() && gone.length < 60) { const f = it.next(); if (!f.isTrashed() || f.getName().charAt(0) === '.') continue; let n = 0; try { const fi = f.getFiles(); while (fi.hasNext() && n < 999) { fi.next(); n++; } } catch (e) {} gone.push({ id: f.getId(), name: f.getName(), path: path ? path + '/' + f.getName() : f.getName(), count: n }); } } catch (e) {} };
  look(getRoot_(), ''); for (let i = 0; i < all.length && Date.now() - t0 < 24000; i++) look(all[i][0], all[i][1]);
  out.sort(function (a, b) { return b.trashedAt - a.trashedAt; }); return { ok: true, files: out, folders: gone };
}

function restore_(req) { if (req.folder) { const f = DriveApp.getFolderById(String(req.id)), rootId = getRoot_().getId(); let cur = f, ok = false; for (let d = 0; d < 10 && !ok; d++) { const p = cur.getParents(); if (!p.hasNext()) break; cur = p.next(); ok = cur.getId() === rootId; }
    if (!ok) return { ok: false, error: 'That folder is not in your Scaviar folder.' }; f.setTrashed(false); return { ok: true, categories: listCategories_() }; }
  const o = ownFile_(req.id); o.file.setTrashed(false); return { ok: true }; }

function deleteForever_(req) { // permanently delete a file that is already in the trash
  const o = ownFile_(req.id); if (!o.file.isTrashed()) return { ok: false, error: 'Move it to the trash first.' };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(req.id), { method: 'delete', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) return { ok: false, error: 'Drive said ' + r.getResponseCode() }; return { ok: true };
}

function translate_(req) {
  if (req.texts) { // many short texts (captions, document lines, design text): translate joined by new lines, keep the order
    const L = (req.texts || []).slice(0, 400).map(function (t) { return String(t == null ? '' : t).replace(/\s*\n\s*/g, ' '); }), out = new Array(L.length), to = req.to || 'en', from = req.from || '';
    let i = 0; while (i < L.length) { let j = i, n = 0; while (j < L.length && n + L[j].length < 4500) { n += L[j].length + 1; j++; } if (j === i) j = i + 1;
      const chunk = L.slice(i, j), tr = String(LanguageApp.translate(chunk.join('\n'), from, to) || '').split('\n');
      if (tr.length === chunk.length) tr.forEach(function (t, k) { out[i + k] = t; }); else chunk.forEach(function (t, k) { out[i + k] = t.trim() ? LanguageApp.translate(t, from, to) : t; });
      i = j; }
    return { ok: true, texts: out };
  }
  const text = String(req.text || '').slice(0, 20000);
  if (!text.trim()) return { ok: false, error: 'No text to translate.' };
  // translate in chunks so long scans still work
  const parts = text.match(/[\s\S]{1,4500}(\n|$)|[\s\S]{1,4500}/g) || [text];
  const out = parts.map(function (p) { return LanguageApp.translate(p, '', req.to || 'en'); }).join('');
  return { ok: true, text: out };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- tags ---------------- */

function setTags_(req) {
  const o = ownFile_(req.id);
  const tags = (req.tags || []).map(function (t) { return cleanName_(t).replace(/,/g, ' ').slice(0, 30); }).filter(String).slice(0, 12);
  let d = (o.file.getDescription() || '').replace(/^Tags: .*\n?/m, '');
  if (tags.length) d = 'Tags: ' + tags.join(', ') + '\n' + d;
  o.file.setDescription(d.slice(0, 4000));
  return { ok: true, file: fileInfo_(o.file, o.path) };
}

/* ---------------- Word / Excel / PowerPoint → PDF (Google Drive converts it, free) ---------------- */

function sysFolder_(name) {
  const root = topRoot_(), it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function officePdf_(req) {
  const name = cleanName_(req.name) || 'Document';
  const mime = String(req.mime || '');
  const lower = name.toLowerCase();
  const target = /sheet|excel|\.xlsx?$|\.ods$|\.csv$/.test(mime + ' ' + lower) ? 'application/vnd.google-apps.spreadsheet'
    : /presentation|powerpoint|\.pptx?$|\.odp$/.test(mime + ' ' + lower) ? 'application/vnd.google-apps.presentation'
    : 'application/vnd.google-apps.document';
  const tmp = sysFolder_('.tmp');
  const src = tmp.createFile(Utilities.newBlob(Utilities.base64Decode(req.data), mime || 'application/octet-stream', name));
  let conv = null;
  try {
    let res;
    try {
      res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + src.getId() + '/copy?fields=id', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
        payload: JSON.stringify({ mimeType: target, name: name + ' (converting)', parents: [tmp.getId()] })
      });
    } catch (e) {
      if (/permission|authoriz|UrlFetchApp/i.test(String(e))) return { ok: false, error: 'NEEDS_UPDATE', message: 'Office to PDF needs the one-time server update (Code.gs) first.' };
      throw e;
    }
    if (res.getResponseCode() !== 200) return { ok: false, error: 'Google Drive couldn\'t convert that file (' + res.getResponseCode() + '). Is it a Word, Excel or PowerPoint file?' };
    conv = DriveApp.getFileById(JSON.parse(res.getContentText()).id);
    const pdf = conv.getAs('application/pdf');
    return { ok: true, name: name.replace(/\.[a-z0-9]+$/i, '') + '.pdf', data: Utilities.base64Encode(pdf.getBytes()) };
  } finally {
    try { src.setTrashed(true); } catch (e) {}
    try { if (conv) conv.setTrashed(true); } catch (e) {}
  }
}

/* ---------------- email (works once the loader allows MailApp; otherwise links are shared by hand) ---------------- */

function canMail_() {
  try { return MailApp.getRemainingDailyQuota() > 0; } catch (e) { return false; }
}

function mail_(to, subject, html, attachments) {
  if (!to || !/@/.test(to)) return false;
  try {
    const o = { to: to, subject: subject, htmlBody: html, name: 'Scaviar' };
    if (attachments) o.attachments = attachments;
    MailApp.sendEmail(o);
    return true;
  } catch (e) { return false; }
}

function esc_(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

function mailBox_(title, lines, button, url) {
  return '<div style="font-family:Helvetica,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1D1F24">' +
    '<div style="font-size:13px;letter-spacing:.2em;color:#9C7A3C;font-weight:700">SCAVIAR</div>' +
    '<h2 style="margin:10px 0 14px;font-size:22px">' + esc_(title) + '</h2>' +
    lines.map(function (l) { return '<p style="font-size:15px;line-height:1.5;margin:0 0 10px">' + l + '</p>'; }).join('') +
    (url ? '<p style="margin:22px 0"><a href="' + url + '" style="background:#1D1F24;color:#fff;text-decoration:none;padding:13px 22px;border-radius:12px;font-weight:600;display:inline-block">' + esc_(button) + '</a></p>' : '') +
    '<p style="font-size:12px;color:#7A7F88">Sent with Scaviar.</p></div>';
}

/* ---------------- share links with password and expiry ---------------- */

function newTok_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 22); }

function shareCreate_(req) {
  const days = Number(req.days) || 0;
  const tok = newTok_();
  let rec;
  if (req.folder) { // a whole folder: the link lists what is inside (subfolders too) and opens any file in it
    const fo = findFolder_(req.folder); if (!fo) return { ok: false, error: 'Folder not found' };
    const path = cleanPath_(req.folder);
    rec = { u: USER, fid: fo.getId(), id: fo.getId(), name: path.split('/').pop(), path: path, mime: 'folder', size: 0, created: Date.now(), exp: days ? Date.now() + days * 86400000 : 0, views: 0, dl: req.download !== false };
  } else {
    const o = ownFile_(req.id);
    rec = { u: USER, id: o.file.getId(), name: o.file.getName(), mime: o.file.getMimeType(), size: o.file.getSize(), created: Date.now(), exp: days ? Date.now() + days * 86400000 : 0, views: 0, dl: req.download !== false };
  }
  if (req.password) { rec.salt = Utilities.getUuid(); rec.ph = hash_(rec.salt + String(req.password)); }
  PropertiesService.getScriptProperties().setProperty('sh_' + tok, JSON.stringify(rec));
  return { ok: true, tok: tok, share: shareOut_(tok, rec) };
}

function shareOut_(tok, r) { return { tok: tok, id: r.id, folder: !!r.fid, path: r.path || '', name: r.name, exp: r.exp, views: r.views, password: !!r.ph, created: r.created, expired: !!(r.exp && r.exp < Date.now()) }; }

function shareList_() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), out = [];
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('sh_') !== 0) return;
    let r; try { r = JSON.parse(all[k]); } catch (e) { props.deleteProperty(k); return; }
    if (r.exp && r.exp < Date.now() - 30 * 86400000) { props.deleteProperty(k); return; } // forget links expired over a month ago
    if ((r.u || DEFAULT_USER) !== USER) return; // each person sees only their own links
    out.push(shareOut_(k.slice(3), r));
  });
  out.sort(function (a, b) { return b.created - a.created; });
  return { ok: true, shares: out };
}

function shareRevoke_(req) { const props = PropertiesService.getScriptProperties(), k = 'sh_' + String(req.tok || ''), raw = props.getProperty(k); if (raw) { let r = {}; try { r = JSON.parse(raw); } catch (e) {} if ((r.u || DEFAULT_USER) !== USER) return { ok: false, error: 'That link is not yours.' }; props.deleteProperty(k); } return { ok: true }; }

function shareGet_(req) {
  const props = PropertiesService.getScriptProperties(), key = 'sh_' + String(req.s || '');
  const raw = props.getProperty(key);
  if (!raw) return { ok: false, error: 'This link doesn\'t exist or was turned off by the owner.' };
  const r = JSON.parse(raw);
  if (r.exp && r.exp < Date.now()) return { ok: false, error: 'This link has expired.' };
  if (r.ph) {
    const cache = CacheService.getScriptCache(), fk = 'shf_' + req.s, fails = Number(cache.get(fk) || 0);
    if (fails >= 8) return { ok: false, error: 'Too many wrong passwords. Try again in 15 minutes.' };
    if (!req.password) return { ok: false, error: 'PASSWORD', name: r.name };
    if (hash_(r.salt + String(req.password)) !== r.ph) { cache.put(fk, String(fails + 1), 900); return { ok: false, error: 'PASSWORD', wrong: true, name: r.name }; }
  }
  if (req.part != null) return sharePart_(req, r);
  if (r.fid) return shareFolderGet_(req, r, props, key);
  let file;
  try { file = DriveApp.getFileById(r.id); if (file.isTrashed()) throw new Error('gone'); } catch (e) { return { ok: false, error: 'The owner deleted this file.' }; }
  if (file.getSize() > SHARE_MAX) return { ok: false, error: 'This file is too big to open from a link (over 500 MB).' };
  if (file.getSize() > SHARE_OLD && !req.parts) return { ok: false, error: 'This file is too big to open from a link (over 30 MB).' };
  r.views = (r.views || 0) + 1; r.last = Date.now(); props.setProperty(key, JSON.stringify(r));
  return { ok: true, name: file.getName(), mime: file.getMimeType(), size: file.getSize(), exp: r.exp, download: r.dl !== false, id: r.id, big: (!!req.parts && file.getSize() > SHARE_ONE) || undefined, data: req.parts && file.getSize() > SHARE_ONE ? undefined : Utilities.base64Encode(file.getBlob().getBytes()) };
}

const SHARE_ONE = 8 * 1024 * 1024, SHARE_OLD = 30 * 1024 * 1024, SHARE_MAX = 500 * 1024 * 1024; // up to 8 MB in one go, bigger files in 4 MB parts (SHARE_OLD: pages opened before this version)
function inFolder_(f, fid) { let cur = f.getParents(); for (let d = 0; d < 10 && cur.hasNext(); d++) { const p = cur.next(); if (p.getId() === fid) return true; cur = p.getParents(); } return false; }
function sharePart_(req, r) { // one part of a big shared file (the password and the date were checked just before)
  let f; try { f = DriveApp.getFileById(r.fid ? String(req.file || '') : r.id); if (f.isTrashed()) throw new Error('gone'); } catch (e) { return { ok: false, error: 'The owner deleted this file.' }; }
  if (r.fid && !inFolder_(f, r.fid)) return { ok: false, error: 'That file is not in this shared folder.' };
  const size = f.getSize(), start = Math.max(0, Number(req.part) || 0), end = Math.min(size, start + 4194304) - 1; if (size > SHARE_MAX) return { ok: false, error: 'This file is too big to open from a link (over 500 MB).' }; if (start >= size) return { ok: true, data: '', done: true };
  const g = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.getId()) + '?alt=media', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + start + '-' + end }, muteHttpExceptions: true });
  if (g.getResponseCode() !== 206 && g.getResponseCode() !== 200) return { ok: false, error: 'Drive said ' + g.getResponseCode() };
  return { ok: true, data: Utilities.base64Encode(g.getBlob().getBytes()), done: end + 1 >= size };
}

function shareFolderGet_(req, r, props, key) { // shared folder: the list, or one file inside it
  let fo; try { fo = DriveApp.getFolderById(r.fid); if (!fo || fo.isTrashed()) throw new Error('gone'); } catch (e) { return { ok: false, error: 'The owner deleted this folder.' }; }
  if (req.file) { // only a file that really sits inside the shared folder (any depth)
    let f; try { f = DriveApp.getFileById(String(req.file)); } catch (e) { return { ok: false, error: 'File not found' }; }
    if (!f || f.isTrashed()) return { ok: false, error: 'File not found' };
    const inside = inFolder_(f, r.fid);
    if (!inside) return { ok: false, error: 'That file is not in this shared folder.' };
    const big = !!req.parts && f.getSize() > SHARE_ONE; if (f.getSize() > (req.parts ? SHARE_MAX : SHARE_OLD)) return { ok: false, error: 'This file is too big to open from a link (over ' + (req.parts ? 500 : 30) + ' MB).' };
    return { ok: true, name: f.getName(), mime: f.getMimeType(), size: f.getSize(), exp: r.exp, download: r.dl !== false, id: f.getId(), big: big || undefined, data: big ? undefined : Utilities.base64Encode(f.getBlob().getBytes()) };
  }
  const out = [], walk = function (folder, rel, depth) { const it = folder.getFiles(); while (it.hasNext() && out.length < 1000) { const f = it.next(); if (f.isTrashed && f.isTrashed()) continue; const n = f.getName(); if (/^\./.test(n)) continue; out.push({ id: f.getId(), name: n, mime: f.getMimeType(), size: f.getSize(), path: rel, date: f.getLastUpdated ? f.getLastUpdated().getTime() : 0 }); }
    if (depth < 4) { const fi = folder.getFolders(); while (fi.hasNext()) { const sub = fi.next(); const sn = sub.getName(); if (/^[._]/.test(sn)) continue; walk(sub, rel ? rel + '/' + sn : sn, depth + 1); } } };
  walk(fo, '', 0);
  r.views = (r.views || 0) + 1; r.last = Date.now(); props.setProperty(key, JSON.stringify(r));
  return { ok: true, folder: true, name: r.name, exp: r.exp, download: r.dl !== false, files: out };
}

/* ---------------- upload links (like Dropbox file requests / Google Photos shared albums): invited people add files to one folder ---------------- */

const DROP_TYPES = { any: '', photo: '^image/', video: '^video/', media: '^(image|video)/', pdf: '^application/pdf$', doc: 'pdf|word|document|text|rtf|sheet|excel|presentation|powerpoint' };
function dropCreate_(req) {
  const fo = getCategory_(req.folder || 'Uploads'), path = cleanPath_(req.folder || 'Uploads'), days = Number(req.days) || 0, tok = newTok_();
  const rec = { u: USER, fid: fo.getId(), path: path, title: String(req.title || 'Send me your files').slice(0, 120), note: String(req.note || '').slice(0, 500), created: Date.now(), exp: days ? Date.now() + days * 86400000 : 0,
    maxFiles: Math.max(1, Math.min(2000, Number(req.maxFiles) || 200)), maxMB: Math.max(1, Math.min(2048, Number(req.maxMB) || 500)), types: DROP_TYPES.hasOwnProperty(req.types) ? req.types : 'any', count: 0, bytes: 0, who: [] };
  if (req.password) { rec.salt = Utilities.getUuid(); rec.ph = hash_(rec.salt + String(req.password)); }
  PropertiesService.getScriptProperties().setProperty('dr_' + tok, JSON.stringify(rec)); return { ok: true, tok: tok, drop: dropOut_(tok, rec) };
}
function dropOut_(tok, r) { return { tok: tok, path: r.path, title: r.title, note: r.note, exp: r.exp, expired: !!(r.exp && r.exp < Date.now()), maxFiles: r.maxFiles, maxMB: r.maxMB, types: r.types, count: r.count || 0, bytes: r.bytes || 0, who: (r.who || []).slice(-20), password: !!r.ph, created: r.created }; }
function dropList_(req) { const props = PropertiesService.getScriptProperties(), all = props.getProperties(), out = []; Object.keys(all).forEach(function (k) { if (k.indexOf('dr_') !== 0) return; let r; try { r = JSON.parse(all[k]); } catch (e) { return; } if (r.u !== USER) return; if (req.folder && r.path !== cleanPath_(req.folder)) return; out.push(dropOut_(k.slice(3), r)); }); out.sort(function (a, b) { return b.created - a.created; }); return { ok: true, drops: out }; }
function dropRevoke_(req) { const props = PropertiesService.getScriptProperties(), k = 'dr_' + String(req.tok || ''), raw = props.getProperty(k); if (raw) { const r = JSON.parse(raw); if (r.u !== USER) return { ok: false, error: 'That link is not yours.' }; props.deleteProperty(k); } return { ok: true }; }
function dropLoad_(req) { /* the link's record, after the password and limits are checked */
  const props = PropertiesService.getScriptProperties(), key = 'dr_' + String(req.s || '').replace(/[^a-z0-9]/gi, ''), raw = props.getProperty(key);
  if (!raw) return { err: { ok: false, error: 'This upload link doesn\'t exist or was turned off.' } }; const r = JSON.parse(raw);
  if (r.exp && r.exp < Date.now()) return { err: { ok: false, error: 'This upload link has expired.' } };
  if (r.ph) { const cache = CacheService.getScriptCache(), fk = 'drf_' + req.s, fails = Number(cache.get(fk) || 0); if (fails >= 8) return { err: { ok: false, error: 'Too many wrong passwords. Try again in 15 minutes.' } };
    if (!req.password) return { err: { ok: false, error: 'PASSWORD', title: r.title } }; if (hash_(r.salt + String(req.password)) !== r.ph) { cache.put(fk, String(fails + 1), 900); return { err: { ok: false, error: 'PASSWORD', wrong: true, title: r.title } }; } }
  return { r: r, key: key, props: props };
}
function dropGet_(req) { const L = dropLoad_(req); if (L.err) return L.err; const r = L.r, U = users_(); return { ok: true, title: r.title, note: r.note, owner: (U[r.u] || {}).n || r.u, folder: r.path.split('/').pop(), exp: r.exp, maxMB: r.maxMB, types: r.types, left: Math.max(0, r.maxFiles - (r.count || 0)) }; }
function dropStart_(req) {
  const L = dropLoad_(req); if (L.err) return L.err; const r = L.r, size = Number(req.size) || 0, mime = String(req.mime || 'application/octet-stream');
  if ((r.count || 0) >= r.maxFiles) return { ok: false, error: 'This link has reached its limit of ' + r.maxFiles + ' files.' };
  if (!size || size > r.maxMB * 1024 * 1024) return { ok: false, error: 'Files can be up to ' + r.maxMB + ' MB here.' };
  if (DROP_TYPES[r.types] && !new RegExp(DROP_TYPES[r.types], 'i').test(mime)) return { ok: false, error: 'This link only takes ' + ({ photo: 'photos', video: 'videos', media: 'photos and videos', pdf: 'PDFs', doc: 'documents' }[r.types] || 'some files') + '.' };
  const rate = CacheService.getScriptCache(), rk = 'drr_' + req.s, n = Number(rate.get(rk) || 0); if (n > 300) return { ok: false, error: 'Too many uploads right now — try again in a few minutes.' }; rate.put(rk, String(n + 1), 600);
  const who = cleanName_(String(req.who || '').slice(0, 40)), name = (who ? who + ' — ' : '') + (cleanName_(req.name) || 'File');
  const resp = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'post', contentType: 'application/json; charset=UTF-8',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(size) },
    payload: JSON.stringify({ name: name, parents: [r.fid], description: 'Uploaded with a Scaviar link' + (who ? ' by ' + who : '') }), muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) return { ok: false, error: 'Drive said ' + resp.getResponseCode() };
  const loc = resp.getHeaders()['Location'] || resp.getHeaders()['location']; if (!loc) return { ok: false, error: 'Drive did not start the upload.' };
  const key = Utilities.getUuid().replace(/-/g, ''); CacheService.getScriptCache().put('dup_' + key, JSON.stringify({ s: req.s, loc: loc, size: size, mime: mime, who: who }), 21600);
  return { ok: true, key: key };
}
function dropChunk_(req) {
  const c = CacheService.getScriptCache(), raw = c.get('dup_' + String(req.key || '')); if (!raw) return { ok: false, error: 'The upload expired. Please try again.' };
  const s = JSON.parse(raw), bytes = Utilities.base64Decode(req.data), start = Number(req.start) || 0, end = start + bytes.length - 1;
  if (end >= s.size) return { ok: false, error: 'More data than the file size.' };
  const r = UrlFetchApp.fetch(s.loc, { method: 'put', contentType: s.mime, payload: bytes, headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + s.size }, muteHttpExceptions: true }), code = r.getResponseCode();
  if (code === 308) return { ok: true, done: false, next: end + 1 };
  if (code === 200 || code === 201) { c.remove('dup_' + req.key); const lock = LockService.getScriptLock(); try { lock.waitLock(10000); const props = PropertiesService.getScriptProperties(), k = 'dr_' + s.s, rr = props.getProperty(k); if (rr) { const d = JSON.parse(rr); d.count = (d.count || 0) + 1; d.bytes = (d.bytes || 0) + s.size; d.last = Date.now(); if (s.who && (d.who || []).indexOf(s.who) < 0) { d.who = (d.who || []).concat([s.who]).slice(-50); } props.setProperty(k, JSON.stringify(d)); } } finally { try { lock.releaseLock(); } catch (e) {} }
    return { ok: true, done: true, s: s.s, who: s.who }; }
  return { ok: false, error: 'Drive said ' + code };
}

/* ---------------- send for signature ---------------- */

function envKey_(id) { return 'env_' + String(id || '').replace(/[^a-z0-9]/gi, ''); }

function envLoad_(id) {
  const meta = PropertiesService.getScriptProperties().getProperty(envKey_(id));
  let m = meta && JSON.parse(meta); if (!m) { const it = /^env_[0-9a-f]{16}$/.test(envKey_(id)) && sysFolder_('.signing').getFilesByName('env_' + id + '.json'); if (!it || !it.hasNext()) throw new Error('This signing request doesn\'t exist anymore.'); m = { j: it.next().getId() }; }
  const env = JSON.parse(DriveApp.getFileById(m.j).getBlob().getDataAsString('UTF-8'));
  env._j = m.j;
  if (!env.owner) env.owner = DEFAULT_USER;
  if (USER && USER !== env.owner) throw new Error('This signing request is not yours.'); // signed-in people only reach their own requests
  return env;
}

function envSave_(env) {
  const j = env._j; delete env._j;
  DriveApp.getFileById(j).setContent(JSON.stringify(env));
  env._j = j;
  const sum = { j: j, u: env.owner || DEFAULT_USER, name: env.name, created: env.created, status: env.status, finalId: env.finalId || '', hf: env.hashFinal || '', hfa: env.hashFirst || undefined, sl: env.sealed ? 1 : 0, exp: env.exp || 0, nx: env.status === 'sent' ? envNext_(env) : 0, done: env.doneAt || 0, at: env.at || undefined, q: (env.msgs || []).filter(function (m) { return !m.me && !m.seen; }).length,
    signers: env.signers.map(function (s) { return { name: s.name, status: s.status, r: s.role || undefined, at: s.signedAt || undefined }; }) };
  PropertiesService.getScriptProperties().setProperty(envKey_(env.id), JSON.stringify(sum));
}

function signerLink_(env, s) { return APP_URL + 'sign.html?e=' + env.id + '&t=' + s.token; }
const DAY = 864e5;
function envNeeds_(s) { return s.role !== 'cc'; }                                   // people who only get a copy never hold things up
function envStep_(s) { return s.o != null ? s.o : s.i; }
function envAll_(env) { return env.signers.every(function (s) { return !envNeeds_(s) || s.status === 'signed'; }); }
function envTurn_(env, i) {
  const me = env.signers[i];
  if (!envNeeds_(me)) return envAll_(env);
  if (!env.order) return true;
  return env.signers.every(function (s) { return !envNeeds_(s) || envStep_(s) >= envStep_(me) || s.status === 'signed'; });
}
function envNext_(env) { if (env.at) return env.at; const a = [env.nr, env.exp, env.exp && !env.warned ? env.exp - 2 * DAY : 0].filter(Boolean); return a.length ? Math.min.apply(null, a) : 0; }
function envLog_(env, what, who) { env.events.push({ t: Date.now(), what: what, who: who || '' }); }
function envLock_(fn) { const lock = LockService.getScriptLock(); lock.waitLock(25000); try { return fn(); } finally { lock.releaseLock(); } }

const ASKS = { ok: ['approve', 'Please approve', 'Read and approve'], view: ['read', 'Please read', 'Open it'] };
function envInvite_(env, s, again) {
  const k = ASKS[s.role] || ['sign', 'Please sign', 'Review and sign'], b = env.brand || {};
  return mail_(s.email, (again ? 'Reminder: ' : '') + env.sender + ' sent you "' + env.name + '" to ' + k[0],
    mailBox_(k[1] + ' "' + env.name + '"', [esc_(env.sender) + (b.n ? ', ' + esc_(b.n) + ',' : '') + ' asked you to ' + k[0] + ' a document.', env.message ? '<i>“' + esc_(env.message) + '”</i>' : '', s.code ? 'You will need the access code that ' + esc_(env.sender) + ' gives you.' : '', env.exp ? 'This link works until ' + Utilities.formatDate(new Date(env.exp), 'Asia/Manila', 'MMMM d, yyyy') + '.' : ''].filter(String), k[2], signerLink_(env, s)));
}
function envSend_(env) { let n = 0; env.signers.forEach(function (s, i) { if (s.invited || s.status === 'signed' || !envNeeds_(s) || !envTurn_(env, i)) return; s.invited = true; if (s.status === 'waiting') s.status = 'sent'; if (envInvite_(env, s)) n++; }); return n; }

const FT = { sig: 1, init: 1, date: 1, name: 1, text: 1, check: 1, attach: 1, num: 1, email: 1, phone: 1, title: 1, company: 1, drop: 1, radio: 1, calc: 1, note: 1 };
function envFields_(L) { return (L || []).slice(0, 400).filter(function (f) { return f && FT[f.type]; }).map(function (f, k) { const S = function (x, n) { return String(x == null ? '' : x).slice(0, n); }, o = { id: S(f.id || 'f' + k, 30), s: Number(f.s) || 0, page: Number(f.page) || 0, x: +f.x, y: +f.y, w: +f.w, h: +f.h, type: f.type, label: S(f.label, 60), req: f.req !== false && f.type !== 'calc' && f.type !== 'note' };
  if (f.opts) o.opts = f.opts.slice(0, 40).map(function (x) { return S(x, 80); }); if (f.grp) o.grp = S(f.grp, 60); if (f.v != null && f.v !== '') o.v = S(f.v, 500); if (f.of) o.of = f.of.slice(0, 40).map(String); if (f.op) o.op = S(f.op, 4); if (f.cond && f.cond.id) o.cond = { id: S(f.cond.id, 30), v: S(f.cond.v, 80) }; return o; }); }
function envShown_(env, f, vals) { if (!f.cond) return true; const c = env.fields.filter(function (x) { return x.id === f.cond.id; })[0]; if (!c) return true; const v = c.s === f.s ? vals[c.id] : (env.values[c.id] || {}).v; return f.cond.v ? String(v || '') === f.cond.v : !!v; }

function envMake_(req, bytes, pdfId) { // one signing request, from the app, a template or an open link
  const people = (req.signers || []).filter(function (s) { return s && String(s.name || '').trim(); }).slice(0, 10), fields = envFields_(req.fields);
  if (!people.some(envNeeds_)) return { ok: false, error: 'Add at least one person to sign.' };
  for (let i = 0; i < people.length; i++) if (envNeeds_(people[i]) && !ASKS[people[i].role] && !fields.some(function (f) { return f.s === i && (f.type === 'sig' || f.type === 'init'); })) return { ok: false, error: 'Add a signature box for ' + people[i].name + '.' };
  const id = Utilities.getUuid().replace(/-/g, '').slice(0, 16), folder = sysFolder_('.signing'), now = Date.now(), every = Math.min(60, Number(req.remind) || 0), days = Math.min(365, Number(req.days) || 0), at = Number(req.at) > now + 6e4 ? Math.min(Number(req.at), now + 365 * DAY) : 0, from = at || now;
  if (!pdfId) pdfId = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', 'env_' + id + '.pdf')).getId();
  envTrim_();
  const env = {
    id: id, owner: USER, name: cleanName_(req.name) || 'Document', sender: cleanName_(req.sender) || (users_()[USER] || {}).n || 'Scaviar user',
    senderEmail: String(req.senderEmail || '').trim(), message: String(req.message || '').slice(0, 1000), order: !!req.order, pass: req.pass !== false,
    created: now, status: 'sent', pdfId: pdfId, pages: Number(req.pages) || 0, every: every, nr: every ? from + every * DAY : 0, exp: days ? from + days * DAY : 0, at: at, pay: req.pay && req.pay.t ? { t: String(req.pay.t).slice(0, 300), u: /^https?:\/\//i.test(req.pay.u || '') ? String(req.pay.u).slice(0, 500) : '' } : null, brand: brandOf_(USER),
    hashOrig: hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)),
    signers: people.map(function (s, i) { return { i: i, name: cleanName_(s.name), email: String(s.email || '').trim(), phone: String(s.phone || '').slice(0, 30), role: s.role === 'cc' || ASKS[s.role] ? s.role : '', o: s.o != null ? Number(s.o) || 0 : i, code: String(s.code || '').trim().slice(0, 30), token: newTok_() + newTok_(), status: 'waiting' }; }),
    fields: fields, values: {}, events: [{ t: now, what: at ? 'Prepared, to be sent on ' + Utilities.formatDate(new Date(at), 'Asia/Manila', 'MMM d, yyyy h:mm a') : 'Sent for signature', who: '' }]
  };
  env.fields.forEach(function (f) { if (f.type === 'note' && f.v) env.values[f.id] = { v: f.v, by: -1, at: now }; });
  env._j = folder.createFile(Utilities.newBlob(JSON.stringify(env), 'application/json', 'env_' + id + '.json')).getId();
  const emailed = at ? 0 : envSend_(env); envSave_(env); return { ok: true, id: id, emailed: emailed, env: env };
}
/* the list keeps the newest 500; older finished ones stay in Drive and their links still work */
function envTrim_() { const P = PropertiesService.getScriptProperties(), all = P.getProperties(), L = Object.keys(all).filter(function (k) { return k.indexOf('env_') === 0; }); if (L.length < 500) return 0; const old = L.map(function (k) { try { const m = JSON.parse(all[k]); return [k, m.created, m.status]; } catch (e) { return [k, 0, 'x']; } }).filter(function (x) { return x[2] !== 'sent' && x[2] !== 'signed'; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 100); old.forEach(function (x) { P.deleteProperty(x[0]); }); return old.length; }
function envCreate_(req) {
  if (!req.pdf) return { ok: false, error: 'No document.' };
  const r = envMake_(req, Utilities.base64Decode(req.pdf)); if (!r.ok) return r;
  return { ok: true, id: r.id, emailed: r.emailed, email: canMail_(), links: envLinks_(r.env) };
}
function envLinks_(env) { return env.signers.map(function (s) { return { name: s.name, email: s.email, phone: s.phone || '', role: s.role || '', o: envStep_(s), code: s.code || '', url: signerLink_(env, s), turn: s.status === 'sent', status: s.status }; }); }
function hex_(d) { return d.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }

function envPublic_(env) { // what anyone with a link may see (no tokens)
  return { id: env.id, name: env.name, sender: env.sender, message: env.message, order: env.order, status: env.status, created: env.created, exp: env.exp || 0, pass: env.pass !== false, at: env.at || 0, pay: env.pay || null, sealed: !!env.sealed, brand: env.brand || null, every: env.every || 0, hashOrig: env.hashOrig, hashFinal: env.hashFinal || '',
    signers: env.signers.map(function (s) { return { i: s.i, name: s.name, role: s.role || '', o: envStep_(s), here: s.here || '', coded: !!s.code, email: s.email ? s.email.replace(/^(.).*(@.*)$/, '$1***$2') : '', status: s.status, viewedAt: s.viewedAt || 0, signedAt: s.signedAt || 0, agent: s.agent || '', tz: s.tz || '', reason: s.reason || '' }; }),
    fields: env.fields, values: env.values, events: env.events };
}

function envSigner_(env, token) {
  for (let i = 0; i < env.signers.length; i++) if (env.signers[i].token === String(token || '')) return env.signers[i];
  return null;
}
const SHUT = { cancelled: 'The sender cancelled this signing request.', expired: 'This signing request has ended. Ask the sender to open it again.', declined: 'Someone declined to sign, so this request is closed.' };
function envIn_(req, any) { // the person behind a link: right token, right access code, still open
  const env = envLoad_(req.e), s = envSigner_(env, req.t);
  if (!s) return { no: { ok: false, error: 'This signing link isn\'t valid.' } };
  if (s.code) { const c = CacheService.getScriptCache(), k = 'cd_' + env.id + s.i, n = Number(c.get(k) || 0); if (n >= 8) return { no: { ok: false, error: 'Too many wrong codes. Try again in 30 minutes.' } };
    if (String(req.code || '').trim().toLowerCase() !== s.code.toLowerCase()) { if (req.code) c.put(k, String(n + 1), 1800); return { no: { ok: false, error: 'CODE', message: req.code ? 'That code is not right.' : '', sender: env.sender, name: env.name } }; } }
  if (env.exp && env.status === 'sent' && Date.now() > env.exp) { env.status = 'expired'; envLog_(env, 'Ended: the time to sign ran out'); envSave_(env); }
  if (env.at && Date.now() < env.at) return { no: { ok: false, error: 'This document opens on ' + Utilities.formatDate(new Date(env.at), 'Asia/Manila', 'MMMM d, yyyy, h:mm a') + '.' } };
  if (env.at) envGo_(env, Date.now());
  if (!any && SHUT[env.status]) return { no: { ok: false, error: env.status === 'declined' ? (env.declinedBy || 'Someone') + ' declined to sign, so this request is closed.' : env.status === 'cancelled' ? env.sender + ' cancelled this signing request.' + (env.why ? ' “' + env.why + '”' : '') : SHUT.expired } };
  return { env: env, s: s };
}

function envGet_(req) {
  const g = envIn_(req); if (g.no) return g.no; let env = g.env, s = g.s;
  if (!s.viewedAt) envLock_(function () { env = envLoad_(req.e); s = envSigner_(env, req.t); if (s.viewedAt) return; s.viewedAt = Date.now(); if (s.status !== 'signed') s.status = 'viewed'; envLog_(env, 'Opened the document', s.name); envSave_(env); });
  const fileId = env.status === 'completed' && env.finalId ? env.finalId : env.pdfId;
  return { ok: true, me: s.i, turn: envNeeds_(s) && envTurn_(env, s.i), env: envPublic_(env), msgs: envMsgs_(env, s.i), completed: env.status === 'completed', pdf: Utilities.base64Encode(DriveApp.getFileById(fileId).getBlob().getBytes()) };
}

function envSign_(req) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const g = envIn_(req); if (g.no) return g.no; const env = g.env, s = g.s;
    if (!envNeeds_(s)) return { ok: false, error: 'You only get a copy. There is nothing to sign.' };
    if (s.status === 'signed') { if (!req.agree) return { ok: false, error: 'You already signed this document.' }; // the signature arrived the first time, only the reply was lost
      const done = envAll_(env), back = { ok: true, again: true, allSigned: done, env: envPublic_(env) }; if (done) back.pdf = Utilities.base64Encode(DriveApp.getFileById(env.pdfId).getBlob().getBytes()); return back; }
    if (!envTurn_(env, s.i)) return { ok: false, error: 'It isn\'t your turn yet. You\'ll get the link again when the people before you have signed.' };
    if (!req.agree) return { ok: false, error: 'Please agree to sign electronically.' };
    const vals = req.values || {};
    const mine = env.fields.filter(function (f) { return f.s === s.i; });
    for (let k = 0; k < mine.length; k++) {
      const f = mine[k], v = vals[f.id];
      if (!envShown_(env, f, vals)) { delete vals[f.id]; continue; }
      if (f.type === 'note' || f.type === 'calc') { delete vals[f.id]; continue; }
      if (f.type === 'radio' && f.req) { if (!mine.some(function (x) { return x.type === 'radio' && x.grp === f.grp && vals[x.id]; })) return { ok: false, error: 'Please choose one: ' + f.grp }; continue; }
      if (f.type === 'drop' && v && (f.opts || []).indexOf(String(v)) < 0) return { ok: false, error: 'Please choose from the list: ' + (f.label || 'choice') };
      if (f.type === 'num' && v && isNaN(String(v).replace(/,/g, ''))) return { ok: false, error: 'This needs a number: ' + (f.label || 'number') };
      if (f.type === 'email' && v && !/^\S+@\S+\.\S+$/.test(v)) return { ok: false, error: 'That email does not look right.' };
      if (f.type !== 'attach' && f.type !== 'sig' && f.type !== 'init' && v != null) vals[f.id] = String(v).slice(0, 2000);
      if (f.req && (v == null || String(v).trim() === '' || v === false)) return { ok: false, error: 'Please fill in every box marked for you.' };
      if ((f.type === 'sig' || f.type === 'init') && v && (!/^data:image\/png;base64,/.test(v) || v.length > 400000)) return { ok: false, error: 'That signature couldn\'t be read. Please sign again.' };
      if (f.type === 'attach' && v && (typeof v !== 'object' || !/^(image\/(png|jpeg|webp|heic)|application\/pdf)$/.test(v.mime || '') || !v.data || v.data.length > 14000000)) return { ok: false, error: 'Attach a photo or PDF up to 10 MB.' };
    }
    const at = Date.now();
    env.attachments = env.attachments || [];
    mine.forEach(function (f) { const v = vals[f.id]; if (f.type !== 'attach' || !v || typeof v !== 'object') return; // signer attachment: saved as its own file next to the document
      const nm = String(v.name || 'attachment').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80), file = DriveApp.getFileById(env.pdfId).getParents().next().createFile(Utilities.newBlob(Utilities.base64Decode(v.data), v.mime, s.name + ' - ' + nm));
      env.attachments.push({ name: nm, by: s.name, id: file.getId(), url: file.getUrl(), mime: v.mime, at: at }); vals[f.id] = 'Attached: ' + nm; });
    mine.forEach(function (f) { if (vals[f.id] != null) env.values[f.id] = { v: f.type === 'date' ? Utilities.formatDate(new Date(at), String(req.tz || 'Asia/Manila'), 'MMM d, yyyy') : vals[f.id], by: s.i, at: at }; });
    env.fields.forEach(function (f) { if (f.type === 'calc') { const N = (f.of || []).map(function (id) { return parseFloat(String((env.values[id] || {}).v || '').replace(/,/g, '')) || 0; }); if (N.length) env.values[f.id] = { v: (f.op === 'PRD' ? N.reduce(function (a, b) { return a * b; }, 1) : N.reduce(function (a, b) { return a + b; }, 0)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','), by: s.i, at: at }; } });
    s.status = 'signed'; s.signedAt = at; s.here = s.host && at - s.host.at < 6 * 36e5 ? s.host.by : ''; s.agent = String(req.agent || '').slice(0, 200); s.tz = String(req.tz || '').slice(0, 60);
    env.events.push({ t: at, what: (s.role === 'ok' ? 'Approved' : s.role === 'view' ? 'Confirmed reading it' : 'Signed') + (s.here ? ' in person, with ' + s.here + ' present' : ''), who: s.name });
    (env.attachments || []).filter(function (x) { return x.at === at; }).forEach(function (x) { env.events.push({ t: at, what: 'Attached ' + x.name, who: s.name }); });
    const all = envAll_(env);
    if (all) { env.status = 'signed'; env.doneAt = at; }
    else { const was = env.signers.map(function (x) { return !!x.invited; }); envSend_(env); env.signers.forEach(function (x, i) { if (x.invited && !was[i]) env.events.push({ t: at, what: 'Sent to the next signer', who: x.name }); }); }
    envSave_(env);
    const out = { ok: true, allSigned: all, env: envPublic_(env) };
    if (all) out.pdf = Utilities.base64Encode(DriveApp.getFileById(env.pdfId).getBlob().getBytes());
    return out;
  } finally { lock.releaseLock(); }
}

/* your phone hears about it: someone signed, said no, or added a file. A failure here never gets in the way of the signer */
function signPush_(req, r, what) { try { if (!r || !r.ok || r.again || !pushDevs_().length) return; const env = envLoad_(req.e), s = envSigner_(env, req.t); if (!s) return; const next = env.signers.filter(function (x) { return envNeeds_(x) && x.status !== 'signed'; }).map(function (x) { return x.name; });
  pushSend_(pushDevs_(), { title: s.name + (what === 'no' ? ' declined to sign' : (s.role === 'ok' ? ' approved ' : s.role === 'view' ? ' read ' : ' signed ') + env.name), body: what === 'no' ? env.name + ': ' + String(s.reason || '').slice(0, 120) : next.length ? 'Still waiting for ' + next.slice(0, 3).join(', ') : 'Everyone has signed. Tap to see the finished copy.', tag: 'sign-' + env.id, url: './#sign=' + env.id }, 'high'); } catch (e) { console.log('sign push ' + e); } }
function dropPush_(r) { try { const c = CacheService.getScriptCache(), k = 'dpn_' + r.s; if (!pushDevs_().length || c.get(k)) return; const raw = PropertiesService.getScriptProperties().getProperty('dr_' + r.s); if (!raw) return; c.put(k, '1', 600); const d = JSON.parse(raw); // at most one every 10 minutes for each link
  pushSend_(pushDevs_(), { title: (r.who || 'Someone') + ' added files', body: 'In ' + d.path + ', from your link “' + d.title + '”', tag: 'drop-' + r.s, url: './#folder=' + encodeURIComponent(d.path) }, 'normal'); } catch (e) { console.log('drop push ' + e); } }

function envFinal_(req, owner) { // stores the finished, signed PDF (built in the browser) and sends everyone a copy
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const env = envLoad_(owner ? req.id : req.e);
    if (!owner && !envSigner_(env, req.t)) return { ok: false, error: 'This signing link isn\'t valid.' };
    USER = env.owner || DEFAULT_USER; // the signed copy goes into the sender's own folder
    if (env.finalId && !(owner && req.seal && !env.sealed)) return { ok: true, already: true, finalId: env.finalId, url: DriveApp.getFileById(env.finalId).getUrl() };
    if (!envAll_(env)) return { ok: false, error: 'Not everyone has signed yet.' }; const old = env.finalId, was = env.hashFinal;
    const bytes = Utilities.base64Decode(req.pdf || '');
    if (Utilities.newBlob(bytes.slice(0, 5)).getDataAsString() !== '%PDF-') return { ok: false, error: 'That isn\'t a PDF.' };
    const hash = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
    const file = (old ? DriveApp.getFileById(old).getParents().next() : getCategory_('Signed')).createFile(Utilities.newBlob(bytes, 'application/pdf', env.name + ' (signed).pdf'));
    file.setDescription('Tags: signed\nSigned with Scaviar by ' + env.signers.map(function (x) { return x.name; }).join(', ') + '. SHA-256 ' + hash);
    env.finalId = file.getId(); env.hashFinal = hash; env.status = 'completed';
    if (old) { env.hashFirst = was; try { DriveApp.getFileById(old).setTrashed(true); } catch (e) {} } env.sealed = !!(owner && req.seal);
    envLog_(env, env.sealed ? 'Sealed: any later change to the file will show' : 'Completed: signed copy saved');
    envSave_(env); if (old) return { ok: true, finalId: env.finalId, url: file.getUrl(), hash: hash };
    const att = [file.getBlob()];
    const lines = ['Everyone has signed "' + esc_(env.name) + '". The signed copy is attached.'];
    env.signers.forEach(function (x) { mail_(x.email, '"' + env.name + '" is signed', mailBox_('All signed', lines, 'Open the signed copy', signerLink_(env, x)), att); });
    if (env.senderEmail) mail_(env.senderEmail, '"' + env.name + '" is signed', mailBox_('All signed', lines.concat(['It is saved in your Drive › Scaviar › Signed.']).concat((env.attachments || []).map(function (x) { return 'Attachment from ' + esc_(x.by) + ': <a href="' + x.url + '">' + esc_(x.name) + '</a>'; })), 'Open in Drive', file.getUrl()), att);
    return { ok: true, finalId: env.finalId, url: file.getUrl(), hash: hash };
  } finally { lock.releaseLock(); }
}

function envDecline_(req) { // a signer says no (with a reason): the request closes and the sender is told why
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const g = envIn_(req, true); if (g.no) return g.no; const env = g.env, s = g.s;
    if (env.status !== 'sent') return { ok: false, error: 'This signing request is already closed.' };
    if (s.status === 'signed') return { ok: false, error: 'You already signed this document.' };
    const why = String(req.reason || '').trim().slice(0, 500); if (!why) return { ok: false, error: 'Please say why you\'re declining.' };
    s.status = 'declined'; s.declinedAt = Date.now(); s.reason = why; env.status = 'declined'; env.declinedBy = s.name;
    env.events.push({ t: Date.now(), what: 'Declined to sign: ' + why, who: s.name }); envSave_(env);
    if (env.senderEmail) mail_(env.senderEmail, s.name + ' declined to sign "' + env.name + '"', mailBox_('Declined', [esc_(s.name) + ' declined to sign "' + esc_(env.name) + '".', 'Reason: ' + esc_(why)], '', ''));
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function envList_() {
  const all = PropertiesService.getScriptProperties().getProperties(), out = [];
  Object.keys(all).forEach(function (k) { if (k.indexOf('env_') !== 0) return; try { const m = JSON.parse(all[k]); if ((m.u || DEFAULT_USER) !== USER) return; out.push({ id: k.slice(4), name: m.name, created: m.created, status: m.status, finalId: m.finalId, signers: m.signers, at: m.at || 0, exp: m.exp || 0, done: m.done || 0, q: m.q || 0, sealed: !!m.sl }); } catch (e) {} });
  out.sort(function (a, b) { return b.created - a.created; });
  return { ok: true, envelopes: out.slice(0, 200), email: canMail_() };
}

function envOwner_(req) { // full details for the sender, incl. each person's link
  const env = envLoad_(req.id), pub = envPublic_(env);
  pub.links = envLinks_(env); pub.msgs = envMsgs_(env, -1); if ((env.msgs || []).some(function (m) { return !m.me && !m.seen; })) { env.msgs.forEach(function (m) { m.seen = 1; }); envSave_(env); }
  if (req.pdf) pub.pdf = Utilities.base64Encode(DriveApp.getFileById(env.pdfId).getBlob().getBytes());
  if (env.finalId) { try { pub.finalUrl = DriveApp.getFileById(env.finalId).getUrl(); } catch (e) {} }
  pub.attachments = (env.attachments || []).map(function (x) { return { name: x.name, by: x.by, url: x.url, at: x.at }; });
  return { ok: true, env: pub };
}

function envCancel_(req) {
  const env = envLoad_(req.id);
  if (env.status === 'completed' || env.status === 'signed') return { ok: false, error: 'It is already signed by everyone.' };
  if (env.status !== 'sent' && env.status !== 'expired') return { ok: false, error: 'It is already closed.' };
  env.status = 'cancelled'; env.why = String(req.why || '').trim().slice(0, 300); envLog_(env, 'Cancelled by the sender' + (env.why ? ': ' + env.why : '')); envSave_(env);
  env.signers.forEach(function (s) { if (s.invited) mail_(s.email, '"' + env.name + '" was cancelled', mailBox_('No need to sign', [esc_(env.sender) + ' cancelled "' + esc_(env.name) + '".', env.why ? 'Reason: ' + esc_(env.why) : ''].filter(String), '', '')); });
  return { ok: true };
}

function envRemind_(req) {
  const env = envLoad_(req.id); let n = 0; if (env.status !== 'sent') return { ok: false, error: 'This request is not open.' };
  env.signers.forEach(function (s, i) { if (envNeeds_(s) && s.status !== 'signed' && envTurn_(env, i) && envInvite_(env, s, true)) n++; });
  if (n) { envLog_(env, 'Reminder sent'); envSave_(env); }
  return { ok: true, emailed: n, email: canMail_() };
}
/* a request that waits for its day */
function envGo_(env) { env.at = 0; envLog_(env, 'Sent for signature'); const n = envSend_(env); envSave_(env); return n; }
/* reminders and end dates look after themselves: from the every-minute trigger, and whenever the app is open. At most every 30 minutes */
function envCare_(now) { const c = CacheService.getScriptCache(), t = now || Date.now(); if (!now && c.get('envcare')) return 0; c.put('envcare', '1', 1800); const keep = USER, all = PropertiesService.getScriptProperties().getProperties(); let n = 0;
  Object.keys(all).forEach(function (k) { if (k.indexOf('env_') !== 0 || n >= 20) return; let m; try { m = JSON.parse(all[k]); } catch (e) { return; } if (m.status !== 'sent' || !m.nx || m.nx > t) return; n++; USER = null;
    try { envLock_(function () { const env = envLoad_(k.slice(4)); if (env.status !== 'sent') return; if (env.at) { if (t < env.at) return; const n = envGo_(env); USER = env.owner; if (pushDevs_().length) pushSend_(pushDevs_(), { title: 'Sent today: ' + env.name, body: n ? 'Emailed to ' + n + '.' : 'Tap to share the links.', tag: 'sign-' + env.id, url: './#sign=' + env.id }, 'high'); return; } const late = env.signers.filter(function (s, i) { return envNeeds_(s) && s.status !== 'signed' && envTurn_(env, i); }), who = late.map(function (s) { return s.name; }).slice(0, 3).join(', '); let title;
        if (env.exp && t >= env.exp) { env.status = 'expired'; envLog_(env, 'Ended: the time to sign ran out'); title = env.name + ' ended'; if (env.senderEmail) mail_(env.senderEmail, '"' + env.name + '" was not signed in time', mailBox_('Time ran out', ['Not signed by ' + esc_(who) + '. Open Scaviar to give them more time.'], '', '')); }
        else { const soon = env.exp && !env.warned && t >= env.exp - 2 * DAY; if (soon) env.warned = 1; let sent = 0; late.forEach(function (s) { if (envInvite_(env, s, true)) sent++; }); if (env.every) env.nr = t + env.every * DAY; envLog_(env, sent ? 'Automatic reminder sent' : 'Automatic reminder: told the sender'); title = (soon ? 'Ends soon: ' : 'Still waiting: ') + env.name; if (sent && !soon) title = ''; }
        envSave_(env); USER = env.owner; if (title && pushDevs_().length) pushSend_(pushDevs_(), { title: title, body: 'Not signed yet by ' + who + '. Tap to send the link again.', tag: 'sign-' + env.id, url: './#sign=' + env.id }, 'normal'); }); } catch (e) { console.log('care ' + k + ' ' + e); } });
  USER = keep; return n; }
/* questions and answers about a document, between the sender and one person */
function envMsgs_(env, i) { return (env.msgs || []).filter(function (m) { return i < 0 || m.i === i; }).map(function (m) { return { t: m.t, i: m.i, me: !!m.me, text: m.text }; }); }
function envAsk_(req, owner) { const text = String(req.text || '').trim().slice(0, 1000); if (!text) return { ok: false, error: 'Write something first.' };
  return envLock_(function () { let env, i; if (owner) { env = envLoad_(req.id); i = Number(req.i) || 0; } else { const g = envIn_(req, true); if (g.no) return g.no; env = g.env; i = g.s.i; } const s = env.signers[i]; if (!s) return { ok: false, error: 'Nobody there.' }; env.msgs = env.msgs || []; if (env.msgs.length >= 200) return { ok: false, error: 'Too many messages.' };
    env.msgs.push({ t: Date.now(), i: i, me: owner ? 1 : 0, text: text, seen: owner ? 1 : 0 }); envLog_(env, owner ? 'Answered a question from ' + s.name : 'Asked a question', owner ? '' : s.name); envSave_(env);
    if (owner) mail_(s.email, env.sender + ' answered about "' + env.name + '"', mailBox_('An answer', [esc_(text)], 'Open the document', signerLink_(env, s)));
    else { if (env.senderEmail) mail_(env.senderEmail, s.name + ' asks about "' + env.name + '"', mailBox_('A question', [esc_(s.name) + ': ' + esc_(text)], '', '')); try { if (pushDevs_().length) pushSend_(pushDevs_(), { title: s.name + ' asks about ' + env.name, body: text.slice(0, 120), tag: 'ask-' + env.id, url: './#sign=' + env.id }, 'high'); } catch (e) {} }
    return { ok: true, msgs: envMsgs_(env, owner ? -1 : i) }; }); }
function envSwap_(env, s, name, email) { s.name = cleanName_(name) || s.name; s.email = String(email || '').trim(); s.token = newTok_() + newTok_(); s.viewedAt = 0; s.invited = false; s.status = 'waiting'; s.code = ''; s.host = null; }
function envPass_(req) { return envLock_(function () { const g = envIn_(req); if (g.no) return g.no; const env = g.env, s = g.s, was = s.name; if (env.pass === false) return { ok: false, error: 'The sender wants you to sign this yourself.' }; if (env.status !== 'sent' || s.status === 'signed') return { ok: false, error: 'This is already signed.' }; if (!String(req.name || '').trim()) return { ok: false, error: 'Type the name of the person who should sign.' };
    envSwap_(env, s, req.name, req.email); envLog_(env, 'Passed on to ' + s.name + (req.why ? ': ' + String(req.why).slice(0, 200) : ''), was); const n = envSend_(env); envSave_(env); if (env.senderEmail) mail_(env.senderEmail, was + ' passed "' + env.name + '" on', mailBox_('Someone else will sign', [esc_(was) + ' asked ' + esc_(s.name) + ' to sign.'], '', '')); try { if (pushDevs_().length) pushSend_(pushDevs_(), { title: was + ' passed it on', body: s.name + ' will sign ' + env.name, tag: 'sign-' + env.id, url: './#sign=' + env.id }, 'normal'); } catch (e) {}
    return { ok: true, emailed: n, name: s.name, url: signerLink_(env, s) }; }); }
/* correct a request that is already out: another name or email, a code, more time */
function envEdit_(req) { return envLock_(function () { const env = envLoad_(req.id); if (env.status !== 'sent' && env.status !== 'expired') return { ok: false, error: 'This request is closed.' };
    if (req.i != null) { const s = env.signers[Number(req.i)]; if (!s || s.status === 'signed') return { ok: false, error: 'This person already signed.' }; const was = s.name, nm = String(req.name || '').trim(); if (nm && (nm !== s.name || String(req.email || '').trim() !== s.email)) { envSwap_(env, s, nm, req.email); envLog_(env, 'Corrected by the sender: ' + was + ' is now ' + s.name); } if (req.phone != null) s.phone = String(req.phone).slice(0, 30); if (req.code != null && String(req.code).trim() !== s.code) { s.code = String(req.code).trim().slice(0, 30); envLog_(env, s.code ? 'Access code set for ' + s.name : 'Access code removed for ' + s.name); } }
    if (req.days != null) { const d = Math.min(365, Number(req.days) || 0); env.exp = d ? Date.now() + d * DAY : 0; env.warned = 0; if (env.status === 'expired') env.status = 'sent'; envLog_(env, d ? 'Time to sign: ' + d + ' more days' : 'No end date any more'); } if (req.remind != null) { env.every = Math.min(60, Number(req.remind) || 0); env.nr = env.every ? Date.now() + env.every * DAY : 0; }
    if (req.now) env.at = 0; const n = env.at ? 0 : envSend_(env); if (req.now) envLog_(env, 'Sent for signature'); envSave_(env); return { ok: true, emailed: n, links: envLinks_(env) }; }); }
function envHere_(req) { return envLock_(function () { const env = envLoad_(req.id), s = env.signers[Number(req.i)]; if (!s || env.status !== 'sent') return { ok: false, error: 'This request is not open.' }; if (s.status === 'signed') return { ok: false, error: s.name + ' already signed.' }; if (!envTurn_(env, s.i)) return { ok: false, error: 'It is not the turn of ' + s.name + ' yet.' }; if (env.at) envGo_(env); s.host = { by: env.sender, at: Date.now() }; s.invited = true; envLog_(env, 'In-person signing started', env.sender); envSave_(env); return { ok: true, url: signerLink_(env, s), code: s.code || '' }; }); }
/* is this file one of the signed copies, unchanged? */
function envVerify_(req) { const h = String(req.hash || '').toLowerCase(), id = String(req.env || ''), all = PropertiesService.getScriptProperties().getProperties(); if (!/^[0-9a-f]{64}$/.test(h)) return { ok: false, error: 'Bad fingerprint' }; let hit = null, known = null, first = false; Object.keys(all).forEach(function (k) { if (hit || k.indexOf('env_') !== 0) return; try { const m = JSON.parse(all[k]); if ((m.u || DEFAULT_USER) !== USER || !m.finalId) return; if (k.slice(4) === id) known = k.slice(4); if (m.hf === h) hit = k.slice(4); else if (m.hfa === h) { hit = k.slice(4); first = true; } else if (!m.hf && (!id || k.slice(4) === id) && envLoad_(k.slice(4)).hashFinal === h) hit = k.slice(4); } catch (e) {} });
  if (!hit && id) try { const e = envLoad_(id); known = id; if (e.hashFinal === h) hit = id; } catch (e) {}
  if (!hit) return { ok: true, match: false, known: !!known }; const env = envPublic_(envLoad_(hit)); return { ok: true, match: true, first: first, env: { id: env.id, name: env.name, created: env.created, sealed: env.sealed, signers: env.signers, events: env.events } }; }
/* the sender's own seal: made in the app, kept here so every device of the sender uses the same one */
function sealKey_(req) { const P = PropertiesService.getScriptProperties(), k = 'SEAL_' + USER, v = P.getProperty(k); if (v) return { ok: true, key: JSON.parse(v) }; if (!req.key) return { ok: true, key: null }; const o = { p: String(req.key.p || ''), c: String(req.key.c || ''), n: String(req.key.n || '').slice(0, 80) }; if (!/^[A-Za-z0-9+\/=]{800,4000}$/.test(o.p) || !/^[A-Za-z0-9+\/=]{400,4000}$/.test(o.c)) return { ok: false, error: 'Bad key' }; P.setProperty(k, JSON.stringify(o)); return { ok: true, key: o }; }
function brandOf_(u) { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('BRAND_' + u) || 'null'); } catch (e) { return null; } }
function brand_(req) { if (req.set !== undefined) { const b = req.set, P = PropertiesService.getScriptProperties(); if (!b) P.deleteProperty('BRAND_' + USER); else { const o = { n: String(b.n || '').slice(0, 80), c: /^#[0-9a-f]{6}$/i.test(b.c || '') ? b.c : '#14151A', logo: /^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(b.logo || '') && b.logo.length < 8000 ? b.logo : '' }; P.setProperty('BRAND_' + USER, JSON.stringify(o)); } } return { ok: true, brand: brandOf_(USER) }; }
/* ---- templates: the document, its boxes and its people's roles, on every device. A template can have an open link: whoever opens it types a name and signs */
function tplKey_(id) { return 'tpl_' + String(id || '').replace(/[^a-z0-9]/gi, ''); }
function tplMeta_(id) { const v = PropertiesService.getScriptProperties().getProperty(tplKey_(id)); if (!v) throw new Error('This template doesn\'t exist anymore.'); const m = JSON.parse(v); if (USER && m.u !== USER) throw new Error('This template is not yours.'); return m; }
function tplRead_(m) { return JSON.parse(DriveApp.getFileById(m.j).getBlob().getDataAsString('UTF-8')); }
function tplSave_(req) { const x = req.tpl || {}, S = function (v, n) { return String(v == null ? '' : v).slice(0, n); }, bytes = Utilities.base64Decode(req.pdf || ''); if (bytes.length < 5) return { ok: false, error: 'No document.' }; const id = Utilities.getUuid().replace(/-/g, '').slice(0, 14), dir = sysFolder_('.signing'), o = { name: cleanName_(x.name) || 'Template', roles: (x.roles || []).slice(0, 10).map(function (r, i) { return { name: S(r.name, 80), email: S(r.email, 120), role: S(r.role, 5), o: Number(r.o != null ? r.o : i), fix: !!r.fix }; }), fields: envFields_(x.fields), order: !!x.order, message: S(x.message, 1000), remind: Number(x.remind) || 0, days: Number(x.days) || 0, pages: Number(x.pages) || 0, sender: S(x.sender, 80), senderEmail: S(x.senderEmail, 120) };
  if (!o.roles.length || !o.fields.length) return { ok: false, error: 'A template needs a person and a box.' }; const p = dir.createFile(Utilities.newBlob(bytes, 'application/pdf', 'tpl_' + id + '.pdf')), j = dir.createFile(Utilities.newBlob(JSON.stringify(o), 'application/json', 'tpl_' + id + '.json')); PropertiesService.getScriptProperties().setProperty(tplKey_(id), JSON.stringify({ u: USER, name: o.name, j: j.getId(), p: p.getId(), n: o.roles.length, at: Date.now(), k: '', c: 0 })); return { ok: true, id: id }; }
function tplList_() { const all = PropertiesService.getScriptProperties().getProperties(), L = []; Object.keys(all).forEach(function (k) { if (k.indexOf('tpl_') !== 0) return; try { const m = JSON.parse(all[k]); if (m.u === USER) L.push({ id: k.slice(4), name: m.name, n: m.n, at: m.at, link: m.k ? APP_URL + 'sign.html?p=' + k.slice(4) + '&k=' + m.k : '', used: m.c || 0 }); } catch (e) {} }); return { ok: true, tpls: L.sort(function (a, b) { return b.at - a.at; }) }; }
function tplGet_(req) { const m = tplMeta_(req.id); return { ok: true, tpl: tplRead_(m), pdf: Utilities.base64Encode(DriveApp.getFileById(m.p).getBlob().getBytes()) }; }
function tplEdit_(req) { const m = tplMeta_(req.id), P = PropertiesService.getScriptProperties(); if (req.del) { [m.j, m.p].forEach(function (f) { try { DriveApp.getFileById(f).setTrashed(true); } catch (e) {} }); P.deleteProperty(tplKey_(req.id)); return { ok: true }; } if (req.name) m.name = cleanName_(req.name) || m.name; if (req.link != null) m.k = req.link ? newTok_() : ''; P.setProperty(tplKey_(req.id), JSON.stringify(m)); return tplList_(); }
function pfOpen_(req) { let m; try { m = tplMeta_(req.p); } catch (e) { return null; } return m.k && m.k === String(req.k || '') ? m : null; }
function pfGet_(req) { const m = pfOpen_(req); if (!m) return { ok: false, error: 'This link is closed. Ask for a new one.' }; const x = tplRead_(m); return { ok: true, name: m.name, sender: x.sender || (users_()[m.u] || {}).n || '', message: x.message, brand: brandOf_(m.u) }; }
function pfStart_(req) { const m = pfOpen_(req), name = cleanName_(req.name); if (!m) return { ok: false, error: 'This link is closed. Ask for a new one.' }; if (!name || name.length < 2) return { ok: false, error: 'Type your full name.' }; if (!/^\S+@\S+\.\S+$/.test(req.email || '')) return { ok: false, error: 'Type your email, so you can get your copy.' }; if (!aiRate_('pf' + req.p, 12)) return { ok: false, error: 'Many people are signing right now. Try again in a minute.' }; const day = 'pfd_' + req.p, c = CacheService.getScriptCache(), n = Number(c.get(day) || 0); if (n >= 200) return { ok: false, error: 'This link had many answers today. Try again tomorrow.' }; c.put(day, String(n + 1), 21600);
  USER = m.u; const x = tplRead_(m), bytes = DriveApp.getFileById(m.p).getBlob().getBytes(), r = envMake_(Object.assign({}, x, { name: m.name + ', ' + name, signers: x.roles.map(function (q, i) { return i ? q : Object.assign({}, q, { name: name, email: String(req.email).trim() }); }) }), bytes, m.p); if (!r.ok) return r; m.c = (m.c || 0) + 1; PropertiesService.getScriptProperties().setProperty(tplKey_(req.p), JSON.stringify(m)); envLog_(r.env, 'Started from an open link', name); envSave_(r.env); return { ok: true, e: r.id, t: r.env.signers[0].token }; }

/* ---------------- big files in parts (camera videos): Drive resumable upload ---------------- */

function upStart_(req) {
  const folder = getCategory_(req.category), name = cleanName_(req.name) || 'Video', size = Number(req.size) || 0;
  if (!size || size > 2 * 1024 * 1024 * 1024) return { ok: false, error: 'File size is not right.' };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'post', contentType: 'application/json; charset=UTF-8',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': req.mime || 'application/octet-stream', 'X-Upload-Content-Length': String(size) },
    payload: JSON.stringify({ name: name, parents: [folder.getId()], description: req.description ? String(req.description).slice(0, 4000) : undefined }), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, error: 'Drive said ' + r.getResponseCode() };
  const loc = r.getHeaders()['Location'] || r.getHeaders()['location']; if (!loc) return { ok: false, error: 'Drive did not start the upload.' };
  const key = Utilities.getUuid().replace(/-/g, ''); CacheService.getScriptCache().put('up_' + key, JSON.stringify({ u: USER, loc: loc, size: size, mime: req.mime, cat: folder.getName() }), 21600);
  return { ok: true, key: key };
}

function upChunk_(req) {
  const raw = CacheService.getScriptCache().get('up_' + String(req.key || '')); if (!raw) return { ok: false, error: 'The upload expired. Please try again.' };
  const s = JSON.parse(raw); if (s.u !== USER) return { ok: false, error: 'Not your upload.' };
  const bytes = Utilities.base64Decode(req.data), start = Number(req.start) || 0, end = start + bytes.length - 1;
  const r = UrlFetchApp.fetch(s.loc, { method: 'put', contentType: s.mime || 'application/octet-stream', payload: bytes, headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + s.size }, muteHttpExceptions: true });
  const code = r.getResponseCode();
  if (code === 308) return { ok: true, done: false, next: end + 1 };
  if (code === 200 || code === 201) { const id = JSON.parse(r.getContentText()).id; CacheService.getScriptCache().remove('up_' + req.key); return { ok: true, done: true, file: fileInfo_(DriveApp.getFileById(id), s.cat) }; }
  return { ok: false, error: 'Drive said ' + code };
}

function upStatus_(req) { // after a dropped connection: how much of this upload does Drive already have?
  const raw = CacheService.getScriptCache().get('up_' + String(req.key || '')); if (!raw) return { ok: false, error: 'The upload expired. Please try again.' };
  const s = JSON.parse(raw); if (s.u !== USER) return { ok: false, error: 'Not your upload.' };
  const r = UrlFetchApp.fetch(s.loc, { method: 'put', payload: '', headers: { 'Content-Range': 'bytes */' + s.size }, muteHttpExceptions: true }), code = r.getResponseCode();
  if (code === 308) { const h = r.getHeaders(), m = String(h['Range'] || h['range'] || '').match(/-(\d+)/); return { ok: true, done: false, next: m ? Number(m[1]) + 1 : 0 }; }
  if (code === 200 || code === 201) { const id = JSON.parse(r.getContentText()).id; CacheService.getScriptCache().remove('up_' + req.key); return { ok: true, done: true, file: fileInfo_(DriveApp.getFileById(id), s.cat) }; }
  return { ok: false, error: code === 404 || code === 410 ? 'The upload expired. Please try again.' : 'Drive said ' + code };
}

/* ---------------- big files out of Drive in parts (opening a long video inside Scaviar) ---------------- */

function fileChunk_(req) {
  const o = ownFile_(req.id), size = o.file.getSize(), start = Math.max(0, Number(req.start) || 0), len = Math.min(Number(req.len) || 4194304, 8388608), end = Math.min(size, start + len) - 1;
  if (start >= size) return { ok: true, data: '', size: size, done: true };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(req.id) + '?alt=media', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + start + '-' + end }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) return { ok: false, error: 'Drive said ' + r.getResponseCode() };
  return { ok: true, data: Utilities.base64Encode(r.getBlob().getBytes()), size: size, mime: o.file.getMimeType(), name: o.file.getName(), done: end + 1 >= size };
}

/* ---------------- backup of work that lives on the phone (documents, sheets, designs, videos, settings) ----------------
   Hidden folder ".scaviar-backup" in the person's own folder: one file per piece of work, and index.json that says what each one is.
   Nothing is ever written over: the copy before is kept (up to 5, one a day; always when another device wrote it), and deleted work stays 30 days. */
const BK_DIR = '.scaviar-backup', BK_KEEP = 5;
function bkDir_() { const root = getRoot_(), it = root.getFoldersByName(BK_DIR); return it.hasNext() ? it.next() : root.createFolder(BK_DIR); }
function bkKey_(k) { k = String(k || ''); return /^(doc|sheet|design|vproj|vmedia|dvid|vlut|one):[A-Za-z0-9_.-]{1,60}$/.test(k) ? k : ''; }
function bkOut_(I) { const out = {}; Object.keys(I).forEach(function (k) { const x = I[k]; out[k] = { f: x.f, at: x.at, name: x.name, kind: x.kind, size: x.size, up: x.up, dev: x.dev, m: x.m, z: x.z, del: x.del || undefined, old: (x.old || []).map(function (o) { return { f: o.f, at: o.at, up: o.up, dev: o.dev, size: o.size, z: o.z, name: o.name }; }) }; }); return out; }
function bkList_() { const dir = bkDir_(); return { ok: true, items: bkOut_(readSafe_(formFile_(dir, 'index.json'), {})), at: Date.now() }; }
function bkTrash_(id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} }
function bkPut_(req) { // items: [{k, at, name, kind, m, z, data (base64) or id (a file already sent in parts)}]
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const dir = bkDir_(), I = readSafe_(formFile_(dir, 'index.json'), {}), dev = cleanName_(req.dev).slice(0, 40), now = Date.now(), res = {}, bin = [];
    (req.items || []).slice(0, 60).forEach(function (it) {
      const k = bkKey_(it.k); if (!k) { res[it.k] = 'bad'; return; }
      let file; if (it.id) { file = DriveApp.getFileById(String(it.id)); if (!inFolder_(file, dir.getId())) { res[k] = 'bad'; return; } if (Number(it.size) && file.getSize() !== Number(it.size)) { bin.push(it.id); res[k] = 'cut'; return; } }
      else { if (!it.data) { res[k] = 'bad'; return; } file = dir.createFile(Utilities.newBlob(Utilities.base64Decode(it.data), 'application/octet-stream', cleanName_(k.replace(':', '_')) + '_' + now)); }
      const rec = { f: file.getId(), at: Number(it.at) || now, name: String(it.name || '').slice(0, 160), kind: String(it.kind || '').slice(0, 12), size: file.getSize(), up: now, dev: dev, m: it.m || undefined, z: it.z ? 1 : 0 }, cur = I[k];
      if (!cur) I[k] = rec;
      else { const slim = function (x) { return { f: x.f, at: x.at, up: x.up, dev: x.dev, size: x.size, z: x.z, name: x.name }; }, old = cur.old || [];
        if (rec.at < cur.at && cur.dev !== dev && !cur.del) { old.unshift(slim(rec)); cur.old = old; res[k] = 'older'; } // another device has a newer one: this copy is kept beside it
        else { if (cur.dev !== dev || cur.del || !old.length || cur.up - old[0].up > 20 * 3600000) old.unshift(slim(cur)); else bin.push(cur.f); rec.old = old; I[k] = rec; }
        while (I[k].old.length > BK_KEEP) bin.push(I[k].old.pop().f); }
      if (!res[k]) res[k] = 'ok';
    });
    Object.keys(I).forEach(function (k) { const x = I[k]; if (x.del && now - x.del > 30 * 86400000) { bin.push(x.f); (x.old || []).forEach(function (o) { bin.push(o.f); }); delete I[k]; } });
    formWrite_(dir, 'index.json', I); bin.forEach(bkTrash_); // only after the new list is safely written
    return { ok: true, res: res };
  } finally { lock.releaseLock(); }
}
function bkGet_(req) { // one copy: the newest, or the older one asked for (big ones are read in parts with fileChunk)
  const I = readSafe_(formFile_(bkDir_(), 'index.json'), {}), x = I[bkKey_(req.k)]; if (!x) return { ok: false, error: 'That is not in your backup.' };
  const o = req.f && req.f !== x.f ? (x.old || []).filter(function (y) { return y.f === req.f; })[0] : x; if (!o) return { ok: false, error: 'That older copy is no longer kept.' };
  let f; try { f = DriveApp.getFileById(o.f); } catch (e) { return { ok: false, error: 'That copy is missing from Drive.' }; }
  if (f.getSize() > 12 * 1024 * 1024) return { ok: true, big: f.getId(), size: f.getSize(), z: o.z, at: o.at }; return { ok: true, data: Utilities.base64Encode(f.getBlob().getBytes()), z: o.z, at: o.at };
}
function bkGone_(req) { // work deleted on a device: marked, and kept 30 days
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { const dir = bkDir_(), I = readSafe_(formFile_(dir, 'index.json'), {}); let n = 0; (req.keys || []).forEach(function (k) { if (I[k] && req.undo && I[k].del) { delete I[k].del; n++; } else if (I[k] && !req.undo && !I[k].del) { I[k].del = Date.now(); n++; } }); if (n) formWrite_(dir, 'index.json', I); return { ok: true, n: n }; } finally { lock.releaseLock(); }
}

/* ---------------- sending between the two of you (each folder stays private; this is a copy you choose to give) ---------------- */

function people_() { return { ok: true, me: USER, people: [] }; }


/* ---------------- Notes (like Google Keep): one private file per person, merged note by note ---------------- */

/* Reads one of Scaviar's own data files. "The file is not there" and "Drive did not answer" are different things: only the first may start an empty list.
   If the file is there but cannot be read, this stops with an error, so nothing is ever written over good data. */
function readSafe_(file, dflt) {
  if (!file) return dflt;
  let txt = null, err = null;
  for (let i = 0; i < 3 && txt === null; i++) { try { txt = file.getBlob().getDataAsString('UTF-8'); } catch (e) { err = e; Utilities.sleep(250 * (i + 1)); } }
  if (txt === null) throw new Error('Google Drive did not answer. Nothing was changed. Please try again in a minute.');
  let size = 0; try { size = file.getSize(); } catch (e) {}
  if (!txt.trim()) { if (size > 4) throw new Error('Google Drive did not answer. Nothing was changed. Please try again in a minute.'); return dflt; }
  try { return JSON.parse(txt) || dflt; }
  catch (e) { file.makeCopy(file.getName() + '.damaged-' + Date.now(), file.getParents().next()); return dflt; } // really damaged: a copy is kept before starting again
}

function recSync_(req) { // small synced record sets kept in the person's own folder (photo albums, edit versions): merged record by record, newest change wins
  const key = String(req.key || ''); if (['albums', 'versions', 'looks', 'ocr', 'edits'].indexOf(key) < 0) return { ok: false, error: 'Unknown list.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const name = '.scaviar-' + key + '.json', root = getRoot_(), it = root.getFilesByName(name); let file = null, have = {};
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) { file = f; break; } }
    have = readSafe_(file, {});
    const inc = req.recs || {}; let changed = false;
    Object.keys(inc).slice(0, 20000).forEach(function (k) { const n = inc[k], cur = have[k]; if (!n || typeof n !== 'object') return; if (!cur || (Number(n.up) || 0) > (Number(cur.up) || 0)) { have[k] = n; changed = true; } });
    const now = Date.now(); Object.keys(have).forEach(function (k) { if (have[k] && have[k].del && now - (have[k].up || 0) > 90 * 86400000) { delete have[k]; changed = true; } });
    const txt = JSON.stringify(have); if (txt.length > 20 * 1024 * 1024) return { ok: false, error: 'This list is too big to sync.' };
    if (changed || !file) { if (file) file.setContent(txt); else root.createFile(name, txt, 'application/json'); }
    return { ok: true, recs: have };
  } finally { lock.releaseLock(); }
}

function notesSync_(req) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const root = getRoot_(), it = root.getFilesByName('.scaviar-notes.json'); let file = null, have = [];
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) { file = f; break; } }
    have = readSafe_(file, []);
    const byId = {}; have.forEach(function (n) { if (n && n.id) byId[n.id] = n; });
    const now = Date.now(), acc = {}; // notes accepted from this phone are stamped with the server's time (sv) so other phones can ask for 'what changed since'
    (req.notes || []).slice(0, 5000).forEach(function (n) { if (!n || !n.id) return; const cur = byId[n.id]; if (!cur || (Number(n.up) || 0) >= (Number(cur.up) || 0)) { n.sv = now; byId[n.id] = n; acc[n.id] = 1; } });
    const out = Object.keys(byId).map(function (k) { return byId[k]; }).filter(function (n) { return !(n.del && now - (n.up || 0) > 90 * 86400000); }), since = Number(req.since) || 0; // deleted notes are forgotten after 90 days
    const txt = JSON.stringify(out);
    if (txt.length > 45 * 1024 * 1024) return { ok: false, error: 'Notes are too big to sync (over 45 MB). Remove some photos from notes.' };
    if (!file) file = root.createFile('.scaviar-notes.json', txt, 'application/json'); else if (txt !== JSON.stringify(have)) file.setContent(txt);
    // only send back what this phone doesn't have yet: notes others changed since its last sync (everything on the first sync)
    try { remIndexSet_(out); } catch (e) { console.log('reminders index: ' + e); }
    const back = since ? out.filter(function (n) { return (Number(n.sv) || 0) > since && !acc[n.id]; }) : out;
    return { ok: true, notes: back, at: now, since: since, total: out.length };
  } finally { lock.releaseLock(); }
}

// ============================================================================
// PHONE NOTIFICATIONS (Web Push, same method as Club AID — no outside service)
// • Each phone that turns notifications on gives a private delivery address (kept in Script Properties: PUSH_DEVS).
// • Every minute (trigger "tick", made once by setupNotifications in Code.gs) due Notes reminders are sent —
//   even when Scaviar is closed. The push carries no data; the phone asks pushPeek what to show.
// • Security key: made once here (VAPID_PRIV / VAPID_PUB). The private part never leaves Script Properties.
// ============================================================================
const PUSH_SUB = 'https://cjpmaranan.github.io/scaviar/';
// ---------- P-256 (ES256) — for the VAPID signature; Apps Script has no built-in ECDSA ----------
var EC_ = null;
function ec_() {
  if (EC_) return EC_;
  const B = BigInt;
  EC_ = { p: B('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), n: B('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
          gx: B('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), gy: B('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'),
          Z: B(0), O: B(1), T: B(2), H: B(3), E: B(8), F: B(4) };
  return EC_;
}
function ecMod_(a, m) { const r = a % m; return r < ec_().Z ? r + m : r; }
function ecPow_(b, e, m) { const c = ec_(); let r = c.O; b = ecMod_(b, m); while (e > c.Z) { if (e & c.O) r = (r * b) % m; b = (b * b) % m; e >>= c.O; } return r; }
function ecInv_(a, m) { return ecPow_(a, m - ec_().T, m); }
function ecDbl_(P) {
  const c = ec_(), p = c.p; if (P[2] === c.Z) return P;
  const d = (P[2] * P[2]) % p, g = (P[1] * P[1]) % p, be = (P[0] * g) % p, al = ecMod_(c.H * ecMod_(P[0] - d, p) * ((P[0] + d) % p), p);
  const x = ecMod_(al * al - c.E * be, p), z = ecMod_((P[1] + P[2]) * (P[1] + P[2]) - g - d, p), y = ecMod_(al * ecMod_(c.F * be - x, p) - c.E * ((g * g) % p), p);
  return [x, y, z];
}
function ecAdd_(P, Q) {
  const c = ec_(), p = c.p; if (P[2] === c.Z) return Q; if (Q[2] === c.Z) return P;
  const z1 = (P[2] * P[2]) % p, z2 = (Q[2] * Q[2]) % p, u1 = (P[0] * z2) % p, u2 = (Q[0] * z1) % p, s1 = (P[1] * z2 % p * Q[2]) % p, s2 = (Q[1] * z1 % p * P[2]) % p;
  if (u1 === u2) return s1 === s2 ? ecDbl_(P) : [c.O, c.O, c.Z];
  const h = ecMod_(u2 - u1, p), r = ecMod_(s2 - s1, p), h2 = (h * h) % p, h3 = (h2 * h) % p;
  const x = ecMod_(r * r - h3 - c.T * u1 * h2, p), y = ecMod_(r * ecMod_(u1 * h2 - x, p) - s1 * h3, p), z = (h * P[2] % p * Q[2]) % p;
  return [x, y, z];
}
function ecMul_(k) {
  const c = ec_(); let R = [c.O, c.O, c.Z], A = [c.gx, c.gy, c.O];
  while (k > c.Z) { if (k & c.O) R = ecAdd_(R, A); A = ecDbl_(A); k >>= c.O; }
  if (R[2] === c.Z) return null;
  const zi = ecInv_(R[2], c.p), zi2 = (zi * zi) % c.p;
  return [(R[0] * zi2) % c.p, (R[1] * zi2 % c.p * zi) % c.p];
}
function ecToBytes_(x) { let h = x.toString(16); while (h.length < 64) h = '0' + h; const out = []; for (let i = 0; i < 64; i += 2) { const b = parseInt(h.substr(i, 2), 16); out.push(b > 127 ? b - 256 : b); } return out; }
function ecFromBytes_(b) { return BigInt('0x' + (b.map(function (x) { return ('0' + ((x + 256) % 256).toString(16)).slice(-2); }).join('') || '0')); }
function ecHmac_(key, msg) { return Utilities.computeHmacSha256Signature(msg, key); }
// deterministic k (RFC 6979) — no random number needed, so a weak random source can never leak the key
function ecSign_(msgBytes, d) {
  const c = ec_(), h1 = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, msgBytes), e = ecFromBytes_(h1) % c.n;
  const x = ecToBytes_(d), hb = ecToBytes_(e);
  let V = [], K = []; for (let i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = ecHmac_(K, V.concat([0], x, hb)); V = ecHmac_(K, V); K = ecHmac_(K, V.concat([1], x, hb)); V = ecHmac_(K, V);
  for (let guard = 0; guard < 50; guard++) {
    V = ecHmac_(K, V); const k = ecFromBytes_(V);
    if (k > c.Z && k < c.n) {
      const R = ecMul_(k); if (R) {
        const r = R[0] % c.n; let s = (ecInv_(k, c.n) * ((e + r * d) % c.n)) % c.n;
        if (r !== c.Z && s !== c.Z) { if (s > c.n / c.T) s = c.n - s; return ecToBytes_(r).concat(ecToBytes_(s)); }
      }
    }
    K = ecHmac_(K, V.concat([0])); V = ecHmac_(K, V);
  }
  throw new Error('signature failed');
}

function b64url_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function hashHex_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)).map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join(''); }
function pushKeys_() {
  const props = PropertiesService.getScriptProperties(); let priv = props.getProperty('VAPID_PRIV'), pub = props.getProperty('VAPID_PUB');
  if (priv && pub) return { d: BigInt('0x' + priv), pub: pub };
  const c = ec_(), seed = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now() + Math.random());
  const d = ecFromBytes_(seed) % (c.n - c.O) + c.O, Q = ecMul_(d);
  pub = b64url_([4].concat(ecToBytes_(Q[0]), ecToBytes_(Q[1]))); props.setProperty('VAPID_PRIV', d.toString(16)); props.setProperty('VAPID_PUB', pub);
  return { d: d, pub: pub };
}
function pushJwt_(aud) {
  const cache = CacheService.getScriptCache(), k = 'vapid_' + hashHex_(aud).slice(0, 16), hit = cache.get(k); if (hit) return hit;
  const keys = pushKeys_(), enc = function (o) { return b64url_(Utilities.newBlob(JSON.stringify(o)).getBytes()); };
  const unsigned = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: PUSH_SUB });
  const jwt = unsigned + '.' + b64url_(ecSign_(Utilities.newBlob(unsigned).getBytes(), keys.d)); cache.put(k, jwt, 11 * 3600); return jwt;
}
function pushEpOk_(u) { return /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//i.test(String(u || '')); }
function pushDevs_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PUSH_DEVS') || '[]'); } catch (e) { return []; } }
function pushDevsSet_(L) { PropertiesService.getScriptProperties().setProperty('PUSH_DEVS', JSON.stringify(L.slice(-12))); }
function pushSave_(req) { const ep = String((req.sub && req.sub.endpoint) || req.endpoint || '').trim(); if (!pushEpOk_(ep) || ep.length > 900) return { ok: false, error: 'This device can’t receive notifications.' };
  const L = pushDevs_().filter(function (d) { return d.ep !== ep; }); L.push({ ep: ep, dev: String(req.device || 'Phone').slice(0, 40), added: Date.now(), fails: 0, last: 0 }); pushDevsSet_(L); return { ok: true, devices: L.length }; }
function pushRemove_(req) { const ep = String((req.sub && req.sub.endpoint) || req.endpoint || '').trim(); pushDevsSet_(pushDevs_().filter(function (d) { return d.ep !== ep; })); return { ok: true }; }
/* messages wait here (6 h) until the phone asks for them */
function pushQueue_(ep, msg) { const c = CacheService.getScriptCache(), k = 'pq_' + hashHex_(ep).slice(0, 24); let q = []; try { q = JSON.parse(c.get(k) || '[]'); } catch (e) {} q.push(msg); c.put(k, JSON.stringify(q.slice(-8)), 21600); }
function pushPeek_(req) { const ep = String(req.endpoint || ''); if (!ep) return { ok: true, msgs: [] }; const c = CacheService.getScriptCache(), k = 'pq_' + hashHex_(ep).slice(0, 24); let q = []; try { q = JSON.parse(c.get(k) || '[]'); } catch (e) {} c.remove(k);
  if (!pushDevs_().some(function (d) { return d.ep === ep; })) return { ok: true, msgs: [] }; return { ok: true, msgs: q }; }
/* one empty push per device; the phone then asks pushPeek */
function pushSend_(devs, msg, urgency) { if (!devs.length) return { devices: 0, ok: 0, fail: 0, removed: 0 }; const pub = pushKeys_().pub, res = { devices: devs.length, ok: 0, fail: 0, removed: 0, codes: [] };
  devs.forEach(function (d) { pushQueue_(d.ep, msg); });
  const reqs = devs.map(function (d) { const aud = d.ep.match(/^https:\/\/[^/]+/)[0]; return { url: d.ep, method: 'post', muteHttpExceptions: true, followRedirects: false, payload: '', headers: { TTL: '21600', Urgency: urgency || 'high', Authorization: 'vapid t=' + pushJwt_(aud) + ', k=' + pub } }; });
  let out = []; try { out = UrlFetchApp.fetchAll(reqs); } catch (e) { console.log('push: ' + e); }
  const all = pushDevs_(), keep = [];
  all.forEach(function (d) { const i = devs.findIndex(function (x) { return x.ep === d.ep; }); if (i < 0) { keep.push(d); return; } const code = out[i] ? out[i].getResponseCode() : 0; res.codes.push(code);
    if (code >= 200 && code < 300) { res.ok++; d.last = Date.now(); d.fails = 0; keep.push(d); } else if (code === 404 || code === 410) res.removed++; else { res.fail++; d.fails = (d.fails || 0) + 1; if (d.fails < 8) keep.push(d); } });
  pushDevsSet_(keep); return res; }
function pushTest_(req) { const ep = String(req.endpoint || '').trim(), d = pushDevs_().find(function (x) { return x.ep === ep; }); if (!d) return { ok: false, error: 'This phone isn’t on the notification list yet. Turn notifications off and on again.' };
  const r = pushSend_([d], { title: 'Notifications are on', body: 'Scaviar will remind you here, even when the app is closed.', tag: 'scv-test', url: './' }), aud = ep.match(/^https:\/\/[^/]+/)[0];
  return { ok: true, delivered: r.ok === 1, code: r.codes[0], service: /apple\.com/.test(aud) ? 'Apple' : /google/.test(aud) ? 'Google' : /mozilla/.test(aud) ? 'Mozilla' : 'Microsoft', devices: pushDevs_().length }; }
/* the reminders the server watches (kept small; refreshed on every notes sync) */
function remIndexSet_(notes) { const L = notes.filter(function (n) { return n && n.rem && n.rem.at && !n.del && !n.trash && !n.rem.fired; }).map(function (n) {
    const body = n.items ? n.items.filter(function (i) { return !i.d; }).map(function (i) { return '☐ ' + i.x; }).join('\n') : String(n.b || '');
    return { id: n.id, at: Number(n.rem.at), rep: n.rem.rep || '', t: String(n.t || 'Reminder').slice(0, 60), b: body.slice(0, 110) }; }).sort(function (a, b) { return a.at - b.at; });
  let txt = JSON.stringify(L.slice(0, 60)); while (txt.length > 8500 && L.length) { L.pop(); txt = JSON.stringify(L.slice(0, 60)); }
  PropertiesService.getScriptProperties().setProperty('REM_INDEX', txt); }
function remOcc_(r, now) { if (!r.rep) return r.at <= now ? r.at : 0; if (r.at > now) return 0; const d = new Date(r.at); let last = r.at, guard = 0;
  while (guard++ < 4000) { if (r.rep === 'daily') d.setDate(d.getDate() + 1); else if (r.rep === 'weekly') d.setDate(d.getDate() + 7); else if (r.rep === 'monthly') d.setMonth(d.getMonth() + 1); else if (r.rep === 'yearly') d.setFullYear(d.getFullYear() + 1); else break; if (d.getTime() > now) break; last = d.getTime(); }
  return last; }
/* every minute (trigger): send what's due — at most 6 hours late, never twice */
function tick() { try { envCare_(); } catch (e) { console.log('care ' + e); } const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return { busy: true };
  try { const props = PropertiesService.getScriptProperties(), now = Date.now(); let idx = [], sent = {}; try { idx = JSON.parse(props.getProperty('REM_INDEX') || '[]'); } catch (e) {} try { sent = JSON.parse(props.getProperty('REM_SENT') || '{}'); } catch (e) {}
    const devs = pushDevs_(), res = { due: 0, sent: 0 }; if (!devs.length) return res;
    idx.forEach(function (r) { const occ = remOcc_(r, now + 30000); if (!occ || now - occ > 6 * 3600e3) return; const k = r.id + '@' + occ; if (sent[k]) return; res.due++;
      const o = pushSend_(pushDevs_(), { title: r.t || 'Reminder', body: r.b || '', tag: 'nt-' + r.id, url: './#note=' + r.id }); sent[k] = now; if (o.ok) res.sent++; });
    Object.keys(sent).forEach(function (k) { if (now - sent[k] > 3 * 864e5) delete sent[k]; }); props.setProperty('REM_SENT', JSON.stringify(sent));
    props.setProperty('TICK_LAST', String(now)); return res; }
  finally { lock.releaseLock(); } }
function pushStatus_() { const last = Number(PropertiesService.getScriptProperties().getProperty('TICK_LAST') || 0); return { ok: true, key: pushKeys_().pub, devices: pushDevs_().map(function (d) { return { dev: d.dev, last: d.last, ep: d.ep.slice(-12) }; }), ticking: Date.now() - last < 10 * 60e3, tickLast: last }; }

// ============================================================================
// SCAVIAR AI (free). Text: Gemini when Script Property GEMINI_API_KEY is set (the same free key as Club AID works),
// otherwise Pollinations' free text service. Pictures: Pollinations' free image service (Gemini as a backup when a key is set).
// Nothing is stored; the key never leaves Script Properties.
// ============================================================================
/* a public web page or one of its pictures, for Web page to PDF. Signed-in people only, public addresses only, 60 a minute, 8 MB each */
function webGet_(req) { const u = String(req.url || '').trim(), m = /^https?:\/\/([^\/?#:@\s]+)(:\d+)?([\/?#]\S*)?$/i.exec(u), host = m && m[1].toLowerCase(); if (!m || u.length > 2000 || !/\.[a-z]{2,}$/.test(host) || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(host)) return { ok: false, error: 'That does not look like a web address' };
  if (!aiRate_('w', 60)) return { ok: false, error: 'Too many pages at once. Try again in a minute.' }; let r; try { r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: true, headers: { 'Accept-Language': 'en' } }); } catch (e) { return { ok: false, error: 'That page could not be opened. Check the address.' }; }
  const c = r.getResponseCode(); if (c >= 400) return { ok: false, error: c === 404 ? 'That page does not exist' : c === 401 || c === 403 ? 'That site does not allow this. Use your browser’s Share, then Print, to save it.' : 'That site answered with an error (' + c + ')' };
  const b = r.getBlob().getBytes(); if (b.length > 8e6) return { ok: false, error: 'That page is too big' }; return { ok: true, url: u, ct: String((r.getHeaders() || {})['Content-Type'] || r.getBlob().getContentType() || ''), b64: Utilities.base64Encode(b) }; }
function aiRate_(k, n) { const c = CacheService.getScriptCache(), key = 'airate_' + k + '_' + Math.floor(Date.now() / 60000), v = Number(c.get(key) || 0); if (v >= n) return false; c.put(key, String(v + 1), 120); return true; }
function aiGemini_(prompt, system, json, temp) { const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY'); if (!key) return null;
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: temp, maxOutputTokens: 8192 } };
  if (system) body.systemInstruction = { parts: [{ text: system }] }; if (json) body.generationConfig.responseMimeType = 'application/json';
  for (const m of ['gemini-flash-latest', 'gemini-flash-lite-latest']) {
    try { const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) { console.log('gemini ' + m + ' ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200)); continue; }
      const j = JSON.parse(r.getContentText()), t = (((j.candidates || [])[0] || {}).content || {}).parts || []; const text = t.map(function (p) { return p.text || ''; }).join(''); if (text) return { text: text, by: 'Gemini' }; } catch (e) { console.log('gemini ' + e); } }
  return null; }
function aiPoll_(prompt, system, json, temp) {
  try { const msgs = []; if (system) msgs.push({ role: 'system', content: system }); msgs.push({ role: 'user', content: prompt });
    const p = { model: 'openai', messages: msgs, temperature: temp, referrer: 'scaviar', private: true }; if (json) p.response_format = { type: 'json_object' };
    const r = UrlFetchApp.fetch('https://text.pollinations.ai/openai', { method: 'post', contentType: 'application/json', payload: JSON.stringify(p), muteHttpExceptions: true });
    if (r.getResponseCode() === 200) { const j = JSON.parse(r.getContentText()), t = (((j.choices || [])[0] || {}).message || {}).content; if (t) return { text: t, by: 'Pollinations' }; } else console.log('poll ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200)); } catch (e) { console.log('poll ' + e); }
  try { const r = UrlFetchApp.fetch('https://text.pollinations.ai/' + encodeURIComponent(prompt.slice(0, 3500)) + '?referrer=scaviar&private=true' + (system ? '&system=' + encodeURIComponent(system.slice(0, 800)) : '') + (json ? '&json=true' : ''), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200 && r.getContentText()) return { text: r.getContentText(), by: 'Pollinations' }; } catch (e) { console.log('poll get ' + e); }
  return null; }
function ai_(req) { const prompt = String(req.prompt || '').slice(0, 16000), system = String(req.system || '').slice(0, 4000), json = !!req.json, temp = Math.max(0, Math.min(1.2, Number(req.temp) || .7));
  if (!prompt.trim()) return { ok: false, error: 'Nothing to send to the AI' }; if (!aiRate_('t', 20)) return { ok: false, error: 'That’s a lot of AI at once — wait a minute and try again' };
  const r = aiGemini_(prompt, system, json, temp) || aiPoll_(prompt, system, json, temp);
  return r ? { ok: true, text: r.text, by: r.by } : { ok: false, error: 'The free AI is busy right now — please try again in a minute' }; }
// ============================================================================
// FORMS (like Google Forms). The form and its answers are JSON files in Scaviar › <you> › .scaviar-forms.
// Anyone with the link can answer (formGet / formSubmit — no sign-in). Uploads go to the Forms folder.
// Each answer can ping your phones (Phone notifications).
// ============================================================================
const FORM_TYPES = { short: 1, long: 1, choice: 1, checks: 1, drop: 1, date: 1, time: 1, rating: 1, scale: 1, email: 1, number: 1, phone: 1, file: 1, section: 1 };
function formsDir_(who) { const root = userRoot_(who || USER || DEFAULT_USER), it = root.getFoldersByName('.scaviar-forms'); return it.hasNext() ? it.next() : root.createFolder('.scaviar-forms'); }
function formFile_(dir, name) { const it = dir.getFilesByName(name); while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; } return null; }
function formRead_(dir, name, dflt) { return readSafe_(formFile_(dir, name), dflt); }
function formWrite_(dir, name, obj) { const txt = JSON.stringify(obj), f = formFile_(dir, name); if (f) f.setContent(txt); else dir.createFile(name, txt, 'application/json'); }
function formClean_(f) { const S = function (x, n) { return String(x == null ? '' : x).slice(0, n); };
  const qs = (f.qs || []).slice(0, 80).filter(function (q) { return q && FORM_TYPES[q.t]; }).map(function (q) { return { id: S(q.id, 20) || Utilities.getUuid().slice(0, 8), t: q.t, q: S(q.q, 300), help: S(q.help, 500), req: !!q.req, opts: (q.opts || []).slice(0, 40).map(function (o) { return S(o, 160); }).filter(String), other: !!q.other, max: Math.max(2, Math.min(10, Number(q.max) || 5)), lo: S(q.lo, 40), hi: S(q.hi, 40) }; });
  return { id: S(f.id, 30), title: S(f.title, 160) || 'Untitled form', desc: S(f.desc, 2000), color: /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : '#5B3FD6', qs: qs, open: f.open !== false, thanks: S(f.thanks, 500) || 'Thanks — your answer was sent.', once: !!f.once, notify: f.notify !== false, close: Number(f.close) || 0, up: Date.now() }; }
function formSave_(req) { const f = req.form || {}; if (!/^f[a-z0-9]{8,24}$/.test(String(f.id || ''))) return { ok: false, error: 'Bad form id' };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try { const dir = formsDir_(), clean = formClean_(f), idx = formRead_(dir, 'index.json', {}); const prev = formRead_(dir, 'form-' + clean.id + '.json', null); clean.cr = prev && prev.cr || Date.now();
    formWrite_(dir, 'form-' + clean.id + '.json', clean); idx[clean.id] = { title: clean.title, up: clean.up, cr: clean.cr, n: (idx[clean.id] || {}).n || 0, last: (idx[clean.id] || {}).last || 0, open: clean.open, color: clean.color }; formWrite_(dir, 'index.json', idx);
    return { ok: true, form: clean }; } finally { lock.releaseLock(); } }
function formList_() { const dir = formsDir_(), idx = formRead_(dir, 'index.json', {}); return { ok: true, forms: Object.keys(idx).map(function (k) { return Object.assign({ id: k }, idx[k]); }).sort(function (a, b) { return b.up - a.up; }) }; }
function formLoad_(req) { const dir = formsDir_(), f = formRead_(dir, 'form-' + String(req.id) + '.json', null); return f ? { ok: true, form: f } : { ok: false, error: 'Form not found' }; }
function formResponses_(req) { const dir = formsDir_(), R = formRead_(dir, 'resp-' + String(req.id) + '.json', []); const since = Number(req.since) || 0; return { ok: true, responses: since ? R.filter(function (r) { return r.at > since; }) : R, total: R.length }; }
function formDelete_(req) { const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try { const dir = formsDir_(), id = String(req.id), idx = formRead_(dir, 'index.json', {}); ['form-' + id + '.json', 'resp-' + id + '.json'].forEach(function (n) { const f = formFile_(dir, n); if (f) f.setTrashed(true); }); delete idx[id]; formWrite_(dir, 'index.json', idx); return { ok: true }; } finally { lock.releaseLock(); } }
function formRespDelete_(req) { const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try { const dir = formsDir_(), id = String(req.id), R = formRead_(dir, 'resp-' + id + '.json', []).filter(function (r) { return r.rid !== req.rid; }); formWrite_(dir, 'resp-' + id + '.json', R); const idx = formRead_(dir, 'index.json', {}); if (idx[id]) { idx[id].n = R.length; formWrite_(dir, 'index.json', idx); } return { ok: true, total: R.length }; } finally { lock.releaseLock(); } }
/* ---- public: anyone with the link ---- */
function formPublic_(f) { return { id: f.id, title: f.title, desc: f.desc, color: f.color, qs: f.qs, thanks: f.thanks, once: f.once, open: f.open && !(f.close && Date.now() > f.close) }; }
function formGet_(req) { const id = String(req.f || ''); if (!/^f[a-z0-9]{8,24}$/.test(id)) return { ok: false, error: 'This form link is not right.' };
  const f = formRead_(formsDir_(DEFAULT_USER), 'form-' + id + '.json', null); if (!f) return { ok: false, error: 'This form doesn’t exist or was deleted.' }; return { ok: true, form: formPublic_(f) }; }
function formSubmit_(req) { const id = String(req.f || ''); if (!/^f[a-z0-9]{8,24}$/.test(id)) return { ok: false, error: 'This form link is not right.' };
  if (req.hp) return { ok: true }; // a bot filled the hidden box
  if (!aiRate_('form' + id, 40)) return { ok: false, error: 'Lots of answers right now — please try again in a minute.' };
  USER = DEFAULT_USER; const dir = formsDir_(DEFAULT_USER), f = formRead_(dir, 'form-' + id + '.json', null); if (!f) return { ok: false, error: 'This form doesn’t exist or was deleted.' };
  if (req.rid && formRead_(dir, 'resp-' + id + '.json', []).some(function (x) { return x.rid === String(req.rid); })) return { ok: true, thanks: f.thanks, again: true };
  if (!formPublic_(f).open) return { ok: false, error: 'This form is no longer accepting answers.' };
  const A = req.answers || {}, out = {}, errs = [], files = req.files || [];
  f.qs.forEach(function (q) { if (q.t === 'section') return; let v = A[q.id];
    if (q.t === 'checks') v = (Array.isArray(v) ? v : []).map(function (x) { return String(x).slice(0, 200); }).filter(function (x) { return q.opts.indexOf(x) >= 0 || (q.other && x); });
    else if (q.t === 'file') v = '';
    else v = String(v == null ? '' : v).trim().slice(0, q.t === 'long' ? 5000 : 500);
    if ((q.t === 'choice' || q.t === 'drop') && v && q.opts.indexOf(v) < 0 && !q.other) v = '';
    if (q.t === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) errs.push('“' + q.q + '” needs a real email address');
    if (q.t === 'number' && v && isNaN(Number(v.replace(/,/g, '')))) errs.push('“' + q.q + '” needs a number');
    if ((q.t === 'rating' || q.t === 'scale') && v && !(Number(v) >= (q.t === 'scale' ? 0 : 1) && Number(v) <= q.max)) v = '';
    out[q.id] = v; });
  /* uploads (max 3 × 8 MB, photos and PDFs) */
  const fq = f.qs.filter(function (q) { return q.t === 'file'; });
  if (fq.length) { let folder = null; files.slice(0, 3).forEach(function (u) { const q = fq.find(function (x) { return x.id === u.q; }); if (!q || !u.data) return; const mime = String(u.mime || ''); if (!/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(mime)) { errs.push('Only photos and PDFs can be uploaded'); return; }
      const bytes = Utilities.base64Decode(String(u.data).replace(/^data:[^,]+,/, '')); if (bytes.length > 8 * 1024 * 1024) { errs.push('A file is bigger than 8 MB'); return; }
      if (!folder) { const fo = getCategory_('Forms'), it = fo.getFoldersByName(f.title.slice(0, 80)); folder = it.hasNext() ? it.next() : fo.createFolder(f.title.slice(0, 80)); }
      const file = folder.createFile(Utilities.newBlob(bytes, mime, String(u.name || 'upload').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 100))); out[q.id] = file.getName() + ' (' + file.getUrl() + ')'; }); }
  f.qs.forEach(function (q) { if (q.req && q.t !== 'section' && (out[q.id] === '' || (Array.isArray(out[q.id]) && !out[q.id].length))) errs.push('Please answer “' + q.q + '”'); });
  if (errs.length) return { ok: false, error: errs[0], errors: errs };
  const lock = LockService.getScriptLock(); lock.waitLock(20000); let n = 0;
  try { const R = formRead_(dir, 'resp-' + id + '.json', []); if (R.length >= 20000) return { ok: false, error: 'This form is full.' }; const rid = /^[a-z0-9]{10,24}$/.test(String(req.rid || '')) ? String(req.rid) : Utilities.getUuid().slice(0, 12); if (R.some(function (x) { return x.rid === rid; })) return { ok: true, thanks: f.thanks, n: R.length, again: true }; // the answer already arrived, only the reply was lost
    const rec = { rid: rid, at: Date.now(), a: out }; R.push(rec); formWrite_(dir, 'resp-' + id + '.json', R); n = R.length;
    const idx = formRead_(dir, 'index.json', {}); if (idx[id]) { idx[id].n = n; idx[id].last = rec.at; formWrite_(dir, 'index.json', idx); } } finally { lock.releaseLock(); }
  if (f.notify) { try { const first = f.qs.filter(function (q) { return q.t !== 'section' && q.t !== 'file'; }).slice(0, 2).map(function (q) { const v = out[q.id]; return (Array.isArray(v) ? v.join(', ') : v); }).filter(String).join(' · ');
      pushSend_(pushDevs_(), { title: 'New answer · ' + f.title, body: (first || 'Someone answered your form') + ' (' + n + ' total)', tag: 'form-' + id, url: './#form=' + id }, 'normal'); } catch (e) { console.log('form push ' + e); } }
  return { ok: true, thanks: f.thanks, n: n }; }

/* ===== Automatic error reports: crashes on the phone are written to "scaviar-error-reports.json" in the Scaviar folder (newest 400 kept) ===== */
function errReport_(req) {
  const L = (Array.isArray(req.errs) ? req.errs : []).slice(0, 20).map(function (e) { return {
    t: String(e.t || '').slice(0, 30), m: String(e.m || '').slice(0, 400), s: String(e.s || '').slice(0, 800), w: String(e.w || '').slice(0, 80),
    v: String(e.v || '').slice(0, 40), ua: String(e.ua || '').slice(0, 180), n: Math.max(1, Math.min(999, +e.n || 1)) }; }).filter(function (e) { return e.m; });
  if (!L.length) return { ok: true, saved: 0 };
  const lock = LockService.getScriptLock(); try { lock.tryLock(8000); } catch (err) {}
  try {
    const root = userRoot_(USER), it = root.getFilesByName('scaviar-error-reports.json'), f = it.hasNext() ? it.next() : null; let cur = [];
    if (f) { try { cur = JSON.parse(f.getBlob().getDataAsString()) || []; } catch (err) { cur = []; } }
    const at = new Date().toISOString();
    cur = cur.concat(L.map(function (e) { e.at = at; e.user = USER; return e; })).slice(-400);
    const s = JSON.stringify(cur, null, 1);
    if (f) f.setContent(s); else root.createFile('scaviar-error-reports.json', s, 'application/json');
    return { ok: true, saved: L.length };
  } finally { try { lock.releaseLock(); } catch (err) {} }
}
