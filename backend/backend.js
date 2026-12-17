(function () {

function uuid() { return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)); }
const K = [], H0 = [];
(function () { const frac = x => ((x - Math.floor(x)) * 4294967296) | 0; for (let p = 2; K.length < 64; p++) { let ok = true; for (let i = 2; i * i <= p; i++) if (p % i === 0) ok = false; if (ok) { if (H0.length < 8) H0.push(frac(Math.sqrt(p))); K.push(frac(Math.cbrt(p))); } } })();
function sha256(s) {
  const b = [...new TextEncoder().encode(s)], bits = b.length * 8, H = H0.slice(); b.push(128); while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(Math.floor(bits / 2 ** (8 * i)) & 255);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w = []; for (let i = 0; i < 64; i++) w[i] = i < 16 ? (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3]
      : (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
    let [a, c, d, e, f, g, h, k] = H;
    for (let i = 0; i < 64; i++) { const t1 = (k + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0; k = h; h = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0; }
    [a, c, d, e, f, g, h, k].forEach((v, i) => (H[i] = (H[i] + v) | 0));
  }
  return H.flatMap(v => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
}

const EXPORTS = ['doGet', 'doPost', 'setup', 'processQueue', 'addOrganizer_', 'removeOrganizer_', 'settings_', 'setSetting_', 'table_', 'buildEmail_', 'previewEmails'];

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = n => String(n).padStart(2, '0');
function formatDate(d, tz, f) {
  const map = { yyyy: d.getFullYear(), MMMM: MONTHS[d.getMonth()], MMM: MONTHS[d.getMonth()].slice(0, 3), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()), d: d.getDate(),
    EEEE: DAYS[d.getDay()], EEE: DAYS[d.getDay()].slice(0, 3), HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()) };
  return f.replace(/yyyy|MMMM|MMM|MM|dd|EEEE|EEE|HH|mm|ss|d/g, t => map[t]);
}

window.HM_MAKE_SIM = function make(opts = {}) {
  class Sheet {
    constructor(name, rows) { this.name = name; this.rows = rows || []; }
    getName() { return this.name; }
    getDataRange() { return { getValues: () => this.rows.map(r => r.slice()) }; }
    getLastRow() { return this.rows.length; }
    getLastColumn() { return Math.max(0, ...this.rows.map(r => r.length)); }
    getRange(r, c, nr = 1, nc = 1) {
      const sh = this;
      const ensure = (i) => { while (sh.rows.length < i) sh.rows.push([]); };
      return {
        getValues: () => { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push((sh.rows[r - 1 + i] || [])[c - 1 + j] ?? ''); out.push(row); } return out; },
        getValue: () => (sh.rows[r - 1] || [])[c - 1] ?? '',
        setValue(v) { ensure(r); sh.rows[r - 1][c - 1] = v; sim.dirty = true; return this; },
        setValues(vs) {
          if (vs.length !== nr || vs.some(x => x.length !== nc)) throw new Error('setValues size mismatch: range ' + nr + 'x' + nc + ' vs data ' + vs.length + 'x' + (vs[0] || []).length);
          vs.forEach((row, i) => row.forEach((v, j) => { ensure(r + i); sh.rows[r - 1 + i][c - 1 + j] = v; })); sim.dirty = true; return this;
        },
        setFontWeight() { return this; }, setNumberFormat() { return this; },
      };
    }
    setFrozenRows() {}
  }
  const sheets = {};
  const ss = {
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = new Sheet(n, [])),
    deleteSheet: s => { delete sheets[s.name]; },
    getSheets: () => Object.values(sheets),
    getSpreadsheetTimeZone: () => 'America/Los_Angeles',
  };
  const cache = {}, props = {}, mail = [], triggers = [];
  const sim = {
    now: opts.now ? new Date(opts.now).getTime() : null, // null = real clock
    quota: opts.quota ?? 100, sheets, cache, props, mail, triggers, dirty: false,
    me: 'ministry@example.com',
  };
  const clock = () => (sim.now == null ? Date.now() : sim.now);
  const env = {
    SpreadsheetApp: { getActive: () => ss, getActiveSpreadsheet: () => ss, flush() {}, getUi: () => { throw new Error('No UI in the simulator'); } },
    CacheService: { getScriptCache: () => ({
      get: k => { const e = cache[k]; if (!e) return null; if (e.exp < clock()) { delete cache[k]; return null; } return e.v; },
      put: (k, v, ttl) => { cache[k] = { v: String(v), exp: clock() + (ttl || 600) * 1000 }; },
      remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); sim.dirty = true; } }) },
    Utilities: {
      formatDate,
      parseDate: (s) => { const [d, t] = s.split(' '); const [y, mo, da] = d.split('-').map(Number); const [h, mi] = (t || '0:0').split(':').map(Number); return new Date(y, mo - 1, da, h, mi); },
      computeDigest: (alg, s) => sha256(String(s)).map(b => (b > 127 ? b - 256 : b)), // Apps Script gives signed bytes
      DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 1 },
      getUuid: uuid, sleep() {},
    },
    ContentService: { createTextOutput: s => ({ text: s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    MailApp: {
      sendEmail: m => {
        if (sim.quota <= 0) throw new Error('Service invoked too many times for one day: email.');
        if (typeof m !== 'object' || !m.to || String(m.to).includes(',')) throw new Error('Simulator: every email must have exactly one recipient');
        sim.quota--; mail.push(Object.assign({ at: new Date(clock()).toISOString() }, m)); sim.dirty = true;
      },
      getRemainingDailyQuota: () => sim.quota,
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => sim.me }), getActiveUser: () => ({ getEmail: () => sim.me }) },
    ScriptApp: {
      getProjectTriggers: () => triggers.map(h => ({ getHandlerFunction: () => h })),
      newTrigger: h => { const b = { timeBased: () => b, everyHours: () => b, create: () => { triggers.push(h); } }; return b; },
    },
    console: { log() {}, warn: (...a) => { if (opts.verbose) console.warn(...a); } },
  };
  const names = Object.keys(env);
  const FakeDate = new Proxy(Date, { construct: (T, a) => (a.length ? new T(...a) : new T(clock())), get: (T, p) => (p === 'now' ? clock : T[p]), apply: (T) => new T(clock()).toString() });
  const api = (function (SpreadsheetApp, CacheService, LockService, PropertiesService, Utilities, ContentService, MailApp, Session, ScriptApp, console, Date) {

const SHEETS_ = {
  players:   { name: 'Players',    headers: ['Player ID', 'Signed Up', 'Name', 'Email', 'Phone', 'Status', 'Status Changed', 'Notes', 'Token', 'Source'] },
  runs:      { name: 'Runs',       headers: ['Run ID', 'Date', 'Start', 'End', 'Place', 'Address', 'Details', 'Court', 'Max Players', 'Status', 'Created'], text: ['Date', 'Start', 'End'] },
  responses: { name: 'Responses',  headers: ['Run ID', 'Player ID', 'Name', 'Email', 'Invited At', 'Answer', 'Answered At', 'Answered By', 'Here', 'Checked In At', 'Checked In By'] },
  queue:     { name: 'Mail Queue', headers: ['Queued At', 'Kind', 'Run ID', 'Player ID', 'Email', 'Note', 'Status', 'Sent At', 'Error'] },
  settings:  { name: 'Settings',   headers: ['Setting', 'Value', 'What it does'] },
};

const DEFAULT_SETTINGS_ = [
  ['Player Cap', 100, 'Most Active players at once. The organizer page will not activate more than this.'],
  ['New Sign-ups Start As', 'Waitlist', '"Waitlist" = leaders choose who joins. "Active if room" = new sign-ups join right away while under the cap.'],
  ['Accepting Sign-ups', 'Yes', '"No" closes the form on the website.'],
  ['Show Spots On Site', 'Yes', 'Show "N of 100 spots filled" on the website.'],
  ['Send Sign-up Email', 'Yes', 'Email each new sign-up a short "you\'re on the list" note.'],
  ['Ministry Name', 'The Hoop Ministry', 'Sender name on emails.'],
  ['Reply-To Email', '', 'Where replies to emails go. Blank = this Google account.'],
  ['Site URL', '', 'The website address, ending in / (the I\'m in / Can\'t make it buttons link here).'],
  ['Emails Kept In Reserve', 5, 'Daily emails held back for sign-up notes, so a big send never uses up the day.'],
];

const STATUSES_ = ['Active', 'Waitlist', 'Inactive'];

function ss_() { return SpreadsheetApp.getActive(); }
function tz_() { return ss_().getSpreadsheetTimeZone() || 'America/Los_Angeles'; }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function clean_(v, max) { return String(v == null ? '' : v).trim().replace(/^[=+\-@]/, "'$&").slice(0, max || 500); } // no formulas from the web
function yes_(v) { return /^(y|yes|true|on|1)$/i.test(String(v).trim()); }
function num_(v, d) { const n = Number(v); return v === '' || v == null || isNaN(n) ? d : n; }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function now_() { return new Date(); }
function stamp_(d) { return Utilities.formatDate(d || now_(), tz_(), 'yyyy-MM-dd HH:mm'); }
function err_(msg, code) { const e = new Error(msg); e.code = code; return e; }
function firstName_(name) { return String(name || '').trim().split(/\s+/)[0] || 'friend'; }

function sheet_(key) {
  const def = SHEETS_[key], ss = ss_();
  let sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    (def.text || []).forEach(h => sh.getRange(1, def.headers.indexOf(h) + 1, 1000, 1).setNumberFormat('@'));
  }
  return sh;
}

function table_(key) {
  const def = SHEETS_[key], sh = sheet_(key);
  const vals = sh.getDataRange().getValues();
  const headers = (vals[0] || []).map(h => String(h).trim());
  def.headers.forEach(h => {
    if (headers.indexOf(h) < 0) {
      headers.push(h);
      sh.getRange(1, headers.length).setValue(h).setFontWeight('bold');
    }
  });
  const col = {}; headers.forEach((h, i) => { if (h) col[h] = i + 1; });
  const rows = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    if (r.every(v => v === '' || v == null)) continue;
    const o = { _row: i + 1 };
    headers.forEach((h, j) => { if (h) o[h] = r[j] === undefined ? '' : r[j]; });
    rows.push(o);
  }
  return { sh, col, rows, width: headers.length, headers };
}
function setCells_(t, rowNum, obj) { Object.keys(obj).forEach(k => { if (t.col[k]) t.sh.getRange(rowNum, t.col[k]).setValue(obj[k]); }); }
function appendObjs_(t, objs) {
  if (!objs.length) return;
  const start = Math.max(t.sh.getLastRow(), 1) + 1;
  const data = objs.map(o => t.headers.map(h => (h && o[h] !== undefined ? o[h] : '')));
  t.sh.getRange(start, 1, data.length, t.headers.length).setValues(data);
}

function settings_() {
  const t = table_('settings'), out = {}, have = {};
  t.rows.forEach(r => { out[String(r.Setting).trim()] = r.Value; have[String(r.Setting).trim()] = true; });
  const missing = DEFAULT_SETTINGS_.filter(d => !have[d[0]]);
  if (missing.length) appendObjs_(t, missing.map(d => ({ Setting: d[0], Value: d[1], 'What it does': d[2] })));
  missing.forEach(d => { out[d[0]] = d[1]; });
  return out;
}
function setSetting_(name, value) {
  settings_();
  const t = table_('settings'), r = t.rows.find(x => String(x.Setting).trim() === name);
  if (r) setCells_(t, r._row, { Value: value });
}
function cap_(s) { return Math.max(0, Math.floor(num_(s['Player Cap'], 100))); }
function siteUrl_(s) {
  let u = String(s['Site URL'] || '').trim();
  if (!u) throw err_('Set "Site URL" on the Settings tab first (the website address), so the email buttons know where to go.', 'nosite');
  if (!/\/$/.test(u)) u += '/';
  return u;
}

function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v || '').trim(), m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) || s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return s;
  return m[1].length === 4 ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
}
function timeKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  const s = String(v || '').trim(), m = s.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!m) return '';
  let h = Number(m[1]);
  if (m[3]) { const pm = /pm/i.test(m[3]); if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
  return String(h).padStart(2, '0') + ':' + m[2];
}
function runStart_(r) {
  const d = dateKey_(r.Date), t = timeKey_(r.Start) || '00:00';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return Utilities.parseDate(d + ' ' + t, tz_(), 'yyyy-MM-dd HH:mm');
}
function nice12_(hhmm) {
  if (!hhmm) return '';
  let [h, m] = hhmm.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return h + ':' + String(m).padStart(2, '0') + ' ' + ap;
}
function court_(v) { v = String(v || ''); return /half/i.test(v) ? 'Half court' : /full/i.test(v) ? 'Full court' : ''; }
function runWhen_(r) {
  const d = dateKey_(r.Date), st = timeKey_(r.Start), en = timeKey_(r.End);
  let day = d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const dt = Utilities.parseDate(d + ' 12:00', tz_(), 'yyyy-MM-dd HH:mm');
    day = Utilities.formatDate(dt, tz_(), 'EEE, MMM d');
  }
  if (!st) return day;
  return day + ' · ' + nice12_(st) + (en ? '–' + nice12_(en) : '');
}
function runShort_(r) { // "Sun, Dec 6 at 6:30 PM" for subject lines
  const w = runWhen_(r).split(' · '), st = timeKey_(r.Start);
  return w[0] + (st ? ' at ' + nice12_(st) : '');
}
function runPublic_(r) {
  return {
    id: String(r['Run ID']), date: dateKey_(r.Date), start: timeKey_(r.Start), end: timeKey_(r.End),
    when: runWhen_(r), place: String(r.Place || ''), address: String(r.Address || ''), details: String(r.Details || ''), court: court_(r.Court),
    max: Math.max(0, Math.floor(num_(r['Max Players'], 0))), status: String(r.Status || 'Open'),
  };
}
function runOver_(r) { const s = runStart_(r); return !!s && now_().getTime() >= s.getTime(); }

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'status') return json_(publicStatus_());
    return json_({ ok: true, service: 'The Hoop Ministry' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (_) {}
  try {
    switch (body.action) {
      case 'signup': return json_(signup_(body));
      case 'rsvp':   return json_(rsvp_(body));
      case 'leave':  return json_(leave_(body));
      case 'status': return json_(publicStatus_());
      case 'org':    return json_(organizer_(body));
    }
    throw new Error('Unknown action');
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err), code: err.code });
  }
}

const STATUS_KEY_ = 'pub_status_v1';
function bustStatus_() { try { CacheService.getScriptCache().remove(STATUS_KEY_); } catch (_) {} }
function publicStatus_() {
  const cache = CacheService.getScriptCache(), hit = cache.get(STATUS_KEY_);
  if (hit) return JSON.parse(hit);
  const s = settings_(), cap = cap_(s);
  const active = table_('players').rows.filter(p => p.Status === 'Active').length;
  const out = {
    ok: true, accepting: yes_(s['Accepting Sign-ups']), showSpots: yes_(s['Show Spots On Site']),
    cap, active: Math.min(active, cap), open: Math.max(0, cap - active),
    mode: /active/i.test(String(s['New Sign-ups Start As'])) ? 'auto' : 'waitlist',
    nextRun: nextRunPublic_(),
  };
  cache.put(STATUS_KEY_, JSON.stringify(out), 60);
  return out;
}

function nextRunPublic_() {
  const next = table_('runs').rows
    .filter(r => !/cancel/i.test(String(r.Status || '')) && dateKey_(r.Date) && !runOver_(r))
    .sort((a, b) => (dateKey_(a.Date) + timeKey_(a.Start)).localeCompare(dateKey_(b.Date) + timeKey_(b.Start)))[0];
  return next ? { date: dateKey_(next.Date), start: timeKey_(next.Start), end: timeKey_(next.End), place: String(next.Place || ''), court: court_(next.Court) } : null;
}

const LINKY_ = /(https?:\/\/|www\.|\.(com|net|org|ru|xyz|top|info)\b|<a\s)/i;
function looksLikeBot_(d) {
  const t = d.t == null ? null : Number(d.t);
  if (t != null && t < 3000) return true;                 // sent within 3 s of opening the page
  if (d.hm_hp_note && (t == null || t < 20000)) return true; // hidden box filled AND rushed
  return false;
}
function emailOk_(v) { return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(v) && v.length <= 120; }
function phoneDigits_(v) { let d = String(v || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d; }
function phoneNice_(d) { return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d; }

function signup_(d) {
  if (looksLikeBot_(d)) { console.warn('Dropped sign-up as spam: hiddenBox=' + !!d.hm_hp_note + ' secondsOpen=' + (d.t == null ? '?' : Math.round(d.t / 1000))); return { ok: true, status: 'Waitlist' }; }
  const s = settings_();
  if (!yes_(s['Accepting Sign-ups'])) return { ok: false, error: 'Sign-ups are closed right now. Follow us on Instagram for updates.' };
  const name = String(d.name || '').trim().replace(/\s+/g, ' ');
  const email = String(d.email || '').trim().toLowerCase();
  const phone = phoneDigits_(d.phone);
  if (name.length < 2 || name.length > 80) return { ok: false, error: 'Please fill in your name.' };
  if (LINKY_.test(name)) return { ok: false, error: 'Please remove any web links from your name.' };
  if (!emailOk_(email)) return { ok: false, error: 'Please enter a valid email address. Run invites go there.' };
  if (phone.length !== 10) return { ok: false, error: 'Please enter a 10-digit phone number.' };

  const cache = CacheService.getScriptCache();
  const mine = Number(cache.get('su_' + email) || 0), all = Number(cache.get('su_all') || 0);
  if (mine >= 3 || all >= 60) return { ok: false, error: 'Lots of sign-ups right now. Please try again in a few minutes.' };
  cache.put('su_' + email, String(mine + 1), 600); cache.put('su_all', String(all + 1), 600);

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let result, player;
  try {
    const t = table_('players');
    const existing = t.rows.find(p => String(p.Email).trim().toLowerCase() === email);
    if (existing && existing.Status !== 'Inactive') return { ok: true, already: true };
    const cap = cap_(s), active = t.rows.filter(p => p.Status === 'Active').length;
    const auto = /active/i.test(String(s['New Sign-ups Start As']));
    const status = auto && active < cap ? 'Active' : 'Waitlist';
    if (existing) { // came back after leaving
      setCells_(t, existing._row, { Status: status, 'Status Changed': stamp_(), Name: clean_(name, 80), Phone: phoneNice_(phone),
        Notes: clean_((existing.Notes ? existing.Notes + ' · ' : '') + 'Signed up again ' + stamp_(), 1000) });
      player = Object.assign({}, existing, { Status: status, Name: name });
    } else {
      player = {
        'Player ID': nextId_(t.rows, 'Player ID', 'P'), 'Signed Up': stamp_(), Name: clean_(name, 80), Email: clean_(email, 120),
        Phone: phoneNice_(phone), Status: status, 'Status Changed': stamp_(), Notes: '', Token: newToken_(), Source: 'Website',
      };
      appendObjs_(t, [player]);
    }
    result = { ok: true, status };
  } finally { lock.releaseLock(); }
  bustStatus_();
  if (yes_(s['Send Sign-up Email'])) {
    try { sendNow_('welcome', player, null, '', s); } catch (e) { console.warn('Sign-up email not sent: ' + e.message); }
  }
  return result;
}

function nextId_(rows, col, prefix) {
  let max = 0;
  rows.forEach(r => { const m = String(r[col] || '').match(/(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  return prefix + String(max + 1).padStart(4, '0');
}
function newToken_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }
function playerByToken_(tok) {
  tok = String(tok || '').replace(/[^a-f0-9]/gi, '');
  if (tok.length < 24) return null;
  return table_('players').rows.find(p => String(p.Token) === tok) || null;
}

function rsvp_(d) {
  const player = playerByToken_(d.t);
  if (!player) return { ok: false, error: 'This link isn\'t working anymore. Reply to the email and a leader will sort it out.' };
  if (player.Status === 'Inactive') return { ok: false, error: 'You\'re no longer on the list. Sign up again on our website to get back in.' };
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(d.run || ''));
  if (!run) return { ok: false, error: 'We couldn\'t find that run. It may have been removed.' };
  const pub = runPublic_(run), first = firstName_(player.Name);
  if (pub.status === 'Cancelled') return { ok: false, cancelled: true, run: pub, first, error: 'This run was cancelled.' };
  if (runOver_(run)) return { ok: false, closed: true, run: pub, first, error: 'This run has already started, so answers are closed.' };

  const want = d.a === 'in' ? 'In' : d.a === 'out' ? 'Out' : '';
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let answer, promoted = null, counts;
  try {
    const t = table_('responses');
    const mineRows = t.rows.filter(r => String(r['Run ID']) === pub.id);
    const row = mineRows.find(r => String(r['Player ID']) === String(player['Player ID']));
    answer = row ? String(row.Answer || 'Pending') : 'Pending';
    if (want) {
      let next = want;
      if (want === 'In' && answer !== 'In' && pub.max > 0) {
        const ins = mineRows.filter(r => r.Answer === 'In' && r !== row).length;
        if (ins >= pub.max) next = 'Standby';
      }
      if (want === 'In' && answer === 'Standby') next = 'Standby'; // keep their place in line
      if (row) setCells_(t, row._row, { Answer: next, 'Answered At': stamp_(), 'Answered By': 'Player' });
      else appendObjs_(t, [{ 'Run ID': pub.id, 'Player ID': player['Player ID'], Name: player.Name, Email: player.Email, 'Invited At': '', Answer: next, 'Answered At': stamp_(), 'Answered By': 'Player' }]);
      if (answer === 'In' && next === 'Out' && pub.max > 0) promoted = promoteStandby_(t, pub);
      answer = next;
    }
    counts = countAnswers_(table_('responses').rows.filter(r => String(r['Run ID']) === pub.id));
  } finally { lock.releaseLock(); }
  if (promoted) { try { enqueue_([{ kind: 'spot', runId: pub.id, player: promoted }]); processQueue(); } catch (e) { console.warn(e.message); } }
  return { ok: true, run: pub, first, answer, inCount: counts.In, max: pub.max };
}

function promoteStandby_(t, pub) {
  const fresh = table_('responses').rows.filter(r => String(r['Run ID']) === pub.id);
  if (fresh.filter(r => r.Answer === 'In').length >= pub.max) return null;
  const next = fresh.filter(r => r.Answer === 'Standby').sort((a, b) => String(a['Answered At']).localeCompare(String(b['Answered At'])))[0];
  if (!next) return null;
  setCells_(t, next._row, { Answer: 'In', 'Answered At': stamp_(), 'Answered By': 'Moved up from standby' });
  return table_('players').rows.find(p => String(p['Player ID']) === String(next['Player ID'])) || null;
}
function isHere_(r) { return /^(yes|y|true|x|here|1)$/i.test(String(r.Here == null ? '' : r.Here).trim()); }
function checkInOpen_(run) { return String(run.Status) !== 'Cancelled' && !!dateKey_(run.Date) && dateKey_(run.Date) <= Utilities.formatDate(now_(), tz_(), 'yyyy-MM-dd'); }
function countAnswers_(rows) {
  const c = { In: 0, Out: 0, Standby: 0, Pending: 0 };
  rows.forEach(r => { const a = String(r.Answer || 'Pending'); c[a in c ? a : 'Pending']++; });
  return c;
}

function leave_(d) {
  const player = playerByToken_(d.t);
  if (!player) return { ok: false, error: 'This link isn\'t working anymore. Reply to any of our emails and we\'ll take you off.' };
  if (!d.confirm) return { ok: true, first: firstName_(player.Name), status: player.Status };
  const t = table_('players'), row = t.rows.find(p => p._row === player._row);
  setCells_(t, row._row, { Status: 'Inactive', 'Status Changed': stamp_(), Notes: clean_((row.Notes ? row.Notes + ' · ' : '') + 'Left via email link ' + stamp_(), 1000) });
  bustStatus_();
  return { ok: true, left: true, first: firstName_(player.Name) };
}

function setup() {
  Object.keys(SHEETS_).forEach(k => table_(k));
  settings_();
  const filled = fillMissing_();
  const ss = ss_(), first = ss.getSheets()[0];
  if (first && /^Sheet1$/i.test(first.getName()) && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  const has = ScriptApp.getProjectTriggers().some(tr => tr.getHandlerFunction() === 'processQueue');
  if (!has) ScriptApp.newTrigger('processQueue').timeBased().everyHours(1).create();
  return 'Ready' + (filled ? ' (filled in ' + filled + ' pasted players)' : '');
}

function fillMissing_() {
  const t = table_('players');
  let n = 0;
  t.rows.forEach(p => {
    const fix = {};
    if (!String(p['Player ID']).trim()) { fix['Player ID'] = nextId_(t.rows, 'Player ID', 'P'); p['Player ID'] = fix['Player ID']; }
    if (!String(p.Token).trim()) fix.Token = newToken_();
    if (STATUSES_.indexOf(String(p.Status)) < 0) fix.Status = 'Waitlist';
    if (p.Email && String(p.Email) !== String(p.Email).trim().toLowerCase()) fix.Email = String(p.Email).trim().toLowerCase();
    if (Object.keys(fix).length) { setCells_(t, p._row, fix); n++; }
  });
  if (n) bustStatus_();
  return n;
}

;

const BRAND_ = { ink: '#14161c', court: '#e8682a', cream: '#f7f1e6', muted: '#6b6f7a', line: '#e6e0d4', go: '#1f8a4c' };
const VERSE_ = 'Let your light shine before others, that they may see your good deeds and glorify your Father in heaven. (Matthew 5:16)';

const KINDS_ = {
  welcome:   { subject: (p, r, s) => p.Status === 'Active' ? 'You\'re in: welcome to ' + s['Ministry Name'] : 'You\'re on the waitlist for ' + s['Ministry Name'] },
  activated: { subject: (p, r, s) => 'A spot opened: welcome to ' + s['Ministry Name'] },
  invite:    { subject: (p, r) => 'Hoop run ' + runShort_(r) + ': are you in?' },
  reminder:  { subject: (p, r) => 'Reminder: are you in for ' + runShort_(r) + '?' },
  spot:      { subject: (p, r) => 'You\'re in: a spot opened for ' + runShort_(r) },
  cancel:    { subject: (p, r) => 'Cancelled: hoop run ' + runShort_(r) },
};

function mapsUrl_(address) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address); }

function runCardHtml_(r) {
  const row = (label, val) => val ? '<tr><td style="padding:6px 14px 6px 0;color:' + BRAND_.muted + ';font-size:13px;vertical-align:top;white-space:nowrap">' + label + '</td><td style="padding:6px 0;font-size:15px;color:' + BRAND_.ink + '">' + val + '</td></tr>' : '';
  const where = esc_(r.Place || '') + (r.Address ? '<br><a href="' + esc_(mapsUrl_(r.Address)) + '" style="color:' + BRAND_.court + '">' + esc_(r.Address) + '</a>' : '');
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:' + BRAND_.cream + ';border-radius:12px;padding:14px 18px;margin:18px 0">' +
    '<tr><td><table role="presentation" cellpadding="0" cellspacing="0">' +
    row('When', esc_(runWhen_(r))) + row('Where', where) + row('Game', esc_(court_(r.Court))) + row('Details', esc_(r.Details || '').replace(/\n/g, '<br>')) +
    '</table></td></tr></table>';
}
function buttonsHtml_(inUrl, outUrl) {
  const b = (href, label, bg, fg, border) => '<td style="padding:0 6px 8px 0"><a href="' + esc_(href) + '" style="display:inline-block;padding:14px 26px;border-radius:999px;background:' + bg + ';color:' + fg + ';font-weight:700;font-size:16px;text-decoration:none;border:2px solid ' + border + '">' + label + '</a></td>';
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 4px"><tr>' +
    b(inUrl, '🏀 I\'m in', BRAND_.court, '#ffffff', BRAND_.court) + b(outUrl, 'Can\'t make it', '#ffffff', BRAND_.ink, BRAND_.line) + '</tr></table>';
}

function buildEmail_(kind, p, r, note, s) {
  const name = s['Ministry Name'] || 'The Hoop Ministry';
  const site = siteUrl_(s), tok = encodeURIComponent(p.Token);
  const rsvp = a => site + 'rsvp.html?r=' + encodeURIComponent(r['Run ID']) + '&t=' + tok + '&a=' + a;
  const leaveUrl = site + 'rsvp.html?t=' + tok + '&leave=1';
  const first = esc_(firstName_(p.Name));
  const noteHtml = note ? '<p style="margin:0 0 14px;font-size:15px;line-height:1.55;white-space:pre-line">' + esc_(note) + '</p>' : '';
  let body = '', text = '';
  const tNote = note ? note + '\n\n' : '';
  const tRun = r ? 'When: ' + runWhen_(r) + (r.Place ? '\nWhere: ' + r.Place : '') + (r.Address ? ' (' + r.Address + ')' : '') + (court_(r.Court) ? '\nGame: ' + court_(r.Court) : '') + (r.Details ? '\n' + r.Details : '') + '\n\n' : '';

  if (kind === 'invite' || kind === 'reminder') {
    const lead = kind === 'invite' ? 'We\'re running it back. Can you make this one?' : 'We haven\'t heard from you yet for this run. Tap one so we can plan teams.';
    body = '<p style="margin:0 0 14px;font-size:15px;line-height:1.55">' + lead + '</p>' + noteHtml + runCardHtml_(r) + buttonsHtml_(rsvp('in'), rsvp('out')) +
      '<p style="margin:10px 0 0;font-size:13px;color:' + BRAND_.muted + '">One tap answers. You can change it any time before the run.</p>';
    text = lead + '\n\n' + tNote + tRun + 'I\'m in: ' + rsvp('in') + '\nCan\'t make it: ' + rsvp('out') + '\n';
  } else if (kind === 'spot') {
    body = '<p style="margin:0 0 14px;font-size:15px;line-height:1.55">Good news: someone dropped out, so you\'re moved up from standby. You\'re <b>in</b>.</p>' + runCardHtml_(r) +
      '<p style="margin:0 0 8px;font-size:15px">Can\'t make it after all? <a href="' + esc_(rsvp('out')) + '" style="color:' + BRAND_.court + '">Let us know</a> so the next person gets the spot.</p>';
    text = 'Someone dropped out, so you\'re moved up from standby. You\'re in.\n\n' + tRun + 'Can\'t make it after all? ' + rsvp('out') + '\n';
  } else if (kind === 'cancel') {
    body = '<p style="margin:0 0 14px;font-size:15px;line-height:1.55">Heads up: this run is <b>cancelled</b>.</p>' + noteHtml + runCardHtml_(r) +
      '<p style="margin:0;font-size:15px">We\'ll email you about the next one.</p>';
    text = 'Heads up: this run is cancelled.\n\n' + tNote + tRun + 'We\'ll email you about the next one.\n';
  } else if (kind === 'welcome' || kind === 'activated') {
    const active = kind === 'activated' || p.Status === 'Active';
    const msg = kind === 'activated'
      ? 'A spot opened up and you\'re now part of the community. We\'ll email you before each run with the time and place, plus buttons to tell us if you\'re in.'
      : active
        ? 'Thanks for signing up. You\'re part of the community now. We\'ll email you before each run with the time and place, plus buttons to tell us if you\'re in.'
        : 'Thanks for signing up. To keep runs a good size, the community is limited to ' + cap_(s) + ' players, and leaders open spots each quarter. You\'re on the waitlist, and we\'ll email you as soon as a spot opens.';
    body = '<p style="margin:0 0 14px;font-size:15px;line-height:1.55">' + esc_(msg) + '</p>' + noteHtml;
    text = msg + '\n\n' + tNote;
  }

  const html =
    '<div style="background:#f2efe9;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:' + BRAND_.ink + '">' +
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ' + BRAND_.line + '">' +
    '<div style="background:' + BRAND_.ink + ';padding:18px 24px;color:#ffffff;font-weight:800;letter-spacing:.06em;text-transform:uppercase;font-size:14px">' +
    '<span style="color:' + BRAND_.court + '">●</span>&nbsp; ' + esc_(name) + '</div>' +
    '<div style="padding:24px">' +
    '<p style="margin:0 0 12px;font-size:17px;font-weight:700">Hey ' + first + ',</p>' + body +
    '</div>' +
    '<div style="padding:16px 24px;border-top:1px solid ' + BRAND_.line + ';font-size:12px;line-height:1.5;color:' + BRAND_.muted + '">' +
    '<i>' + esc_(VERSE_) + '</i><br><br>' +
    'You\'re getting this because you signed up with ' + esc_(name) + '. Just reply to reach a leader. ' +
    '<a href="' + esc_(leaveUrl) + '" style="color:' + BRAND_.muted + '">Take me off the list</a>' +
    '</div></div></div>';
  text = 'Hey ' + firstName_(p.Name) + ',\n\n' + text + '\n' + VERSE_ + '\n\nReply to reach a leader. Take me off the list: ' + leaveUrl + '\n';
  return { subject: KINDS_[kind].subject(p, r, s), html, text };
}

function sendNow_(kind, p, r, note, s) {
  s = s || settings_();
  const m = buildEmail_(kind, p, r, note, s);
  const msg = { to: String(p.Email).trim(), subject: m.subject, body: m.text, htmlBody: m.html, name: s['Ministry Name'] || 'The Hoop Ministry' };
  const replyTo = String(s['Reply-To Email'] || '').trim();
  if (replyTo) msg.replyTo = replyTo;
  MailApp.sendEmail(msg);
}

function enqueue_(items) {
  if (!items.length) return 0;
  const t = table_('queue'), at = stamp_();
  appendObjs_(t, items.map(it => ({
    'Queued At': at, Kind: it.kind, 'Run ID': it.runId || '', 'Player ID': it.player['Player ID'], Email: it.player.Email,
    Note: clean_(it.note || '', 2000), Status: 'Queued', 'Sent At': '', Error: '',
  })));
  return items.length;
}

function quotaLeft_() { try { return MailApp.getRemainingDailyQuota(); } catch (_) { return 0; } }

function processQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { sent: 0, failed: 0, skipped: 0, left: -1, busy: true };
  try {
    const s = settings_();
    let budget = quotaLeft_() - Math.max(0, num_(s['Emails Kept In Reserve'], 5));
    const t = table_('queue'), todo = t.rows.filter(q => q.Status === 'Queued');
    if (!todo.length) return { sent: 0, failed: 0, skipped: 0, left: 0 };
    const players = {}, runs = {};
    table_('players').rows.forEach(p => { players[String(p['Player ID'])] = p; });
    table_('runs').rows.forEach(r => { runs[String(r['Run ID'])] = r; });
    const answers = {};
    table_('responses').rows.forEach(a => { answers[a['Run ID'] + '|' + a['Player ID']] = String(a.Answer || 'Pending'); });
    const started = Date.now(), mark = (q, status, error) => {
      t.sh.getRange(q._row, t.col.Status, 1, 3).setValues([[status, status === 'Sent' ? stamp_() : '', error || '']]); // Status, Sent At, Error are side by side
    };
    let sent = 0, failed = 0, skipped = 0;
    for (const q of todo) {
      if (budget <= 0 || Date.now() - started > 4.5 * 60 * 1000) break;
      const p = players[String(q['Player ID'])], r = q['Run ID'] ? runs[String(q['Run ID'])] : null, kind = String(q.Kind);
      let why = '';
      if (!p) why = 'Player not found';
      else if (p.Status === 'Inactive') why = 'Player is inactive';
      else if (q['Run ID'] && !r) why = 'Run not found';
      else if (r && kind !== 'cancel' && String(r.Status) === 'Cancelled') why = 'Run cancelled';
      else if (r && runOver_(r)) why = 'Run already started';
      else if (kind === 'reminder' && answers[q['Run ID'] + '|' + q['Player ID']] !== 'Pending') why = 'Already answered';
      if (why) { mark(q, 'Skipped', why); skipped++; continue; }
      try { sendNow_(kind, p, r, String(q.Note || ''), s); mark(q, 'Sent'); sent++; budget--; }
      catch (e) { mark(q, 'Failed', String(e.message || e).slice(0, 300)); failed++; if (/limit|quota/i.test(String(e.message))) break; }
    }
    return { sent, failed, skipped, left: todo.length - sent - failed - skipped };
  } finally { lock.releaseLock(); }
}

function previewEmails() {
  const s = settings_(), me = Session.getEffectiveUser().getEmail();
  if (!String(s['Site URL'] || '').trim()) throw new Error('Set "Site URL" on the Settings tab first.');
  const p = { 'Player ID': 'P-TEST', Name: 'Test Player', Email: me, Status: 'Waitlist', Token: 'preview0000000000000000000000000' };
  const r = { 'Run ID': 'R-TEST', Date: Utilities.formatDate(new Date(Date.now() + 3 * 864e5), tz_(), 'yyyy-MM-dd'), Start: '19:00', End: '21:00', Place: 'Sample Gym', Address: 'San Jose, CA', Court: 'Full court', Details: 'Bring a white and a dark shirt.' };
  ['welcome', 'invite', 'reminder', 'spot', 'cancel'].forEach(k => sendNow_(k, p, r, k === 'invite' ? 'Sample note from a leader.' : '', s));
  return 'Sent 5 samples to ' + me + ' (the buttons in samples won\'t record anything).';
}

;

const ORG_PROP_ = 'ORG_ACCESS', ORG_SALT_ = 'ORG_SALT', ORG_FAILS_ = 'org_fails';

function orgList_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(ORG_PROP_) || '[]'); } catch (_) { return []; } }
function saveOrgList_(list) { PropertiesService.getScriptProperties().setProperty(ORG_PROP_, JSON.stringify(list)); }
function orgSalt_() {
  const props = PropertiesService.getScriptProperties();
  let salt = props.getProperty(ORG_SALT_);
  if (!salt) { salt = Utilities.getUuid(); props.setProperty(ORG_SALT_, salt); }
  return salt;
}
function normCode_(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function hashCode_(norm) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, orgSalt_() + ':' + norm, Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}
function newCode_() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  let s = '';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now(), Utilities.Charset.UTF_8);
  for (let i = 0; i < 8; i++) s += A[((bytes[i] + 256) % 256) % A.length];
  return 'HOOP-' + s.slice(0, 4) + '-' + s.slice(4);
}

function addOrganizer_(name) {
  name = String(name || '').trim().slice(0, 60);
  if (!name) throw new Error('Type the leader\'s name.');
  const code = newCode_(), list = orgList_();
  list.push({ id: Utilities.getUuid().slice(0, 8), name, hash: hashCode_(normCode_(code)), created: stamp_(), lastUsed: '' });
  saveOrgList_(list);
  return code;
}
function removeOrganizer_(name) {
  const list = orgList_(), keep = list.filter(p => p.name.toLowerCase() !== String(name || '').trim().toLowerCase());
  saveOrgList_(keep);
  return list.length - keep.length;
}

function orgAuth_(code) {
  const cache = CacheService.getScriptCache(), fails = Number(cache.get(ORG_FAILS_) || 0);
  if (fails >= 15) throw err_('Too many wrong codes. Code sign-in is paused for 15 minutes.', 'locked');
  const norm = normCode_(code);
  const list = orgList_(), me = norm.length >= 8 ? list.find(p => p.hash === hashCode_(norm)) : null;
  if (!me) { cache.put(ORG_FAILS_, String(fails + 1), 900); throw err_('That code didn\'t work. Check it and try again.', 'badcode'); }
  const today = stamp_().slice(0, 13);
  if (String(me.lastUsed).slice(0, 13) !== today) { me.lastUsed = stamp_(); saveOrgList_(list); } // at most once an hour
  return me;
}

function organizer_(d) {
  const me = orgAuth_(d.code);
  switch (d.op) {
    case 'hello':        return { ok: true, name: me.name };
    case 'overview':     return overview_(me);
    case 'run':          return runDetail_(d.runId);
    case 'saveRun':      return saveRun_(d.run || {});
    case 'cancelRun':    return cancelRun_(d);
    case 'invite':       return invite_(d);
    case 'remind':       return remind_(d);
    case 'setAnswer':    return setAnswer_(d, me);
    case 'checkIn':      return checkIn_(d, me);
    case 'setStatus':    return setStatus_(d);
    case 'saveSettings': return saveSettings_(d);
    case 'preview':      return preview_(d);
    case 'sendQueued':   return { ok: true, result: processQueue(), quota: quotaLeft_() };
  }
  throw new Error('Unknown request');
}

function queueSummary_() {
  const rows = table_('queue').rows, byKey = {};
  let queued = 0;
  rows.forEach(q => {
    if (q.Status === 'Queued') queued++;
    if (q['Run ID'] && (q.Kind === 'invite' || q.Kind === 'reminder')) {
      const k = q['Run ID'] + '|' + q['Player ID'];
      byKey[k] = { status: String(q.Status), kind: String(q.Kind), at: String(q['Sent At'] || q['Queued At']) }; // latest wins
    }
  });
  return { queued, byKey };
}

function preview_(d) {
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(d.runId));
  if (!run) throw new Error('Run not found.');
  const kind = d.kind === 'reminder' ? 'reminder' : 'invite';
  const m = buildEmail_(kind, { 'Player ID': 'P-PREVIEW', Name: 'Jordan', Email: '', Status: 'Active', Token: 'preview' }, run, String(d.note || '').slice(0, 2000), settings_());
  return { ok: true, subject: m.subject, html: m.html };
}

function overview_(me) {
  const s = settings_(), players = table_('players').rows, runs = table_('runs').rows, resp = table_('responses').rows;
  const q = queueSummary_();
  const byRun = {};
  resp.forEach(r => { (byRun[String(r['Run ID'])] = byRun[String(r['Run ID'])] || []).push(r); });
  const att = {}; // player id -> { here, noShow }
  runs.forEach(r => {
    const rows = byRun[String(r['Run ID'])] || [];
    if (String(r.Status) === 'Cancelled' || !rows.some(isHere_)) return;
    rows.forEach(x => {
      const a = att[String(x['Player ID'])] = att[String(x['Player ID'])] || { here: 0, noShow: 0 };
      if (isHere_(x)) a.here++; else if (String(x.Answer) === 'In' && runOver_(r)) a.noShow++;
    });
  });
  const runList = runs.map(r => {
    const pub = runPublic_(r), rows = byRun[pub.id] || [];
    const queued = Object.keys(q.byKey).filter(k => k.indexOf(pub.id + '|') === 0 && q.byKey[k].status === 'Queued').length;
    return Object.assign(pub, { past: runOver_(r), invited: rows.filter(x => x['Invited At']).length, counts: countAnswers_(rows), here: rows.filter(isHere_).length, checkInOpen: checkInOpen_(r), queued, sortKey: pub.date + ' ' + pub.start });
  }).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  return {
    ok: true, me: me.name,
    settings: { cap: cap_(s), mode: /active/i.test(String(s['New Sign-ups Start As'])) ? 'auto' : 'waitlist', accepting: yes_(s['Accepting Sign-ups']), siteUrlSet: !!String(s['Site URL'] || '').trim() },
    players: players.map(p => ({ id: String(p['Player ID']), name: String(p.Name), email: String(p.Email), phone: String(p.Phone), status: String(p.Status || 'Waitlist'), signedUp: String(p['Signed Up']), notes: String(p.Notes || ''),
      attended: (att[String(p['Player ID'])] || {}).here || 0, noShows: (att[String(p['Player ID'])] || {}).noShow || 0 })),
    runs: runList, quota: quotaLeft_(), reserve: num_(s['Emails Kept In Reserve'], 5), queued: q.queued,
  };
}

function runDetail_(runId) {
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(runId));
  if (!run) throw new Error('Run not found.');
  const pub = runPublic_(run), q = queueSummary_();
  const players = {}; table_('players').rows.forEach(p => { players[String(p['Player ID'])] = p; });
  const rows = table_('responses').rows.filter(r => String(r['Run ID']) === pub.id).map(r => {
    const p = players[String(r['Player ID'])] || {}, mail = q.byKey[pub.id + '|' + r['Player ID']] || null;
    return { playerId: String(r['Player ID']), name: String(p.Name || r.Name), email: String(p.Email || r.Email), phone: String(p.Phone || ''), status: String(p.Status || ''),
      answer: String(r.Answer || 'Pending'), answeredAt: String(r['Answered At'] || ''), by: String(r['Answered By'] || ''), invitedAt: String(r['Invited At'] || ''), mail,
      here: isHere_(r), checkedInAt: String(r['Checked In At'] || ''), checkedInBy: String(r['Checked In By'] || '') };
  });
  const counts = countAnswers_(rows.map(r => ({ Answer: r.answer })));
  counts.Here = rows.filter(r => r.here).length;
  return { ok: true, run: Object.assign(pub, { past: runOver_(run), checkInOpen: checkInOpen_(run), usedCheckIn: counts.Here > 0 }), counts, rows, quota: quotaLeft_() };
}

function saveRun_(r) {
  const date = dateKey_(r.date), start = timeKey_(r.start), end = timeKey_(r.end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Pick a date.');
  if (!start) throw new Error('Pick a start time.');
  if (end && end <= start) throw new Error('The end time should be after the start time.');
  const place = clean_(r.place, 120);
  if (!place) throw new Error('Add the place (gym or park name).');
  const fields = { Date: date, Start: start, End: end, Place: place, Address: clean_(r.address, 200), Details: clean_(r.details, 1000), Court: court_(r.court), 'Max Players': Math.max(0, Math.floor(num_(r.max, 0))) || '' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const t = table_('runs');
    if (r.id) {
      const row = t.rows.find(x => String(x['Run ID']) === String(r.id));
      if (!row) throw new Error('Run not found.');
      setCells_(t, row._row, fields);
      return { ok: true, id: String(r.id) };
    }
    const id = nextId_(t.rows, 'Run ID', 'R');
    appendObjs_(t, [Object.assign({ 'Run ID': id, Status: 'Open', Created: stamp_() }, fields)]);
    return { ok: true, id };
  } finally { lock.releaseLock(); }
}

function cancelRun_(d) {
  const t = table_('runs'), row = t.rows.find(x => String(x['Run ID']) === String(d.runId));
  if (!row) throw new Error('Run not found.');
  setCells_(t, row._row, { Status: 'Cancelled' });
  let queued = 0, result = null;
  if (d.notify) {
    const players = {}; table_('players').rows.forEach(p => { players[String(p['Player ID'])] = p; });
    const who = table_('responses').rows.filter(r => String(r['Run ID']) === String(d.runId) && r.Answer !== 'Out')
      .map(r => players[String(r['Player ID'])]).filter(p => p && p.Status !== 'Inactive');
    queued = enqueue_(who.map(p => ({ kind: 'cancel', runId: d.runId, player: p, note: d.note })));
    result = processQueue();
  }
  return { ok: true, queued, result, quota: quotaLeft_() };
}

function invite_(d) {
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(d.runId));
  if (!run) throw new Error('Run not found.');
  if (String(run.Status) === 'Cancelled') throw new Error('This run is cancelled.');
  if (runOver_(run)) throw new Error('This run has already started.');
  siteUrl_(settings_()); // fail early if the Site URL isn't set
  const players = table_('players').rows.filter(p => p.Status !== 'Inactive' && String(p.Email).indexOf('@') > 0);
  let who;
  if (d.audience === 'active') who = players.filter(p => p.Status === 'Active');
  else if (d.audience === 'waitlist') who = players.filter(p => p.Status === 'Waitlist');
  else if (d.audience === 'everyone') who = players;
  else if (d.audience === 'picked') { const ids = {}; (d.ids || []).forEach(i => { ids[String(i)] = 1; }); who = players.filter(p => ids[String(p['Player ID'])]); }
  else throw new Error('Choose who to invite.');

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let fresh, already = 0;
  try {
    const t = table_('responses'), id = String(run['Run ID']);
    const have = {}; t.rows.filter(r => String(r['Run ID']) === id).forEach(r => { have[String(r['Player ID'])] = r; });
    const q = queueSummary_();
    fresh = who.filter(p => {
      const r = have[String(p['Player ID'])], mail = q.byKey[id + '|' + p['Player ID']];
      if (mail && mail.status === 'Queued') { already++; return false; }  // already waiting to go out
      if (r && r['Invited At'] && !d.resend) { already++; return false; }
      return true;
    });
    const at = stamp_();
    appendObjs_(t, fresh.filter(p => !have[String(p['Player ID'])]).map(p => ({ 'Run ID': id, 'Player ID': p['Player ID'], Name: p.Name, Email: p.Email, 'Invited At': at, Answer: 'Pending', 'Answered At': '', 'Answered By': '' })));
    fresh.filter(p => have[String(p['Player ID'])]).forEach(p => setCells_(t, have[String(p['Player ID'])]._row, { 'Invited At': at }));
    enqueue_(fresh.map(p => ({ kind: 'invite', runId: id, player: p, note: d.note })));
  } finally { lock.releaseLock(); }
  const result = processQueue();
  return { ok: true, queued: fresh.length, skippedAlreadyInvited: already, result, quota: quotaLeft_() };
}

function remind_(d) {
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(d.runId));
  if (!run) throw new Error('Run not found.');
  if (String(run.Status) === 'Cancelled' || runOver_(run)) throw new Error('This run is closed.');
  const players = {}; table_('players').rows.forEach(p => { players[String(p['Player ID'])] = p; });
  const q = queueSummary_();
  const who = table_('responses').rows
    .filter(r => String(r['Run ID']) === String(d.runId) && String(r.Answer || 'Pending') === 'Pending')
    .filter(r => !(q.byKey[d.runId + '|' + r['Player ID']] && q.byKey[d.runId + '|' + r['Player ID']].status === 'Queued'))
    .map(r => players[String(r['Player ID'])]).filter(p => p && p.Status !== 'Inactive');
  const queued = enqueue_(who.map(p => ({ kind: 'reminder', runId: d.runId, player: p, note: d.note })));
  const result = processQueue();
  return { ok: true, queued, result, quota: quotaLeft_() };
}

function setAnswer_(d, me) {
  const ans = { In: 'In', Out: 'Out', Pending: 'Pending', Standby: 'Standby' }[d.answer];
  if (!ans) throw new Error('Pick In, Out, Standby or Pending.');
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(d.runId));
  if (!run) throw new Error('Run not found.');
  const p = table_('players').rows.find(x => String(x['Player ID']) === String(d.playerId));
  if (!p) throw new Error('Player not found.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let promoted = null;
  try {
    const t = table_('responses'), row = t.rows.find(r => String(r['Run ID']) === String(d.runId) && String(r['Player ID']) === String(d.playerId));
    const was = row ? String(row.Answer) : '';
    const vals = { Answer: ans, 'Answered At': ans === 'Pending' ? '' : stamp_(), 'Answered By': ans === 'Pending' ? '' : 'Organizer: ' + me.name };
    if (row) setCells_(t, row._row, vals);
    else appendObjs_(t, [Object.assign({ 'Run ID': d.runId, 'Player ID': p['Player ID'], Name: p.Name, Email: p.Email, 'Invited At': '' }, vals)]);
    const pub = runPublic_(run);
    if (was === 'In' && ans !== 'In' && pub.max > 0 && d.promote) promoted = promoteStandby_(t, pub);
  } finally { lock.releaseLock(); }
  if (promoted) { enqueue_([{ kind: 'spot', runId: d.runId, player: promoted }]); processQueue(); }
  return { ok: true, promoted: promoted ? promoted.Name : null };
}

function checkIn_(d, me) {
  const run = table_('runs').rows.find(r => String(r['Run ID']) === String(d.runId));
  if (!run) throw new Error('Run not found.');
  if (!checkInOpen_(run)) throw new Error(String(run.Status) === 'Cancelled' ? 'This run was cancelled.' : 'Check-in opens on the day of the run.');
  const p = table_('players').rows.find(x => String(x['Player ID']) === String(d.playerId));
  if (!p) throw new Error('Player not found.');
  const here = d.here !== false;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let walkIn = false;
  try {
    const t = table_('responses'), row = t.rows.find(r => String(r['Run ID']) === String(d.runId) && String(r['Player ID']) === String(d.playerId));
    const vals = here ? { Here: 'Yes', 'Checked In At': stamp_(), 'Checked In By': me.name } : { Here: '', 'Checked In At': '', 'Checked In By': '' };
    if (!here && row && /^(Checked in by|Walk-in)/.test(String(row['Answered By'] || ''))) Object.assign(vals, { Answer: 'Pending', 'Answered At': '', 'Answered By': '' });
    if (row) {
      if (here && String(row.Answer || 'Pending') !== 'In') Object.assign(vals, { Answer: 'In', 'Answered At': stamp_(), 'Answered By': 'Checked in by ' + me.name });
      setCells_(t, row._row, vals);
    } else if (here) {
      walkIn = true;
      appendObjs_(t, [Object.assign({ 'Run ID': d.runId, 'Player ID': p['Player ID'], Name: p.Name, Email: p.Email, 'Invited At': '', Answer: 'In', 'Answered At': stamp_(), 'Answered By': 'Walk-in, checked in by ' + me.name }, vals)]);
    }
  } finally { lock.releaseLock(); }
  const here_ = table_('responses').rows.filter(r => String(r['Run ID']) === String(d.runId) && isHere_(r)).length;
  return { ok: true, here: here_, walkIn };
}

function setStatus_(d) {
  const status = STATUSES_.indexOf(d.status) >= 0 ? d.status : null;
  if (!status) throw new Error('Pick a status.');
  const ids = {}; (d.ids || []).forEach(i => { ids[String(i)] = 1; });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let changed = [];
  try {
    const t = table_('players'), cap = cap_(settings_());
    const targets = t.rows.filter(p => ids[String(p['Player ID'])] && p.Status !== status);
    if (status === 'Active') {
      const active = t.rows.filter(p => p.Status === 'Active').length;
      if (active + targets.length > cap) {
        const room = Math.max(0, cap - active);
        throw new Error('That would put ' + (active + targets.length) + ' players on Active, over the cap of ' + cap + '. ' +
          (room ? 'There ' + (room === 1 ? 'is 1 spot' : 'are ' + room + ' spots') + ' left.' : 'There are no spots left.') + ' Raise the cap in Settings, or move someone off Active first.');
      }
    }
    targets.forEach(p => setCells_(t, p._row, { Status: status, 'Status Changed': stamp_() }));
    changed = targets.map(p => Object.assign({}, p, { Status: status }));
  } finally { lock.releaseLock(); }
  bustStatus_();
  let result = null;
  if (status === 'Active' && d.notify && changed.length) {
    enqueue_(changed.map(p => ({ kind: 'activated', player: p, note: d.note })));
    result = processQueue();
  }
  return { ok: true, changed: changed.length, result, quota: quotaLeft_() };
}

function saveSettings_(d) {
  if (d.cap != null) {
    const cap = Math.floor(Number(d.cap));
    if (!(cap >= 1 && cap <= 2000)) throw new Error('The cap should be a number from 1 to 2000.');
    setSetting_('Player Cap', cap);
  }
  if (d.accepting != null) setSetting_('Accepting Sign-ups', d.accepting ? 'Yes' : 'No');
  if (d.mode) setSetting_('New Sign-ups Start As', d.mode === 'auto' ? 'Active if room' : 'Waitlist');
  bustStatus_();
  return { ok: true };
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Hoop Ministry')
    .addItem('Set up / repair tabs', 'menuSetup')
    .addSeparator()
    .addItem('Add an organizer (makes a code)…', 'menuAddOrganizer')
    .addItem('Remove an organizer…', 'menuRemoveOrganizer')
    .addItem('List organizers', 'menuListOrganizers')
    .addSeparator()
    .addItem('Send queued emails now', 'menuSendQueued')
    .addItem('Emails left today', 'menuQuota')
    .addItem('Email me sample emails', 'menuPreview')
    .addToUi();
}
function menuSetup() { setup(); SpreadsheetApp.getUi().alert('All set. Tabs are ready and queued emails will keep going out every hour.'); }
function menuAddOrganizer() {
  const ui = SpreadsheetApp.getUi(), r = ui.prompt('Add an organizer', 'Leader\'s name (shown on the organizer page):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const code = addOrganizer_(r.getResponseText());
  ui.alert('Code for ' + r.getResponseText().trim(), code + '\n\nSend this to them privately. It is shown only once. They type it on the website\'s organizer page.', ui.ButtonSet.OK);
}
function menuRemoveOrganizer() {
  const ui = SpreadsheetApp.getUi(), r = ui.prompt('Remove an organizer', 'Leader\'s name, exactly as listed:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const n = removeOrganizer_(r.getResponseText());
  ui.alert(n ? 'Removed. Their code stops working now.' : 'No organizer with that name.');
}
function menuListOrganizers() {
  const list = orgList_();
  SpreadsheetApp.getUi().alert('Organizers', list.length ? list.map(p => p.name + ' · added ' + p.created + (p.lastUsed ? ' · last used ' + p.lastUsed : '')).join('\n') : 'None yet. Use "Add an organizer".', SpreadsheetApp.getUi().ButtonSet.OK);
}
function menuSendQueued() { const r = processQueue(); SpreadsheetApp.getUi().alert('Sent ' + r.sent + ', still queued ' + Math.max(0, r.left) + (r.failed ? ', failed ' + r.failed : '') + '.'); }
function menuQuota() { SpreadsheetApp.getUi().alert('Gmail lets this account send ' + quotaLeft_() + ' more emails today.'); }
function menuPreview() { SpreadsheetApp.getUi().alert(previewEmails()); }

;return {doGet, doPost, setup, processQueue, addOrganizer_, removeOrganizer_, settings_, setSetting_, table_, buildEmail_, previewEmails};
})(env.SpreadsheetApp, env.CacheService, env.LockService, env.PropertiesService, env.Utilities, env.ContentService, env.MailApp, env.Session, env.ScriptApp, env.console, FakeDate);
  Object.assign(sim, api);

  sim.get = (params = {}) => JSON.parse(api.doGet({ parameter: params }).text);
  sim.post = body => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  sim.org = (code, op, extra) => sim.post(Object.assign({ action: 'org', code, op }, extra || {}));
  sim.rows = name => { const sh = sheets[name]; if (!sh) return []; const [h, ...rest] = sh.rows; return rest.filter(r => r.some(v => v !== '' && v != null)).map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); };
  sim.newDay = (q = 100) => { sim.quota = q; };
  sim.snapshot = () => ({ sheets: Object.fromEntries(Object.entries(sheets).map(([k, s]) => [k, s.rows])), props, mail, quota: sim.quota, triggers });
  sim.restore = snap => {
    Object.entries(snap.sheets || {}).forEach(([k, rows]) => { sheets[k] = new Sheet(k, rows); });
    Object.assign(props, snap.props || {}); mail.push(...(snap.mail || [])); sim.quota = snap.quota ?? sim.quota; triggers.push(...(snap.triggers || []));
  };
  return sim;
};

window.HM_SHA = sha256;
})();
(function () {
  const RealDate = window.HM_REAL_DATE, KEY = "hm_backend_mockup_v1", make = window.HM_MAKE_SIM;
  const MIN = 60000, DAY = 86400000;
  const BASE = location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
  let mem = null;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || mem; } catch (e) { return mem; } };
  const write = st => { mem = st; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const friday = window.HM_FRIDAY;                               // 6:45 PM on run night (clock.js)
  const at = (days, h, m) => { const d = new RealDate(friday); d.setDate(d.getDate() + days); d.setHours(h, m || 0, 0, 0); return d.getTime(); };

  function seed() {
    const sim = make({ quota: 100 });
    sim.now = at(-200, 12);
    sim.setup(); sim.setSetting_("Site URL", BASE); sim.setSetting_("Send Sign-up Email", "No");
    const firsts = "Jordan Marcus Isaiah Caleb Elijah Noah Andre Josiah Gabe Malik Tyler Daniel Micah Ethan Jalen Luke Aaron Kevin Brandon Chris Darius Evan Isaac Jonah Leo Mateo Nate Omar Paul Ryan Sam Tre Victor Xavier Zion Ben Cam Drew Eli Gio Hunter Ian Jace Kai Liam Miles Nico Owen Quinn Ray Seth Theo".split(" ");
    const lasts = "Rivera Nguyen Johnson Tran Garcia Lee Martinez Kim Brooks Santos Pham Walker Cruz Patel Reyes Bennett Diaz Hall Lopez Young".split(" ");
    const N = 130, t0 = at(-200, 12), t1 = at(-3, 12);
    const signup = i => {
      const f = firsts[i % firsts.length], l = lasts[(i * 7 + Math.floor(i / firsts.length)) % lasts.length];
      sim.now = t0 + Math.round(((t1 - t0) * i) / N);
      const r = sim.post({ action: "signup", name: f + " " + l, email: (f + "." + l + "." + (i + 1)).toLowerCase() + "@example.com", phone: "4085550" + String(100 + (i % 100)), t: 30000 });
      if (!r.ok) throw new Error("sample sign-up failed: " + r.error);
    };
    for (let i = 0; i < N - 1; i++) signup(i);
    sim.setSetting_("Send Sign-up Email", "Yes"); signup(N - 1); sim.setSetting_("Send Sign-up Email", "No");
    const keep = [sim.mail[sim.mail.length - 1]];                // "you're on the waitlist"
    const grab = () => { const m = sim.mail[sim.mail.length - 1]; if (m && !keep.includes(m)) keep.push(m); };

    sim.now = at(-12, 9);
    const code = sim.addOrganizer_("Coach Sample");
    const org = (op, x) => { const r = sim.org(code, op, x); if (!r.ok) throw new Error(op + ": " + r.error); return r; };
    const ids = Array.from({ length: 102 }, (_, i) => "P" + String(i + 1).padStart(4, "0")).filter(id => id !== "P0091" && id !== "P0092");
    org("setStatus", { ids, status: "Active" }); org("setStatus", { ids: ["P0091", "P0092"], status: "Inactive" });
    const tok = {}; sim.rows("Players").forEach(p => (tok[p["Player ID"]] = p.Token));
    const rsvp = (run, id, a) => { const r = sim.post({ action: "rsvp", run, t: tok[id], a }); if (!r.ok) throw new Error("rsvp: " + r.error); };
    const grove = { place: "The Grove", address: "South 10th St, San Jose, CA", start: "19:00", end: "21:00" };

    org("saveRun", { run: Object.assign({ date: iso(new RealDate(at(-7, 12))), max: 40, court: "Full court", details: "Bring a white and a dark shirt." }, grove) });
    org("invite", { runId: "R0001", audience: "active" });
    sim.now = at(-11, 10); sim.newDay(100); sim.processQueue();
    ids.slice(0, 48).forEach((id, i) => { sim.now += 9 * MIN; rsvp("R0001", id, i % 5 === 4 ? "out" : "in"); });
    sim.now = at(-7, 18, 35);
    ids.slice(0, 48).filter((_, i) => i % 5 !== 4).forEach((id, i) => { if (i % 13 !== 6) { sim.now += 30000; org("checkIn", { runId: "R0001", playerId: id }); } });
    ["P0105", "P0110"].forEach(id => org("checkIn", { runId: "R0001", playerId: id }));

    sim.now = at(-5, 18); sim.newDay(100);
    org("saveRun", { run: Object.assign({ date: iso(new RealDate(friday)), max: 40, court: "Full court", details: "Bring a white and a dark shirt. Park in the back lot." }, grove) });
    org("invite", { runId: "R0002", audience: "active", note: "Let us know if you can make it this Friday!" }); grab();
    sim.now = at(-4, 7, 30); sim.newDay(100); sim.processQueue();
    ids.slice(0, 64).forEach((id, i) => { sim.now += 7 * MIN; rsvp("R0002", id, i % 4 === 3 ? "out" : "in"); });
    sim.now = at(-1, 17); sim.newDay(100); org("remind", { runId: "R0002" }); grab();
    sim.now = at(0, 15); sim.newDay(100); rsvp("R0002", ids[4], "out"); grab();   // someone drops out: first standby moves up
    sim.now = at(0, 18, 32);
    ids.slice(0, 64).filter((_, i) => i % 4 !== 3 && i !== 4).slice(0, 14).forEach(id => { sim.now += 45000; org("checkIn", { runId: "R0002", playerId: id }); });

    org("saveRun", { run: Object.assign({ date: iso(new RealDate(at(7, 12))), max: 24, court: "Half court", details: "" }, grove) });
    sim.setSetting_("Send Sign-up Email", "Yes");
    sim.newDay(100); sim.mail.length = 0; sim.mail.push(...keep);
    return { friday, code, snap: sim.snapshot() };
  }
  function state() { let st = read(); if (!st || st.friday !== friday) { st = seed(); write(st); } return st; }
  function open() { const st = state(), sim = make({ quota: 100 }); sim.restore(st.snap); sim.setSetting_("Site URL", BASE); return { st, sim }; }
  function save(o) { o.sim.mail.splice(0, Math.max(0, o.sim.mail.length - 60)); o.st.snap = o.sim.snapshot(); write(o.st); }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const HMM = (window.HM_MOCK = {
    open, reset() { mem = null; try { localStorage.removeItem(KEY); } catch (e) {} HMM.signIn(); },
    signIn() { try { localStorage.setItem("hm_org_code", state().code); } catch (e) {} },
  });
  if (window.HM) {
    window.HM.isDemo = () => false;
    window.HM.post = async body => {
      await wait(180); const o = open();
      if (body.action === "org") body = Object.assign({}, body, { code: o.st.code });   // any code signs in here
      const r = o.sim.post(body); save(o); return r;
    };
    window.HM.get = async p => { await wait(120); return open().sim.get(p); };
  }
  state();
  let signedOut = false; try { signedOut = sessionStorage.getItem("hm_mock_out") === "1"; } catch (e) {}
  if (!signedOut) HMM.signIn();

  const here = (location.pathname.split("/").pop() || "index.html"), el = document.createElement("div");
  el.className = "mock-strip";
  el.innerHTML = '<p><b>Mockup, not the official site.</b> Sample players, nothing is sent. <span>It’s Friday, 6:45 PM: run night.</span></p><nav aria-label="Mockup pages">' +
    [["index.html", "Dashboard"], ["emails.html", "Emails"], ["sheet.html", "Google Sheet"]].map(([h, t]) => '<a href="' + h + '"' + (h === here ? ' aria-current="page"' : "") + ">" + t + "</a>").join("") +
    '<button type="button">Start over</button></nav>';
  document.body.prepend(el);
  el.querySelector("button").onclick = () => { try { sessionStorage.removeItem("hm_mock_out"); } catch (e) {} HMM.reset(); location.href = here === "rsvp.html" ? "index.html" : here; };
  const out = document.getElementById("signOutBtn");
  if (out) { out.addEventListener("click", () => { try { sessionStorage.setItem("hm_mock_out", "1"); } catch (e) {} });
    document.getElementById("codeForm").addEventListener("submit", () => { try { sessionStorage.removeItem("hm_mock_out"); } catch (e) {} }, true); }
})();
