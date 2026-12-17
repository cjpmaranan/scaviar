/**
 * Scaviar — SERVER (lives in Drive › Scaviar folder as "Server.gs")
 * The Apps Script loader always runs the newest copy of this file,
 * so changes made here go live within about 1 minute — no redeploying.
 * Do not paste this into Apps Script; paste the loader (Code.gs) instead.
 */
const SERVER_VERSION = 'v26.12.17-1750';
const ROOT_FOLDER_NAME = 'Scaviar';
const DEFAULT_CATEGORIES = ['Receipts', 'IDs', 'Work', 'Personal', 'Bills', 'Notes'];
const TOKEN_DAYS = 90;
const MAX_FAILED_LOGINS = 5;      // then locked for 10 minutes

/* ---------------- setup ---------------- */

function setupLogin(username, password) {
  if (!username || !password) throw new Error('Type a username and password in the loader (SETUP_USERNAME / SETUP_PASSWORD) first.');
  const props = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid();
  props.setProperty('USERNAME', String(username).trim().toLowerCase());
  props.setProperty('SALT', salt);
  props.setProperty('PASS_HASH', hash_(salt + password));
  // sign out every old session
  Object.keys(props.getProperties()).forEach(function (k) { if (k.indexOf('tok_') === 0) props.deleteProperty(k); });
  setup();
  return 'Login saved for "' + username + '".';
}

// Prepares the Drive folders. Safe to run any time.
function setup() {
  const root = getRoot_();
  DEFAULT_CATEGORIES.forEach(function (c) { getCategory_(c); });
  return root.getUrl();
}

function systemStatus(loaderVersion) {
  return 'Scaviar server ' + SERVER_VERSION + ' (loader ' + loaderVersion + ') · folder: ' + getRoot_().getUrl();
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
    if (!checkToken_(req.token)) return json_({ ok: false, error: 'AUTH', message: 'Please sign in again.' });

    switch (req.action) {
      case 'ping':        return json_({ ok: true, version: SERVER_VERSION, rootUrl: getRoot_().getUrl() });
      case 'categories':  return json_({ ok: true, categories: listCategories_(), rootUrl: getRoot_().getUrl() });
      case 'addCategory': return json_(addCategory_(req.name));
      case 'uploadFile':  return json_(uploadFile_(req));
      case 'saveDoc':     return json_(saveDoc_(req));
      case 'list':        return json_(listFiles_(req));
      case 'thumbs':      return json_(thumbs_(req));
      case 'rename':      return json_(renameFile_(req));
      case 'move':        return json_(moveFile_(req));
      case 'trash':       return json_(trashFile_(req));
      case 'translate':   return json_(translate_(req));
      case 'logout':      PropertiesService.getScriptProperties().deleteProperty('tok_' + req.token); return json_({ ok: true });
      default:            return json_({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------------- auth ---------------- */

function login_(req) {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILED_LOGINS) return { ok: false, error: 'Too many tries. Wait 10 minutes and try again.' };

  const user = String(req.username || '').trim().toLowerCase();
  const salt = props.getProperty('SALT');
  if (!salt) return { ok: false, error: 'Server not set up yet. Run setupLogin in Apps Script first.' };

  if (user !== props.getProperty('USERNAME') || hash_(salt + String(req.password || '')) !== props.getProperty('PASS_HASH')) {
    cache.put('fails', String(fails + 1), 600);
    return { ok: false, error: 'Wrong username or password.' };
  }
  cache.remove('fails');

  // clean expired tokens
  const now = Date.now();
  const all = props.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('tok_') === 0 && Number(all[k]) < now) props.deleteProperty(k); });

  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('tok_' + token, String(now + TOKEN_DAYS * 86400000));
  return { ok: true, token: token, username: user, rootUrl: getRoot_().getUrl(), categories: listCategories_() };
}

function checkToken_(token) {
  if (!token) return false;
  const exp = PropertiesService.getScriptProperties().getProperty('tok_' + token);
  return !!exp && Number(exp) > Date.now();
}

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* ---------------- folders ---------------- */

function getRoot_() {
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
  return {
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
  (req.ids || []).slice(0, 12).forEach(function (id) {
    try { const b = ownFile_(String(id)).file.getThumbnail(); if (b) out[id] = 'data:' + (b.getContentType() || 'image/png') + ';base64,' + Utilities.base64Encode(b.getBytes()); } catch (e) {}
  });
  return { ok: true, thumbs: out };
}

function listFiles_(req) {
  const q = String(req.q || '').trim().replace(/\\/g, '').replace(/'/g, "\\'");
  const query = q ? "(title contains '" + q + "' or fullText contains '" + q + "') and trashed = false" : 'trashed = false';
  const folders = [];
  if (req.category) folders.push(getCategory_(req.category));
  else { const it = getRoot_().getFolders(); while (it.hasNext()) folders.push(it.next()); }

  const out = [];
  folders.forEach(function (folder) {
    const it = folder.searchFiles(query);
    let n = 0;
    while (it.hasNext() && n < 300) { out.push(fileInfo_(it.next(), folder.getName())); n++; }
  });
  out.sort(function (a, b) { return b.date - a.date; });
  return { ok: true, files: out.slice(0, Number(req.limit) || 200) };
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

function trashFile_(req) {
  const o = ownFile_(req.id);
  o.file.setTrashed(true);
  return { ok: true };
}

function translate_(req) {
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
