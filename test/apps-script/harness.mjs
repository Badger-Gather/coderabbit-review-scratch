/* A small Apps Script runtime for tests: loads a project's .gs files into one vm context with
 * in-memory stand-ins for the Google services they use. The mocks implement only what the SPILL
 * scripts call, with Apps Script's observable behaviour (signed byte arrays, padded web-safe
 * base64, triggers keyed by handler and source). Nothing here talks to Google. */

import vm from "node:vm";
import crypto from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
export const APPS_SCRIPT_DIR = path.resolve(HERE, "..", "..", "apps-script");

const toSigned = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
const toBuf = (bytes) => (typeof bytes === "string" ? Buffer.from(bytes, "utf8") : Buffer.from(bytes.map((b) => b & 255)));

/* ---------------- Sheets ---------------- */

function a1(ref) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new Error(`mock supports single-cell A1 only: ${ref}`);
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]), col };
}

class MockRange {
  constructor(sheet, row, col, nr = 1, nc = 1) { Object.assign(this, { sheet, row, col, nr, nc }); }
  getValues() {
    const out = [];
    for (let r = 0; r < this.nr; r++) {
      const line = [];
      for (let c = 0; c < this.nc; c++) line.push(this.sheet.cell(this.row + r, this.col + c));
      out.push(line);
    }
    return out;
  }
  setValues(values) {
    if (values.length !== this.nr || values.some((v) => v.length !== this.nc)) throw new Error(`setValues dimension mismatch: range ${this.nr}x${this.nc}, data ${values.length}x${values[0] && values[0].length}`);
    values.forEach((line, r) => line.forEach((v, c) => this.sheet.set(this.row + r, this.col + c, v)));
    return this;
  }
  getValue() { return this.sheet.cell(this.row, this.col); }
  setValue(v) { this.sheet.set(this.row, this.col, v); return this; }
  getDisplayValue() { const v = this.getValue(); return v instanceof Date ? v.toISOString() : String(v ?? ""); }
  getDisplayValues() { return this.getValues().map((l) => l.map((v) => (v instanceof Date ? v.toISOString() : String(v ?? "")))); }
  clearContent() { for (let r = 0; r < this.nr; r++) for (let c = 0; c < this.nc; c++) this.sheet.set(this.row + r, this.col + c, ""); return this; }
  isBlank() { return this.getValues().every((l) => l.every((v) => v === "" || v === null || v === undefined)); }
  getRow() { return this.row; }
  getColumn() { return this.col; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
  getSheet() { return this.sheet; }
  setNumberFormat() { return this; }
}

class MockSheet {
  constructor(parent, name) { this.parent = parent; this.name = name; this.rows = []; this.protections = []; this.frozen = 0; }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  getParent() { return this.parent; }
  cell(r, c) { const row = this.rows[r - 1]; return row && row[c - 1] !== undefined ? row[c - 1] : ""; }
  set(r, c, v) { while (this.rows.length < r) this.rows.push([]); const row = this.rows[r - 1]; while (row.length < c) row.push(""); row[c - 1] = v; }
  getLastRow() { for (let r = this.rows.length; r >= 1; r--) if ((this.rows[r - 1] || []).some((v) => v !== "" && v !== null && v !== undefined)) return r; return 0; }
  getLastColumn() { let max = 0; this.rows.forEach((row) => row.forEach((v, i) => { if (v !== "" && v !== null && v !== undefined) max = Math.max(max, i + 1); })); return max; }
  getMaxRows() { return Math.max(1000, this.rows.length); }
  getRange(a, b, c, d) { if (typeof a === "string") { const p = a1(a); return new MockRange(this, p.row, p.col); } return new MockRange(this, a, b, c ?? 1, d ?? 1); }
  getDataRange() { return new MockRange(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  setFrozenRows(n) { this.frozen = n; }
  protect() { const p = { description: "", warningOnly: false, setDescription(d) { this.description = d; return this; }, getDescription() { return this.description; }, setWarningOnly(w) { this.warningOnly = w; return this; } }; this.protections.push(p); return p; }
  getProtections() { return this.protections.slice(); }
  /* test helper: data rows as objects keyed by the header row */
  table(headerRow = 1) {
    const headers = (this.rows[headerRow - 1] || []).map(String);
    return this.rows.slice(headerRow).filter((r) => r.some((v) => v !== "")).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
  }
}

class MockSpreadsheet {
  constructor(id, name) { this.id = id; this.name = name; this.sheets = []; this.toasts = []; }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return `https://docs.google.com/spreadsheets/d/${this.id}/edit`; }
  getSheets() { return this.sheets.slice(); }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n) { if (this.getSheetByName(n)) throw new Error(`sheet ${n} exists`); const s = new MockSheet(this, n); this.sheets.push(s); return s; }
  toast(m) { this.toasts.push(m); }
}

/* ---------------- Gmail ---------------- */

class MockMessage {
  constructor(o) { Object.assign(this, { headers: {}, cc: "", html: "", attachments: [] }, o); }
  getId() { return this.id; }
  getThread() { return this.thread; }
  getHeader(n) { return this.headers[n] || ""; }
  getFrom() { return this.from; }
  getTo() { return this.to; }
  getCc() { return this.cc; }
  getSubject() { return this.subject; }
  getDate() { return this.date || new Date("2026-10-07T15:00:00Z"); }
  getPlainBody() { return this.plain || ""; }
  getBody() { return this.html || ""; }
  getAttachments() { return this.attachments; }
}

class MockThread {
  constructor(id) { this.id = id; this.messages = []; this.labels = []; }
  getId() { return this.id; }
  getMessages() { return this.messages.slice(); }
  addLabel(l) { this.labels.push(l.getName()); return this; }
}

/* ---------------- context ---------------- */

/* ---------------- Drive ---------------- */

const driveIter = (list) => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };

class MockDriveFile {
  constructor(drive, name, blob) { Object.assign(this, { drive, name, blob, id: drive.newId(), description: "" }); }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return `https://drive.google.com/file/d/${this.id}/view?usp=drivesdk`; }
  getBytes() { return this.blob.getBytes(); }
  getMimeType() { return this.blob.getContentType(); }
  setDescription(d) { this.description = String(d); return this; }
}

class MockDriveFolder {
  constructor(drive, name) { Object.assign(this, { drive, name, id: drive.newId(), folders: [], files: [] }); drive.byId.set(this.id, this); }
  getId() { return this.id; }
  getName() { return this.name; }
  getFoldersByName(n) { return driveIter(this.folders.filter((f) => f.name === n)); }
  createFolder(n) { const f = new MockDriveFolder(this.drive, n); this.folders.push(f); return f; }
  getFilesByName(n) { return driveIter(this.files.filter((f) => f.name === n)); }
  createFile(blob) {
    if (this.drive.refuse) throw new Error(this.drive.refuse);
    const f = new MockDriveFile(this.drive, blob.getName(), blob);
    this.files.push(f);
    return f;
  }
  /* For tests: the folder at a path of names, or null. */
  at(...names) { let f = this; for (const n of names) { f = f && f.folders.find((x) => x.name === n); } return f || null; }
}

export class MockDrive {
  constructor() { this.byId = new Map(); this.n = 0; this.refuse = ""; }
  newId() { this.n += 1; return `1FakeDrive${String(this.n).padStart(8, "0")}`; }
  addFolder(name) { return new MockDriveFolder(this, name); }
}

export function loadProject(name, options = {}) {
  const dir = path.join(APPS_SCRIPT_DIR, name);
  const files = readdirSync(dir).filter((f) => f.endsWith(".gs")).sort();
  const state = {
    props: { ...(options.props || {}) },
    fetches: [],
    triggers: [],
    nextTrigger: 1,
    spreadsheets: new Map(),
    activeSpreadsheet: null,
    gmail: { threads: [], sent: [], labels: new Set(), sendBehavior: null, aliases: options.aliases || [] },
    logs: [],
    identityToken: options.identityToken ?? "fake.id.token",
    activeUser: options.activeUser ?? "coordinator@example.org",
    effectiveUser: options.effectiveUser ?? "spill@badgersupports.org",
    fetchHandler: options.fetchHandler || (() => ({ code: 200, body: { ok: true } })),
    drive: options.drive || new MockDrive(),
  };

  const Utilities = {
    DigestAlgorithm: { SHA_256: "SHA_256" },
    Charset: { UTF_8: "UTF_8" },
    base64Encode: (value) => toBuf(value).toString("base64"),
    computeDigest: (alg, value) => toSigned(crypto.createHash("sha256").update(toBuf(value)).digest()),
    computeHmacSha256Signature: (value, key) => toSigned(crypto.createHmac("sha256", toBuf(key)).update(toBuf(value)).digest()),
    base64EncodeWebSafe: (bytes) => toBuf(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    getUuid: () => crypto.randomUUID(),
    base64DecodeWebSafe: (text) => toSigned(Buffer.from(String(text).replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    base64Decode: (text) => toSigned(Buffer.from(String(text), "base64")),
    newBlob: (bytes, contentType = "", name = "") => ({ getDataAsString: () => toBuf(bytes).toString("utf8"), getBytes: () => bytes, getContentType: () => contentType, getName: () => name }),
    sleep: () => {},
    formatDate: (d) => d.toISOString(),
  };

  const props = {
    getProperty: (k) => (Object.prototype.hasOwnProperty.call(state.props, k) ? state.props[k] : null),
    setProperty: (k, v) => { state.props[k] = String(v); return props; },
    deleteProperty: (k) => { delete state.props[k]; return props; },
    getProperties: () => ({ ...state.props }),
  };

  const UrlFetchApp = {
    fetch(u, opts) {
      const headers = Object.fromEntries(Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      const body = String(opts.payload);
      const parsed = JSON.parse(body);
      const call = { url: u, method: opts.method, headers, body, op: parsed.op, payload: parsed };
      state.fetches.push(call);
      const r = state.fetchHandler(call, state);
      if (r && r.throw) throw new Error(r.throw);
      const code = r.code ?? 200;
      const text = typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? { ok: true });
      return { getResponseCode: () => code, getContentText: () => text };
    },
  };

  const makeTrigger = (spec) => {
    const t = { id: String(state.nextTrigger++), ...spec };
    return Object.assign(t, {
      getHandlerFunction: () => t.handler,
      getTriggerSourceId: () => t.sourceId || null,
      getEventType: () => t.event,
      getUniqueId: () => t.id,
    });
  };
  const ScriptApp = {
    getProjectTriggers: () => state.triggers.slice(),
    deleteTrigger: (t) => { state.triggers = state.triggers.filter((x) => x.id !== t.id); },
    newTrigger: (handler) => ({
      timeBased: () => ({
        everyMinutes: (n) => ({ create: () => { const t = makeTrigger({ handler, event: "CLOCK", everyMinutes: n }); state.triggers.push(t); return t; } }),
        everyHours: (n) => ({ create: () => { const t = makeTrigger({ handler, event: "CLOCK", everyHours: n }); state.triggers.push(t); return t; } }),
      }),
      forSpreadsheet: (id) => {
        const make = (event) => ({ create: () => { const t = makeTrigger({ handler, event, sourceId: id }); state.triggers.push(t); return t; } });
        return { onOpen: () => make("ON_OPEN"), onEdit: () => make("ON_EDIT"), onFormSubmit: () => make("ON_FORM_SUBMIT") };
      },
    }),
    getScriptId: () => state.scriptId || "test-script-id",
    getIdentityToken: () => state.identityToken,
    getOAuthToken: () => state.oauthToken ?? "fake.oauth.token",
  };

  const SpreadsheetApp = {
    ProtectionType: { SHEET: "SHEET", RANGE: "RANGE" },
    openById: (id) => { const s = state.spreadsheets.get(id); if (!s) throw new Error(`No spreadsheet ${id}`); return s; },
    create: (n) => { const s = new MockSpreadsheet(`created-${state.spreadsheets.size + 1}`, n); s.insertSheet("Sheet1"); state.spreadsheets.set(s.id, s); return s; },
    getActiveSpreadsheet: () => state.activeSpreadsheet,
    getUi: () => { throw new Error("Cannot call SpreadsheetApp.getUi() from this context."); },
    flush: () => {},
  };

  const labelObj = (n) => ({ getName: () => n });
  const GmailApp = {
    sendEmail(to, subject, body, opts) {
      if (state.gmail.sendBehavior) { const b = state.gmail.sendBehavior; state.gmail.sendBehavior = b.next || null; throw new Error(b.message); }
      const id = crypto.randomBytes(8).toString("hex");
      const thread = new MockThread(`t-${id}`);
      const msg = new MockMessage({ id, thread, from: (opts && opts.from) || state.effectiveUser, to, subject, plain: body, html: opts && opts.htmlBody, sent: true,
        headers: { "Message-ID": `<${id}@mail.gmail.com>` }, opts });
      thread.messages.push(msg);
      state.gmail.threads.push(thread);
      state.gmail.sent.push(msg);
      return GmailApp;
    },
    search(query) {
      const ref = /"([^"]+)"/.exec(query);
      if (/(^|\s)in:sent/.test(query)) return state.gmail.threads.filter((t) => t.messages.some((m) => m.sent && ref && (m.plain + m.html).includes(ref[1])));
      return state.gmail.threads.filter((t) => t.messages.some((m) => !m.sent));
    },
    getUserLabelByName: (n) => (state.gmail.labels.has(n) ? labelObj(n) : null),
    createLabel: (n) => { state.gmail.labels.add(n); return labelObj(n); },
    getAliases: () => state.gmail.aliases,
  };

  const lock = { waitLock() {}, tryLock: () => true, releaseLock() {} };
  const context = {
    console: { log: (...a) => state.logs.push(a.join(" ")), error: (...a) => state.logs.push(a.join(" ")), warn: (...a) => state.logs.push(a.join(" ")) },
    Logger: { log: (m) => { state.logs.push(String(m)); } },
    Utilities, UrlFetchApp, ScriptApp, SpreadsheetApp, GmailApp,
    DriveApp: { getFolderById: (id) => { const f = state.drive.byId.get(id); if (!f) throw new Error("No item with the given ID could be found."); return f; } },
    PropertiesService: { getScriptProperties: () => props },
    LockService: { getScriptLock: () => lock },
    MailApp: { getRemainingDailyQuota: () => 1500 },
    Session: { getActiveUser: () => ({ getEmail: () => state.activeUser }), getEffectiveUser: () => ({ getEmail: () => state.effectiveUser }) },
    HtmlService: {
      SandboxMode: { IFRAME: "IFRAME" },
      createTemplateFromFile: () => ({ evaluate() { return { setSandboxMode() { return this; }, setWidth() { return this; }, setHeight() { return this; } }; } }),
      createHtmlOutput: () => ({ setWidth() { return this; }, setHeight() { return this; } }),
    },
    Date, JSON, Math, Object, Array, String, Number, RegExp, Error, isNaN, Boolean,
  };
  vm.createContext(context);
  const source = files.map((f) => `// ---- ${f}\n${readFileSync(path.join(dir, f), "utf8")}`).join("\n");
  vm.runInContext(source, context, { filename: `${name}.gs` });
  return { ctx: context, state, files };
}

/* Spreadsheet helpers for tests. */
export function addSpreadsheet(state, id, name, tabs = {}) {
  const ss = new MockSpreadsheet(id, name);
  for (const [tab, rows] of Object.entries(tabs)) {
    const sheet = ss.insertSheet(tab);
    rows.forEach((row, r) => row.forEach((v, c) => sheet.set(r + 1, c + 1, v)));
  }
  state.spreadsheets.set(id, ss);
  return ss;
}

export function addInboundThread(state, { id, from, to, subject, plain, headers = {} }) {
  const thread = new MockThread(`t-${id}`);
  thread.messages.push(new MockMessage({ id, thread, from, to, subject, plain, headers }));
  state.gmail.threads.push(thread);
  return thread;
}

export const WORKBOOKS = {
  ADMIN: "1C6iS6SxHXYd4H-oJpAr6UPYkKMOZ9qI7qsK71FSgpyA",
  CONFIDENTIAL: "1C-Enwum7pnkrByNcZ8G1kXSNJqN2E6N4jh12a0j0ucA",
  MEMBERSHIP: "1RACc3bpbJL9aGrwejAQyyb_alJZdIFhy5X5LVOX8Fbk",
};

export const CREDS = {
  SPILL_API_BASE: "https://badgerspill.org",
  SPILL_KEY_ID: "sync-test",
  SPILL_KEY_SECRET: "x".repeat(16) + "test-secret-not-real-0123456789",
};
