/**
 * Scaviar — SERVER (lives in Drive › Scaviar folder as "Server.gs")
 * The Apps Script loader always runs the newest copy of this file,
 * so changes made here go live within about 1 minute — no redeploying.
 * Do not paste this into Apps Script; paste the loader (Code.gs) instead.
 */
const SERVER_VERSION = 'v26.12.21-0700';
const APP_URL = 'https://cjpmaranan.github.io/scaviar/';
const ROOT_FOLDER_NAME = 'Scaviar';
const USER_FOLDERS = ['Gallery', 'Scans', 'Documents', 'Designs', 'Videos', 'Audio']; // inside each person's own folder
const DEFAULT_USER = 'cjpmaranan';  // owner of everything made before accounts existed
const SEED_USERS = null;            // first-time accounts are created from a private copy only — never put passwords here
let USER = null;                    // the signed-in person for this request
const TOKEN_DAYS = 90;
const MAX_FAILED_LOGINS = 5;      // then locked for 10 minutes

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
      case 'envSign':  return json_(envSign_(req));
      case 'envFinal': return json_(envFinal_(req, false));
      case 'envDecline': return json_(envDecline_(req));
    }
    USER = checkToken_(req.token);
    if (!USER) return json_({ ok: false, error: 'AUTH', message: 'Please sign in again.' });
    migrate_();

    switch (req.action) {
      case 'ping':        return json_({ ok: true, version: SERVER_VERSION, rootUrl: getRoot_().getUrl(), username: USER, name: (users_()[USER] || {}).n || USER });
      case 'changePassword': return json_(changePassword_(req));
      case 'upStart':     return json_(upStart_(req));
      case 'upChunk':     return json_(upChunk_(req));
      case 'fileChunk':   return json_(fileChunk_(req));
      case 'people':      return json_(people_());
      case 'sendTo':      return json_(sendTo_(req));
      case 'inbox':       return json_(inbox_());
      case 'notesSync':   return json_(notesSync_(req));
      case 'recSync':     return json_(recSync_(req));
      case 'storage':     return json_({ ok: true, used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() });
      case 'categories':  return json_({ ok: true, categories: listCategories_(), rootUrl: getRoot_().getUrl() });
      case 'addCategory': return json_(addCategory_(req.name));
      case 'uploadFile':  return json_(uploadFile_(req));
      case 'saveDoc':     return json_(saveDoc_(req));
      case 'list':        return json_(listFiles_(req));
      case 'media':       return json_(media_(req));
      case 'places':      return json_(places_(req));
      case 'previews':    return json_(previews_(req));
      case 'thumbs':      return json_(thumbs_(req));
      case 'rename':      return json_(renameFile_(req));
      case 'move':        return json_(moveFile_(req));
      case 'trash':       return json_(trashFile_(req));
      case 'fileData':    return json_(fileData_(req));
      case 'stockSearch': return json_(stockSearch_(req));
      case 'stockImg':    return json_(stockImg_(req));
      case 'translate':   return json_(translate_(req));
      case 'trashList':   return json_(trashList_(req));
      case 'restore':     return json_(restore_(req));
      case 'deleteForever': return json_(deleteForever_(req));
      case 'setTags':     return json_(setTags_(req));
      case 'officePdf':   return json_(officePdf_(req));
      case 'shareCreate': return json_(shareCreate_(req));
      case 'shareList':   return json_(shareList_());
      case 'shareRevoke': return json_(shareRevoke_(req));
      case 'envCreate':   return json_(envCreate_(req));
      case 'envList':     return json_(envList_());
      case 'envOwner':    return json_(envOwner_(req));
      case 'envCancel':   return json_(envCancel_(req));
      case 'envRemind':   return json_(envRemind_(req));
      case 'envFinalize': return json_(envFinal_(req, true));
      case 'emailCheck':  return json_({ ok: true, email: canMail_() });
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
  const user = String(req.username || '').trim().toLowerCase();
  const fk = 'fails_' + user.replace(/[^a-z0-9]/g, '').slice(0, 40), fails = Number(cache.get(fk) || 0);
  if (fails >= MAX_FAILED_LOGINS) return { ok: false, error: 'Too many tries. Wait 10 minutes and try again.' };
  const U = users_(), rec = user === DEFAULT_USER ? U[user] : null;
  if (!rec || hash_(rec.s + String(req.password || '')) !== rec.h) {
    cache.put(fk, String(fails + 1), 600);
    return { ok: false, error: 'Wrong username or password.' };
  }
  cache.remove(fk);
  USER = user; migrate_();

  // clean expired tokens
  const now = Date.now();
  const all = props.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0 && tokExp_(all[k]) < now) props.deleteProperty(k); });

  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('tok_' + token, JSON.stringify({ e: now + TOKEN_DAYS * 86400000, u: user }));
  return { ok: true, token: token, username: user, name: rec.n, rootUrl: getRoot_().getUrl(), categories: listCategories_() };
}

function tokExp_(v) { if (/^\d+$/.test(String(v))) return Number(v); try { return Number(JSON.parse(v).e) || 0; } catch (e) { return 0; } }

function checkToken_(token) { // returns the username, or null
  if (!token) return null;
  const v = PropertiesService.getScriptProperties().getProperty('tok_' + token);
  if (!v || tokExp_(v) < Date.now()) return null;
  if (/^\d+$/.test(String(v))) return DEFAULT_USER; // sessions from before accounts belong to the first owner
  try { const u = JSON.parse(v).u; return users_()[u] ? u : null; } catch (e) { return null; }
}

function changePassword_(req) {
  const U = users_(), rec = U[USER]; if (!rec) return { ok: false, error: 'Account not found.' };
  if (hash_(rec.s + String(req.old || '')) !== rec.h) return { ok: false, error: 'Your current password is not right.' };
  const nw = String(req.password || ''); if (nw.length < 4) return { ok: false, error: 'Use at least 4 characters.' };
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

function getCategory_(name) {
  name = cleanName_(name) || 'Personal';
  const root = getRoot_();
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const it = root.getFoldersByName(name);
    return it.hasNext() ? it.next() : root.createFolder(name);
  } finally { lock.releaseLock(); }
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
  name = cleanName_(name);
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
  return { ok: true, file: fileInfo_(file, folder.getName()) };
}

function saveDoc_(req) {
  const folder = getCategory_(req.category);
  const doc = DocumentApp.create(cleanName_(req.name) || 'Scan text');
  const body = doc.getBody();
  body.setText(String(req.text || ''));
  doc.saveAndClose();
  const file = DriveApp.getFileById(doc.getId());
  file.moveTo(folder);
  return { ok: true, file: fileInfo_(file, folder.getName()) };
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

function previews_(req) { // bigger previews (default 1024 px) for face finding and AI search; only files in the Scaviar folder
  const out = {}, size = Math.max(200, Math.min(1600, Number(req.size) || 1024)), tok = ScriptApp.getOAuthToken(), t0 = Date.now();
  (req.ids || []).slice(0, 10).forEach(function (id) {
    if (Date.now() - t0 > 22000) return;
    try { ownFile_(String(id));
      const m = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=thumbnailLink', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
      const link = (JSON.parse(m.getContentText()) || {}).thumbnailLink; if (!link) return;
      const r = UrlFetchApp.fetch(link.replace(/=s\d+$/, '=s' + size), { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
      if (r.getResponseCode() === 200) { const b = r.getBlob(); out[id] = 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes()); }
    } catch (e) { if (/permission|authoriz|UrlFetchApp/i.test(String(e))) throw e; }
  });
  return { ok: true, previews: out };
}

function listFiles_(req) {
  const q = String(req.q || '').trim().replace(/\\/g, '').replace(/'/g, "\\'");
  const query = q ? "(title contains '" + q + "' or fullText contains '" + q + "') and trashed = false" : 'trashed = false';
  const folders = [];
  if (req.category) folders.push(getCategory_(req.category));
  else { const it = getRoot_().getFolders(); while (it.hasNext()) { const f = it.next(); if (f.getName().charAt(0) !== '.') folders.push(f); } }

  const out = [];
  folders.forEach(function (folder) {
    const it = folder.searchFiles(query);
    let n = 0;
    while (it.hasNext() && n < 300) { out.push(fileInfo_(it.next(), folder.getName())); n++; }
  });
  out.sort(function (a, b) { return b.date - a.date; });
  return { ok: true, files: out.slice(0, Number(req.limit) || 200) };
}

function media_(req) { // every photo and video in the Scaviar folder, page by page (for the Photos tab)
  const folders = []; const it = getRoot_().getFolders();
  while (it.hasNext()) { const f = it.next(); if (f.getName().charAt(0) !== '.') folders.push(f); }
  folders.sort(function (a, b) { return a.getId() < b.getId() ? -1 : 1; });
  const st = req.cont ? JSON.parse(req.cont) : { i: 0, t: null }, out = [], t0 = Date.now(), max = Math.min(600, Number(req.page) || 400);
  const q = "(mimeType contains 'image/' or mimeType contains 'video/') and trashed = false";
  while (st.i < folders.length && out.length < max && Date.now() - t0 < 20000) {
    const fo = folders[st.i], iter = st.t ? DriveApp.continueFileIterator(st.t) : fo.searchFiles(q);
    while (iter.hasNext() && out.length < max) out.push(fileInfo_(iter.next(), fo.getName()));
    if (iter.hasNext()) { st.t = iter.getContinuationToken(); break; }
    st.i++; st.t = null;
  }
  return { ok: true, files: out, next: st.i < folders.length ? JSON.stringify(st) : null };
}

function places_(req) { // photos that have a GPS location (read by Google Drive from the photo's EXIF), for the map in Photos
  const folders = []; const it = getRoot_().getFolders();
  while (it.hasNext()) { const f = it.next(); if (f.getName().charAt(0) !== '.') folders.push(f); }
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

function ownFile_(id) {
  const file = DriveApp.getFileById(id);
  const rootId = getRoot_().getId();
  const parents = file.getParents();
  while (parents.hasNext()) {
    const p = parents.next();
    const pp = p.getParents();
    while (pp.hasNext()) if (pp.next().getId() === rootId) return { file: file, folder: p };
  }
  throw new Error('That file is not in your Scaviar folder.');
}

function renameFile_(req) {
  const o = ownFile_(req.id);
  const name = cleanName_(req.name);
  if (!name) return { ok: false, error: 'Name is empty.' };
  o.file.setName(name);
  return { ok: true, file: fileInfo_(o.file, o.folder.getName()) };
}

function moveFile_(req) {
  const o = ownFile_(req.id);
  const folder = getCategory_(req.category);
  o.file.moveTo(folder);
  return { ok: true, file: fileInfo_(o.file, folder.getName()) };
}

function stockSearch_(req) { // free photos with no attribution needed (CC0 / public domain) from Openverse — used when the phone can't reach it directly
  const q = String(req.q || '').trim().slice(0, 80); if (!q) return { ok: false, error: 'Type what photo you want.' };
  try { const page = Math.max(1, Math.min(5, +req.page || 1)), w = UrlFetchApp.fetch('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap haswbstatement:P275=Q6938433|P275=Q19652') + '&gsrlimit=30&gsroffset=' + (page - 1) * 30 + '&prop=imageinfo&iiprop=url|size&iiurlwidth=1600&format=json', { muteHttpExceptions: true });
    if (w.getResponseCode() === 200) { const pg = (JSON.parse(w.getContentText()).query || {}).pages || {}, L = Object.keys(pg).map(function (k) { return pg[k]; }).sort(function (a, b) { return a.index - b.index; }).filter(function (p) { return p.imageinfo && p.imageinfo[0]; }).map(function (p) { const i = p.imageinfo[0]; return { thumb: i.thumburl, url: i.thumburl, w: i.width, h: i.height, title: p.title }; });
      if (L.length) return { ok: true, results: L }; } } catch (e) {}
  const r = UrlFetchApp.fetch('https://api.openverse.org/v1/images/?license=cc0,pdm&mature=false&page_size=30&q=' + encodeURIComponent(q) + '&page=' + Math.max(1, Math.min(5, +req.page || 1)), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, error: 'Photo search is busy. Please try again in a minute.' };
  const j = JSON.parse(r.getContentText());
  return { ok: true, results: (j.results || []).map(function (x) { return { id: x.id, thumb: x.thumbnail, url: x.url, w: x.width, h: x.height, title: x.title, by: x.creator, license: x.license, src: x.source }; }) };
}

function stockImg_(req) { // download a picked stock photo for the design (the phone's browser often can't read other sites' images)
  const u = String(req.url || ''); if (!/^https:\/\/[^\s]+$/.test(u)) return { ok: false, error: 'Bad photo link.' };
  const r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true }), b = r.getBlob(), ct = String(b.getContentType() || '');
  if (r.getResponseCode() !== 200 || !/^image\/(jpeg|png|webp|gif)/.test(ct)) return { ok: false, error: 'That photo could not be downloaded.' };
  const bytes = b.getBytes(); if (bytes.length > 12 * 1024 * 1024) return { ok: false, error: 'That photo is too large.' };
  return { ok: true, mime: ct, data: Utilities.base64Encode(bytes) };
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
  const out = [], it = getRoot_().getFolders(), t0 = Date.now();
  while (it.hasNext() && Date.now() - t0 < 20000) { const fo = it.next(); if (fo.getName().charAt(0) === '.') continue; const fi = fo.searchFiles('trashed = true'); while (fi.hasNext() && out.length < 500) { const f = fi.next(); if (f.isTrashed()) { const o = fileInfo_(f, fo.getName()); o.trashedAt = f.getLastUpdated().getTime(); out.push(o); } } }
  out.sort(function (a, b) { return b.trashedAt - a.trashedAt; }); return { ok: true, files: out };
}

function restore_(req) { const o = ownFile_(req.id); o.file.setTrashed(false); return { ok: true }; }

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
  return { ok: true, file: fileInfo_(o.file, o.folder.getName()) };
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
  const o = ownFile_(req.id);
  const days = Number(req.days) || 0;
  const tok = newTok_();
  const rec = { u: USER, id: o.file.getId(), name: o.file.getName(), mime: o.file.getMimeType(), size: o.file.getSize(), created: Date.now(), exp: days ? Date.now() + days * 86400000 : 0, views: 0, dl: req.download !== false };
  if (req.password) { rec.salt = Utilities.getUuid(); rec.ph = hash_(rec.salt + String(req.password)); }
  PropertiesService.getScriptProperties().setProperty('sh_' + tok, JSON.stringify(rec));
  return { ok: true, tok: tok, share: shareOut_(tok, rec) };
}

function shareOut_(tok, r) { return { tok: tok, id: r.id, name: r.name, exp: r.exp, views: r.views, password: !!r.ph, created: r.created, expired: !!(r.exp && r.exp < Date.now()) }; }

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
  let file;
  try { file = DriveApp.getFileById(r.id); if (file.isTrashed()) throw new Error('gone'); } catch (e) { return { ok: false, error: 'The owner deleted this file.' }; }
  if (file.getSize() > 30 * 1024 * 1024) return { ok: false, error: 'This file is too big to open from a link (over 30 MB).' };
  r.views = (r.views || 0) + 1; r.last = Date.now(); props.setProperty(key, JSON.stringify(r));
  return { ok: true, name: file.getName(), mime: file.getMimeType(), size: file.getSize(), exp: r.exp, download: r.dl !== false, data: Utilities.base64Encode(file.getBlob().getBytes()) };
}

/* ---------------- send for signature ---------------- */

function envKey_(id) { return 'env_' + String(id || '').replace(/[^a-z0-9]/gi, ''); }

function envLoad_(id) {
  const meta = PropertiesService.getScriptProperties().getProperty(envKey_(id));
  if (!meta) throw new Error('This signing request doesn\'t exist anymore.');
  const m = JSON.parse(meta);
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
  const sum = { j: j, u: env.owner || DEFAULT_USER, name: env.name, created: env.created, status: env.status, finalId: env.finalId || '', signers: env.signers.map(function (s) { return { name: s.name, status: s.status }; }) };
  PropertiesService.getScriptProperties().setProperty(envKey_(env.id), JSON.stringify(sum));
}

function signerLink_(env, s) { return APP_URL + 'sign.html?e=' + env.id + '&t=' + s.token; }

function envTurn_(env, i) {
  if (!env.order) return true;
  for (let k = 0; k < i; k++) if (env.signers[k].status !== 'signed') return false;
  return true;
}

function envInvite_(env, s) {
  return mail_(s.email, env.sender + ' sent you "' + env.name + '" to sign',
    mailBox_('Please sign "' + env.name + '"', [esc_(env.sender) + ' asked you to sign a document.', env.message ? '<i>“' + esc_(env.message) + '”</i>' : ''].filter(String), 'Review and sign', signerLink_(env, s)));
}

function envCreate_(req) {
  const signers = (req.signers || []).filter(function (s) { return s && String(s.name || '').trim(); }).slice(0, 10);
  if (!signers.length) return { ok: false, error: 'Add at least one person to sign.' };
  if (!req.pdf) return { ok: false, error: 'No document.' };
  const fields = (req.fields || []).slice(0, 300);
  for (let i = 0; i < signers.length; i++) if (!fields.some(function (f) { return f.s === i && (f.type === 'sig' || f.type === 'init'); })) return { ok: false, error: 'Add a signature box for ' + signers[i].name + '.' };
  const id = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const folder = sysFolder_('.signing');
  const bytes = Utilities.base64Decode(req.pdf);
  const pdf = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', 'env_' + id + '.pdf'));
  const env = {
    id: id, owner: USER, name: cleanName_(req.name) || 'Document', sender: cleanName_(req.sender) || (users_()[USER] || {}).n || 'Scaviar user',
    senderEmail: String(req.senderEmail || '').trim(), message: String(req.message || '').slice(0, 1000), order: !!req.order,
    created: Date.now(), status: 'sent', pdfId: pdf.getId(), pages: Number(req.pages) || 0,
    hashOrig: Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''),
    signers: signers.map(function (s, i) { return { i: i, name: cleanName_(s.name), email: String(s.email || '').trim(), token: newTok_() + newTok_(), status: 'waiting' }; }),
    fields: fields.map(function (f, k) { return { id: String(f.id || ('f' + k)), s: Number(f.s) || 0, page: Number(f.page) || 0, x: +f.x, y: +f.y, w: +f.w, h: +f.h, type: String(f.type), label: String(f.label || '').slice(0, 60), req: f.req !== false }; }),
    values: {}, events: [{ t: Date.now(), what: 'Sent for signature', who: '' }]
  };
  const j = folder.createFile(Utilities.newBlob(JSON.stringify(env), 'application/json', 'env_' + id + '.json'));
  env._j = j.getId();
  let emailed = 0;
  env.signers.forEach(function (s, i) { if (envTurn_(env, i)) { if (envInvite_(env, s)) emailed++; s.status = 'sent'; s.invited = true; } });
  envSave_(env);
  return { ok: true, id: id, emailed: emailed, email: canMail_(), links: env.signers.map(function (s) { return { name: s.name, email: s.email, url: signerLink_(env, s), turn: s.status === 'sent' }; }) };
}

function envPublic_(env) { // what anyone with a link may see (no tokens)
  return { id: env.id, name: env.name, sender: env.sender, message: env.message, order: env.order, status: env.status, created: env.created, hashOrig: env.hashOrig, hashFinal: env.hashFinal || '',
    signers: env.signers.map(function (s) { return { i: s.i, name: s.name, email: s.email ? s.email.replace(/^(.).*(@.*)$/, '$1***$2') : '', status: s.status, viewedAt: s.viewedAt || 0, signedAt: s.signedAt || 0, agent: s.agent || '', tz: s.tz || '', reason: s.reason || '' }; }),
    fields: env.fields, values: env.values, events: env.events };
}

function envSigner_(env, token) {
  for (let i = 0; i < env.signers.length; i++) if (env.signers[i].token === String(token || '')) return env.signers[i];
  return null;
}

function envGet_(req) {
  const env = envLoad_(req.e), s = envSigner_(env, req.t);
  if (!s) return { ok: false, error: 'This signing link isn\'t valid.' };
  if (env.status === 'cancelled') return { ok: false, error: env.sender + ' cancelled this signing request.' };
  if (env.status === 'declined') return { ok: false, error: (env.declinedBy || 'Someone') + ' declined to sign, so this request is closed.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (!s.viewedAt) { s.viewedAt = Date.now(); if (s.status !== 'signed') s.status = 'viewed'; env.events.push({ t: Date.now(), what: 'Opened the document', who: s.name }); envSave_(env); }
  } finally { lock.releaseLock(); }
  const fileId = env.status === 'completed' && env.finalId ? env.finalId : env.pdfId;
  return { ok: true, me: s.i, turn: envTurn_(env, s.i), env: envPublic_(env), completed: env.status === 'completed', pdf: Utilities.base64Encode(DriveApp.getFileById(fileId).getBlob().getBytes()) };
}

function envSign_(req) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const env = envLoad_(req.e), s = envSigner_(env, req.t);
    if (!s) return { ok: false, error: 'This signing link isn\'t valid.' };
    if (env.status === 'cancelled') return { ok: false, error: 'This signing request was cancelled.' };
    if (env.status === 'declined') return { ok: false, error: 'This signing request was declined and is closed.' };
    if (s.status === 'signed') return { ok: false, error: 'You already signed this document.' };
    if (!envTurn_(env, s.i)) return { ok: false, error: 'It isn\'t your turn yet. You\'ll get the link again when the people before you have signed.' };
    if (!req.agree) return { ok: false, error: 'Please agree to sign electronically.' };
    const vals = req.values || {};
    const mine = env.fields.filter(function (f) { return f.s === s.i; });
    for (let k = 0; k < mine.length; k++) {
      const f = mine[k], v = vals[f.id];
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
    s.status = 'signed'; s.signedAt = at; s.agent = String(req.agent || '').slice(0, 200); s.tz = String(req.tz || '').slice(0, 60);
    env.events.push({ t: at, what: 'Signed', who: s.name });
    (env.attachments || []).filter(function (x) { return x.at === at; }).forEach(function (x) { env.events.push({ t: at, what: 'Attached ' + x.name, who: s.name }); });
    const all = env.signers.every(function (x) { return x.status === 'signed'; });
    if (all) env.status = 'signed';
    else env.signers.forEach(function (x, i) { if (!x.invited && x.status !== 'signed' && envTurn_(env, i)) { x.invited = true; if (x.status === 'waiting') x.status = 'sent'; envInvite_(env, x); env.events.push({ t: at, what: 'Sent to the next signer', who: x.name }); } });
    envSave_(env);
    const out = { ok: true, allSigned: all, env: envPublic_(env) };
    if (all) out.pdf = Utilities.base64Encode(DriveApp.getFileById(env.pdfId).getBlob().getBytes());
    return out;
  } finally { lock.releaseLock(); }
}

function envFinal_(req, owner) { // stores the finished, signed PDF (built in the browser) and sends everyone a copy
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const env = envLoad_(owner ? req.id : req.e);
    if (!owner && !envSigner_(env, req.t)) return { ok: false, error: 'This signing link isn\'t valid.' };
    USER = env.owner || DEFAULT_USER; // the signed copy goes into the sender's own folder
    if (env.finalId) return { ok: true, already: true, finalId: env.finalId, url: DriveApp.getFileById(env.finalId).getUrl() };
    if (!env.signers.every(function (x) { return x.status === 'signed'; })) return { ok: false, error: 'Not everyone has signed yet.' };
    const bytes = Utilities.base64Decode(req.pdf || '');
    if (Utilities.newBlob(bytes.slice(0, 5)).getDataAsString() !== '%PDF-') return { ok: false, error: 'That isn\'t a PDF.' };
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
    const file = getCategory_('Signed').createFile(Utilities.newBlob(bytes, 'application/pdf', env.name + ' (signed).pdf'));
    file.setDescription('Tags: signed\nSigned with Scaviar by ' + env.signers.map(function (x) { return x.name; }).join(', ') + '. SHA-256 ' + hash);
    env.finalId = file.getId(); env.hashFinal = hash; env.status = 'completed';
    env.events.push({ t: Date.now(), what: 'Completed: signed copy saved', who: '' });
    envSave_(env);
    const att = [file.getBlob()];
    const lines = ['Everyone has signed "' + esc_(env.name) + '". The signed copy is attached.'];
    env.signers.forEach(function (x) { mail_(x.email, '"' + env.name + '" is signed', mailBox_('All signed', lines, 'Open the signed copy', signerLink_(env, x)), att); });
    if (env.senderEmail) mail_(env.senderEmail, '"' + env.name + '" is signed', mailBox_('All signed', lines.concat(['It is saved in your Drive › Scaviar › Signed.']).concat((env.attachments || []).map(function (x) { return 'Attachment from ' + esc_(x.by) + ': <a href="' + x.url + '">' + esc_(x.name) + '</a>'; })), 'Open in Drive', file.getUrl()), att);
    return { ok: true, finalId: env.finalId, url: file.getUrl() };
  } finally { lock.releaseLock(); }
}

function envDecline_(req) { // a signer says no (with a reason): the request closes and the sender is told why
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const env = envLoad_(req.e), s = envSigner_(env, req.t);
    if (!s) return { ok: false, error: 'This signing link isn\'t valid.' };
    if (env.status === 'cancelled' || env.status === 'declined' || env.status === 'completed') return { ok: false, error: 'This signing request is already closed.' };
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
  Object.keys(all).forEach(function (k) { if (k.indexOf('env_') !== 0) return; try { const m = JSON.parse(all[k]); if ((m.u || DEFAULT_USER) !== USER) return; out.push({ id: k.slice(4), name: m.name, created: m.created, status: m.status, finalId: m.finalId, signers: m.signers }); } catch (e) {} });
  out.sort(function (a, b) { return b.created - a.created; });
  return { ok: true, envelopes: out.slice(0, 200), email: canMail_() };
}

function envOwner_(req) { // full details for the sender, incl. each person's link
  const env = envLoad_(req.id), pub = envPublic_(env);
  pub.links = env.signers.map(function (s) { return { name: s.name, email: s.email, url: signerLink_(env, s), status: s.status }; });
  if (req.pdf) pub.pdf = Utilities.base64Encode(DriveApp.getFileById(env.pdfId).getBlob().getBytes());
  if (env.finalId) { try { pub.finalUrl = DriveApp.getFileById(env.finalId).getUrl(); } catch (e) {} }
  pub.attachments = (env.attachments || []).map(function (x) { return { name: x.name, by: x.by, url: x.url, at: x.at }; });
  return { ok: true, env: pub };
}

function envCancel_(req) {
  const env = envLoad_(req.id);
  if (env.status === 'completed') return { ok: false, error: 'It is already signed by everyone.' };
  if (env.status === 'declined') return { ok: false, error: 'It was already declined.' };
  env.status = 'cancelled'; env.events.push({ t: Date.now(), what: 'Cancelled by the sender', who: '' }); envSave_(env);
  return { ok: true };
}

function envRemind_(req) {
  const env = envLoad_(req.id); let n = 0;
  env.signers.forEach(function (s, i) { if (s.status !== 'signed' && envTurn_(env, i) && envInvite_(env, s)) n++; });
  if (n) { env.events.push({ t: Date.now(), what: 'Reminder sent', who: '' }); envSave_(env); }
  return { ok: true, emailed: n, email: canMail_() };
}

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

/* ---------------- big files out of Drive in parts (opening a long video inside Scaviar) ---------------- */

function fileChunk_(req) {
  const o = ownFile_(req.id), size = o.file.getSize(), start = Math.max(0, Number(req.start) || 0), len = Math.min(Number(req.len) || 4194304, 8388608), end = Math.min(size, start + len) - 1;
  if (start >= size) return { ok: true, data: '', size: size, done: true };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(req.id) + '?alt=media', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + start + '-' + end }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) return { ok: false, error: 'Drive said ' + r.getResponseCode() };
  return { ok: true, data: Utilities.base64Encode(r.getBlob().getBytes()), size: size, mime: o.file.getMimeType(), name: o.file.getName(), done: end + 1 >= size };
}

/* ---------------- sending between the two of you (each folder stays private; this is a copy you choose to give) ---------------- */

function people_() { return { ok: true, me: USER, people: [] }; }

function sendTo_(req) {
  const U = users_(), to = String(req.to || ''); if (!U[to] || to === USER) return { ok: false, error: 'Pick who to send it to.' };
  const ids = (req.ids || (req.id ? [req.id] : [])).slice(0, 50); if (!ids.length) return { ok: false, error: 'Nothing to send.' };
  const root = userRoot_(to), it = root.getFoldersByName('Shared with me'), box = it.hasNext() ? it.next() : root.createFolder('Shared with me'), from = (U[USER] || {}).n || USER, note = String(req.note || '').slice(0, 300), sent = [];
  ids.forEach(function (id) { const o = ownFile_(String(id)), c = o.file.makeCopy(o.file.getName(), box); c.setDescription('From ' + from + (note ? ': ' + note : '') + '\n' + (o.file.getDescription() || '').replace(/^From .*\n?/, '')); sent.push({ id: c.getId(), name: c.getName() }); });
  const props = PropertiesService.getScriptProperties(), k = 'inbox_' + to; let L = []; try { L = JSON.parse(props.getProperty(k) || '[]'); } catch (e) {}
  sent.forEach(function (s) { L.unshift({ id: s.id, name: s.name, from: from, note: note, at: Date.now() }); }); props.setProperty(k, JSON.stringify(L.slice(0, 60)));
  return { ok: true, sent: sent.length, to: U[to].n || to };
}

function inbox_() { let L = []; try { L = JSON.parse(PropertiesService.getScriptProperties().getProperty('inbox_' + USER) || '[]'); } catch (e) {} return { ok: true, items: L }; }

/* ---------------- Notes (like Google Keep): one private file per person, merged note by note ---------------- */

function recSync_(req) { // small synced record sets kept in the person's own folder (photo albums, edit versions): merged record by record, newest change wins
  const key = String(req.key || ''); if (['albums', 'versions'].indexOf(key) < 0) return { ok: false, error: 'Unknown list.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const name = '.scaviar-' + key + '.json', root = getRoot_(), it = root.getFilesByName(name); let file = null, have = {};
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) { file = f; break; } }
    if (file) { try { have = JSON.parse(file.getBlob().getDataAsString('UTF-8')) || {}; } catch (e) { have = {}; } }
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
    if (file) { try { have = JSON.parse(file.getBlob().getDataAsString('UTF-8')) || []; } catch (e) { have = []; } }
    const byId = {}; have.forEach(function (n) { if (n && n.id) byId[n.id] = n; });
    const now = Date.now(), acc = {}; // notes accepted from this phone are stamped with the server's time (sv) so other phones can ask for 'what changed since'
    (req.notes || []).slice(0, 5000).forEach(function (n) { if (!n || !n.id) return; const cur = byId[n.id]; if (!cur || (Number(n.up) || 0) >= (Number(cur.up) || 0)) { n.sv = now; byId[n.id] = n; acc[n.id] = 1; } });
    const out = Object.keys(byId).map(function (k) { return byId[k]; }).filter(function (n) { return !(n.del && now - (n.up || 0) > 90 * 86400000); }), since = Number(req.since) || 0; // deleted notes are forgotten after 90 days
    const txt = JSON.stringify(out);
    if (txt.length > 45 * 1024 * 1024) return { ok: false, error: 'Notes are too big to sync (over 45 MB). Remove some photos from notes.' };
    if (!file) file = root.createFile('.scaviar-notes.json', txt, 'application/json'); else if (txt !== JSON.stringify(have)) file.setContent(txt);
    // only send back what this phone doesn't have yet: notes others changed since its last sync (everything on the first sync)
    const back = since ? out.filter(function (n) { return (Number(n.sv) || 0) > since && !acc[n.id]; }) : out;
    return { ok: true, notes: back, at: now, since: since, total: out.length };
  } finally { lock.releaseLock(); }
}
