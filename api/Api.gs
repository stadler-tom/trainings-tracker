/**
 * Training tracker – web API (requirements spec "Trainings-App", section 5).
 *
 * Added as a separate script file next to Save.gs and Setup.gs in the user's own sheet.
 * It reuses the sheet layout constants and slot helpers from Save.gs.
 * The API only checks the key, reads and writes data and reports its version;
 * all calculations (target, records, plates, warm-up) live in the app.
 *
 * Requests: HTTPS POST, body = JSON sent as text/plain (avoids a CORS preflight):
 *   { "key": "...", "action": "getState", "payload": { ... } }
 * Responses: { "ok": true, "data": ... } or { "ok": false, "error": "<code>" },
 * each with "ms" = time spent in the script (shown in the app to check load times).
 * Error codes are English; the app shows German messages.
 */

const API_VERSION = '1.13.0';   // 1.13.0: import of trainings from other apps (importTrainings); 1.12.0: plan editing from the analysis (days, exercises, muscle groups); 1.11.1: clearer hints for the web app URL; 1.11.0: menu in the sheet and QR code for the phone, web API unchanged; 1.10.0: supersets in the day sheets, drop sets in the log; 1.9.0: settings editable from the app; 1.8.0: day sheets as training plan (weekdays, sets), weight per set, "Eingeschränkt"
const APP_URL = 'https://stadler-tom.github.io/trainings-tracker/';
const ANALYSIS_URL = APP_URL + 'auswertung/';
const KEY_PROPERTY = 'API_KEY';
const RECENT_DATES = 4;                 // trainings per day sent for the "today" hint
const CLIENT_IDS_PROPERTY = 'SAVED_CLIENT_IDS';
const WEB_APP_URL_PROPERTY = 'WEB_APP_URL';
const CLIENT_IDS_KEPT = 200;
const EXTRA_EXERCISE_COLUMNS = { note: 'Gerätenotiz', barWeight: 'Stangengewicht kg' };
const RECENT_E1RM_SESSIONS = 8;         // sessions per exercise: deload check and progress curve in the app
// sheet "Einstellungen": one setting per row, label in column A, value in column B
const SETTINGS = [
  { key: 'deloadWeeks', label: 'Deload spätestens nach (Wochen)', value: 8, min: 1, max: 52, step: 1,
    help: 'Spätestens nach so vielen Wochen ohne Deload zeigt die App „Deload-Woche fällig“. ' +
      'Sinkt die Leistung vorher bei mehreren Übungen, meldet sie sich früher (frühestens nach 4 Wochen).' },
  { key: 'weightTarget', label: 'Ziel Körpergewicht pro Woche (kg)', value: -0.5, min: -2, max: 2, step: 0.1,
    help: 'Negativ = abnehmen, positiv = zunehmen, 0 = halten. Die App vergleicht den Wochenschnitt ' +
      'mit dem von vor 2 Wochen und meldet, ob du im Plan liegst.' },
  { key: 'perSetWeight', label: 'Gewicht pro Satz', value: 'nein', options: ['ja', 'nein'],   // since 1.8.0
    help: 'ja = in der App hat jeder Satz ein eigenes Gewichtsfeld, und jeder Satz steigert sich für sich: ' +
      'schafft er das Wdh-Maximum, steigt sein Gewicht beim nächsten Mal um den Gewichtssprung. nein = ein Gewicht für alle Sätze.' },
];
// sheet "Körper": A date, B weight kg, C waist cm (layout shared with the analysis files)
const BODY = { date: 0, weight: 1, waist: 2 };
const BODY_LIMITS = { weight: [30, 250], waist: [40, 250] };

// ===== Entry points ===========================================================
function doPost(e) {
  const started = Date.now();
  let request;
  try {
    request = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, error: 'invalid_json' }, started);
  }
  return reply_(handle_(request.action, request.key, request.payload || {}), started);
}

/** GET only answers "ping", so the connection can be tested in a browser: ...?action=ping&key=... */
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action !== 'ping') return reply_({ ok: false, error: 'use_post' });
  return reply_(handle_('ping', params.key, {}));
}

function handle_(action, key, payload) {
  if (!isValidKey_(key)) return { ok: false, error: 'invalid_key' };
  try {
    switch (action) {
      case 'ping': return { ok: true, data: ping_() };
      case 'getState': return { ok: true, data: getState_() };
      case 'saveTraining': return withLock_(function () { return saveTrainingFromApp_(payload); });
      case 'updateDaySlots': return withLock_(function () { return updateDaySlots_(payload); });
      case 'updateExerciseNote': return withLock_(function () { return updateExerciseNote_(payload); });
      case 'getTraining': return getTraining_(payload);
      case 'getAnalysis': return { ok: true, data: getAnalysis_() };
      case 'saveBody': return withLock_(function () { return saveBody_(payload); });
      case 'updateSettings': return withLock_(function () { return updateSettings_(payload); });   // since 1.9.0
      case 'saveDay': return withLock_(function () { return saveDay_(payload); });                   // since 1.12.0
      case 'deleteDay': return withLock_(function () { return deleteDay_(payload); });
      case 'saveExercise': return withLock_(function () { return saveExercise_(payload); });
      case 'deleteExercise': return withLock_(function () { return deleteExercise_(payload); });
      case 'saveMuscleGroups': return withLock_(function () { return saveMuscleGroups_(payload); });
      case 'importTrainings': return withLock_(function () { return importTrainings_(payload); });     // since 1.13.0
      default: return { ok: false, error: 'unknown_action' };
    }
  } catch (err) {
    console.error(err);
    return { ok: false, error: 'server_error', detail: String(err && err.message || err) };
  }
}

/** Menu in the sheet, so setting up needs no trip to the script editor. Simple trigger, runs on every open. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Trainings-Tracker')
    .addItem('1. Einrichten', 'setupApi')
    .addItem('2. Handy verbinden', 'connectPhone')
    .addToUi();
}

/**
 * Run once from the menu or the Apps Script editor (requirements spec section 7.2).
 * Safe to run again at any time; it only adds what is missing: the key, the two extra
 * exercise columns and the hidden ID column on day sheets from before version 1.2.
 * Existing data is never changed.
 */
function setupApi() {
  const ss = SpreadsheetApp.getActive();
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty(KEY_PROPERTY)) {
    properties.setProperty(KEY_PROPERTY, Utilities.getUuid().replace(/-/g, ''));
  }
  ensureExerciseColumns_(ss);
  ensureSettings_(ss);
  ensureLogColumns_(ss);
  const groups = withLock_(function () { return { ok: true, data: ensureMuscleGroups_(ss) }; }).data;
  if (!groups.variants.length) applyMuscleGroupDropdown_(ss);
  refreshExerciseList_(ss);
  const converted = withLock_(function () { return { ok: true, data: upgradeDaySheets_(ss) }; }).data;   // since 1.8.0
  const days = daySheets_(ss);
  withLock_(function () { return syncDayNames_(ss); });
  const names = days.map(function (sheet) { return sheet.getName(); });
  Logger.log('Setup done. Day sheets: ' + (names.length ? names.join(', ') : 'none'));
  const groupText = groups.variants.length
    ? 'ACHTUNG Muskelgruppen: Diese Schreibweisen meinen vermutlich dieselbe Gruppe: ' +
      groups.variants.map(function (v) { return v.map(function (n) { return '„' + n + '“'; }).join(' / '); }).join('; ') +
      '. Bitte im Blatt Übungen auf eine Schreibweise vereinheitlichen, die übrige Zeile im Blatt Muskelgruppen leeren ' +
      'und die Einrichtung erneut ausführen. Erst dann kommt das Auswahlfeld. '
    : (groups.added.length ? 'Muskelgruppen übernommen: ' + groups.added.join(', ') + '. Ziel-Sätze pro Woche bitte im Blatt Muskelgruppen eintragen. ' : '');
  SpreadsheetApp.getUi().alert('Einrichtung', 'Fertig. ' +
    (names.length ? 'Trainingstage: ' + names.join(', ') + '. '
      : 'Es gibt noch kein Tagesblatt: ein Tagesblatt duplizieren oder die Vorlage neu kopieren. ') +
    (converted.length ? 'Neu aufgebaut (bitte Wochentage und Sätze prüfen): ' + converted.join(', ') + '. ' : '') + groupText +
    'Nächster Schritt laut Anleitung: Bereitstellen → Neue Bereitstellung → Web-App. ' +
    'Danach im Menü Trainings-Tracker → Handy verbinden.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

/**
 * Run from the editor after deploying as a web app. Asks once for the web app URL
 * (ends with /exec; the editor itself only knows the /dev test URL), stores it and
 * shows the setup link to paste into the app (Einstellungen → Einrichtungslink).
 */
function showSetupLink() {
  const properties = PropertiesService.getScriptProperties();
  const key = properties.getProperty(KEY_PROPERTY);
  if (!key) throw new Error('No API key yet: run setupApi first.');
  const ui = SpreadsheetApp.getUi();
  let url = properties.getProperty(WEB_APP_URL_PROPERTY) || '';
  if (!isWebAppUrl_(url)) {
    const answer = ui.prompt('Web-App-Adresse',
      'Bitte die Web-App-URL aus "Bereitstellen → Bereitstellungen verwalten" einfügen. ' +
      'Nicht die Bereitstellungs-ID, sondern den Link, der mit https://script.google.com/ beginnt und auf /exec endet:',
      ui.ButtonSet.OK_CANCEL);
    if (answer.getSelectedButton() !== ui.Button.OK) return;
    url = answer.getResponseText().trim();
    if (!isWebAppUrl_(url)) {
      ui.alert(wrongUrlText_(url));
      return;
    }
    properties.setProperty(WEB_APP_URL_PROPERTY, url);
  }
  const hash = '#api=' + encodeURIComponent(url) + '&key=' + key;
  Logger.log(APP_URL + hash);
  Logger.log(ANALYSIS_URL + hash);
  ui.alert('Einrichtungslink', 'Beide Links enthalten deinen Schlüssel, bitte nicht weitergeben.\n\n' +
    'App (Handy): aufs Handy schicken und in der App unter Einstellungen einfügen.\n' + APP_URL + hash + '\n\n' +
    'PC-Auswertung: am PC als Lesezeichen anlegen. Mit synchronisierten Lesezeichen geht es auf jedem Gerät.\n' +
    ANALYSIS_URL + hash, ui.ButtonSet.OK);
}

/**
 * Menu "Handy verbinden": shows the setup link as QR code to scan with the app, plus both links as text.
 * Finds the web app URL by itself when it can, otherwise asks once like showSetupLink.
 */
function connectPhone() {
  const properties = PropertiesService.getScriptProperties();
  const key = properties.getProperty(KEY_PROPERTY);
  const ui = SpreadsheetApp.getUi();
  if (!key) {
    ui.alert('Handy verbinden', 'Bitte zuerst im Menü Trainings-Tracker → Einrichten ausführen.', ui.ButtonSet.OK);
    return;
  }
  let url = properties.getProperty(WEB_APP_URL_PROPERTY) || '';
  if (!isWebAppUrl_(url)) {
    const found = ScriptApp.getService().getUrl() || '';   // gives /exec only in some setups, otherwise /dev
    if (isWebAppUrl_(found)) url = found;
  }
  if (!isWebAppUrl_(url)) {
    const answer = ui.prompt('Web-App-Adresse',
      'Noch nicht bereitgestellt? Dann zuerst im Script-Editor Bereitstellen → Neue Bereitstellung → Web-App.\n\n' +
      'Sonst hier die Web-App-URL einfügen (Bereitstellen → Bereitstellungen verwalten). ' +
      'Nicht die Bereitstellungs-ID, sondern den Link, der mit https://script.google.com/ beginnt und auf /exec endet:',
      ui.ButtonSet.OK_CANCEL);
    if (answer.getSelectedButton() !== ui.Button.OK) return;
    url = answer.getResponseText().trim();
    if (!isWebAppUrl_(url)) {
      ui.alert(wrongUrlText_(url));
      return;
    }
  }
  properties.setProperty(WEB_APP_URL_PROPERTY, url);
  const hash = '#api=' + encodeURIComponent(url) + '&key=' + key;
  ui.showModalDialog(HtmlService.createHtmlOutput(connectPhoneHtml_(APP_URL + hash, ANALYSIS_URL + hash))
    .setWidth(440).setHeight(600), 'Handy verbinden');
}

/** Dialog with the QR code (drawn in the browser by the qrcode-generator library) and both links. */
function connectPhoneHtml_(appLink, analysisLink) {
  const esc = function (text) { return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };
  return '<!DOCTYPE html><html><head><base target="_blank"><style>' +
    'body{font-family:Arial,sans-serif;font-size:14px;color:#222;margin:0 4px}' +
    '#qr{display:flex;justify-content:center;margin:12px 0}#qr svg{width:280px;height:280px}' +
    'ol{padding-left:20px;margin:8px 0}li{margin:4px 0}.muted{color:#6b7280;font-size:12px}' +
    'textarea{width:100%;box-sizing:border-box;font-size:11px;height:64px}summary{cursor:pointer;margin-top:10px}' +
    '</style></head><body>' +
    '<ol><li>App auf dem Handy öffnen (Symbol auf dem Startbildschirm).</li>' +
    '<li><b>Jetzt einrichten</b> bzw. Einstellungen → <b>QR-Code scannen</b>.</li>' +
    '<li>Handy auf diesen Code halten, dann <b>Speichern</b>.</li></ol>' +
    '<div id="qr"><p class="muted">QR-Code lädt …</p></div>' +
    '<p class="muted">Der Code enthält deinen Schlüssel. Nicht abfotografieren und weitergeben.</p>' +
    '<details><summary>Link statt QR-Code (falls die Kamera nicht will)</summary>' +
    '<textarea readonly onclick="this.select()">' + esc(appLink) + '</textarea></details>' +
    '<details open><summary>PC-Auswertung: als Lesezeichen anlegen</summary>' +
    '<p><a href="' + esc(analysisLink) + '">PC-Auswertung öffnen</a>, dann im Browser als Lesezeichen speichern.</p></details>' +
    '<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"></script>' +
    '<script>try{var q=qrcode(0,"M");q.addData(' + JSON.stringify(appLink).replace(/</g, '\\u003c') + ');q.make();' +
    'document.getElementById("qr").innerHTML=q.createSvgTag(4,8);}catch(e){document.getElementById("qr").innerHTML=' +
    '"<p class=\\"muted\\">QR-Code konnte nicht geladen werden. Bitte den Link unten nutzen.</p>";}</script>' +
    '</body></html>';
}

/** Error text for a wrong web app URL; the deployment ID shown next to the URL is the usual mix-up. */
function wrongUrlText_(text) {
  if (/^AKfy[\w-]+$/.test(text)) {
    return 'Das ist die Bereitstellungs-ID. Gebraucht wird die Web-App-URL darunter: ' +
      'der Link, der mit https://script.google.com/ beginnt und auf /exec endet.';
  }
  return 'Das ist keine gültige Web-App-Adresse. Sie beginnt mit https://script.google.com/ und endet auf /exec.';
}

function isWebAppUrl_(url) {
  return /^https:\/\/script\.google\.com\/.+\/exec$/.test(url);
}

// ===== Actions =================================================================
function ping_() {
  return { apiVersion: API_VERSION, sheetName: SpreadsheetApp.getActive().getName() };
}

/** Everything the app needs for a training (section 5, getState). */
function getState_() {
  const ss = SpreadsheetApp.getActive();
  const days = daySheets_(ss);
  if (dayNamesChanged_(days)) withLock_(function () { return syncDayNames_(ss, days); });   // renamed tabs: log follows first
  return buildState_(ss, days, readExerciseRows_(ss), readLog_(ss), readExtras_(ss));
}

/** Data outside the log that the state needs: settings and body values. */
function readExtras_(ss) {
  return { settings: readSettings_(ss), body: readBody_(ss) };
}

/** State from data already read once in this request (getState and the writing actions share it). */
function buildState_(ss, daySheets, exercises, logRows, extras) {
  const tz = ss.getSpreadsheetTimeZone();
  const idByName = {};
  const weightTypeById = {};
  const repsMinById = {};
  exercises.forEach(function (ex) {
    idByName[ex.name] = ex.id; weightTypeById[ex.id] = ex.weightType; repsMinById[ex.id] = ex.repsMin || 1;
  });
  const bodyWeightAt = bodyWeightLookup_(extras.body);

  const history = {};          // id -> { lastSession, bestE1rm, bestRepsAtZero, bestKgAtMin, recentE1rm, bestTest }
  const datesByDay = {};       // day -> { 'yyyy-MM-dd': true }
  const deloadByDate = {};     // 'yyyy-MM-dd' -> true if that training was a deload
  const e1rmByDate = {};       // id -> { 'yyyy-MM-dd': best e1RM of that session }
  const trainings = {};        // 'yyyy-MM-dd|day' -> overview of one training
  logRows.forEach(function (r) {
    const date = r[LOG.date], id = r[LOG.exerciseId], kg = r[LOG.kg], reps = r[LOG.reps];
    if (!(date instanceof Date) || !id || typeof kg !== 'number' || typeof reps !== 'number') return;
    const dateKey = Utilities.formatDate(date, tz, 'yyyy-MM-dd');
    const day = String(r[LOG.day] || '');
    const deload = r[LOG.deload] === true;
    if (day) {
      (datesByDay[day] || (datesByDay[day] = {}))[dateKey] = true;
      const key = dateKey + '|' + day;
      const t = trainings[key] || (trainings[key] = { date: dateKey, day: day, deload: false, sets: 0, volume: 0, ids: {} });
      t.deload = t.deload || deload;
      if (!isDropRow_(r)) t.sets++;
      if (!isTestRow_(r)) t.volume += kg * reps;
      t.ids[id] = true;
    }
    deloadByDate[dateKey] = deloadByDate[dateKey] === true || deload;
    if (isTestRow_(r)) {                       // 1RM test (since 1.7.0): only its own best, no progression
      const ht = history[id] || (history[id] = { lastSession: null, bestE1rm: 0, bestRepsAtZero: 0, bestKgAtMin: null });
      if (!ht.bestTest || kg > ht.bestTest.kg) ht.bestTest = { kg: kg, date: dateKey };
      return;
    }
    if (deload || isLimitedRow_(r) || isDropRow_(r)) return;   // limited (1.8.0) and drops (1.10.0): not for the progression

    const value = e1rmOf_(kg, reps, weightTypeById[id] === VALUE.addedWeight ? bodyWeightAt(dateKey) : null);
    const byDate = e1rmByDate[id] || (e1rmByDate[id] = {});
    byDate[dateKey] = Math.max(byDate[dateKey] || 0, value);
    const h = history[id] || (history[id] = { lastSession: null, bestE1rm: 0, bestRepsAtZero: 0, bestKgAtMin: null });
    h.bestE1rm = Math.max(h.bestE1rm, value);
    if (kg === 0) h.bestRepsAtZero = Math.max(h.bestRepsAtZero, reps);
    // bestKgAtMin (since 1.8.1): heaviest weight with at least the minimum reps, null if never reached
    if (reps >= repsMinById[id] && (h.bestKgAtMin === null || kg > h.bestKgAtMin)) h.bestKgAtMin = kg;
    const set = { set: Number(r[LOG.set]), kg: kg, reps: reps, failure: r[LOG.failure] === true };
    if (!h.lastSession || dateKey > h.lastSession.date) h.lastSession = { date: dateKey, sets: [set] };
    else if (dateKey === h.lastSession.date) h.lastSession.sets.push(set);
  });
  Object.keys(history).forEach(function (id) {
    const s = history[id].lastSession;
    if (s) s.sets.sort(function (a, b) { return a.set - b.set; });
    if (!history[id].bestTest) history[id].bestTest = null;   // bestTest (since 1.7.0): best 1RM test { kg, date }
    // recentE1rm (since 1.5.0): best e1RM of the last sessions without deload, oldest first
    const byDate = e1rmByDate[id] || {};
    history[id].recentE1rm = Object.keys(byDate).sort().slice(-RECENT_E1RM_SESSIONS)
      .map(function (date) { return { date: date, e1rm: Math.round(byDate[date] * 100) / 100 }; });
  });
  // sessions (since 1.5.0): every training date, oldest first, for the deload check in the app
  const sessions = Object.keys(deloadByDate).sort()
    .map(function (date) { return { date: date, deload: deloadByDate[date] }; });
  // trainings (since 1.6.0): overview of every training, newest first, for the history in the app
  const trainingList = Object.keys(trainings).sort().reverse().map(function (key) {
    const t = trainings[key];
    return { date: t.date, day: t.day, deload: t.deload, sets: t.sets,
      volume: Math.round(t.volume), exercises: Object.keys(t.ids).length };
  });

  const days = daySheets.map(function (sheet) {
    const name = sheet.getName();
    const slots = readDaySlots_(sheet, { idByName: idByName });
    const dates = Object.keys(datesByDay[name] || {}).sort().reverse();
    // recentDates (since 1.3.0): the last trainings of this day, newest first; the app derives the usual weekday
    // weekdays (since 1.8.0): ISO numbers from the sheet (Monday = 1); slots (since 1.8.0): exercise and number of sets
    return { name: name, lastDate: dates[0] || null, recentDates: dates.slice(0, RECENT_DATES),
      exerciseIds: slots.map(function (slot) { return slot.id; }), weekdays: readWeekdays_(sheet),
      slots: slots.map(function (slot) { return { id: slot.id, sets: slot.sets, superset: slot.superset }; }) };
  });

  return {
    apiVersion: API_VERSION, days: days, exercises: exercises, history: history,
    sessions: sessions, deloadWeeks: extras.settings.deloadWeeks,
    trainings: trainingList,                               // since 1.6.0
    body: extras.body,                                     // since 1.6.0, oldest first
    weightTarget: extras.settings.weightTarget,            // since 1.6.0
    perSetWeight: extras.settings.perSetWeight === VALUE.yes,   // since 1.8.0
    settings: settingsList_(extras.settings),              // since 1.9.0: all settings with their limits, for the app
  };
}

/**
 * e1RM after Epley. For exercises with added weight (pull-ups) the body weight counts too,
 * if one is known (since 1.6.0); without it only the added weight counts, as before.
 */
function e1rmOf_(kg, reps, bodyWeight) {
  return (kg + (bodyWeight || 0)) * (1 + reps / 30);
}

/** Body weight on a date: the last weighing on or before it, else the first weighing at all. */
function bodyWeightLookup_(body) {
  const weighings = body.filter(function (b) { return b.weight !== null; });
  return function (dateKey) {
    if (!weighings.length) return null;
    let weight = weighings[0].weight;
    for (let i = 0; i < weighings.length && weighings[i].date <= dateKey; i++) weight = weighings[i].weight;
    return weight;
  };
}

/**
 * Saves one training from the app (section 4.3). Payload (since 1.8.0, weight per set):
 * { clientId, day, date: 'yyyy-MM-dd', deload, note,
 *   exercises: [{ id, sets: [{ kg, reps }], failure, test, limited }] }
 * sets: only the sets done, in order (1–5); failure marks the last set.
 * test (since 1.7.0): a 1RM test, exactly one set with 1 rep; logged with "1RM-Test" = 1.
 * limited (since 1.8.0): null, or the reason ('' allowed); logged in "Eingeschränkt" (reason or "ja").
 * drops (since 1.10.0): [{ kg, reps }] after the last set, at most 3; logged with the set number of the last
 * set and "Drop" = 1, 2, 3. Not with a 1RM test.
 * The log is append-only: the app never changes or removes saved rows (corrections only by hand in the sheet).
 */
function saveTrainingFromApp_(p) {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  if (!p.clientId) return { ok: false, error: 'missing_client_id' };
  if (wasClientIdSaved_(p.clientId)) return { ok: true, data: { duplicate: true } };
  const daySheets = daySheets_(ss);
  syncDayNames_(ss, daySheets);
  const daySheet = findDaySheet_(ss, p.day);            // also finds a day renamed since the app loaded
  if (!daySheet) return { ok: false, error: 'unknown_day' };
  const day = daySheet.getName();
  const date = parseIsoDate_(p.date);
  if (!date) return { ok: false, error: 'invalid_date' };

  const exercises = readExerciseRows_(ss);
  const byId = {};
  exercises.forEach(function (ex) { byId[ex.id] = ex; });
  const now = new Date();
  const rows = [];
  for (let i = 0; i < (p.exercises || []).length; i++) {
    const item = p.exercises[i];
    const ex = byId[item.id];
    if (!ex) return { ok: false, error: 'unknown_exercise', detail: String(item.id) };
    const sets = Array.isArray(item.sets) ? item.sets : [];
    if (!sets.length) continue;                                   // no sets = exercise not done
    if (sets.length > SET_LIMITS.max) return { ok: false, error: 'invalid_reps', detail: ex.name };
    if (sets.some(function (s) { return !s || typeof s.kg !== 'number' || !(s.kg >= 0); })) return { ok: false, error: 'missing_weight', detail: ex.name };
    if (sets.some(function (s) { return !(s.reps > 0) || Math.floor(s.reps) !== s.reps; })) return { ok: false, error: 'invalid_reps', detail: ex.name };
    const isTest = item.test === true;
    if (isTest && (sets.length !== 1 || sets[0].reps !== 1)) return { ok: false, error: 'invalid_test', detail: ex.name };
    const limited = typeof item.limited === 'string' ? (item.limited.trim().slice(0, 200) || VALUE.yes) : '';
    const drops = Array.isArray(item.drops) ? item.drops : [];
    if (drops.length > MAX_DROPS || (isTest && drops.length)) return { ok: false, error: 'invalid_drop', detail: ex.name };
    if (drops.some(function (s) { return !s || typeof s.kg !== 'number' || !(s.kg >= 0); })) return { ok: false, error: 'missing_weight', detail: ex.name };
    if (drops.some(function (s) { return !(s.reps > 0) || Math.floor(s.reps) !== s.reps; })) return { ok: false, error: 'invalid_reps', detail: ex.name };
    sets.forEach(function (s, index) {
      rows.push([date, day, ex.id, ex.name, ex.muscleGroup, index + 1, s.kg, s.reps,
        !isTest && item.failure === true && index === sets.length - 1, p.deload === true, now, String(p.note || ''),
        isTest ? 1 : '', limited, '']);
    });
    drops.forEach(function (s, index) {
      rows.push([date, day, ex.id, ex.name, ex.muscleGroup, sets.length, s.kg, s.reps, false, p.deload === true, now,
        String(p.note || ''), '', limited, index + 1]);
    });
  }
  if (!rows.length) return { ok: false, error: 'nothing_to_save' };

  // the log is read once and reused for the duplicate check, the info rows and the new state
  const logRows = readLog_(ss);
  const dateText = Utilities.formatDate(date, tz, 'yyyy-MM-dd');
  if (logRows.some(function (r) { return isTrainingRow_(r, dateText, day, tz); })) return { ok: false, error: 'already_saved' };

  const allRows = logRows.concat(rows);
  ensureLogColumns_(ss);                                   // an older log gets columns M, N and O
  ss.getSheetByName(SHEET.log).getRange(logRows.length + 2, 1, rows.length, LOG_HEADER.length).setValues(rows);
  rememberClientId_(p.clientId);
  // state (since 1.4.0): the app needs no second request to show the new "zuletzt" and targets
  const state = buildState_(ss, daySheets, exercises, allRows, readExtras_(ss));
  return { ok: true, data: { savedSets: rows.length, state: state } };
}

const IMPORT_LIMITS = { sets: 20000, reps: 100, kg: 500 };

/**
 * Import from another app, e.g. Strong (since 1.13.0). Only appends: creates missing exercises and adds the log rows
 * of every training whose date is not in the log yet (the sheet wins). Payload:
 * { day, note, exercises: [{ key, name, muscleGroup, type, repsMin, repsMax, increment, weightType, active }],
 *   trainings: [{ date: 'yyyy-MM-dd', sets: [{ exercise: <ID or key>, set, kg, reps }] }] }
 */
function importTrainings_(p) {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const day = String(p.day || '').trim();
  if (!day || day.length > NAME_LIMITS.day) return { ok: false, error: 'invalid_import', detail: 'Tag' };
  const trainings = Array.isArray(p.trainings) ? p.trainings : [];
  const total = trainings.reduce(function (n, t) { return n + (Array.isArray(t && t.sets) ? t.sets.length : 0); }, 0);
  if (!total || total > IMPORT_LIMITS.sets) return { ok: false, error: 'invalid_import', detail: 'Anzahl Sätze' };

  // exercises: a key is an existing ID, or one of the new exercises (an exercise of that name is reused)
  ensureExerciseColumns_(ss);
  const sheet = ss.getSheetByName(SHEET.exercises);
  const rows = sheet.getDataRange().getValues();
  const byId = {}, byName = {};
  let highest = 0;
  rows.slice(1).forEach(function (r) {
    const id = String(r[EX.id] || '');
    if (!id) return;
    const ex = { id: id, name: String(r[EX.name]), muscleGroup: String(r[EX.muscleGroup] || '') };
    byId[id] = ex;
    byName[ex.name.trim().toLowerCase()] = ex;
    const m = /^E(\d+)$/.exec(id);
    if (m) highest = Math.max(highest, Number(m[1]));
  });
  const groups = readMuscleGroups_(ss).map(function (g) { return g.name; });
  const byKey = {};
  const created = [];
  const newRows = [];
  const list = Array.isArray(p.exercises) ? p.exercises : [];
  for (let i = 0; i < list.length; i++) {
    const e = list[i] || {};
    const key = String(e.key || '');
    if (!key) return { ok: false, error: 'invalid_import', detail: 'Übung' };
    if (byId[key]) { byKey[key] = byId[key]; continue; }
    const name = String(e.name || '').trim();
    if (!name || name.length > NAME_LIMITS.exercise) return { ok: false, error: 'invalid_exercise', detail: 'Name' };
    const same = byName[name.toLowerCase()];
    if (same) { byKey[key] = same; continue; }
    const type = EXERCISE_TYPES.indexOf(e.type) >= 0 ? e.type : 'Isolation';
    const weightType = WEIGHT_TYPES.indexOf(e.weightType) >= 0 ? e.weightType : 'Gesamt';
    const whole = function (n) { return typeof n === 'number' && Math.floor(n) === n && n >= 1 && n <= 50; };
    const repsMin = whole(e.repsMin) ? e.repsMin : 8;
    const repsMax = whole(e.repsMax) && e.repsMax >= repsMin ? e.repsMax : Math.max(12, repsMin);
    const increment = typeof e.increment === 'number' && e.increment > 0 && e.increment <= 50 ? e.increment : 2.5;
    const group = groups.indexOf(String(e.muscleGroup)) >= 0 ? String(e.muscleGroup) : '';
    const ex = { id: 'E' + String(++highest).padStart(2, '0'), name: name, muscleGroup: group };
    newRows.push([ex.id, name, group, type, repsMin, repsMax, increment, weightType, e.active === true ? VALUE.active : 'nein']);
    byKey[key] = byName[name.toLowerCase()] = ex;
    created.push(ex.id);
  }

  // dates in the log already: these trainings are left out
  const logRows = readLog_(ss);
  const taken = {};
  logRows.forEach(function (r) { if (r[LOG.date] instanceof Date) taken[Utilities.formatDate(r[LOG.date], tz, 'yyyy-MM-dd')] = true; });
  const now = new Date();
  const note = String(p.note || '').slice(0, 200);
  const out = [];
  const skippedDates = [];
  let added = 0;
  for (let i = 0; i < trainings.length; i++) {
    const t = trainings[i] || {};
    const date = parseIsoDate_(t.date);
    if (!date) return { ok: false, error: 'invalid_date', detail: String(t.date) };
    if (taken[t.date]) { skippedDates.push(t.date); continue; }
    const sets = Array.isArray(t.sets) ? t.sets : [];
    for (let j = 0; j < sets.length; j++) {
      const s = sets[j] || {};
      const ex = byKey[String(s.exercise)] || byId[String(s.exercise)];
      if (!ex) return { ok: false, error: 'unknown_exercise', detail: String(s.exercise) };
      if (!(typeof s.kg === 'number' && s.kg >= 0 && s.kg <= IMPORT_LIMITS.kg)) return { ok: false, error: 'missing_weight', detail: ex.name + ', ' + t.date };
      if (!(s.reps > 0 && s.reps <= IMPORT_LIMITS.reps && Math.floor(s.reps) === s.reps)) return { ok: false, error: 'invalid_reps', detail: ex.name + ', ' + t.date };
      const set = Math.floor(Number(s.set)) > 0 ? Math.floor(Number(s.set)) : j + 1;
      out.push([date, day, ex.id, ex.name, ex.muscleGroup, set, s.kg, s.reps, false, false, now, note, '', '', '']);
    }
    if (sets.length) { added++; taken[t.date] = true; }        // the same date twice in one payload: only once
  }

  // write: new exercises first, then all log rows at once
  if (newRows.length && out.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, newRows[0].length).setValues(newRows);
    refreshExerciseList_(ss);
  }
  if (out.length) {
    ensureLogColumns_(ss);
    ss.getSheetByName(SHEET.log).getRange(logRows.length + 2, 1, out.length, LOG_HEADER.length).setValues(out);
  }
  return { ok: true, data: { addedTrainings: added, addedSets: out.length, skippedDates: skippedDates,
    createdExercises: out.length ? created.length : 0, analysis: getAnalysis_() } };
}

/**
 * Writes the exercise order of one day sheet (section 4.2). Payload: { day, exerciseIds: [...], supersets?: [...] }
 * Exercises that stay keep their number of sets; new ones get the default (4).
 * supersets (since 1.10.0): IDs linked with the next exercise; without it the links stay with their exercises.
 */
function updateDaySlots_(p) {
  const ss = SpreadsheetApp.getActive();
  syncDayNames_(ss);
  const sheet = findDaySheet_(ss, p.day);
  if (!sheet) return { ok: false, error: 'unknown_day' };
  const ids = p.exerciseIds || [];
  if (ids.length > SLOT_COUNT) return { ok: false, error: 'too_many_exercises' };
  const ctx = loadContext_(ss);
  if (ids.some(function (id) { return !ctx.exercises[id]; })) return { ok: false, error: 'unknown_exercise' };
  const setsById = {};
  const linked = {};
  readDaySlots_(sheet, ctx).forEach(function (slot) { setsById[slot.id] = slot.sets; linked[slot.id] = slot.superset; });
  const supersets = Array.isArray(p.supersets) ? p.supersets.map(String) : null;
  const used = ids.map(function (id, index) {
    const superset = index < ids.length - 1 && (supersets ? supersets.indexOf(id) >= 0 : linked[id] === true);
    return { id: id, name: ctx.exercises[id].name, sets: setsById[id] || SET_LIMITS.default, superset: superset };
  });
  writeDaySlots_(sheet, used, ctx);
  return { ok: true, data: { exerciseIds: ids,
    slots: used.map(function (slot) { return { id: slot.id, sets: slot.sets, superset: hasSupersetColumn_(sheet) && slot.superset }; }) } };
}

/** Saves the equipment note of one exercise (section 4.6). Payload: { id, note } */
function updateExerciseNote_(p) {
  const ss = SpreadsheetApp.getActive();
  const columns = ensureExerciseColumns_(ss);
  const sheet = ss.getSheetByName(SHEET.exercises);
  const ids = sheet.getRange(2, EX.id + 1, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (ids[i][0] === p.id) {
      sheet.getRange(i + 2, columns.note).setValue(String(p.note || ''));
      return { ok: true, data: { id: p.id } };
    }
  }
  return { ok: false, error: 'unknown_exercise' };
}

/**
 * One training with all sets, for the summary in the history (since 1.6.0). Payload: { date, day }
 * A set is marked as record if it is the heaviest set of its exercise with at least the minimum reps
 * and its weight beats every earlier set with at least the minimum reps (since 1.8.1; more reps at the
 * same weight are no record, and the first time the minimum reps are reached is the baseline).
 * 1RM tests (since 1.7.0) carry test: true and count as record if they beat all earlier tests.
 * Limited exercises (since 1.8.0) carry limited: reason ('' without one); they are never a record
 * and do not count as earlier best either.
 */
function getTraining_(p) {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const exercises = readExerciseRows_(ss);
  const byId = {};
  exercises.forEach(function (ex) { byId[ex.id] = ex; });
  const bodyWeightAt = bodyWeightLookup_(readBody_(ss));
  const best = {};           // id -> { regular, kgAtMin, testKg } of trainings before this one
  const result = { date: String(p.date), day: String(p.day), deload: false, note: '', exercises: [] };
  const exerciseById = {};
  readLog_(ss).forEach(function (r) {
    const date = r[LOG.date], id = r[LOG.exerciseId], kg = r[LOG.kg], reps = r[LOG.reps];
    if (!(date instanceof Date) || !id || typeof kg !== 'number' || typeof reps !== 'number') return;
    const dateKey = Utilities.formatDate(date, tz, 'yyyy-MM-dd');
    const addedWeight = byId[id] && byId[id].weightType === VALUE.addedWeight;
    const value = e1rmOf_(kg, reps, addedWeight ? bodyWeightAt(dateKey) : null);
    if (dateKey === result.date && String(r[LOG.day]) === result.day) {
      result.deload = result.deload || r[LOG.deload] === true;
      if (r[LOG.note]) result.note = String(r[LOG.note]);
      let ex = exerciseById[id];
      if (!ex) {
        ex = exerciseById[id] = { id: String(id), name: byId[id] ? byId[id].name : String(r[LOG.exercise]), sets: [] };
        result.exercises.push(ex);
      }
      if (isLimitedRow_(r)) ex.limited = limitedReason_(r);
      if (isDropRow_(r)) {                                   // drops (since 1.10.0): listed apart, never a record
        (ex.drops || (ex.drops = [])).push({ drop: Number(r[LOG.drop]), kg: kg, reps: reps });
        return;
      }
      const isTest = isTestRow_(r);
      ex.sets.push({ set: Number(r[LOG.set]), kg: kg, reps: reps, failure: r[LOG.failure] === true,
        e1rm: isTest ? kg : Math.round(value * 10) / 10, isPr: false, test: isTest });
    } else if (dateKey < result.date && !isDropRow_(r)) {
      const b = best[id] || (best[id] = { kgAtMin: null, testKg: null });
      if (isTestRow_(r)) {
        b.testKg = Math.max(b.testKg || 0, kg);
      } else if (r[LOG.deload] !== true && !isLimitedRow_(r)) {
        if (reps >= ((byId[id] && byId[id].repsMin) || 1) && (b.kgAtMin === null || kg > b.kgAtMin)) b.kgAtMin = kg;
      }
    }
  });
  if (!result.exercises.length) return { ok: false, error: 'unknown_training' };
  result.exercises.forEach(function (ex) {
    ex.sets.sort(function (a, b) { return a.set - b.set; });
    if (ex.drops) ex.drops.sort(function (a, b) { return a.drop - b.drop; });
    ex.sets.filter(function (s) { return s.test; }).forEach(function (s) {   // new best 1RM test, also in a deload week
      const before = best[ex.id] && best[ex.id].testKg;
      s.isPr = !before || s.kg > before;
    });
  });
  if (!result.deload) {
    result.exercises.forEach(function (ex) {
      const b = best[ex.id];
      const regular = ex.sets.filter(function (s) { return !s.test; });
      if (ex.limited !== undefined) return;                   // limited: never a record
      if (!b || b.kgAtMin === null) return;   // minimum reps never reached before: this is the baseline, no record
      const min = (byId[ex.id] && byId[ex.id].repsMin) || 1;
      const qualifying = regular.filter(function (s) { return s.reps >= min; });
      if (!qualifying.length) return;
      const top = qualifying.reduce(function (x, y) { return y.kg > x.kg || (y.kg === x.kg && y.reps > x.reps) ? y : x; });
      top.isPr = top.kg > b.kgAtMin;
    });
  }
  return { ok: true, data: result };
}

/**
 * Saves body values of one day into sheet "Körper" (since 1.6.0). Payload: { date, weight, waist }
 * A value that is null stays as it is; a day that already has a row gets it updated.
 */
function saveBody_(p) {
  const ss = SpreadsheetApp.getActive();
  const date = parseIsoDate_(p.date);
  if (!date) return { ok: false, error: 'invalid_date' };
  const values = {};
  for (const key of ['weight', 'waist']) {
    if (p[key] === null || p[key] === undefined || p[key] === '') continue;
    const value = Number(p[key]);
    if (!(value >= BODY_LIMITS[key][0] && value <= BODY_LIMITS[key][1])) return { ok: false, error: 'invalid_body', detail: key };
    values[key] = value;
  }
  if (!Object.keys(values).length) return { ok: false, error: 'invalid_body' };

  const sheet = ss.getSheetByName(SHEET.body);
  const tz = ss.getSpreadsheetTimeZone();
  const dateKey = Utilities.formatDate(date, tz, 'yyyy-MM-dd');
  const last = sheet.getLastRow();
  const dates = last > 1 ? sheet.getRange(2, 1, last - 1, 1).getValues() : [];
  let row = -1;
  for (let i = 0; i < dates.length; i++) {
    if (dates[i][0] instanceof Date && Utilities.formatDate(dates[i][0], tz, 'yyyy-MM-dd') === dateKey) row = i + 2;
  }
  if (row < 0) {
    row = last + 1;
    sheet.getRange(row, BODY.date + 1).setValue(date);
  }
  Object.keys(values).forEach(function (key) { sheet.getRange(row, BODY[key] + 1).setValue(values[key]); });
  return { ok: true, data: { body: readBody_(ss) } };
}

/**
 * Everything the PC analysis needs in one read-only answer (since 1.7.0). Writes nothing
 * except that a renamed muscle group is followed first, like getState does for days.
 * log: one entry per set, oldest first:
 *   [date 'yyyy-MM-dd', day, exercise ID, set, kg, reps, failure, deload, test, limited (since 1.8.0: null or the reason)]
 */
function getAnalysis_() {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const days = daySheets_(ss);
  if (dayNamesChanged_(days)) withLock_(function () { return syncDayNames_(ss, days); });
  if (muscleGroupsChanged_(ss)) withLock_(function () { syncMuscleGroups_(ss); return { ok: true }; });
  const exercises = readExerciseRows_(ss);
  const idByName = {};
  exercises.forEach(function (ex) { idByName[ex.name] = ex.id; });
  const log = [];
  readLog_(ss).forEach(function (r) {
    const date = r[LOG.date], id = r[LOG.exerciseId], kg = r[LOG.kg], reps = r[LOG.reps];
    if (!(date instanceof Date) || !id || typeof kg !== 'number' || typeof reps !== 'number') return;
    log.push([Utilities.formatDate(date, tz, 'yyyy-MM-dd'), String(r[LOG.day] || ''), String(id), Number(r[LOG.set]) || 1,
      kg, reps, r[LOG.failure] === true, r[LOG.deload] === true, isTestRow_(r), isLimitedRow_(r) ? limitedReason_(r) : null,
      isDropRow_(r) ? Number(r[LOG.drop]) : null]);
  });
  log.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[3] - b[3]; });
  return {
    apiVersion: API_VERSION,
    days: days.map(function (sheet) {                // tab order, with the exercises of each day sheet
      const slots = readDaySlots_(sheet, { idByName: idByName });
      return { name: sheet.getName(), weekdays: readWeekdays_(sheet), exerciseIds: slots.map(function (slot) { return slot.id; }),
        slots: slots.map(function (slot) { return { id: slot.id, sets: slot.sets, superset: slot.superset }; }) };
    }),
    exercises: exercises,
    muscleGroups: readMuscleGroups_(ss),
    log: log,
    body: readBody_(ss),
    settings: readSettings_(ss),
  };
}

/** true if a muscle group was renamed, added or has no ID since the last syncMuscleGroups_ (one read, no lock). */
function muscleGroupsChanged_(ss) {
  const sheet = ss.getSheetByName(SHEET.muscleGroups);
  if (!sheet) return false;
  const current = {};
  let missingId = false;
  muscleGroupValues_(sheet).forEach(function (r) {
    if (String(r[MG.name]).trim() === '') return;
    if (!r[MG.id]) missingId = true;
    current[String(r[MG.id])] = String(r[MG.name]);
  });
  return missingId || PropertiesService.getScriptProperties().getProperty(MUSCLE_GROUP_NAMES_PROPERTY) !== JSON.stringify(current);
}

// ===== Plan editing from the analysis (since 1.12.0) ===========================
// Every action checks its input again (the analysis checks first) and answers with the fresh
// analysis data. The log is never written: renaming a day tab moves its log rows to the new name
// through syncDayNames_, exactly as when the tab is renamed by hand.
const EXERCISE_TYPES = ['Grundübung', 'Isolation', 'Aufwärmen'];
const WEIGHT_TYPES = ['Gesamt', 'pro Hand', 'pro Seite', 'Zusatzgewicht'];
const NAME_LIMITS = { day: 50, exercise: 60, muscleGroup: 40 };
const GROUP_SETS_MAX = 60;

/** Error code for a day name, or '' if it can be used. ownSheet: the day being edited keeps its name. */
function dayNameProblem_(ss, name, ownSheet) {
  if (!name) return 'invalid_day_name';
  if (name.length > NAME_LIMITS.day || /[:\\\/?*\[\]]/.test(name)) return 'invalid_day_name';
  const lower = name.toLowerCase();
  const system = Object.keys(SHEET).map(function (key) { return SHEET[key].toLowerCase(); });
  if (system.indexOf(lower) >= 0) return 'invalid_day_name';
  const taken = ss.getSheets().some(function (sheet) {
    return sheet.getName().toLowerCase() === lower && (!ownSheet || sheet.getSheetId() !== ownSheet.getSheetId());
  });
  return taken ? 'day_exists' : '';
}

/**
 * Creates or changes a day sheet. Payload { oldName (empty for a new day), name, weekdays: [ISO 1–7, at most 2],
 * slots: [{ id, sets 1–5, superset }] in order, at most 15 }.
 */
function saveDay_(p) {
  const ss = SpreadsheetApp.getActive();
  syncDayNames_(ss);
  const name = String(p.name || '').trim();
  const oldName = String(p.oldName || '').trim();
  const sheet = oldName ? findDaySheet_(ss, oldName) : null;
  if (oldName && !sheet) return { ok: false, error: 'unknown_day', detail: oldName };
  const problem = dayNameProblem_(ss, name, sheet);
  if (problem) return { ok: false, error: problem, detail: name };

  const weekdays = Array.isArray(p.weekdays) ? p.weekdays : [];
  if (weekdays.length > 2 || weekdays.some(function (n, i) { return !(n >= 1 && n <= 7 && Math.floor(n) === n) || weekdays.indexOf(n) !== i; })) {
    return { ok: false, error: 'invalid_weekdays' };
  }
  const ctx = loadContext_(ss);
  const input = Array.isArray(p.slots) ? p.slots : [];
  if (input.length > SLOT_COUNT) return { ok: false, error: 'too_many_exercises' };
  const ids = input.map(function (slot) { return String(slot && slot.id || ''); });
  if (ids.some(function (id, i) { return !ctx.exercises[id] || ids.indexOf(id) !== i; })) return { ok: false, error: 'unknown_exercise' };
  if (input.some(function (slot) { return !(slot.sets >= SET_LIMITS.min && slot.sets <= SET_LIMITS.max && Math.floor(slot.sets) === slot.sets); })) {
    return { ok: false, error: 'invalid_sets' };
  }
  const slots = input.map(function (slot, i) {
    return { id: ids[i], name: ctx.exercises[ids[i]].name, sets: slot.sets, superset: i < input.length - 1 && slot.superset === true };
  });

  if (!sheet) {
    const days = daySheets_(ss);
    const created = days.length ? ss.insertSheet(name, days[days.length - 1].getIndex()) : ss.insertSheet(name);
    buildDaySheet_(ss, created, slots, weekdays, ctx);
  } else {
    if (sheet.getName() !== name) sheet.setName(name);
    if (!hasSupersetColumn_(sheet)) buildDaySheet_(ss, sheet, slots, weekdays, ctx);   // old layout: bring it up to date
    else {
      sheet.getRange(DAY_ROW.weekday, 2, 2, 1).setValues([[weekdays[0] ? WEEKDAYS[weekdays[0] - 1] : ''], [weekdays[1] ? WEEKDAYS[weekdays[1] - 1] : '']]);
      writeDaySlots_(sheet, slots, ctx);
    }
  }
  syncDayNames_(ss);   // a renamed tab: the log rows of the day follow the new name
  return { ok: true, data: getAnalysis_() };
}

/** Removes a day sheet. Payload { name }. The trainings in the log keep the day name. */
function deleteDay_(p) {
  const ss = SpreadsheetApp.getActive();
  syncDayNames_(ss);
  const sheet = findDaySheet_(ss, String(p.name || ''));
  if (!sheet) return { ok: false, error: 'unknown_day', detail: String(p.name || '') };
  ss.deleteSheet(sheet);
  syncDayNames_(ss);
  return { ok: true, data: getAnalysis_() };
}

/** Day sheets that have the exercise in their plan: [{ sheet, slots }]. */
function daysWithExercise_(ss, id, ctx) {
  return daySheets_(ss).map(function (sheet) { return { sheet: sheet, slots: readDaySlots_(sheet, ctx) }; })
    .filter(function (day) { return day.slots.some(function (slot) { return slot.id === id; }); });
}

/** Takes the exercise out of every day sheet; a superset that ended on it ends one slot earlier. */
function removeFromDays_(ss, id, ctx) {
  daysWithExercise_(ss, id, ctx).forEach(function (day) {
    const index = day.slots.map(function (slot) { return slot.id; }).indexOf(id);
    if (index > 0 && !day.slots[index].superset) day.slots[index - 1].superset = false;
    day.slots.splice(index, 1);
    writeDaySlots_(day.sheet, day.slots, ctx);
  });
}

/**
 * Creates or changes an exercise in sheet "Übungen". Payload { id (empty for a new one), name, muscleGroup, type,
 * repsMin, repsMax, increment, weightType, active, note, barWeight (null = none), removeFromDays }.
 * A new exercise gets the next free ID (E + number). Switching off an exercise that is still in a day plan
 * needs removeFromDays: true, else the answer is in_plan with the day names.
 */
function saveExercise_(p) {
  const ss = SpreadsheetApp.getActive();
  const columns = ensureExerciseColumns_(ss);
  const sheet = ss.getSheetByName(SHEET.exercises);
  const rows = sheet.getDataRange().getValues();
  const id = String(p.id || '');
  let rowIndex = -1;
  if (id) {
    rowIndex = rows.findIndex(function (r, i) { return i > 0 && String(r[EX.id]) === id; });
    if (rowIndex < 0) return { ok: false, error: 'unknown_exercise', detail: id };
  }

  const name = String(p.name || '').trim();
  if (!name || name.length > NAME_LIMITS.exercise) return { ok: false, error: 'invalid_exercise', detail: 'Name' };
  if (rows.some(function (r, i) { return i > 0 && i !== rowIndex && String(r[EX.name]).trim().toLowerCase() === name.toLowerCase(); })) {
    return { ok: false, error: 'exercise_exists', detail: name };
  }
  const groups = readMuscleGroups_(ss).map(function (g) { return g.name; });
  if (groups.indexOf(String(p.muscleGroup)) < 0) return { ok: false, error: 'invalid_exercise', detail: 'Muskelgruppe' };
  if (EXERCISE_TYPES.indexOf(p.type) < 0) return { ok: false, error: 'invalid_exercise', detail: 'Typ' };
  if (WEIGHT_TYPES.indexOf(p.weightType) < 0) return { ok: false, error: 'invalid_exercise', detail: 'Gewichtsart' };
  const warmUp = p.type === VALUE.warmUp;
  const whole = function (n) { return typeof n === 'number' && Math.floor(n) === n && n >= 1 && n <= 50; };
  if (!warmUp && (!whole(p.repsMin) || !whole(p.repsMax) || p.repsMax < p.repsMin)) return { ok: false, error: 'invalid_exercise', detail: 'Wiederholungen' };
  if (!(typeof p.increment === 'number' && p.increment > 0 && p.increment <= 50)) return { ok: false, error: 'invalid_exercise', detail: 'Gewichtssprung' };
  const bar = p.barWeight === null || p.barWeight === undefined || p.barWeight === '' ? '' : p.barWeight;
  if (bar !== '' && !(typeof bar === 'number' && bar >= 0 && bar <= 100)) return { ok: false, error: 'invalid_exercise', detail: 'Stangengewicht' };
  const active = p.active !== false;

  const ctx = loadContext_(ss);
  if (id && !active) {
    const planned = daysWithExercise_(ss, id, ctx);
    if (planned.length && p.removeFromDays !== true) {
      return { ok: false, error: 'in_plan', detail: planned.map(function (d) { return d.sheet.getName(); }).join(', ') };
    }
    if (planned.length) removeFromDays_(ss, id, ctx);
  }

  let newId = id;
  if (!id) {
    let highest = 0;
    rows.forEach(function (r) { const m = /^E(\d+)$/.exec(String(r[EX.id])); if (m) highest = Math.max(highest, Number(m[1])); });
    newId = 'E' + String(highest + 1).padStart(2, '0');
  }
  const old = rowIndex > 0 ? rows[rowIndex] : null;
  const values = [newId, name, String(p.muscleGroup), p.type,
    warmUp ? (old ? old[EX.repsMin] : '') : p.repsMin, warmUp ? (old ? old[EX.repsMax] : '') : p.repsMax,
    p.increment, p.weightType, active ? VALUE.active : 'nein'];
  const row = rowIndex > 0 ? rowIndex + 1 : sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, values.length).setValues([values]);
  sheet.getRange(row, columns.note).setValue(String(p.note || '').trim());
  sheet.getRange(row, columns.barWeight).setValue(bar);

  refreshExerciseList_(ss);
  // a renamed exercise: the shown name in the day sheets follows (the ID in the hidden column stays)
  const fresh = loadContext_(ss);
  daySheets_(ss).forEach(function (day) { writeDaySlots_(day, readDaySlots_(day, fresh), fresh); });
  return { ok: true, data: getAnalysis_() };
}

/**
 * Deletes an exercise from sheet "Übungen" and from every day plan. Payload { id }.
 * Only for an exercise without trainings in the log (has_log otherwise): the log is never changed.
 */
function deleteExercise_(p) {
  const ss = SpreadsheetApp.getActive();
  const id = String(p.id || '');
  const sheet = ss.getSheetByName(SHEET.exercises);
  const rows = sheet.getDataRange().getValues();
  const rowIndex = rows.findIndex(function (r, i) { return i > 0 && String(r[EX.id]) === id; });
  if (!id || rowIndex < 0) return { ok: false, error: 'unknown_exercise', detail: id };
  const logged = readLog_(ss).filter(function (r) { return String(r[LOG.exerciseId]) === id; }).length;
  if (logged) return { ok: false, error: 'has_log', detail: String(logged) };
  removeFromDays_(ss, id, loadContext_(ss));
  sheet.deleteRow(rowIndex + 1);
  refreshExerciseList_(ss);
  return { ok: true, data: getAnalysis_() };
}

/**
 * Writes sheet "Muskelgruppen" as a whole. Payload { groups: [{ original (name before, empty for a new group),
 * name, setsMin, setsMax (null = no target) }] } in the wanted order. A group that is not in the list is deleted,
 * but only if no exercise uses it (group_in_use otherwise). A renamed group keeps its hidden ID, so
 * syncMuscleGroups_ renames it in "Übungen" too; the log keeps the group as it was saved.
 */
function saveMuscleGroups_(p) {
  const ss = SpreadsheetApp.getActive();
  ensureMuscleGroups_(ss);                          // sheet exists, every row has an ID, known names are current
  const sheet = ss.getSheetByName(SHEET.muscleGroups);
  const current = muscleGroupValues_(sheet).filter(function (r) { return String(r[MG.name]).trim() !== ''; });
  const idByName = {};
  current.forEach(function (r) { idByName[String(r[MG.name])] = String(r[MG.id]); });
  const input = Array.isArray(p.groups) ? p.groups : [];

  const names = [];
  const targets = function (n) { return n === null || n === undefined || n === '' || (typeof n === 'number' && Math.floor(n) === n && n >= 0 && n <= GROUP_SETS_MAX); };
  for (let i = 0; i < input.length; i++) {
    const g = input[i] || {};
    const name = String(g.name || '').trim();
    if (!name || name.length > NAME_LIMITS.muscleGroup) return { ok: false, error: 'invalid_group', detail: name || '(leer)' };
    if (names.indexOf(name.toLowerCase()) >= 0) return { ok: false, error: 'group_exists', detail: name };
    names.push(name.toLowerCase());
    if (g.original && !(String(g.original) in idByName)) return { ok: false, error: 'invalid_group', detail: String(g.original) };
    if (!targets(g.setsMin) || !targets(g.setsMax)) return { ok: false, error: 'invalid_group', detail: name };
    if (typeof g.setsMin === 'number' && typeof g.setsMax === 'number' && g.setsMax < g.setsMin) return { ok: false, error: 'invalid_group', detail: name };
  }
  const kept = input.map(function (g) { return String(g.original || ''); });
  const used = {};
  ss.getSheetByName(SHEET.exercises).getDataRange().getValues().slice(1).forEach(function (r) {
    if (r[EX.id]) used[String(r[EX.muscleGroup])] = (used[String(r[EX.muscleGroup])] || 0) + 1;
  });
  const removed = Object.keys(idByName).filter(function (name) { return kept.indexOf(name) < 0; });
  const busy = removed.filter(function (name) { return used[name]; });
  if (busy.length) return { ok: false, error: 'group_in_use', detail: busy.join(', ') };

  const values = input.map(function (g) {
    const number = function (n) { return typeof n === 'number' ? n : ''; };
    return [String(g.name).trim(), number(g.setsMin), number(g.setsMax), g.original ? idByName[String(g.original)] : ''];
  });
  const oldCount = Math.max(sheet.getLastRow() - 1, 0);
  if (oldCount) sheet.getRange(2, 1, oldCount, MG_HEADER.length).clearContent();
  if (values.length) sheet.getRange(2, 1, values.length, MG_HEADER.length).setValues(values);
  syncMuscleGroups_(ss);                            // new IDs, and renamed groups follow in "Übungen"
  refreshExerciseList_(ss);
  return { ok: true, data: getAnalysis_() };
}

// ===== Helpers =================================================================
function readExerciseRows_(ss) {
  const sheet = ss.getSheetByName(SHEET.exercises);
  const values = sheet.getDataRange().getValues();
  const header = values[0].map(String);
  const noteCol = header.indexOf(EXTRA_EXERCISE_COLUMNS.note);
  const barCol = header.indexOf(EXTRA_EXERCISE_COLUMNS.barWeight);
  return values.slice(1).filter(function (r) { return r[EX.id] && r[EX.name]; }).map(function (r) {
    const bar = barCol >= 0 ? r[barCol] : '';
    return {
      id: String(r[EX.id]), name: String(r[EX.name]), muscleGroup: String(r[EX.muscleGroup]),
      type: String(r[EX.type]), repsMin: Number(r[EX.repsMin]) || 0, repsMax: Number(r[EX.repsMax]) || 0,
      increment: Number(r[EX.increment]) || 0, weightType: String(r[EX.weightType]),
      active: r[EX.active] === VALUE.active,
      note: noteCol >= 0 ? String(r[noteCol] || '') : '',
      barWeight: bar === '' || bar === null ? null : Number(bar),
    };
  });
}

/** Adds the two extra columns at the end of "Übungen" if they are missing; never touches existing data. */
function ensureExerciseColumns_(ss) {
  const sheet = ss.getSheetByName(SHEET.exercises);
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const result = {};
  ['note', 'barWeight'].forEach(function (key) {
    let index = header.indexOf(EXTRA_EXERCISE_COLUMNS[key]);
    if (index < 0) {
      index = header.length;
      sheet.getRange(1, index + 1).setValue(EXTRA_EXERCISE_COLUMNS[key]);
      header.push(EXTRA_EXERCISE_COLUMNS[key]);
    }
    result[key] = index + 1;
  });
  return result;
}

/** Creates sheet "Einstellungen" and adds every missing setting with its default; never changes existing values. */
function ensureSettings_(ss) {
  let sheet = ss.getSheetByName(SHEET.settings);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET.settings);
    sheet.getRange(1, 1, 1, 3).setValues([['Einstellung', 'Wert', 'Erklärung']]).setFontWeight('bold');
    sheet.setColumnWidth(1, 260);
    sheet.setColumnWidth(3, 520);
  }
  const labels = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues()
    .map(function (r) { return String(r[0]).trim(); });
  SETTINGS.forEach(function (setting) {
    let row = labels.indexOf(setting.label) + 1;
    if (!row) {
      row = sheet.getLastRow() + 1;
      sheet.getRange(row, 1, 1, 3).setValues([[setting.label, setting.value, setting.help]]);
      sheet.getRange(row, 3).setWrap(true);
    }
    if (setting.options) {                     // yes/no settings get a dropdown (also on existing rows)
      sheet.getRange(row, 2).setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(setting.options, true).setAllowInvalid(false).build());
    }
  });
}

/** All settings with label, help, limits and current value, so the app can show and edit them (since 1.9.0). */
function settingsList_(values) {
  return SETTINGS.map(function (s) {
    const item = { key: s.key, label: s.label, help: s.help, value: values[s.key] };
    if (s.options) item.options = s.options;
    else { item.min = s.min; item.max = s.max; item.step = s.step; }
    return item;
  });
}

/**
 * Writes settings from the app into sheet "Einstellungen" (since 1.9.0).
 * Payload { values: { key: value } }; every value is checked against its limits, nothing is written on an error.
 */
function updateSettings_(payload) {
  const values = payload && payload.values;
  if (!values || typeof values !== 'object') return { ok: false, error: 'invalid_setting' };
  const checked = [];
  for (const key in values) {
    const setting = SETTINGS.filter(function (s) { return s.key === key; })[0];
    if (!setting) return { ok: false, error: 'invalid_setting', detail: key };
    let value = values[key];
    if (setting.options) {
      value = String(value).trim().toLowerCase();
      if (setting.options.indexOf(value) < 0) return { ok: false, error: 'invalid_setting', detail: setting.label };
    } else {
      if (typeof value !== 'number' || !isFinite(value)) return { ok: false, error: 'invalid_setting', detail: setting.label };
      value = Math.round(value / setting.step) * setting.step;
      value = Math.round(value * 1000) / 1000;                 // no 0.30000000000000004
      if (value < setting.min || value > setting.max) return { ok: false, error: 'invalid_setting', detail: setting.label };
    }
    checked.push({ setting: setting, value: value });
  }
  const ss = SpreadsheetApp.getActive();
  ensureSettings_(ss);
  const sheet = ss.getSheetByName(SHEET.settings);
  const labels = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).trim(); });
  checked.forEach(function (c) { sheet.getRange(labels.indexOf(c.setting.label) + 1, 2).setValue(c.value); });
  return { ok: true, data: { state: getState_() } };
}

/** Settings from sheet "Einstellungen"; a missing or invalid value falls back to its default. */
function readSettings_(ss) {
  const result = {};
  SETTINGS.forEach(function (setting) { result[setting.key] = setting.value; });
  const sheet = ss.getSheetByName(SHEET.settings);
  if (!sheet || sheet.getLastRow() < 1) return result;
  sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues().forEach(function (row) {
    const setting = SETTINGS.filter(function (s) { return s.label === String(row[0]).trim(); })[0];
    if (!setting || row[1] === '' || row[1] === null) return;
    if (setting.options) {
      const text = String(row[1]).trim().toLowerCase();
      if (setting.options.indexOf(text) >= 0) result[setting.key] = text;
      return;
    }
    const value = Number(row[1]);
    if (value >= setting.min && value <= setting.max) result[setting.key] = value;
  });
  return result;
}

/** Body values from sheet "Körper", oldest first: [{ date, weight, waist }], empty values as null. */
function readBody_(ss) {
  const sheet = ss.getSheetByName(SHEET.body);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const tz = ss.getSpreadsheetTimeZone();
  const number = function (value) { return typeof value === 'number' && value > 0 ? value : null; };
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues()
    .filter(function (r) { return r[BODY.date] instanceof Date && (number(r[BODY.weight]) || number(r[BODY.waist])); })
    .map(function (r) {
      return { date: Utilities.formatDate(r[BODY.date], tz, 'yyyy-MM-dd'),
        weight: number(r[BODY.weight]), waist: number(r[BODY.waist]) };
    })
    .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}

/** true if a log row belongs to the training of this date (yyyy-MM-dd) and day. */
function isTrainingRow_(r, dateKey, day, tz) {
  return r[LOG.date] instanceof Date && String(r[LOG.day]) === String(day) &&
    Utilities.formatDate(r[LOG.date], tz, 'yyyy-MM-dd') === String(dateKey);
}


function wasClientIdSaved_(clientId) {
  const stored = PropertiesService.getScriptProperties().getProperty(CLIENT_IDS_PROPERTY);
  return (stored ? JSON.parse(stored) : []).indexOf(clientId) >= 0;
}

function rememberClientId_(clientId) {
  const properties = PropertiesService.getScriptProperties();
  const stored = properties.getProperty(CLIENT_IDS_PROPERTY);
  const ids = (stored ? JSON.parse(stored) : []).concat([clientId]).slice(-CLIENT_IDS_KEPT);
  properties.setProperty(CLIENT_IDS_PROPERTY, JSON.stringify(ids));
}

function parseIsoDate_(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function isValidKey_(key) {
  const stored = PropertiesService.getScriptProperties().getProperty(KEY_PROPERTY);
  return Boolean(stored) && typeof key === 'string' && key === stored;
}

function withLock_(fn) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) return { ok: false, error: 'busy' };
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function reply_(body, started) {
  if (started) body.ms = Date.now() - started;
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
