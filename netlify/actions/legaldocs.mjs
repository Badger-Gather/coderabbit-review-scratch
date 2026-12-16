/* legaldocs.mjs — THE PUBLIC WEBSITE'S LEGAL DOCUMENTS, PUBLISHED IN CONNECT.
 *
 * The words a person reads or agrees to on badgersupports.org (its privacy policy, and any consent wording a form asks
 * people to agree to) are published here, one numbered version at a time. Three actions, spread into publicRoutes by
 * public.mjs:
 *
 *   adminLegalDocuments          tier super   every document's current version; one document's current words and its
 *                                             versions; one earlier version whole
 *   adminPublishLegalDocument    tier super   publish a new version of one document, against the version
 *                                             on screen
 *   publicLegalDocuments         server only  the website reads each document's current version, words and fingerprint
 *
 * WHO: super admins only. No permission line, ticked or otherwise, opens either admin action to anyone else.
 *
 * A VERSION is { doc, title, version, words, sha256, publishedBy, publishedAt }. `sha256` is the hex SHA-256 of
 * the UTF-8 bytes of `words`, stored and served exactly as published. Every version is kept whole and never rewritten.
 * A publish names the version it was made against (0 for a document's first) and is refused, with the current state,
 * when that is not the current one.
 *
 * STORAGE (kv): `legal_doc:<doc>` the current version; `ver:legal-doc:<doc>:<number>` each version whole. Backup and
 * restore skip `ver:`, so a restore cannot rewind the numbering and a number is never taken twice.
 *
 * AGREEMENTS: the website's form delivery (publicFormIngest, publicsite.mjs) may carry `agreements`, each naming the
 * document, version and fingerprint the person saw. agreementsOf below decides whether they are the current ones; an
 * agreement to anything else is refused there as a page that is out of date, and no record is made.
 *
 * "Server only" is tier `public` behind verifyPublicCall: without PUBLIC_SITE_SERVICE_KEYS, or with any signature
 * failure, it answers exactly like an unknown action. The Mock in repo/assets/js/app.js holds the two admin actions'
 * twins; the demo has no website, so the signed read has none. ops/suite_legal_documents.mjs proves both.
 */
import { sql } from "../lib/db.mjs";
import { kvGet } from "../lib/store.mjs";
import { canonicalJson } from "../lib/spill-service.mjs";
import { verifyPublicCall, publicSigned } from "../lib/public-service.mjs";
import { cleanMark, markClean } from "../lib/quiet.mjs";
import { UNKNOWN, sha256Hex } from "./spill.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

export const LEGAL_SCHEMA = "bss.legal-documents/1";
const CUR = "legal_doc:", VER = "ver:legal-doc:";
export const LEGAL_DOC_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const HEX64 = /^[0-9a-f]{64}$/;
export const LEGAL_TITLE_MAX = 120, LEGAL_WORDS_MAX = 200000;
const AGREEMENTS_MAX = 20;
/* Words keep line breaks and tabs; no other control character. A title is one line. */
const WORDS_CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/;
const LINE_CONTROL = /[\u0000-\u001f\u007f]/;
const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
export const legalSha = (words) => sha256Hex(words);

const verKey = (doc, n) => VER + doc + ":" + String(n).padStart(6, "0");
async function versionsOf(doc) {
  return (await sql`SELECT value FROM kv WHERE key LIKE ${VER + doc + ":%"}`).map((r) => r.value)
    .filter((v) => v && v.doc === doc && Number.isInteger(v.version)).sort((a, b) => b.version - a.version);
}
const summary = (r) => ({ version: r.version, title: r.title, sha256: r.sha256, publishedBy: r.publishedBy, publishedAt: r.publishedAt });
async function stateOf(doc) {
  const record = await kvGet(CUR + doc, null), versions = await versionsOf(doc);
  return { doc, record, version: (record && record.version) || 0, versions: versions.slice(0, 100).map(summary) };
}
async function currentAll() {
  return (await sql`SELECT value FROM kv WHERE key LIKE ${CUR + "%"}`).map((r) => r.value)
    .filter((v) => v && LEGAL_DOC_RE.test(String(v.doc)) && Number.isInteger(v.version)).sort((a, b) => (a.doc < b.doc ? -1 : a.doc > b.doc ? 1 : 0));
}

const MSG = {
  badDoc: () => fmt("srv:legal:bad-doc", "Unable to Open. A document id is lowercase letters, digits and hyphens, at most 60."),
  stale: () => fmt("srv:legal:stale", "Unable to Publish. Somebody else published a version first. The current words are shown; make your change again."),
  title: () => fmt("srv:legal:title", "Unable to Publish. The title is one line, at most {max} characters.", { max: LEGAL_TITLE_MAX }),
  words: () => fmt("srv:legal:words", "Unable to Publish. The words cannot be empty, and are at most {max} characters.", { max: LEGAL_WORDS_MAX }),
  same: () => fmt("srv:legal:no-change", "Unable to Publish. Nothing changed."),
  noVersion: () => fmt("srv:legal:no-version", "Unable to Open That Version. It is not in this document's history."),
  outOfDate: () => fmt("srv:legal:out-of-date", "Unable to Send. This page is out of date: the wording you agreed to has changed. Reload the page, read it again, and send."),
};

/* The agreements a form delivery carries, checked against what is published now.
   Absent, null or [] → { list: null }: the delivery goes on exactly as it did before agreements existed.
   Out of shape → { bad: true }. Any one not the document's current version and fingerprint → { stale: true, current },
   `current` naming each document's current { doc, version, sha256 } (or null when it has none).
   Otherwise → { list }, each { doc, version, sha256 } exactly as sent. */
export async function agreementsOf(raw) {
  if (raw === undefined || raw === null || (Array.isArray(raw) && !raw.length)) return { list: null };
  if (!Array.isArray(raw) || raw.length > AGREEMENTS_MAX) return { bad: true };
  const seen = new Set(), list = [];
  for (const a of raw) {
    if (!plain(a) || Object.keys(a).sort().join() !== "doc,sha256,version") return { bad: true };
    if (typeof a.doc !== "string" || !LEGAL_DOC_RE.test(a.doc) || seen.has(a.doc)) return { bad: true };
    if (!Number.isInteger(a.version) || a.version < 1 || typeof a.sha256 !== "string" || !HEX64.test(a.sha256)) return { bad: true };
    seen.add(a.doc);
    list.push({ doc: a.doc, version: a.version, sha256: a.sha256 });
  }
  const current = [];
  let stale = false;
  for (const a of list) {
    const c = await kvGet(CUR + a.doc, null);
    current.push(c ? { doc: a.doc, version: c.version, sha256: c.sha256 } : { doc: a.doc, version: null, sha256: null });
    if (!c || c.version !== a.version || c.sha256 !== a.sha256) stale = true;
  }
  return stale ? { stale: true, current } : { list };
}
export const legalOutOfDate = (current) => no(MSG.outOfDate(), { outOfDate: true, current });
export const sameAgreements = (a, b) => canonicalJson(a || null) === canonicalJson(b || null);

export const legalDocRoutes = {
  /* With no `doc`: every document's current version, without its words. With `doc`: that document's current version
     whole, and its versions newest first (a document never published answers version 0 and no versions). With
     `version` as well: that version whole as `earlier`. */
  adminLegalDocuments: {
    tier: "super",
    async run({ body }) {
      if (body.doc === undefined) {
        return ok({ documents: (await currentAll()).map((r) => ({ doc: r.doc, title: r.title, version: r.version, sha256: r.sha256,
          publishedAt: r.publishedAt, publishedBy: r.publishedBy })) });
      }
      const doc = String(body.doc);
      if (!LEGAL_DOC_RE.test(doc)) return no(MSG.badDoc());
      const state = await stateOf(doc);
      if (body.version === undefined) return ok(state);
      const n = Number(body.version), earlier = Number.isInteger(n) && n > 0 ? await kvGet(verKey(doc, n), null) : null;
      if (!earlier) return no(MSG.noVersion(), state);
      return ok({ ...state, earlier });
    },
  },
  /* Body { doc, expectedVersion, title, words }. */
  adminPublishLegalDocument: {
    tier: "super",
    async run({ body, session }) {
      const doc = String(body.doc || "");
      if (!LEGAL_DOC_RE.test(doc)) return no(MSG.badDoc());
      const state = await stateOf(doc), was = state.record;
      if (body.expectedVersion !== state.version) return no(MSG.stale(), state);
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title || title.length > LEGAL_TITLE_MAX || LINE_CONTROL.test(title)) return no(MSG.title(), { at: "title" });
      const words = body.words;
      if (typeof words !== "string" || !words.trim() || words.length > LEGAL_WORDS_MAX || WORDS_CONTROL.test(words)) return no(MSG.words(), { at: "words" });
      const sha256 = legalSha(words);
      if (was && was.sha256 === sha256 && was.title === title) return no(MSG.same(), state);
      const version = Math.max(state.version, ...(await versionsOf(doc)).map((v) => v.version), 0) + 1;
      const record = { schema: LEGAL_SCHEMA, doc, title, version, words, sha256, publishedBy: session.u, publishedAt: new Date().toISOString() };
      const vk = verKey(doc, version);
      let wrote = [];
      try {
        wrote = await sql`
          WITH changed AS (INSERT INTO kv (key, value, updated_at) SELECT ${CUR + doc}, ${JSON.stringify(record)}::jsonb, NOW()
              WHERE NOT EXISTS (SELECT 1 FROM kv WHERE key = ${vk})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
              WHERE kv.value IS NOT DISTINCT FROM ${was === null ? null : JSON.stringify(was)}::jsonb RETURNING key),
          kept AS (INSERT INTO kv (key, value, updated_at) SELECT ${vk}, ${JSON.stringify(record)}::jsonb, NOW() FROM changed RETURNING key)
          SELECT key FROM changed`;
      } catch { wrote = []; }
      if (!wrote.length) return no(MSG.stale(), await stateOf(doc));
      return ok({ ...(await stateOf(doc)), _log: {
        summary: fmt("srv:legal:published", "Website document {doc} published as version {n}", { doc, n: version }), target: CUR + doc,
        prev: was ? { version: was.version, sha256: was.sha256 } : null, next: { version, sha256 } } });
    },
  },
  /* ---------- publicLegalDocuments · tier `public`, behind the website's signature ----------
     Body {}. Answer { ok, schema, documents: [{ id, title, version, sha256, words, publishedAt }] }, sorted by id: each
     published document's current version only, nothing about who published it or why. Before the first publish,
     `documents: []`. */
  publicLegalDocuments: {
    tier: "public",
    /* Answered quietly (11 December 2026, the residual timer-door audit;
       public.mjs › drawQuiet): the website reads these at most once a
       minute per warm instance, and a publish is a write that spoils the
       note, so a new version still reads live on the next draw. */
    async quiet({ req, rawBody, deploy, token }) {
      if (!req || rawBody == null || !publicSigned(req, rawBody)) return null;
      const mark = await cleanMark("pub-legal", "all", deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const reply = { ok: true, schema: LEGAL_SCHEMA, documents: (await currentAll()).map((r) => ({ id: r.doc, title: r.title, version: r.version,
        sha256: r.sha256, words: r.words, publishedAt: r.publishedAt })) };
      if (quiet && quiet.token !== undefined) {
        await markClean("pub-legal", "all", quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },
};
