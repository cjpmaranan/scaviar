/**
 * Scaviar — Google Apps Script backend
 * Saves your scans into Google Drive: My Drive / Scaviar / <Category> / files
 *
 * This server updates itself: every 5 minutes it checks GitHub
 * (cjpmaranan/scaviar › server/) and installs any new version on its own.
 *
 * ONE-TIME SETUP
 * 1. Type your username and password in the two lines below and run "setupLogin".
 *    (You can leave them — the next automatic update clears them from the code.)
 * 2. Run "setupAutoUpdate" once. It turns on the 5-minute auto-update and moves
 *    this project into your Scaviar folder in Drive.
 */
const SETUP_USERNAME = '';
const SETUP_PASSWORD = '';

const SERVER_VERSION = 'v26.12.17-1035';
const ROOT_FOLDER_NAME = 'Scaviar';
const DEFAULT_CATEGORIES = ['Receipts', 'IDs', 'Work', 'Personal', 'Bills', 'Notes'];
const TOKEN_DAYS = 90;
const MAX_FAILED_LOGINS = 5;      // then locked for 10 minutes

// Auto-update source (public repo) and the web app deployment to keep updated
const UPDATE_BASE = 'https://raw.githubusercontent.com/cjpmaranan/scaviar/main/server/';
const DEPLOYMENT_ID = 'AKfycbzRu8-OD2qi5LCxnWpj9KPV12v9Mvl1bXxmQe6ROYXTZ51gNrSPBuCzPOKbLUQZfuRM';

/* ---------------- setup ---------------- */

function setupLogin() {
  if (!SETUP_USERNAME || !SETUP_PASSWORD) {
    throw new Error('Type a username and password in SETUP_USERNAME and SETUP_PASSWORD first, then run again.');
  }
  const props = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid();
  props.setProperty('USERNAME', SETUP_USERNAME.trim().toLowerCase());
  props.setProperty('SALT', salt);
  props.setProperty('PASS_HASH', hash_(salt + SETUP_PASSWORD));
  // sign out every old session
  Object.keys(props.getProperties()).forEach(function (k) { if (k.indexOf('tok_') === 0) props.deleteProperty(k); });
  const root = getRoot_();
  DEFAULT_CATEGORIES.forEach(function (c) { getCategory_(c); });
  Logger.log('Login saved for "' + SETUP_USERNAME + '". Your scans folder: ' + root.getUrl());
  Logger.log('Next: run setupAutoUpdate once.');
}

/* ---------------- auto-update from GitHub ---------------- */

function setupAutoUpdate() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'autoUpdate') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('autoUpdate').timeBased().everyMinutes(5).create();
  // keep everything for Scaviar together: move this project into the Scaviar folder
  try { DriveApp.getFileById(ScriptApp.getScriptId()).moveTo(getRoot_()); } catch (e) { Logger.log('Move skipped: ' + e); }
  PropertiesService.getScriptProperties().deleteProperty('SRC_HASH');
  const r = autoUpdate();
  Logger.log('Auto-update is ON (every 5 minutes). First check: ' + r);
}

function stopAutoUpdate() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'autoUpdate') ScriptApp.deleteTrigger(t);
  });
  Logger.log('Auto-update is OFF.');
}

function autoUpdate() {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 'busy';
  try {
    props.setProperty('LAST_CHECK', new Date().toISOString());
    const bust = '?t=' + Date.now();
    const codeRes = UrlFetchApp.fetch(UPDATE_BASE + 'Code.gs' + bust, { muteHttpExceptions: true });
    const manRes = UrlFetchApp.fetch(UPDATE_BASE + 'appsscript.json' + bust, { muteHttpExceptions: true });
    if (codeRes.getResponseCode() !== 200 || manRes.getResponseCode() !== 200) return 'github unreachable';
    const code = codeRes.getContentText(), manifest = manRes.getContentText();
    // safety checks so a broken file is never installed
    if (code.indexOf('function doPost') < 0 || code.indexOf('function autoUpdate') < 0) return 'rejected: incomplete code';
    JSON.parse(manifest);
    const hash = hash_(code + '\n' + manifest);
    if (props.getProperty('SRC_HASH') === hash) return 'up to date';

    const id = ScriptApp.getScriptId();
    const base = 'https://script.googleapis.com/v1/projects/' + id;
    const headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
    const call = function (method, url, body) {
      const r = UrlFetchApp.fetch(url, { method: method, headers: headers, contentType: 'application/json', payload: body ? JSON.stringify(body) : undefined, muteHttpExceptions: true });
      if (r.getResponseCode() >= 300) throw new Error(method + ' ' + url.split('/v1/')[1] + ' → ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
      return JSON.parse(r.getContentText() || '{}');
    };
    call('put', base + '/content', { files: [
      { name: 'appsscript', type: 'JSON', source: manifest },
      { name: 'Code', type: 'SERVER_JS', source: code }
    ] });
    const label = (code.match(/SERVER_VERSION\s*=\s*'([^']+)'/) || [])[1] || 'auto';
    const ver = call('post', base + '/versions', { description: 'Scaviar ' + label + ' (auto-update)' });
    let depId = DEPLOYMENT_ID;
    try {
      call('put', base + '/deployments/' + depId, { deploymentConfig: { scriptId: id, versionNumber: ver.versionNumber, manifestFileName: 'appsscript', description: 'Scaviar ' + label } });
    } catch (e) {
      // fall back to the newest web app deployment if the saved ID doesn't match
      const list = call('get', base + '/deployments').deployments || [];
      const web = list.filter(function (d) { return d.deploymentConfig && d.deploymentConfig.versionNumber && (d.entryPoints || []).some(function (p) { return p.entryPointType === 'WEB_APP'; }); });
      if (!web.length) throw e;
      depId = web[web.length - 1].deploymentId;
      call('put', base + '/deployments/' + depId, { deploymentConfig: { scriptId: id, versionNumber: ver.versionNumber, manifestFileName: 'appsscript', description: 'Scaviar ' + label } });
    }
    props.setProperty('SRC_HASH', hash);
    props.setProperty('LAST_UPDATE', new Date().toISOString() + ' ' + label + ' (version ' + ver.versionNumber + ')');
    props.deleteProperty('UPDATE_ERROR');
    return 'updated to ' + label;
  } catch (err) {
    props.setProperty('UPDATE_ERROR', String(err && err.message || err).slice(0, 500));
    return 'error: ' + err;
  } finally { lock.releaseLock(); }
}

/* ---------------- web entry points ---------------- */

function doGet() {
  const p = PropertiesService.getScriptProperties();
  return json_({ ok: true, app: 'Scaviar', version: SERVER_VERSION, lastUpdate: p.getProperty('LAST_UPDATE') || '', lastCheck: p.getProperty('LAST_CHECK') || '', updateError: p.getProperty('UPDATE_ERROR') || '' });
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
