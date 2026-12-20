/**
 * Scaviar — LOADER (paste this into Apps Script as Code.gs, once)
 * It always runs the newest Server.gs from Drive › Scaviar, so updates go live
 * within about 1 minute — no redeploying, no Apps Script API, no Cloud project needed.
 * (Same method as Grelle and My Karaoke.)
 *
 * loader-3: phone notifications. After pasting, run "setupNotifications" once (it asks Google for permission
 * and starts a 1-minute timer that sends your Notes reminders even when Scaviar is closed).
 *
 * To change your sign-in: type a new username and password below, run "setupLogin",
 * then clear the two lines again and Save.
 */
const LOADER_VERSION = 'loader-3';
const SOURCE_FOLDER_ID = '1YUJxLc2JnEMdNI6cWqEimjHeUVIjG2ds'; // Drive › Scaviar
const SOURCE_NAME = 'Server.gs';
const SETUP_USERNAME = '';
const SETUP_PASSWORD = '';

function loadServer_() {
  const cache = CacheService.getScriptCache();
  let src = cache.get('SRC');
  if (!src) {
    const it = DriveApp.getFolderById(SOURCE_FOLDER_ID).getFilesByName(SOURCE_NAME);
    let best = null;
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed() && (!best || f.getLastUpdated() > best.getLastUpdated())) best = f; }
    if (!best) throw new Error(SOURCE_NAME + ' not found in the Scaviar folder');
    src = best.getBlob().getDataAsString('UTF-8');
    try { cache.put('SRC', src, 60); } catch (e) {}
  }
  try {
    const app = compile_(src);
    try { cache.put('GOOD', src, 21600); } catch (e) {}
    return app;
  } catch (err) {
    const good = cache.get('GOOD'); // a broken new version never takes the app down
    if (good) return compile_(good);
    throw err;
  }
}
function compile_(src) {
  return new Function(src + '\nreturn { doGet: doGet, doPost: doPost, setup: setup, setupLogin: setupLogin, systemStatus: systemStatus, ver: SERVER_VERSION, tick: typeof tick === "function" ? tick : null };')();
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  try { return loadServer_().doGet(e); } catch (err) { return out_({ ok: false, error: 'server: ' + err }); }
}
function doPost(e) {
  try { return loadServer_().doPost(e); } catch (err) { return out_({ ok: false, error: 'server: ' + err }); }
}

// Run once after pasting: removes the old GitHub auto-update timer and checks the server.
function setup() {
  CacheService.getScriptCache().remove('SRC');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'autoUpdate') ScriptApp.deleteTrigger(t); });
  const app = loadServer_();
  app.setup();
  console.log('✅ ' + app.systemStatus(LOADER_VERSION));
}
// Run ONCE after pasting loader-3: starts the 1-minute timer for phone notifications (reminders arrive even when Scaviar is closed).
function setupNotifications() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  UrlFetchApp.fetch('https://www.google.com/generate_204', { muteHttpExceptions: true }); // asks for the "connect to outside services" permission now
  CacheService.getScriptCache().remove('SRC');
  const r = tick();
  console.log('✅ Phone notifications are on. The timer checks your reminders every minute. ' + JSON.stringify(r));
}
// Started by the timer every minute — sends due reminders to your phones.
function tick() {
  const app = loadServer_();
  return app.tick ? app.tick() : { note: 'Server.gs has no notifications yet' };
}
// Run any time: shows which server version is running.
function status() {
  CacheService.getScriptCache().remove('SRC');
  console.log('✅ ' + loadServer_().systemStatus(LOADER_VERSION));
}
// Change your sign-in (see the note at the top).
function setupLogin() {
  CacheService.getScriptCache().remove('SRC');
  console.log('✅ ' + loadServer_().setupLogin(SETUP_USERNAME, SETUP_PASSWORD));
}

// Never runs. Its only job is to let Google ask, once, for the extra permissions the newest features use:
// sending signing emails (MailApp), converting Word/Excel/PowerPoint to PDF (UrlFetchApp) and Google Docs (DocumentApp).
function permissions_() {
  MailApp.getRemainingDailyQuota();
  UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user');
  DocumentApp.openById('none');
}
