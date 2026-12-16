/* formwords.mjs — THE WORDS ON THE PUBLIC WEBSITE'S FORMS, CHANGED IN CONNECT.
 *
 * A form's questions, its field and option ids and what it collects belong to the website (its content/forms/*.json);
 * Connect changes only the words people read there. Five actions, spread into publicRoutes by public.mjs:
 *
 *   publicFormDefinitions   server only  the website's server sends each form's id, its version and its wording slots,
 *                                        each slot an id the website chooses and the words it ships. That is the base.
 *   publicFormWording       server only  ...and reads back, per form, the words changed here: overrides only
 *   publicSaveFormWording   server only  ...and saves words a director changed on the website's own staff pages,
 *                                        through the same save adminSaveFormWording makes (below)
 *   adminFormWording        tier admin   the forms this person may change the words of; one form's base, its current
 *                                        words and its versions
 *   adminSaveFormWording    tier admin   change some slots' words against the version and base on screen
 *
 * WHO: through Connect's own editor, a super admin, every form; anyone else only with the form's `forms.words:<form>`
 * line in Website Permissions (PUBLIC_SITE_CAPS in publicsite.mjs), which only the director tier can be given. The
 * router refuses a member first. Through the website's staff pages, the person the website names must hold that
 * form's `forms.switch:<form>` line — the open-and-close permission, because those pages are the switch's pages —
 * read from the person's own row here, so the website cannot widen it. Either door saves into the same store, so a
 * change made in one place is the change the other place reads.
 *
 * WHAT CAN NEVER CHANGE FROM HERE: a slot the base does not list cannot be written, so no question, option or id is
 * added, removed or renamed; only words are stored, keyed by the website's own slot ids. An empty change puts the
 * website's words back. Words are one line of plain text: the website escapes them as it renders.
 *
 * STORAGE (kv): `public_form_base:<form>` the latest base; `public_form_words:<form>` the current overrides with their
 * version; `ver:form-words:<form>:<number>` each saved version whole, never rewritten. Backup and restore skip `ver:`, so a
 * restore cannot rewind the numbering and a number is never taken twice. A save names the version and the base digest
 * it was made against and is refused, with the current state, when either has moved.
 *
 * "Server only" is tier `public` behind verifyPublicCall: without PUBLIC_SITE_SERVICE_KEYS, or with any signature
 * failure, all three answer exactly like an unknown action. The Mock in repo/assets/js/app.js holds the two admin
 * actions' twins; the demo has no website, so the server-only actions have none. ops/suite_form_wording.mjs proves
 * all five.
 */
import crypto from "node:crypto";
import { sql } from "../lib/db.mjs";
import { kvGet } from "../lib/store.mjs";
import { canonicalJson } from "../lib/spill-service.mjs";
import { verifyPublicCall, publicSigned } from "../lib/public-service.mjs";
import { cleanMark, markClean } from "../lib/quiet.mjs";
import { UNKNOWN, sha256Hex } from "./spill.mjs";
import { PUBLIC_SITE_CAPS, publicSiteGrants, readPublicSitePermissions, scopesFrom } from "./publicsite.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

export const FORM_WORDING_SCHEMA = "bss.form-wording/1";
const LINE = "forms.words:";
/* The forms are the catalog's own lines, so a form gets an editor exactly when it gets a permission line. */
export const WORDING_FORMS = PUBLIC_SITE_CAPS.filter((c) => c.id.startsWith(LINE)).map((c) => c.id.slice(LINE.length));
const BASE = "public_form_base:", CUR = "public_form_words:", VER = "ver:form-words:";
export const SLOT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
export const WORDS_MAX = 4000;
const SLOTS_MAX = 800, FORMS_MAX = 60;
/* One line: no control character at all, newline included. */
const CONTROL = /[\u0000-\u001f\u007f]/;
const slotsSha = (slots) => sha256Hex(canonicalJson(slots));
const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);

/* Whether this session may change this form's words: the super tier's wildcard, or the director tier's tick. */
export async function mayWord(session, form) {
  const g = publicSiteGrants(String((session && session.t) || ""), await readPublicSitePermissions());
  return WORDING_FORMS.includes(form) && (g.includes(LINE + "*") || g.includes(LINE + form));
}
async function wordableForms(session) {
  const g = publicSiteGrants(String((session && session.t) || ""), await readPublicSitePermissions());
  return WORDING_FORMS.filter((f) => g.includes(LINE + "*") || g.includes(LINE + f));
}
const verKey = (form, n) => VER + form + ":" + String(n).padStart(6, "0");
async function versionsOf(form) {
  return (await sql`SELECT value FROM kv WHERE key LIKE ${VER + form + ":%"}`).map((r) => r.value)
    .filter((v) => v && Number.isInteger(v.version)).sort((a, b) => b.version - a.version);
}
const summary = (r) => ({ version: r.version, revision: r.revision, savedAt: r.savedAt, savedBy: r.savedBy, changed: Object.keys(r.slots || {}).length });
async function stateOf(form) {
  const base = await kvGet(BASE + form, null), record = await kvGet(CUR + form, null), versions = await versionsOf(form);
  return { form, base, record, version: (record && record.version) || 0, baseSha256: (base && base.sha256) || "",
    versions: versions.slice(0, 50).map(summary) };
}

const MSG = {
  noForm: () => fmt("srv:formwords:no-form", "Unable to Open. That is not one of the website's forms."),
  notYours: () => fmt("srv:formwords:not-yours", "Unable to Save. You have not been given the wording of this form."),
  notYoursOpen: () => fmt("srv:formwords:not-yours-open", "Unable to Open. You have not been given the wording of this form."),
  noBase: () => fmt("srv:formwords:no-base", "Unable to Save. The website has not sent this form yet."),
  stale: () => fmt("srv:formwords:stale", "Unable to Save Wording. Somebody else changed it, or the website sent a new version of the form. The current words are shown; make your change again."),
  bad: (at) => fmt("srv:formwords:bad", "Unable to Save Wording. Check {at}: words are one line of text, at most {max} characters.", { at, max: WORDS_MAX }),
  unknown: (at) => fmt("srv:formwords:unknown-slot", "Unable to Save Wording. {at} is not on this form; only the words of what the form already asks can change.", { at }),
  same: () => fmt("srv:formwords:no-change", "Unable to Save Wording. Nothing changed."),
  noVersion: () => fmt("srv:formwords:no-version", "Unable to Open That Version. It is not in this form's wording history."),
};

/* A base as the website sent it, or `{ at }` naming the first thing that is wrong. */
export function baseOf(raw) {
  if (!plain(raw)) return { at: "the form" };
  const id = String(raw.id || "");
  if (!WORDING_FORMS.includes(id)) return { at: id ? `form ${id}` : "the form" };
  if (!Number.isInteger(raw.version) || raw.version < 1) return { at: `form ${id}` };
  if (!plain(raw.slots)) return { at: `form ${id}` };
  const keys = Object.keys(raw.slots);
  if (!keys.length || keys.length > SLOTS_MAX) return { at: `form ${id}` };
  const slots = {};
  for (const k of keys) {
    const v = raw.slots[k];
    if (!SLOT_ID_RE.test(k) || typeof v !== "string" || v.length > WORDS_MAX) return { at: `form ${id}, ${k}` };
    slots[k] = v;
  }
  return { form: id, version: raw.version, slots };
}

/* The one save, whichever door it came through: some slots' new words against the version and the base the saver
   was shown. A change to "" or to the website's own words puts that slot back; every other slot keeps what it had.
   `savedBy` is the person's username here; `via` names the door in the audit line only — the version record is the
   same shape from either door, so the history never has to say which screen a change was typed on. */
async function saveWording(form, body, savedBy, via) {
  const state = await stateOf(form), base = state.base, was = state.record;
  if (!base) return no(MSG.noBase(), state);
  if (body.expectedVersion !== state.version || body.baseSha256 !== base.sha256) return no(MSG.stale(), state);
  if (!plain(body.changes) || !Object.keys(body.changes).length) return no(MSG.bad("the changes"), { at: "the changes" });
  const slots = { ...((was && was.slots) || {}) };
  for (const [k, v] of Object.entries(body.changes)) {
    if (!Object.prototype.hasOwnProperty.call(base.slots, k)) return no(MSG.unknown(k), { at: k });
    if (typeof v !== "string" || v.length > WORDS_MAX || CONTROL.test(v)) return no(MSG.bad(k), { at: k });
    const words = v.trim();
    if (!words || words === base.slots[k]) delete slots[k]; else slots[k] = words;
  }
  const sha256 = slotsSha(slots);
  if (was && sha256 === was.sha256) return no(MSG.same(), state);
  if (!was && !Object.keys(slots).length) return no(MSG.same(), state);
  const version = Math.max(state.version, ...(await versionsOf(form)).map((v) => v.version), 0) + 1;
  const record = { schema: FORM_WORDING_SCHEMA, form, version, revision: `v${version}-${crypto.randomBytes(6).toString("hex")}`, slots, sha256,
    baseVersion: base.version, baseSha256: base.sha256, savedAt: new Date().toISOString(), savedBy };
  const vk = verKey(form, version);
  let wrote = [];
  try {
    wrote = await sql`
      WITH changed AS (INSERT INTO kv (key, value, updated_at) SELECT ${CUR + form}, ${JSON.stringify(record)}::jsonb, NOW()
          WHERE NOT EXISTS (SELECT 1 FROM kv WHERE key = ${vk})
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          WHERE kv.value IS NOT DISTINCT FROM ${was === null ? null : JSON.stringify(was)}::jsonb RETURNING key),
      kept AS (INSERT INTO kv (key, value, updated_at) SELECT ${vk}, ${JSON.stringify(record)}::jsonb, NOW() FROM changed RETURNING key)
      SELECT key FROM changed`;
  } catch { wrote = []; }
  if (!wrote.length) return no(MSG.stale(), await stateOf(form));
  return ok({ ...(await stateOf(form)), _log: {
    summary: via === "website"
      ? fmt("srv:formwords:saved-website", "Wording of the website's {form} form saved through the website's staff page as version {n}.", { form, n: version })
      : fmt("srv:formwords:saved", "Wording of the website's {form} form saved as version {n}.", { form, n: version }), target: CUR + form,
    prev: was ? { version: was.version, changed: Object.keys(was.slots).length } : null, next: { version, changed: Object.keys(slots).length } } });
}

/* THE WEBSITE'S TWO READS, ANSWERED QUIETLY (11 December 2026, the residual
 * timer-door audit; public.mjs › drawQuiet carries the reasoning). The
 * wording read is asked at most once a minute per warm instance and the
 * definitions are re-sent by every fresh instance; both paid the prime, the
 * ceiling's upsert and a spent nonce per call. The wording answer is noted
 * whole; a definitions send is noted under a hash of the forms it carried,
 * with every form answered "same", so a repeat send — the only kind a note
 * can ever answer — costs no statement. A wording save is a write and
 * spoils both notes, so changed words still read live on the next draw. */
const defsKey = (body) => sha256Hex(canonicalJson((body && body.forms) || null));

export const formWordRoutes = {
  /* ---------- publicFormDefinitions · tier `public`, behind the website's signature ----------
     Body { forms: [{ id, version, slots: { slotId: words } }] }. All or nothing: one form out of shape refuses the call
     naming it, and nothing is stored. A form sent again with the same version and slots is left as it was. */
  publicFormDefinitions: {
    tier: "public",
    async quiet({ body, req, rawBody, deploy, token }) {
      if (!body || !Array.isArray(body.forms) || !req || rawBody == null || !publicSigned(req, rawBody)) return null;
      const mark = await cleanMark("pub-form-defs", defsKey(body), deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ req, rawBody, body, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const list = body && body.forms;
      if (!Array.isArray(list) || list.length > FORMS_MAX) return no(fmt("srv:formwords:defs-bad", "Refused. Check {at}.", { at: "forms" }), { at: "forms" });
      const seen = new Set(), bases = [];
      for (const raw of list) {
        const b = baseOf(raw);
        if (!b.form || seen.has(b.form)) { const at = b.at || `form ${b.form}`; return no(fmt("srv:formwords:defs-bad", "Refused. Check {at}.", { at }), { at }); }
        seen.add(b.form); bases.push(b);
      }
      const out = [];
      for (const b of bases) {
        const sha256 = slotsSha(b.slots), was = await kvGet(BASE + b.form, null);
        if (was && was.version === b.version && was.sha256 === sha256) { out.push({ id: b.form, version: b.version, sha256, stored: "same" }); continue; }
        const value = { form: b.form, version: b.version, sha256, slots: b.slots, receivedAt: new Date().toISOString() };
        await sql`INSERT INTO kv (key, value, updated_at) VALUES (${BASE + b.form}, ${JSON.stringify(value)}::jsonb, NOW())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
        out.push({ id: b.form, version: b.version, sha256, stored: "new" });
      }
      if (quiet && quiet.token !== undefined) {
        await markClean("pub-form-defs", defsKey(body), quiet.token, quiet.deploy,
          { reply: { ok: true, forms: out.map((f) => ({ ...f, stored: "same" })) } });
      }
      return ok({ forms: out });
    },
  },
  /* ---------- publicFormWording · tier `public`, behind the website's signature ----------
     { schema, forms: { [form]: { version, sha256, slots } } }: every form whose words were ever saved here, its current
     overrides only, `sha256` the hex SHA-256 of their canonical JSON. A form whose words were all put back is listed with
     `slots: {}`. Nothing about who saved them. */
  publicFormWording: {
    tier: "public",
    async quiet({ req, rawBody, deploy, token }) {
      if (!req || rawBody == null || !publicSigned(req, rawBody)) return null;
      const mark = await cleanMark("pub-form-words", "all", deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const forms = {};
      for (const f of WORDING_FORMS) {
        const r = await kvGet(CUR + f, null);
        if (r && plain(r.slots)) forms[f] = { version: r.version, sha256: r.sha256, slots: r.slots };
      }
      const reply = { ok: true, schema: FORM_WORDING_SCHEMA, forms };
      if (quiet && quiet.token !== undefined) {
        await markClean("pub-form-words", "all", quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },
  /* The forms this person may change the words of. With `form`, that form's base, current record and versions; with
     `version` as well, that version whole as `earlier`. */
  adminFormWording: {
    tier: "admin",
    async run({ body, session }) {
      const mine = await wordableForms(session);
      if (body.form === undefined) {
        const forms = [];
        for (const f of mine) {
          const base = await kvGet(BASE + f, null), r = await kvGet(CUR + f, null);
          forms.push({ form: f, title: (base && typeof base.slots.title === "string" && base.slots.title) || "", received: !!base,
            version: (r && r.version) || 0, changed: r ? Object.keys(r.slots || {}).length : 0, savedAt: (r && r.savedAt) || null });
        }
        return ok({ forms, noAccess: !forms.length });
      }
      const form = String(body.form);
      if (!WORDING_FORMS.includes(form)) return no(MSG.noForm());
      if (!mine.includes(form)) return no(MSG.notYoursOpen());
      const state = await stateOf(form);
      if (body.version === undefined) return ok(state);
      const n = Number(body.version), earlier = Number.isInteger(n) && n > 0 ? await kvGet(verKey(form, n), null) : null;
      if (!earlier) return no(MSG.noVersion(), state);
      return ok({ ...state, earlier });
    },
  },
  /* Body { form, expectedVersion, baseSha256, changes: { slotId: words } }. The save is saveWording's, above. */
  adminSaveFormWording: {
    tier: "admin",
    async run({ body, session }) {
      const form = String(body.form || "");
      if (!WORDING_FORMS.includes(form)) return no(MSG.noForm());
      if (!(await mayWord(session, form))) return no(MSG.notYours());
      return saveWording(form, body, session.u, "connect");
    },
  },
  /* ---------- publicSaveFormWording · tier `public`, behind the website's signature ----------
     Body { form, actor, expectedVersion, baseSha256, changes: { slotId: words } }. The website's server sends this
     when a director changes a form's words on the website's own staff pages, so those pages and Connect's editor
     keep one store between them. `actor` is the subject the sign-in note named for that director; the person is
     read from their own row here, and the save is allowed only while they are active, have no password change
     outstanding, and hold the form's `forms.switch:<form>` line or the wildcard (scopesFrom — the same answer
     publicSsoStatus gives the website about this person). The save itself is saveWording's, unchanged: only the
     base's slots, the same validation, the same version record with the person's username as its saver. */
  publicSaveFormWording: {
    tier: "public",
    async run({ req, rawBody, body }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const form = String(body.form || "");
      if (!WORDING_FORMS.includes(form)) return no(MSG.noForm());
      const sub = typeof body.actor === "string" ? body.actor : "";
      const rows = sub && sub.length <= 200 ? await sql`SELECT username, tier, active, must_change, profile FROM people WHERE subject = ${sub}` : [];
      const p = rows[0];
      const scopes = p && p.active && !p.must_change ? scopesFrom(p, await readPublicSitePermissions()) : [];
      if (!scopes.includes("forms.switch:*") && !scopes.includes("forms.switch:" + form)) return no(MSG.notYours());
      /* The reply is the save's outcome only — never the record or the history, whose savers the read door
         never sends either (publicFormWording, above): who saved is shown to Connect's own editors, in the
         wording history, not handed to the website. The version and the base digest are what the website
         needs to tell a stale refusal from a saved one; it reads the words themselves back the usual way. */
      const r = await saveWording(form, body, p.username, "website");
      const out = { ok: r.ok, form, version: r.version, baseSha256: r.baseSha256 };
      if (r.error) out.error = r.error;
      if (r.at) out.at = r.at;
      if (r._log) out._log = r._log;
      return out;
    },
  },
};
