/* health.mjs — PUBLIC STATUS AND PRIVATE HEALTH (CONNECT-STATUS-AND-CONNECTION-HEALTH).
 *
 * Three actions, kept apart so nothing private can reach the public answer:
 *
 *   publicStatus  public, and answered without the database (`withoutDatabase`, netlify/functions/api.mjs). It says
 *                 the overall state, each broad part's state and when they were read — nothing else leaves. It is
 *                 built from notes in Netlify Blobs and held for a minute in this function instance, so a visit or a
 *                 poll never reads a row: the timers' check-ins (netlify/lib/quiet.mjs › beat) and, for the website
 *                 part, what ordinary requests found when they asked the database (quiet.mjs › noteDatabaseAnswered,
 *                 noteDatabaseDown). A part with no note, or one older than it allows, is "unknown"; so is every part
 *                 when Blobs cannot be read. The page that shows it is repo/status.html.
 *
 *   adminHealth   super, as the Email and Volunteer Email panes that show the same detail are. Every connection in
 *                 REGISTRY, configured or not, run or not, with the evidence it leaves — the owning panes' own reads —
 *                 and the names of its settings, each with whether it is present, never a value. The state is worked
 *                 out from that evidence where it is shown (hlState in repo/assets/js/app.js); nothing here stores or
 *                 accepts a state, so nothing can be set to Working by hand.
 *
 * publicStatus and adminHealth only read. Neither sends, imports, copies, installs a trigger, runs a script, or
 * writes a row, a kv note or a Blobs note; ops/suite_quiet.mjs counts their statements and their note writes.
 *
 *   adminSaveStatusWording  super — the one writer here: Status Edit shared persistence, his amendment of
 *                 3 November 2026 (built 3 December 2026). It saves the permitted Status page wording — the keys in
 *                 STATUS_WORD_KEYS and no others — to the Blobs note the public answer reads, so a saved word is
 *                 every editor's word at once and reaches the page without the database. A field saved empty
 *                 clears back to the page's built-in wording. Twin: the Mock's publicStatus, adminHealth and
 *                 adminSaveStatusWording in repo/assets/js/app.js, answered from the demo store.
 */

import { sql } from "../lib/db.mjs";
import { kvGet } from "../lib/store.mjs";
import { beatOf, activity, quietNow, quietStore, EVERY_MIN, OVERDUE_TURNS, WEBSITE_STALE_MIN } from "../lib/quiet.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
import { mailHealthFacts } from "./mail.mjs";
import { newsletterHealthFacts } from "./newsletters.mjs";
import { backupHealthFacts } from "./volunteer.mjs";
import { eventRoutes } from "./events.mjs";
import { BUILD_INFO } from "../lib/build-info.mjs";
import { syncOff } from "../lib/sync-off.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const iso = (t) => (t ? new Date(t).toISOString() : "");

/* EVERY CONNECTION CONNECT HAS, in the order Health lists them: the timers first, then the connections that run
   only when something asks, then the platform, the two contracts and the event photo sweep. `windowMin` is how long an
   on-demand connection's last evidence still counts as current; 0 never expires. `setting` is the address of the pane
   that owns its settings, "" where it is set only in Netlify or in the code. */
export const REGISTRY = Object.freeze([
  { id: "mail", mode: "scheduled", everyMin: EVERY_MIN.mail, keys: ["MAIL_TRANSPORT_KEY"], setting: "#/admin/mail" },
  { id: "newsletter", mode: "scheduled", everyMin: EVERY_MIN.newsletter, keys: ["NEWSLETTER_INGEST_KEY"], setting: "#/admin/announce/newsletters" },
  { id: "backup", mode: "scheduled", everyMin: EVERY_MIN.backup, keys: ["VOL_BACKUP_KEY"], setting: "#/admin/volmail/setup" },
  { id: "wall", mode: "ondemand", windowMin: 1440, keys: ["WALL_NOTES_URL"], setting: "" },
  { id: "profdev", mode: "ondemand", windowMin: 45 * 1440, keys: ["EMAIL_SENDS_KEY"], setting: "#/admin/opens" },
  { id: "netlify", mode: "platform", keys: [], setting: "" },
  { id: "database", mode: "platform", keys: [], setting: "" },
  { id: "publicsite", mode: "ondemand", windowMin: 60, keys: ["PUBLIC_SITE_SERVICE_KEYS"], setting: "#/admin/webforms" },
  { id: "spill", mode: "ondemand", windowMin: 60, keys: ["SPILL_SERVICE_KEYS"], setting: "" },
  { id: "eventsweep", mode: "ondemand", windowMin: 2 * 1440, keys: [], setting: "" },
]);

/* ---------------------------------------------------------------- the public answer */

/* The broad parts the public page names, and the timer each one is read from. "website" reads the note ordinary requests
   leave, and a problem there means the database did not answer. */
export const PARTS = Object.freeze(["website", "email"]);
const PART_TIMER = Object.freeze({ email: "mail" });
export const PUBLIC_STATES = Object.freeze(["operational", "paused", "degraded", "unknown"]);
/* Paused is a super admin's choice, so it does not count against the overall line; unknown does, below degraded. */
const RANK = Object.freeze({ operational: 0, paused: 0, unknown: 1, degraded: 2 });
const HOLD_MS = 60000;

/* The answer from the notes and a clock, and nothing else. Twin: mockPublicFrom in repo/assets/js/app.js. */
export function publicFrom(beats, nowMs) {
  const parts = PARTS.map((id) => {
    const timer = PART_TIMER[id] || id;
    const b = beats && beats[timer];
    const t = b && b.at ? Date.parse(b.at) : NaN;
    const allowedMin = id === "website" ? WEBSITE_STALE_MIN : OVERDUE_TURNS * EVERY_MIN[timer];
    let state = "unknown";
    if (Number.isFinite(t) && nowMs - t <= allowedMin * 60000) {
      state = b.pub === "paused" ? "paused" : b.pub === "problem" ? "degraded" : b.pub === "" ? "operational" : "unknown";
    }
    return { id, state };
  });
  const overall = parts.reduce((w, p) => (RANK[p.state] > RANK[w] ? p.state : w), "operational");
  return { ok: true, overall, parts, checkedAt: new Date(nowMs).toISOString() };
}

/* ---------------------------------------------------------------- the Status page's wording */

/* STATUS EDIT SHARED PERSISTENCE (his amendment, 3 November 2026; built 3 December 2026). The permitted wording:
   the only words on the public Status page an editor may change — the three overall lines, each part's name,
   description and paused line, and the four state words. Everything else on that page (the marks, the "Checked"
   line, the could-not-reach text) is built in and is not on this list, so it cannot be saved here. The wording
   lives in the quiet store beside the check-in notes: the public answer already reads that store and nothing
   else, so a save reaches the page without waking the database, and every editor sees the same saved words. */
export const STATUS_WORD_KEYS = Object.freeze([
  "overall.operational.title", "overall.operational.help",
  "overall.degraded.title", "overall.degraded.help",
  "overall.unknown.title", "overall.unknown.help",
  "part.website.name", "part.website.help", "part.website.paused",
  "part.email.name", "part.email.help", "part.email.paused",
  "state.operational", "state.paused", "state.degraded", "state.unknown",
]);
const STATUS_WORD_MAX = 200;

/* The saved map, or the reason there is none. A field saved empty is simply absent — that is the clear. */
export function cleanStatusWords(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return { error: fmt("srv:health:wording-not-object", "the wording was not an object") };
  const out = {};
  for (const [k, val] of Object.entries(v)) {
    if (!STATUS_WORD_KEYS.includes(k)) return { error: fmt("srv:health:wording-unknown-key", "{k} is not one the Status page can change", { k }) };
    if (typeof val !== "string") return { error: `${k} was not text` };
    const t = val.trim();
    if (t.length > STATUS_WORD_MAX) return { error: `${k} is over ${STATUS_WORD_MAX} characters` };
    if (t) out[k] = t;
  }
  return { words: out };
}

/* The saved words as the page may show them: the note is read through the same cleaning, so nothing outside the
   permitted keys can reach the public answer even if the note was written some other way. No store, no note or a
   store that cannot be read all answer {} — the page then shows its built-in wording, as it did before this existed. */
async function statusWords() {
  const s = quietStore();
  if (!s) return {};
  try {
    const c = cleanStatusWords(await s.get("status/words", { type: "json" }));
    return c.words || {};
  } catch { return {}; }
}

let held = null;
async function publicAnswer() {
  const t = quietNow();
  if (held && t >= held.t && t - held.t < HOLD_MS) return held.answer;
  const beats = {};
  for (const timer of [...Object.values(PART_TIMER), "website"]) beats[timer] = await beatOf(timer);
  const answer = publicFrom(beats, t);
  held = { t, answer };
  return answer;
}

/* ---------------------------------------------------------------- the private rows */

const keysOf = (names) => names.map((name) => ({ name, present: !!process.env[name] }));
/* One row's shape, every field present, so a reader never meets `undefined`; the Mock's rows have the same fields. */
function row(entry, ev = {}) {
  return {
    id: entry.id, mode: entry.mode, everyMin: entry.everyMin || 0,
    staleMin: entry.mode === "scheduled" ? entry.everyMin * OVERDUE_TURNS : entry.windowMin || 0,
    keys: ev.keys || keysOf(entry.keys), paused: ev.paused === true,
    checkedAt: iso(ev.checkedAt), okAt: iso(ev.okAt), problem: String(ev.problem || "").slice(0, 300), problemAt: iso(ev.problemAt),
    backlog: Number.isFinite(ev.backlog) ? ev.backlog : null, unavailable: ev.unavailable === true,
    setting: entry.setting, extra: ev.extra || {},
  };
}

/* Each connection's evidence, read the way its own pane reads it. */
const READ = {
  async mail() {
    const [f, v] = [await mailHealthFacts(), await backupHealthFacts()];
    const t = f.transport, g = v.gate;
    /* the sender is checking in as an account, or at a version, that may not send volunteer email (volMailGate) */
    const wrong = g.on && !!g.lastCheckAt && !g.sending;
    return { keys: [{ name: "MAIL_TRANSPORT_KEY", present: f.keySet }], checkedAt: t.lastCheckAt, okAt: t.lastSendAt,
             problem: t.lastError, problemAt: t.lastErrorAt,
             backlog: f.counts.approved,
             extra: { checkOkAt: t.lastCheckOkAt, senderBlocked: wrong, senderProblem: wrong ? g.reason : "" } };
  },
  async newsletter() {
    const f = await newsletterHealthFacts(), s = f.settings;
    /* OFF (sync-off.mjs, 10 December 2026): a sync that is off reads as paused —
       Health's standing word for a connection stopped on purpose, the event
       sweep's word — never as a problem for not checking in. */
    return { keys: [{ name: "NEWSLETTER_INGEST_KEY", present: f.keySet }], paused: s.paused || syncOff("newsletter"), checkedAt: s.lastCheckAt,
             okAt: s.lastImportAt, problem: s.lastError, problemAt: s.lastErrorAt };
  },
  async backup() {
    const b = (await backupHealthFacts()).backup;
    return { keys: [{ name: "VOL_BACKUP_KEY", present: b.keySet }], paused: syncOff("backup"), checkedAt: b.lastPullAt, okAt: b.lastAckAt,
             problem: b.lastError, problemAt: b.lastErrorAt, backlog: b.behind ? Math.max(0, b.latest - b.acked) : 0 };
  },
  async wall() {
    const c = await kvGet("wall_notes", null);
    return { checkedAt: c && c.at, okAt: c && c.at };
  },
  async profdev() {
    const r = await sql`SELECT MAX(created_at) AS made, MAX(sent_at) AS sent FROM email_sends WHERE source = 'newsletter'`;
    return { checkedAt: r[0] && r[0].made, okAt: r[0] && r[0].sent };
  },
  async publicsite() {
    const r = await sql`SELECT MAX(seen_at) AS at FROM spill_service_nonces WHERE key_id LIKE 'public-site:%'`;
    return { checkedAt: r[0] && r[0].at, okAt: r[0] && r[0].at };
  },
  async spill() {
    const r = await sql`SELECT MAX(seen_at) AS at FROM spill_service_nonces WHERE key_id NOT LIKE 'public-site:%'`;
    return { checkedAt: r[0] && r[0].at, okAt: r[0] && r[0].at };
  },
  async eventsweep() {
    const s = await eventRoutes.adminEventPurgeStatus.run();
    return { paused: s.enabled !== true, checkedAt: s.lastRun, okAt: s.lastRun,
             extra: { ttlDays: Number(s.ttlDays) || 0, lastCount: Number(s.lastCount) || 0 } };
  },
};

/* The database's own record of the newest migration it has applied. Netlify records the
   files it applied in netlify.migrations, one row per file, named as the folder is named;
   the local rig's kept database records its own in _local_migrations (netlify/lib/db.mjs).
   Either way the answer is the newest name, and its number is what Health pairs with the
   code's highest migration (BUILD_INFO.migration): the two disagreeing is a publish half
   applied. A database that keeps no record answers null — read as "not recorded", never
   as zero. */
async function dbMigrationLevel() {
  try {
    const r = await sql`SELECT MAX(name) AS name FROM netlify.migrations`;
    if (r[0] && r[0].name) return { name: String(r[0].name), level: (String(r[0].name).match(/^\d+/) || [""])[0] };
  } catch { /* no Netlify record here: fall through to the local rig's */ }
  try {
    const r = await sql`SELECT MAX(name) AS name FROM _local_migrations`;
    if (r[0] && r[0].name) return { name: String(r[0].name), level: (String(r[0].name).match(/^\d+/) || [""])[0] };
  } catch { /* no record either way */ }
  return { name: "", level: null };
}

async function healthRows() {
  const at = new Date().toISOString();
  let dbRead = true;
  const rows = [];
  for (const entry of REGISTRY) {
    if (entry.id === "netlify") {
      /* this answer is the function answering; the note store is what the public Status page reads */
      rows.push(row(entry, { checkedAt: at, okAt: at, extra: { notesReadable: (await activity()) !== undefined } }));
      continue;
    }
    if (entry.id === "database") { rows.push(null); continue; }
    try {
      rows.push(row(entry, await READ[entry.id]()));
    } catch (e) {
      console.error("health: evidence unreadable:", entry.id, e && e.message);
      if (entry.mode !== "platform") dbRead = false;
      rows.push(row(entry, { unavailable: true }));
    }
  }
  const di = REGISTRY.findIndex((x) => x.id === "database");
  const mig = await dbMigrationLevel();
  rows[di] = row(REGISTRY[di], dbRead ? { checkedAt: at, okAt: at, extra: { readable: true, repoMigration: BUILD_INFO.migration, dbMigration: mig.level, dbMigrationName: mig.name } } : { unavailable: true, extra: { readable: false } });
  return { checkedAt: at, rows, build: { ...BUILD_INFO, dbMigration: mig.level, dbMigrationName: mig.name } };
}

export const healthRoutes = {
  /* ---------- publicStatus · tier `public`, answered without the database ----------
     The public Status page's one read. Takes nothing from the request; keeps nothing about the caller. */
  publicStatus: {
    tier: "public",
    withoutDatabase: true,
    async run() {
      const a = await publicAnswer();
      const words = await statusWords();
      return { ok: true, overall: a.overall, parts: a.parts.map((p) => ({ id: p.id, state: p.state })), checkedAt: a.checkedAt,
               ...(Object.keys(words).length ? { words } : {}) };
    },
  },

  /* ---------- adminHealth · tier `super` ----------
     Every connection and its evidence, and the build stamp: the version, commit, context
     and migration level of the build answering, with the database's own migration level
     beside the code's, so the pane can say whether the two agree. Refresh on the pane
     asks for this again; it is the same read. */
  adminHealth: {
    tier: "super",
    async run() {
      return ok({ ...(await healthRows()), statusWords: await statusWords() });
    },
  },

  /* ---------- adminSaveStatusWording · tier `super` ----------
     The Status page's permitted wording, saved whole to the note publicStatus reads: a key
     the editor left empty is cleared, a key outside STATUS_WORD_KEYS refuses the save, and
     nothing here touches the database. The reply carries the saved map, so the editor that
     saved sees exactly what every other editor now sees. */
  adminSaveStatusWording: {
    tier: "super",
    async run({ body }) {
      const s = quietStore();
      if (!s) return { ok: false, error: fmt("srv:health:wording-store", "The wording could not be saved here.") };
      const c = cleanStatusWords(body && body.words);
      if (!c.words) return { ok: false, error: fmt("srv:health:wording-refused", "That wording was not saved: {why}.", { why: c.error }) };
      await s.setJSON("status/words", c.words);
      held = null;
      return ok({ words: c.words });
    },
  },
};
