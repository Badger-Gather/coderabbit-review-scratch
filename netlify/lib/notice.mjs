/* The privacy notice and terms: which version is current, who has agreed to it, and which
 * actions a person who has not agreed may still call.
 *
 * ---------------------------------------------------------------------------------------
 * THE HONEST LIMIT. The record proves an account holding a valid session ticked a box. It
 * does not prove identity beyond the password that opened that session.
 *
 * And one consequence of that, which is Nicholas's own ruling of 4 August 2026 rather than
 * an oversight: AGREEMENT COMES FIRST, before the must-change-password screen. So a session
 * opened with the starting password the roster import set — a password a director chose and
 * a director could know — can tick the box. The alternative order was recommended and was
 * overruled, on the grounds that somebody should agree to the terms before doing anything on
 * the site, including setting their own password. The trade is written here rather than
 * hidden: what the row proves is "whoever held this account's password at this moment
 * agreed", and for a first sign-in that password may not yet be a secret only they know.
 *
 * The same sentence appears in repo/docs/ADMIN-GUIDE.md and in the delivery message, because
 * an honest limit that lives only in a source comment is a limit nobody who relies on the
 * record will ever read.
 * ---------------------------------------------------------------------------------------
 *
 * WHAT IS DERIVED AND WHAT IS STORED. `NOTICE_VERSION`, `NOTICE_SHA256` and `NOTICE_DOC_ID`
 * come from netlify/lib/builtin-notice.mjs, which ops/build_public.mjs GENERATES from
 * repo/modules/legal.json on every build — the same path it already uses for the gated
 * modules and the built-in training. The build refuses to run if repo/assets/js/app.js's own
 * `NOTICE_VERSION` disagrees with the JSON's, so the two halves cannot drift.
 *
 * THE CLIENT NEVER SUPPLIES ANY OF IT. `acceptNotice` takes no version, no hash and no
 * document id; it reads all three from this module. A client that could name the version it
 * was agreeing to could agree to a version nobody published, and the row would look exactly
 * like a real one.
 */

import crypto from "node:crypto";
import { sql, asMaintenance } from "./db.mjs";
import { kvGet, kvSet } from "./store.mjs";
import { NOTICE_VERSION, NOTICE_SHA256, NOTICE_DOC_ID, NOTICE_BODY } from "./builtin-notice.mjs";
import { INSTANCE } from "./instance.generated.mjs";
/* W2A · A NAMESPACE IMPORT FOR THE REGISTRY, AND THE FOUR CONSTANTS BY NAME. That asymmetry is
   deliberate and it is a bootstrap fix, found by regenerating the generated file from scratch.
   ops/build_public.mjs GENERATES builtin-notice.mjs, and to check that the version is not moving
   backwards it IMPORTS THIS FILE first. A named import of `NOTICE_DOCS` therefore made the build
   unable to run whenever the generated file predated the registry — a SyntaxError at import time,
   and the only thing that could have repaired the file was the build that could no longer start.
   A namespace import is absent-tolerant, so the build can always regenerate.
   THE FALLBACK IS THE PRIVACY NOTICE ALONE, AND IT SAYS SO. Not a guess at what else might
   exist: with an old generated file the only document whose bytes are in hand is `legal`, and
   every other id is then refused by requireNoticeDoc() rather than served the wrong text.
   gates/drift.mjs raises P0 generated-stale for a registry that is missing a document, so this
   state is loud in the gate as well as in the log. */
import * as builtinNotice from "./builtin-notice.mjs";

const NOTICE_DOCS = builtinNotice.NOTICE_DOCS || (() => {
  console.warn("notice: netlify/lib/builtin-notice.mjs carries no NOTICE_DOCS registry — it " +
    "predates the multi-document change. Only the privacy notice is available; every other " +
    "document id will be refused. Regenerate with: node ops/build_public.mjs");
  return { [NOTICE_DOC_ID]: { id: NOTICE_DOC_ID, version: NOTICE_VERSION, sha256: NOTICE_SHA256, body: NOTICE_BODY, cdn: true } };
})();
const NOTICE_DOC_IDS = builtinNotice.NOTICE_DOC_IDS || Object.keys(NOTICE_DOCS);
const noticeDocOf = builtinNotice.noticeDocOf ||
  ((id) => (Object.prototype.hasOwnProperty.call(NOTICE_DOCS, id) ? NOTICE_DOCS[id] : null));

export { NOTICE_VERSION, NOTICE_SHA256, NOTICE_DOC_ID, NOTICE_BODY,
         NOTICE_DOCS, NOTICE_DOC_IDS, noticeDocOf };

/* ================= W2A · MORE THAN ONE DOCUMENT =================
 *
 * 8 August 2026. Everything below used to name `NOTICE_DOC_ID` directly. It now takes a
 * `docId`, DEFAULTING TO IT, so every call site that existed before this change keeps its exact
 * behaviour without being edited — twenty of them, none touched.
 *
 * `"legal"` IS FROZEN AND IS NOT NEGOTIABLE. It is the `doc_id` on every acceptance row every
 * member has ever signed, and `acceptances` is append-only by trigger (migration
 * 008_acceptance, BEFORE UPDATE OR DELETE OR TRUNCATE), so a re-slug could not be repaired —
 * the rows could not be re-pointed and the only remedy would be fresh assent from every member.
 * Nothing here renames it, namespaces it, or turns it into a compound key.
 *
 * NO MIGRATION WAS NEEDED AND NONE WAS MADE. `acceptances.doc_id` and `notice_versions.doc_id`
 * are plain `TEXT NOT NULL` with no CHECK, no enum and no foreign key; the acceptances table
 * has no UNIQUE constraint at all and its one index leads with (username, doc_id); the only
 * UNIQUE in the feature is `notice_versions_doc_hash ON (doc_id, text_sha256)`, which is
 * doc-scoped, and `version` is in no key — so two documents both starting at "1.0" is an
 * ordinary state. The tables were doc-generic from the day they were written.
 *
 * AN ID THIS BUILD DID NOT PUBLISH IS REFUSED, LOUDLY, EVERYWHERE. The one thing that must
 * never happen is one document's text being seeded, served or agreed to under another
 * document's id — the acceptance rows would then name a document nobody was shown, and they
 * cannot be corrected. So there is no fall back to the privacy notice for an unknown id and no
 * "" default: there is a throw. */
export class UnknownNoticeDocument extends Error {}

/* The registry entry for a document, or a refusal. Every doc-scoped function below goes through
   this before it touches the database, so an id the build did not publish cannot reach a query
   at all — let alone an INSERT. */
export function requireNoticeDoc(docId) {
  const id = String(docId == null ? "" : docId);
  const doc = noticeDocOf(id);
  if (!doc) {
    throw new UnknownNoticeDocument(
      `notice: "${id}" is not a document this build published. The documents that exist are ` +
      `[${NOTICE_DOC_IDS.join(", ")}]. Refusing rather than falling back: serving or recording ` +
      `one document's text under another document's id would write acceptance rows naming a ` +
      `document nobody was shown, and acceptances is append-only (migration 008_acceptance).`);
  }
  return doc;
}

/* True when the build published this document. For a caller that wants to ask rather than be
   refused — the actions use it to turn an unknown id into a member-readable error instead of a
   500. */
export function isNoticeDoc(docId) {
  return !!noticeDocOf(String(docId == null ? "" : docId));
}

/* ---------- what a person who has not yet agreed may still do ----------
 *
 * ONE PLACE. The router reads this set and nothing else; there is no second list, no per-route
 * `skipAcceptance: true` flag and no `if (action === …)` anywhere in the dispatch. A gate whose
 * exceptions are scattered is a gate whose exceptions cannot be counted, and the whole point of
 * this one is that somebody can read the list and see the shape of the hole.
 *
 * WHY EACH OF THE THREE IS HERE:
 *
 *   changePassword — a session that must change its password and may not agree yet would be a
 *     dead end in one direction or the other. Nicholas's ruling puts agreement first, so this
 *     is not needed to escape the gate; it is here so that the ONE thing a person can always
 *     do about their own account's security is never blocked by a document.
 *   noticeState  — reading which version is current and whether you have agreed to it. Refusing
 *     this would mean the screen could not tell you what you are being asked to agree to.
 *   acceptNotice — the way out. Obvious, and it is the entry whose absence would lock every
 *     account on the site out of the site permanently.
 *
 * WHAT IS DELIBERATELY NOT HERE, AND WHY IT IS SAFE. `login`, `resume`, `forget` and
 * `bootstrap` are tier `public`, and the acceptance check runs INSIDE the router's
 * `if (route.tier !== "public")` block. They are exempt BY STRUCTURE, not by name — the check
 * never runs for them at all, so adding them to this set would say nothing and would suggest
 * to the next reader that removing them would do something. Signing in, coming back to a
 * remembered device and signing out therefore keep working for somebody who has not agreed,
 * which is exactly what "sign in, sign out" in the requirement means. If a future action needs
 * to be reachable before agreement, the honest question is which of the two mechanisms it
 * belongs to: `public` if it needs no session, this set if it needs one.
 *
 * A NAME ADDED HERE IS A HOLE IN THE GATE. That is not a warning, it is the calibration case:
 * adding one non-allowlisted action to this set and requiring a probe to name the leak is how
 * this file is tested. Weaken the allowlist, never the feature.
 */
/* CF-5, 21 November 2026 — the must-change gate's allowlist, in this file beside
   PRE_ACCEPTANCE_OK because it is the same shape and the same kind of list: while
   must_change stands on a PASSWORD-method session, the router (netlify/functions/api.mjs)
   allows only the remedy itself (changePassword), the notice pair, and the payload read
   that tells the screen the flag stands (signinFinish). Sign-out (forget) is tier public
   and never reaches the gate, exactly as it never reaches the notice gate; service-key
   actions are not user sessions and are answered before either gate. Google and passkey
   sessions never meet this gate: they typed no Connect password. */
export const MUST_CHANGE_OK = new Set([
  "changePassword",
  "noticeState",
  "acceptNotice",
  "signinFinish",
]);

export const PRE_ACCEPTANCE_OK = new Set([
  "changePassword",
  "noticeState",
  "acceptNotice",
  /* GOOGLE-SIGNIN, 30 October 2026 — the payload after a Google sign-in, which is `login`'s payload by another door
     (netlify/functions/api.mjs). `login` is public and never meets this gate; this one has a session already, so it
     must be let through for the same reason: it is how the page learns that the notice is outstanding. */
  "signinFinish",
]);

/* Has this session's holder agreed to the version that is current RIGHT NOW?
 *
 * String equality against the current version, never "has ever accepted anything". A revised
 * notice makes every old row stop satisfying this on the deploy that ships it, which is the
 * behaviour that makes re-agreement possible at all — and the old rows stay exactly where they
 * are, because what somebody agreed to in 2026 is still a true fact in 2028. */
/* W2A · THE DOCUMENT DIMENSION, AND WHY IT IS SHAPED LIKE THIS.
 *
 * THE TRAP THIS CLOSES. Before W2A this compared two version strings and nothing else. Both
 * documents naturally carry "1.0", so a caller asking "has this person agreed to the AI policy"
 * while holding the version off their PRIVACY-NOTICE row got `true` — a FALSE MATCH, with no
 * error, no log line and no way to notice. That is the worst failure this file can have: a
 * consent gate that reports consent nobody gave.
 *
 * SO A VALUE MAY NOW CARRY ITS DOCUMENT. Either side may be a bare version string, which means
 * the PRIVACY NOTICE — exactly what it has always meant — or a stamp `{docId, version}`, which
 * says so. When the two sides name different documents the answer is `false`, always, before
 * any version is looked at.
 *
 * WHY NOT A REQUIRED THIRD ARGUMENT. `netlify/functions/api.mjs:712` calls this with two bare
 * strings on the gate's hot path and that file is deliberately not being edited; the privacy
 * notice's behaviour must be provably unchanged. Two bare strings therefore still mean what
 * they meant, character for character: `String(a || "") === String(b || NOTICE_VERSION)`, with
 * both sides understood as `legal`.
 *
 * AND THE FAILURE DIRECTION IS SAFE. A comparison that loses its document dimension answers
 * `false` — "not agreed" — so the mistake asks somebody to agree again. It never says somebody
 * agreed when they did not. `latestAcceptance()` returns a stamp whose `docId` is read off THE
 * ROW rather than off the argument, so a legal row cannot be dressed up as an AI-policy one by
 * asking the wrong question.
 *
 * `noticeOutstandingFor()` below is the whole comparison done once, doc-scoped, and it is what
 * a second document's caller should use rather than assembling this by hand. */
const isStamp = (v) => !!v && typeof v === "object";
const stampDocOf = (v) => (isStamp(v) && v.docId != null) ? String(v.docId) : NOTICE_DOC_ID;
/* THE RAW VALUE, NOT A STRING. Unwrapping a stamp to its `version` and otherwise handing the
   argument back UNTOUCHED is what makes the line below character-for-character the line that
   was here before. An earlier draft stringified first and then applied `|| NOTICE_VERSION`,
   which changed the answer for six primitive inputs — `accepts("1.0", 0)` went from true to
   false and `accepts(0, 0)` from false to true — because "0" is truthy and 0 is not. Nothing
   in this codebase passes 0, so nothing would have failed; it would simply have been a
   different function wearing the same name on the gate's hot path. Found by comparing the two
   implementations over every value the four call sites can produce. */
const stampRawOf = (v) => (isStamp(v) ? v.version : v);

export function accepts(accepted, current = NOTICE_VERSION) {
  if (stampDocOf(accepted) !== stampDocOf(current)) return false;
  return String(stampRawOf(accepted) || "") === String(stampRawOf(current) || NOTICE_VERSION);
}

/* The stamp a comparison should be fed: a version that knows which document it belongs to.
   Exported so a caller never has to build the shape by hand and get the key names wrong. */
export function noticeStamp(docId, version) {
  return { docId: String(docId == null ? "" : docId), version: String(version == null ? "" : version) };
}

/* ================= L3-A · the version store =================
 *
 * THE VERSION IS THE RE-PROMPT KEY. THE HASH IS THE REPRODUCIBILITY KEY. Those are two
 * different jobs and this file must not confuse them:
 *
 *   · `accepts()` above compares VERSIONS, exactly as it did before L3. An immaterial edit
 *     changes the body and the hash and leaves the version alone, so nobody is re-prompted —
 *     that is the entire point of the material switch. Keying the re-prompt on the hash would
 *     re-prompt everybody for a corrected typo, which is the opposite of the requirement.
 *   · The HASH is what an acceptance row records, and it is what `noticeVersionByHash()`
 *     resolves back into words. That is why every revision is stored whole, material or not.
 *     (CORRECTED 28 November 2026, migration 075: "every revision is stored whole" stopped
 *     being true of the CURRENT version the day the ruling recorded at saveNotice() below
 *     landed — an ordinary save now edits the current version's row in place, so the words
 *     it supersedes inside that version are not kept, and a hash superseded inside the
 *     current version resolves to nothing. Superseded VERSIONS are still stored whole and
 *     their hashes still resolve. That is the ruling's stated cost, not a defect here.)
 *
 * THE SECOND ARGUMENT IS THE L3 CHANGE. Before L3 the current version could only move on a
 * deploy, so the build-time constant WAS the current version. A director can now mint one at
 * runtime, so the caller passes what the store says. The default keeps the build's value, which
 * is right for every caller that has no store to consult and is what the Mock mirrors.
 */

const sha256 = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");

/* The minor part, and never the major part. 1.0 -> 1.1 -> 1.2.
 *
 * NOBODY TYPES THIS. The person decides materiality; the machine does the bookkeeping. A typed
 * version number is a version number somebody can repeat, skip or reverse, and each of those
 * silently breaks the comparison `accepts()` makes.
 *
 * A major bump is deliberately not reachable from the site: it would be a statement about the
 * document that is Nicholas's to make, not a side effect of an edit box. */
export function bumpMinor(version) {
  const parts = String(version || NOTICE_VERSION).split(".");
  const major = parts[0] || "1";
  const minor = Number(parts[1] || 0);
  return `${major}.${Number.isFinite(minor) ? minor + 1 : 1}`;
}

/* ---------- L3-B · D7 · which of two versions is later ----------
 *
 * NUMERICALLY, PART BY PART, never as strings. "1.10" sorts BEFORE "1.9" as text and after it
 * as a version, and the tenth revision of a notice is not a hypothetical — bumpMinor() reaches
 * it on the tenth material change.
 *
 * Two parts, because bumpMinor() only ever writes two and the major part is deliberately not
 * reachable from the site. A version with anything else in it reads as 0 for that part rather
 * than throwing: this comparison runs on the path that decides whether somebody is held at the
 * notice screen, and a malformed row must not be able to take the site down.
 *
 * ONE COPY, TWO PROCESSES. ops/build_public.mjs imports this same function for its build-time
 * check, so the rule the server enforces at runtime and the rule the build refuses to publish
 * past cannot drift. The Mock mirrors it as mockCompareVersions() in repo/assets/js/app.js,
 * which is the same arrangement THEME_PAIRS already uses and for the same reason: neither half
 * can import the other. */
export function compareVersions(a, b) {
  const part = (v, i) => {
    const m = /^(\d+)(?:\.(\d+))?/.exec(String(v == null ? "" : v).trim());
    if (!m) return 0;
    return Number(m[i] || 0);
  };
  return (part(a, 1) - part(b, 1)) || (part(a, 2) - part(b, 2));
}

/* The sentence a person reads when a deploy is behind the database. ONE STRING, because it is
   printed in two places that must not describe the same state in two ways — the server's log
   (where the seed refuses) and the admin screen (where a director can act on it). */
export function noticeBehindMessage(built, minted, docId = NOTICE_DOC_ID) {
  /* W2A: the sentence names the privacy notice by name and is quoted verbatim by
     ops/_probe_notice_admin.mjs, so the default document's wording is left exactly as it was
     and only another document gets a different noun. */
  const what = String(docId) === NOTICE_DOC_ID ? "the privacy notice and terms" : `the document "${docId}"`;
  return `This deploy ships version ${built} of ${what}, but version ${minted} `
       + `has already been published from the site. The published version stays current; the older `
       + `text in this deploy has not replaced it. Publish the newer wording, or edit the notice `
       + `here and save it as a material change.`;
}

/* ---------- seeding ----------
 *
 * The build script has no database, so the built-in body reaches the store on the first read
 * that finds the store empty. That is what makes L2's EXISTING acceptance rows — already
 * written against version 1.0 — reproducible: without this the database has never held the
 * document those rows name, and the hash they carry resolves to nothing.
 *
 * IDEMPOTENT BY THE UNIQUE KEY, not by a flag and not by a check-then-write. UNIQUE
 * (doc_id, text_sha256) plus ON CONFLICT DO NOTHING means a repeat is a no-op no matter how
 * many function instances race it on a cold start. A `if (!seeded) seed()` module flag would
 * be per-instance and would insert once per instance.
 *
 * INSIDE asMaintenance(), and that is not decoration. netlify/lib/db.mjs counts modifying
 * statements to decide whether an action wrote, and the edit log records an entry when one
 * did. A seed that counted would put an "edit" in the log attributed to whichever member
 * happened to make the first request after a cold start — a row nobody made, against a person
 * who did nothing. That exact failure already happened once here with the events sweep.
 *
 * ONLY WHEN THE STORE IS EMPTY. The insert is not run on every read: `currentNotice()` reads
 * first and seeds only if it found nothing, so the steady state is one SELECT and no write.
 * An unconditional ON CONFLICT insert would be a write statement on every single request. */
/* L3-B · D7 — AND IT CAN REFUSE. Returns true when it wrote (or when the row was already
   there), false when it declined because the deploy is BEHIND the database.
   Exported so a probe can drive the guard directly. Its two callers below only ever reach it
   on an EMPTY store, where there is no higher version to walk backwards from, so the refusal
   is unreachable through them by construction — which means the only way to prove the guard
   is real is to call it on a store that already holds a higher version. That is what
   ops/_probe_notice_admin.mjs does. */
/* W2A · THE ONE FUNCTION HERE THAT COULD DO SOMETHING IRREVERSIBLE, so it is the one written
   most defensively. Reached for a document id with no body of its own, an earlier draft of this
   change would have seeded THE PRIVACY NOTICE'S TEXT under that id — and every acceptance
   afterwards would have recorded a member agreeing to the privacy notice while the screen said
   AI policy. The rows are append-only and could not be corrected.

   So the body, the version and the digest all come from ONE registry lookup, `requireNoticeDoc`
   refuses an id the build did not publish, and NOTICE_BODY/NOTICE_SHA256/NOTICE_VERSION are not
   named anywhere in this function any more — there is no expression left in it that could
   evaluate to the privacy notice's text for a different document's id. */
/* The note seedBuiltIn leaves on the row it mints from the shipped words. A current row
   carrying it was never authored in-portal; any other row was. The setup wizard's legal step
   (netlify/lib/setup.mjs) reads the same fact through noticeCurrentRow below, so the string
   lives here, beside the insert that writes it. */
export const SHIPPED_NOTICE_NOTE = "Published with the site";
export function isShippedSeedRow(row) {
  return !!row && String(row.minted_by || "") === "" && String(row.note || "") === SHIPPED_NOTICE_NOTE;
}
/* A FRESH INSTANCE NEVER SERVES THE SHIPPED WORDS (multi-organisation Phase 3). On an
   instance whose content profile is "empty", the shipped body is ANOTHER organisation's
   notices: the version row stays as the anchor an in-place save edits, but what is SERVED
   before the organisation enters its own words is the structure alone — the document's
   shape with every section list emptied. Provisioning also empties the legal module in a
   new instance's copy, so this is the second of two layers, and the one that holds however
   the build was made. The home instance's profile is "badger", so nothing here reaches it. */
function emptyProfileInstance() { return !!(INSTANCE.content && INSTANCE.content.profile === "empty"); }
/* The strings that are structure rather than words: which document this is, its version,
 * and when it takes effect. Every other string in the shipped body — its title among
 * them — is the home organisation's wording and is blanked with the lists. */
const STRUCTURE_KEPT_STRINGS = new Set(["id", "version", "effective"]);
export function structureOnlyBody(body) {
  try {
    const doc = JSON.parse(String(body || ""));
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) return "";
    for (const k of Object.keys(doc)) {
      if (Array.isArray(doc[k])) doc[k] = [];
      else if (typeof doc[k] === "string" && !STRUCTURE_KEPT_STRINGS.has(k)) doc[k] = "";
    }
    return JSON.stringify(doc);
  } catch { return ""; }
}
function servedNoticeBody(row) {
  if (emptyProfileInstance() && isShippedSeedRow(row)) return structureOnlyBody(row.body);
  return String(row.body || "");
}

export async function seedBuiltIn(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const minted = await highestMintedVersion(doc.id);
  if (minted && compareVersions(doc.version, minted) < 0) {
    /* THE SERVER'S LOG, in a sentence a person reads. A deploy that quietly moved a live
       consent record backwards would re-prompt everybody who had agreed to the newer text and
       leave no trace of why. Refusing is the ruling; saying so is what makes the refusal
       findable at three in the morning. */
    console.warn("notice: " + noticeBehindMessage(doc.version, minted, doc.id));
    return false;
  }
  /* B3, 9 August 2026 — THE POINTER MOVES HERE TOO, inside the SAME quiet span as the INSERT.
     Every caller before B3 reached this function only through currentNotice()'s own empty-store
     branch, which re-reads with newestRow() immediately afterwards rather than through the
     pointer (see currentNotice(), below) — so whether this line existed made no difference to
     that caller, ever. B3 added a SECOND caller, adminAdoptShippedNotice (netlify/actions/
     content.mjs), that calls this function directly on a store that usually is NOT empty and
     may already carry a pointer left by an earlier ordinary save — and once a pointer is set,
     currentNotice() answers from it alone ("ONCE SET, THE POINTER IS THE ANSWER", above) and
     never compares it against whatever this INSERT just added.
     PROVED ON THE LOCAL DATABASE BEFORE THIS LINE EXISTED: with a pointer already parked on an
     older revision (a director had saved an immaterial fix at 1.0 first), adopting a shipped 2.0
     minted the new row correctly but left the OLDER one answering as current — the button
     reported success and changed what a member would be shown not at all. Moving the pointer
     here, whenever this function did not refuse above, closes that for both callers rather than
     only the new one — see ops/_probe_legalb.mjs section 3, which drives exactly that sequence.
     STAYS INSIDE asMaintenance() ON PURPOSE, exactly like the INSERT beside it: the empty-store
     bootstrap caller must not produce a phantom edit-log row attributed to whichever visitor's
     request happened to run first after a cold start (asMaintenance()'s own header, netlify/lib/
     db.mjs), and that protection has to cover every statement this function runs, not only the
     first. The accepted cost is that adminAdoptShippedNotice's own press leaves no edit-log row
     either — disclosed in ops/sdd/LEGAL-B-report.yml rather than silently accepted. */
  await asMaintenance(async () => {
    await sql`
      INSERT INTO notice_versions (doc_id, version, text_sha256, body, material, note, minted_by)
      VALUES (${doc.id}, ${doc.version}, ${doc.sha256}, ${doc.body},
              TRUE, ${SHIPPED_NOTICE_NOTE}, ${""})
      ON CONFLICT (doc_id, text_sha256) DO NOTHING`;
    await setCurrentPointer(doc.id, doc.version, doc.sha256);
  });
  return true;
}

/* B3 · THE SENTENCE A PERSON READS WHEN THERE IS NOTHING TO ADOPT — the shipped build is not
   ahead of what is already live, so pressing the control would do nothing, and it says so rather
   than pretending to act. One string, matching noticeBehindMessage()'s own reasoning just above:
   printed by the action (netlify/actions/content.mjs) and mirrored by hand in the Mock
   (repo/assets/js/app.js), which cannot import this file. */
export function noticeNothingToAdoptMessage(shipped, current, docId = NOTICE_DOC_ID) {
  const what = String(docId) === NOTICE_DOC_ID ? "the privacy notice and terms" : `the document "${docId}"`;
  return `There is nothing to adopt. This deploy ships version ${shipped} of ${what}, and version `
       + `${current} is already the live one. Pressing this again will not change that.`;
}

/* ---------- L3-B · D7 · THE HIGHEST VERSION EVER MINTED ----------
 *
 * THE ONE PLACE THIS ORDERING IS WRITTEN. Everything that asks "which version is current"
 * comes through here, so there is a single answer rather than one per caller.
 *
 * IT USED TO BE THE NEWEST ROW, and that is the hole L3-A found and reported rather than
 * fixed. A row written at a LOWER version — by a deploy shipping older wording, or by any
 * future path that inserts — became current the moment it was written, every member who had
 * agreed to the higher version was re-prompted, and nothing anywhere said why. Moving a live
 * consent record backwards is never a legitimate state, so it is not merely unlikely now: it
 * cannot be expressed. A deploy AHEAD of the database still works exactly as before — a higher
 * version is a higher version and becomes current on the first read.
 *
 * THE ORDER BY IS ARITHMETIC, NOT ALPHABETICAL, for the reason compareVersions() gives: "1.10"
 * sorts before "1.9" as text. substring() returns NULL when the pattern does not match and
 * COALESCE turns that into 0, so a malformed version sorts last instead of throwing — this
 * query runs on the path that decides whether somebody is held at the notice screen.
 *
 * Returns "" for an empty store, which is a real answer and is what the callers key off. */
async function highestMintedVersion(docId = NOTICE_DOC_ID) {
  const rows = await sql`
    SELECT version FROM notice_versions
     WHERE doc_id = ${requireNoticeDoc(docId).id}
     ORDER BY COALESCE(NULLIF(substring(version from '^([0-9]+)'), '')::int, 0) DESC,
              COALESCE(NULLIF(substring(version from '^[0-9]+\\.([0-9]+)'), '')::int, 0) DESC
     LIMIT 1`;
  return String((rows[0] && rows[0].version) || "");
}

/* The newest row AT the version that is current. Two questions, two rules, and keeping them
   apart is what lets both be right: WHICH VERSION is the highest ever minted (above), and
   WHICH TEXT is the newest revision carrying that version. An immaterial fix shares the
   version of the revision it corrects, so within one version the newest row wins — the same
   tie-break `latestAcceptance` uses, and the reason ordering by version alone would sometimes
   serve the text that was corrected rather than the correction. */
async function newestRow(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const version = await highestMintedVersion(doc.id);
  if (!version) return null;
  const rows = await sql`
    SELECT version, text_sha256, body, minted_at
      FROM notice_versions
     WHERE doc_id = ${doc.id} AND version = ${version}
     ORDER BY minted_at DESC, id DESC
     LIMIT 1`;
  return rows[0] || null;
}

/* ================= C5-2 · the current-revision POINTER =================
 *
 * THE SECOND WRINKLE (ops/sdd/P1-A4-report.yml, flagged and not chased; ops/sdd/C5-2-brief.yml
 * requirement 3). UNIQUE (doc_id, text_sha256) with ON CONFLICT DO NOTHING — saveNotice()'s own
 * "saving the same bytes twice is a no-op, and it says so" — is right for the case it names
 * (re-saving the CURRENT text) and was silently wrong for a case nobody had reasoned through:
 * retyping words that match an OLDER, no-longer-current revision. The INSERT still no-ops
 * (correctly — those bytes already exist), but nothing MOVED, so "undo my last edit by retyping
 * the original words" reported unchanged:true, ok:true while the document stayed exactly as
 * wrong as before. A confirmation that confirms nothing.
 *
 * WHY A POINTER, AND WHY IN kv, NOT A COLUMN ON notice_versions. That table is append-only by
 * trigger (netlify/database/migrations/009_notice_versions/migration.sql,
 * notice_versions_append_only() — BEFORE UPDATE OR DELETE OR TRUNCATE, unconditional RAISE
 * EXCEPTION), so no UPDATE can ever move "current" onto an existing row, and the brief's own
 * limit is STOP and report BLOCKED before adding a migration for one. None was needed: kv
 * (migration 002_store) already exists, is NOT append-only, and grepping this tree found no
 * other reader or writer of a "notice:current:" key. Recording "the current row is this one"
 * beside the append-only table it points into, instead of inside it, is the whole fix.
 *
 * ONCE SET, THE POINTER IS THE ANSWER — NOT "WHICHEVER VERSION IS HIGHER". That took a wrong
 * turn to reach: an earlier draft of this file compared the pointer's version against
 * highestMintedVersion() and let the higher one win, reasoning that a stale pointer should
 * never be able to outrank a brand-new mint. That reasoning is correct for THAT worry but wrong
 * for the feature: requirement 3 says an undo moves current to "that existing revision" — full
 * stop, whatever version number it happens to carry — and an undo across a MATERIAL boundary
 * (retyping words that match a revision from an older, already-superseded version, not just an
 * older row of the SAME version) is exactly the case a real director's "undo" has to reach. A
 * pointer parked on v1.1 while v1.2 physically still exists in the table must still win, or the
 * undo this whole feature exists for would silently not happen for the one case where the
 * words being restored belonged to an earlier version. So: pointer wins whenever it resolves to
 * a real row, full stop; the version-vs-version comparison this paragraph talks itself out of
 * is not needed anywhere in this file.
 *
 * THIS IS SAFE FOR THE DEPLOY-DRIFT GUARANTEE ABOVE (noticeVersionWarning, seedBuiltIn's
 * refusal to seed backwards) BECAUSE THE TWO NEVER MEET. Grepped: the only two writers of
 * notice_versions, in this file or anywhere else in netlify/, are seedBuiltIn() and
 * saveNotice() below. seedBuiltIn() runs ONLY when newestRow() has already found nothing at
 * all — an empty store — and a pointer can only exist once saveNotice() has run at least once
 * successfully, which itself requires currentNotice() to have already resolved to a real row
 * first. So "a pointer exists" implies "the store is non-empty", and seedBuiltIn() is therefore
 * never reached, by construction, on any call where a pointer could compete with it. The
 * deploy-ahead-of-the-database and deploy-behind-the-database tests in
 * ops/_probe_notice_admin.mjs section 7 insert rows with raw SQL specifically BECAUSE no action
 * can drive that path — bypassing saveNotice() entirely, so they never set or move the pointer
 * either, and this file's pointer logic and that file's version-ordering guarantee stay in two
 * lanes that do not cross. */
const pointerKey = (docId) => `notice:current:${docId}`;

/* The pointer, or null when none has ever been set for this document — the ordinary case for a
   document nobody has yet saved through the C5-2-fixed path, and (also correctly) the state
   right after a fresh, empty store seeds its first row. A malformed kv row (missing either
   field — nothing in this codebase writes one, but kv is not schema-enforced the way
   notice_versions is) reads as "no pointer" rather than throwing: this sits on the read path
   for every notice screen and every gated request, and a corrupt hint must not be able to take
   either down. */
async function currentPointer(docId) {
  const p = await kvGet(pointerKey(docId), null);
  if (!p || typeof p !== "object") return null;
  const version = String(p.version || "");
  const sha256v = String(p.sha256 || "");
  if (!version || !sha256v) return null;
  return { version, sha256: sha256v };
}

async function setCurrentPointer(docId, version, sha256v) {
  await kvSet(pointerKey(docId), { version: String(version || ""), sha256: String(sha256v || "") });
}

/* One revision, by its exact text_sha256, doc-scoped. Deliberately separate from
   noticeVersionByHash() below (which seeds the store first, because it answers a public-facing
   "what did this hash mean" question that may be the very first read of all): this one resolves
   a pointer this same file just wrote, or is about to trust, and must not carry a seed's side
   effects into that. */
async function rowByHash(docId, hash) {
  const want = String(hash || "");
  if (!want) return null;
  const rows = await sql`
    SELECT version, text_sha256, body, minted_at FROM notice_versions
     WHERE doc_id = ${docId} AND text_sha256 = ${want}
     LIMIT 1`;
  return rows[0] || null;
}

/* The revision that is current right now — the whole thing, including the body.
 *
 * "Current" is, IN ORDER: (1) THE POINTER, when one has been set and still resolves to a real
 * row — see the header above for why this is not conditioned on version-vs-version; otherwise
 * (2) THE NEWEST ROW AT THE HIGHEST VERSION EVER MINTED. That second rule is CORRECTED BY
 * L3-B · D7; this comment used to say "the newest row, not the highest version string", and
 * that was the whole of the hole. Both halves of rule (2) are load-bearing and neither is
 * enough alone:
 *   · highest version ever minted — so a row written at a lower version cannot make the
 *     current version move backwards and re-prompt everybody who agreed to the higher one;
 *   · newest row within it — so an immaterial fix, which shares the version of the revision it
 *     corrects, serves the correction rather than the text that was corrected. Ordering by
 *     version alone would be a coin toss between two rows that both say "1.0".
 * See newestRow() and highestMintedVersion() above, where the two halves of rule (2) live one
 * each — UNTOUCHED by C5-2, so every existing guarantee built on them (seedBuiltIn's refusal to
 * walk backwards, the deploy-ahead case) still holds exactly as before for any document a
 * pointer has never touched. */
export async function currentNotice(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const pinned = await currentPointer(doc.id);
  if (pinned) {
    const row = await rowByHash(doc.id, pinned.sha256);
    if (row) {
      return {
        docId: doc.id,
        version: String(row.version || pinned.version),
        sha256: String(row.text_sha256 || pinned.sha256),
        body: servedNoticeBody(row),
      };
    }
    /* The pointer names a hash this table no longer carries — unreachable through either
       writer this file has (both append-only), kept here only so a hand-edited or corrupted kv
       row cannot crash the notice screen. Falls through and answers naturally, exactly as if no
       pointer had ever been set. */
  }
  let row = await newestRow(doc.id);
  if (!row) { await seedBuiltIn(doc.id); row = await newestRow(doc.id); }
  /* Still nothing means the database is unreachable or the seed lost a race it cannot lose.
     The built-in copy is the honest answer: it is the document this build ships and the one
     the CDN is serving, so a caller gets real text rather than an empty page.
     W2A: THIS DOCUMENT'S built-in copy, from the registry entry `requireNoticeDoc` already
     resolved — never the privacy notice's, which is what naming the four constants here would
     have meant the moment a second document existed. */
  if (!row) return { docId: doc.id, version: doc.version, sha256: doc.sha256, body: emptyProfileInstance() ? structureOnlyBody(doc.body) : doc.body };
  return {
    docId: doc.id,
    version: String(row.version || ""),
    sha256: String(row.text_sha256 || ""),
    body: servedNoticeBody(row),
  };
}

/* Just the version, for the router's gate, which runs on every gated request and needs nothing
   else. A separate query rather than currentNotice() so the hot path does not pull an 11 KB
   body across the wire to compare a five-character string. Pointer-aware for the same reason
   currentNotice() is: a director who undoes a change must be re-prompting people (or not)
   against the version that is now ACTUALLY showing, not the version some other, untouched row
   happens to carry. */
export async function currentNoticeVersion(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  /* One statement, and no body (burn hunt round 3, 11 December 2026): this gate runs on every
     signed-in request, and it was two statements — the pointer, then rowByHash, whose SELECT
     carries the whole notice body this function's own note says the hot path must not pull. */
  const pinned = await sql`
    SELECT n.version, p.value ->> 'version' AS pinned_version
      FROM kv p JOIN notice_versions n
        ON n.doc_id = ${doc.id} AND n.text_sha256 = p.value ->> 'sha256'
     WHERE p.key = ${pointerKey(doc.id)} LIMIT 1`;
  if (pinned.length) return String(pinned[0].version || pinned[0].pinned_version || "");
  const have = await highestMintedVersion(doc.id);
  if (have) return have;
  await seedBuiltIn(doc.id);
  return (await highestMintedVersion(doc.id)) || doc.version;
}

/* The current row's facts, without its body — who minted it and under what note. The setup
   wizard's legal step (netlify/lib/setup.mjs) reads this to tell a notice the organisation
   entered itself from the shipped seed it has not replaced yet. Resolution mirrors
   currentNotice exactly: the pointer first, then the newest row at the highest version. */
export async function noticeCurrentRow(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  await currentNoticeVersion(doc.id);    // seeds if this is the first read of all
  /* Its own query, not rowByHash/newestRow: those two select the body and the version for
     the serving path and do not carry minted_by or note — the two facts this reader exists
     for. The resolution mirrors currentNotice's exactly: the pointer first, then the
     newest row at the highest version ever minted. */
  const meta = (row) => row ? {
    version: String(row.version || ""),
    sha256: String(row.text_sha256 || ""),
    mintedBy: String(row.minted_by || ""),
    note: String(row.note || ""),
  } : null;
  const pinned = await currentPointer(doc.id);
  if (pinned) {
    const rows = await sql`
      SELECT version, text_sha256, minted_by, note FROM notice_versions
       WHERE doc_id = ${doc.id} AND text_sha256 = ${pinned.sha256}
       LIMIT 1`;
    if (rows[0]) return meta(rows[0]);
  }
  const version = await highestMintedVersion(doc.id);
  if (!version) return null;
  const rows = await sql`
    SELECT version, text_sha256, minted_by, note FROM notice_versions
     WHERE doc_id = ${doc.id} AND version = ${version}
     ORDER BY minted_at DESC, id DESC
     LIMIT 1`;
  return meta(rows[0] || null);
}

/* The same answer, carrying the document it is an answer about — the shape `accepts()` can
   compare safely. A bare version string from one document and a bare version string from
   another are indistinguishable and both say "1.0"; these are not. */
export async function currentNoticeStamp(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  return noticeStamp(doc.id, await currentNoticeVersion(doc.id));
}

/* ---------- L3-B · D7 · what a director is told ----------
 *
 * null in the normal case — including the normal-and-correct case of a deploy AHEAD of the
 * database, where the build ships a version nobody has minted yet and the first read seeds it.
 * A sentence only when this deploy is BEHIND: the database holds a higher version than the
 * build does, so the wording in this deploy is older than the wording people have agreed to.
 *
 * Derived, never stored. A flag written when the seed refused would be a second copy of a fact
 * the two version numbers already state, and it would go stale the moment the right build
 * shipped. */
export async function noticeVersionWarning(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const minted = await highestMintedVersion(doc.id);
  if (!minted || compareVersions(doc.version, minted) >= 0) return null;
  return noticeBehindMessage(doc.version, minted, doc.id);
}

/* Every revision, newest first, WITHOUT the bodies. A history screen draws a list; pulling
   eleven kilobytes per row to render a date would be the resource list's old mistake. The body
   is one hash lookup away — that is what the next function is for. */
export async function noticeVersionRows(docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  await currentNoticeVersion(doc.id);    // seeds if this is the first read of all
  const rows = await sql`
    SELECT version, text_sha256, material, note, minted_by, minted_at
      FROM notice_versions
     WHERE doc_id = ${doc.id}
     ORDER BY minted_at DESC, id DESC`;
  return rows.map((r) => ({
    version: String(r.version || ""),
    sha256: String(r.text_sha256 || ""),
    material: !!r.material,
    note: String(r.note || ""),
    mintedBy: String(r.minted_by || ""),
    mintedAt: r.minted_at ? new Date(r.minted_at).toISOString() : "",
  }));
}

/* The words behind a digest. This is the function that makes an acceptance row mean something:
   the row carries `text_sha256`, and this turns it back into the document that was agreed to.
   Null when the store has never held that text, which is a real answer and not an error. */
export async function noticeVersionByHash(hash, docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const want = String(hash || "");
  if (!want) return null;
  await currentNoticeVersion(doc.id);
  const rows = await sql`
    SELECT version, text_sha256, body, minted_at FROM notice_versions
     WHERE doc_id = ${doc.id} AND text_sha256 = ${want}
     LIMIT 1`;
  const row = rows[0];
  if (!row) return null;
  return {
    version: String(row.version || ""),
    sha256: String(row.text_sha256 || ""),
    body: String(row.body || ""),
    mintedAt: row.minted_at ? new Date(row.minted_at).toISOString() : "",
  };
}

/* ---------- saving ----------
 *
 * THE RULING THAT SHAPES THIS SECTION. Nicholas, 28 November 2026: "I only want members to
 * have to accept a new version when I explicitly say so." So there are two saves, and they
 * are two functions, not one function with a switch:
 *
 *   · saveNotice() — THE ORDINARY SAVE. It edits the current version's row IN PLACE: same
 *     version label, no new row, and because accepts() compares versions, nobody is asked
 *     to agree again. The edit goes through notice_versions_save_inplace() (migration
 *     075), the one sanctioned opening in the append-only guard: the guard still refuses
 *     every other UPDATE, and DELETE and TRUNCATE outright, exactly as 009 wrote it.
 *   · publishNoticeVersion() — THE EXPLICIT ACT. The editor's Publish as New Version
 *     button, and nothing else in the editor, calls it. It mints the next minor version
 *     as a new row, and the new label is what asks every member to agree again.
 *
 * WHAT THE ORDINARY SAVE COSTS, SAID PLAINLY. Before this ruling, an immaterial save
 * wrote a second row under the same label and both texts stayed reproducible. Migration
 * 074's unique index on (doc_id, version) ended that — one label, one row — and this
 * ruling chooses the consequence: an in-place edit rewrites the current row's body and
 * hash together, so the words a member agreed to earlier in the SAME version are no
 * longer held anywhere once a correction lands. Their acceptance still counts (the
 * version did not move); the superseded words cannot be produced again. Superseded
 * VERSIONS are untouched: the in-place path only ever names the current version's row.
 *
 * `material` IS GONE FROM THE ORDINARY SAVE. It used to be the caller's answer to "does
 * this change ask everybody again", demanded as a real boolean because guessing either
 * way was a harm. The question is no longer asked per save: the person's answer is WHICH
 * CONTROL THEY USED, and the two controls call two different functions. The wording
 * import (adminNoticeDocImport) asked it too until 3 December 2026, when Nicholas
 * closed that door as well: its Apply is an ordinary save through saveNotice() only,
 * so publishNoticeVersion() now has exactly one caller — the editor's Publish as New
 * Version — and there is still exactly one write path per outcome and no third.
 *
 * TWO DIFFERENT THINGS USED TO BOTH BE CALLED "UNCHANGED", AND ONLY ONE OF THEM IS.
 * (C5-2, kept from the previous shape of this section because both cases survive it.)
 *   (a) the incoming bytes match the CURRENT revision exactly — a true no-op. Nothing
 *       to write, nothing to point at differently, and `unchanged:true` is an honest
 *       answer.
 *   (b) the incoming bytes match SOME OTHER, already-stored revision — an undo. The row
 *       is never re-inserted, and it is never edited into the current row either (the
 *       (doc_id, text_sha256) key forbids the current row from taking a hash another row
 *       holds), so the CURRENT POINTER moves to it (setCurrentPointer, above) and this
 *       reports `unchanged:false`. Only case (a) may ever report unchanged:true. Note
 *       what (b) can still do: the revision it lands on may carry an older version
 *       label, and then the version members are asked against moves with the pointer —
 *       a director who retypes a superseded version's exact words is undoing to that
 *       version, re-prompt and all. That is the undo working as C5-2 built it, not the
 *       ordinary save breaking the ruling: no new version is minted by it. */
export async function saveNotice({ body, note = "", by = "", docId = NOTICE_DOC_ID }) {
  const doc = requireNoticeDoc(docId);
  const text = String(body == null ? "" : body);
  const hash = sha256(text);
  const cur = await currentNotice(doc.id);

  if (hash === cur.sha256) {
    /* Case (a). Those exact bytes are what the screen already shows; there is nothing
       for a "current" pointer to move TO that would be any different from where it
       already is. */
    return { version: cur.version, sha256: hash, minted: false, unchanged: true, storedAs: cur.version };
  }

  const existing = await rowByHash(doc.id, hash);
  if (existing) {
    /* Case (b). Those exact bytes are already a stored revision — the row is not
       re-inserted (it never left), but current moves to it, and the reply says so. */
    const landedVersion = String(existing.version || "");
    await setCurrentPointer(doc.id, landedVersion, hash);
    if (doc.id === SPILL_POLICY_DOC) await currentNoticeOrder(doc.id);
    return { version: landedVersion, sha256: hash, minted: false, unchanged: false, storedAs: landedVersion };
  }

  /* The ordinary path: the current version's row is edited in place, through the one
     sanctioned function migration 075 added. The row keeps its version and its
     `material` stamp — both are facts about the version, and an ordinary save changes
     neither — and takes the new words, their hash, and this save's note and author.
     The pointer is then re-stated at the same version under the new hash, so a pointer
     that was already set keeps naming the current row now that its hash has moved. */
  await sql`
    SELECT notice_versions_save_inplace(
      ${doc.id}, ${cur.version}, ${text}, ${hash},
      ${String(note || "").slice(0, 500)}, ${String(by || "")})`;
  await setCurrentPointer(doc.id, cur.version, hash);
  if (doc.id === SPILL_POLICY_DOC) await currentNoticeOrder(doc.id);
  return { version: cur.version, sha256: hash, minted: false, unchanged: false, storedAs: cur.version };
}

/* ---------- publishing a new version ----------
 *
 * THE EXPLICIT ACT, AND THE ONLY ONE THAT ASKS ANYBODY TO AGREE AGAIN. A new row at
 * the next minor version, stamped material, and the pointer moved to it. accepts()
 * compares versions, so the new label is by itself the re-prompt: every member, the
 * author included, is asked on their next request.
 *
 * THE NUMBER COMES OFF THE HIGHEST VERSION EVER MINTED, not off the version that
 * happens to be current. The two are the same on every ordinary day; they differ only
 * when a pointer is parked on an older revision (an undo, case (b) above), and a mint
 * taken from the parked version would try to reuse a label a later version already
 * holds — which the unique index from 074 now refuses outright. bumpMinor over the
 * highest is the next label nobody holds, in both states.
 *
 * TWO REFUSALS, BOTH ANSWERED IN THE RETURN SHAPE RATHER THAN THROWN, because the
 * editor has a plain sentence for each and a throw would reach it as "Something went
 * wrong":
 *   · the words are the current words (`unchanged:true`) — there is nothing new to
 *     publish. Re-issuing identical words under a fresh label is the one thing this
 *     function will not do: the (doc_id, text_sha256) key from 009 forbids the same
 *     bytes under two labels, and a label whose words are the previous label's would
 *     make one hash name two versions at once.
 *   · the words are already a stored revision (`alreadyStored` names its version) —
 *     the same key forbids it. The honest move for those words is an ordinary save,
 *     which lands on them through case (b) above. */
export async function publishNoticeVersion({ body, note = "", by = "", docId = NOTICE_DOC_ID }) {
  const doc = requireNoticeDoc(docId);
  const text = String(body == null ? "" : body);
  const hash = sha256(text);
  const cur = await currentNotice(doc.id);

  if (hash === cur.sha256) {
    return { version: cur.version, sha256: hash, minted: false, unchanged: true, storedAs: cur.version };
  }
  const existing = await rowByHash(doc.id, hash);
  if (existing) {
    return { version: cur.version, sha256: hash, minted: false, unchanged: false,
             alreadyStored: String(existing.version || "") };
  }

  const highest = (await highestMintedVersion(doc.id)) || cur.version;
  const version = bumpMinor(highest);
  const rows = await sql`
    INSERT INTO notice_versions (doc_id, version, text_sha256, body, material, note, minted_by)
    VALUES (${doc.id}, ${version}, ${hash}, ${text}, TRUE,
            ${String(note || "").slice(0, 500)}, ${String(by || "")})
    ON CONFLICT (doc_id, text_sha256) DO NOTHING
    RETURNING version, text_sha256`;
  if (!rows.length) {
    /* A racer stored these exact bytes between the check above and this insert. The
       answer is the same as the checked case: those words are already a revision. */
    const raced = await rowByHash(doc.id, hash);
    return { version: cur.version, sha256: hash, minted: false, unchanged: false,
             alreadyStored: raced ? String(raced.version || "") : "" };
  }
  const newVersion = String(rows[0].version || version);
  const newHash = String(rows[0].text_sha256 || hash);
  /* The mint is now current — this is the only place setCurrentPointer() is reached
     with a row this same call just inserted. */
  await setCurrentPointer(doc.id, newVersion, newHash);
  if (doc.id === SPILL_POLICY_DOC) await currentNoticeOrder(doc.id);
  return { version: newVersion, sha256: newHash, minted: true, unchanged: false };
}

/* The newest acceptance this account holds for this document — the version and when.
 *
 * Used by `noticeState` and by sessionPayload, which runs on the sign-in path where there is no
 * session to have carried the value already. readSession() gets the version for free inside the
 * query it was already making — see netlify/lib/auth.mjs — so no ORDINARY authenticated request
 * pays for this; it is the sign-in path and the notice screen that call it.
 *
 * ORDER BY accepted_at DESC, id DESC: two rows written inside the same clock tick are ordered by
 * the sequence, so "the newest" is never a coin toss.
 *
 * "" for both fields when there is no row, never null and never undefined. One empty shape for
 * "never agreed" means every caller compares strings and none has to handle a third case — the
 * same convention migration 006 chose for an unrecorded location, and for the same reason. */
export async function latestAcceptance(username, docId = NOTICE_DOC_ID) {
  return (await latestAcceptances([username], docId)).get(String(username)) || { docId: "", version: "", acceptedAt: "" };
}

/* The same answer for many people in one read — SPILL-AI-POLICY-SHAPE, 17 October 2026: every Person sent to Badger
   SPILL carries its member's agreement (spillAiPolicy, netlify/actions/spill.mjs), up to 500 in one feed page.
   `latestAcceptance` above is this with one name, so "the newest acceptance" is stated once. A name with no row is
   absent from the Map. */
export async function latestAcceptances(usernames, docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const list = [...new Set((usernames || []).map(String))].filter(Boolean);
  if (!list.length) return new Map();
  const rows = await sql`
    SELECT DISTINCT ON (username) username, doc_id, version, text_sha256, assent_method, accepted_at FROM acceptances
     WHERE username = ANY(${list}) AND doc_id = ${doc.id}
     ORDER BY username, accepted_at DESC, id DESC`;
  return new Map(rows.map((row) => [String(row.username), {
    /* W2A · THE DOCUMENT COMES OFF THE ROW, NOT OFF THE ARGUMENT, and "" when there is no row.
       That is the whole protection: this shape can be handed straight to `accepts()`, and a
       privacy-notice row can never be mistaken for an AI-policy one because it says which it
       is. Reading `doc.id` back out here instead would have made the field a restatement of the
       question rather than a fact about the answer. */
    docId: String(row.doc_id || ""),
    version: row.version || "",
    acceptedAt: row.accepted_at ? new Date(row.accepted_at).toISOString() : "",
    /* The hash stored on the row, never the current one: a row without one reads as "" (unknown). */
    sha256: /^[0-9a-f]{64}$/.test(String(row.text_sha256 || "")) ? String(row.text_sha256) : "",
    assentMethod: String(row.assent_method || ""),
  }]));
}

/* The version alone, for the one caller that only needs it. A wrapper rather than a second
   query, so there is one statement of what "the newest acceptance" means. */
export async function acceptedVersionOf(username, docId = NOTICE_DOC_ID) {
  return (await latestAcceptance(username, docId)).version;
}

/* ---------- W2A · THE WHOLE QUESTION, ASKED ONCE, DOC-SCOPED ----------
 *
 * "Has this person agreed to the CURRENT version of this document?" — the comparison
 * assembled correctly, so a caller never has to hold two version strings side by side and
 * remember which document each came from. That is the mistake this function exists to make
 * unnecessary, and it is the one WAVE2-B would otherwise have had to avoid by hand.
 *
 * The shape is the same one `noticeState` answers with, so an action can return it directly. */
export async function noticeOutstandingFor(username, docId = NOTICE_DOC_ID) {
  const doc = requireNoticeDoc(docId);
  const held = await latestAcceptance(username, doc.id);
  const now = await currentNotice(doc.id), current = now.version;
  return {
    docId: doc.id,
    version: current,
    /* The current words' hash, which the page sends back with its agreement as `shown`. */
    sha256: now.sha256,
    accepted: held.version,
    acceptedAt: held.acceptedAt,
    /* BOTH SIDES STAMPED. `held` names the document its row carries; the right-hand side names
       the document being asked about. One document's "1.0" cannot satisfy another's. */
    outstanding: !accepts(held, noticeStamp(doc.id, current)),
  };
}

/* ---------- L3-B · D4 · EVERY ACCOUNT'S NEWEST ACCEPTANCE, WITH MERGED NAMES RESOLVED ----------
 *
 * THE COUNT IS WRONG WITHOUT THIS, and it is wrong in the direction that matters: a person who
 * agreed under an old address and was later merged reads as OUTSTANDING for ever. L3-A carried
 * this forward as T1 and it is real — `acceptances.username` has no foreign key to `people`,
 * and `adminMergePeople` (netlify/actions/people.mjs) deletes the absorbed row and re-points
 * `person_alias` without touching the acceptance rows. Their agreement is still a true fact
 * about a real person; only the name on it has moved.
 *
 * NO FOREIGN KEY, DELIBERATELY. One from `acceptances` to `people` would make the merge's
 * `DELETE FROM people` fail or cascade, and cascading would DELETE A CONSENT RECORD. Resolving
 * at read time is the correct shape: the record is immutable and the name is looked up.
 *
 * LEFT JOIN, not a query per person. The same table and the same rule `resolveUsername()` in
 * netlify/lib/auth.mjs applies one address at a time — alias -> the account it belongs to —
 * expressed once for the whole set, because a roster-sized loop of single-row lookups is the
 * shape this repo has already paid for twice.
 *
 * ONCE, UNDER THE SURVIVING NAME. Ordered newest first and the first row per resolved account
 * wins, so a person who agreed under both addresses is one entry holding their latest
 * acceptance — not two, and not the older one.
 *
 * Returns a Map: surviving username -> { version, sha256, acceptedAt }. Both new admin actions
 * read this same map, so the screen's count and the file's rows cannot disagree. */
export async function acceptanceIndex(docId = NOTICE_DOC_ID) {
  const rows = await sql`
    SELECT COALESCE(pa.username, a.username) AS who,
           a.version, a.text_sha256, a.accepted_at
      FROM acceptances a
      LEFT JOIN person_alias pa ON pa.alias = a.username
     WHERE a.doc_id = ${requireNoticeDoc(docId).id}
     ORDER BY a.accepted_at DESC, a.id DESC`;
  const out = new Map();
  for (const r of rows) {
    const who = String(r.who || "");
    if (!who || out.has(who)) continue;
    out.set(who, {
      version: String(r.version || ""),
      sha256: String(r.text_sha256 || ""),
      acceptedAt: r.accepted_at ? new Date(r.accepted_at).toISOString() : "",
    });
  }
  return out;
}

/* ---------- DATA-003 · A MERGED ACCOUNT KEEPS ITS AGREEMENT ----------
 *
 * 3 September 2026. `acceptanceIndex()` above resolves aliases, so the director's COUNT and
 * the acceptances file were always right about a merged person. Nothing else was.
 * `latestAcceptance()` reads one username, and readSession()'s subquery in
 * netlify/lib/auth.mjs joins on `s.username` alone — so somebody who agreed under the address
 * that was later absorbed was held at the notice screen for ever by the router's gate, while
 * the pane the director opened said they had agreed. Two screens, one person, opposite answers.
 *
 * THE FIX IS A ROW, NOT A THIRD READER, and the brief's two options are the choice this makes.
 * Resolving aliases at read time would mean writing the alias rule into `latestAcceptance` AND
 * into readSession's subquery — a fourth and fifth copy of a rule that already exists in
 * `resolveUsername()` and in `acceptanceIndex()` — and readSession runs on EVERY authenticated
 * request, which is the one query on this backend Q21 spent a session keeping cheap. Carrying
 * the acceptance forward at merge time puts the whole thing in one place, costs nothing at read
 * time for ever, and leaves all three readers exactly as they are: none of them has to know
 * that merges exist.
 *
 * A NEW ROW IS THE ONLY SHAPE AVAILABLE. `acceptances` is append-only and migration
 * 008_acceptance enforces it with a trigger that refuses UPDATE, DELETE and TRUNCATE — so
 * re-pointing the existing row is not a thing this table permits, deliberately.
 *
 * THE COPY CARRIES THE ORIGINAL FACTS: the same version, the same text hash, the same
 * `accepted_at`, the same address and browser, the same assent method. It is a second record of
 * ONE act, filed under the surviving name; the row under the absorbed address stays beside it,
 * so the history is complete and nothing claims the person agreed today. What says it came from
 * a merge is the edit-log row `adminMergePeople` writes and the `person_alias` row noted
 * 'merged' — provenance belongs where this site already keeps it.
 *
 * ONLY WHEN IT IS NEWER. A kept account that has already agreed to something at least as recent
 * gets nothing, so a merge can never make somebody's agreement older than it was.
 *
 * MERGES THAT ALREADY HAPPENED are repaired once, on deploy, by migration
 * 013_alias_acceptance — the same statement, over every existing alias. That is the pattern
 * migration 010_person_area set: a one-time port, not a second copy of the rule in force.
 *
 * Twin: mockCarryAcceptances() in repo/assets/js/app.js's adminMergePeople. */
export async function carryAcceptancesForward(absorbed, keep) {
  const from = String(absorbed || "").trim().toLowerCase();
  const to = String(keep || "").trim().toLowerCase();
  if (!from || !to || from === to) return 0;
  const rows = await sql`
    INSERT INTO acceptances (username, doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method)
    SELECT ${to}, src.doc_id, src.version, src.text_sha256, src.accepted_at,
           src.ip, src.user_agent, src.assent_method
      FROM (
        SELECT DISTINCT ON (doc_id)
               doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method
          FROM acceptances
         WHERE username = ${from}
         ORDER BY doc_id, accepted_at DESC, id DESC
      ) src
     WHERE NOT EXISTS (
       SELECT 1 FROM acceptances b
        WHERE b.username = ${to} AND b.doc_id = src.doc_id
          AND b.accepted_at >= src.accepted_at)
    RETURNING id`;
  return rows.length;
}

/* What the box and the button are, in the words the row will carry for ever. Exported so the
   Mock in repo/assets/js/app.js can be compared against it rather than guessed at. */
export const ASSENT_METHOD = "tickbox-and-button";

/* One row, and nothing about it comes from the request body.
 *
 * The version, the hash and the document id are the build's. The address and the user agent
 * are the request's own headers, which the caller controls but cannot use to name a different
 * document. `assent_method` is a constant rather than a field, because the server records the
 * mechanism IT implements — an unticked box plus a button — and a client-supplied assent
 * method would be a client describing its own consent flow to the record that exists to check
 * it.
 *
 * Never an UPDATE and never an upsert: agreeing twice writes two rows, and that is right. The
 * database refuses anything else anyway (migration 008_acceptance). */
export async function recordAcceptance({ username, ip = "", userAgent = "", docId = NOTICE_DOC_ID, shown = null }) {
  /* W2A · WHICH DOCUMENT IS THE ONE THING A CALLER MAY NAME, and it is validated against the
     registry before it can reach the INSERT. Everything else on the row still comes from the
     store and the request's own headers. An unpublished id is refused rather than written: a
     consent row naming a document nobody published would look exactly like a real one, and the
     table is append-only. */
  const doc = requireNoticeDoc(docId);
  /* THE VERSION AND HASH COME FROM THE STORE, NOT FROM THE BUILD — the L3 change, and the one
     that makes the whole feature honest. A director can mint 1.1 at runtime, and a member who
     agrees after that must have 1.1 on their row. Writing the build's constant would record
     everybody as having agreed to the version that shipped, which is the document they did NOT
     read, and `accepts()` would then hold them at the screen for ever because their row could
     never match the current version. The store's answer is the only correct one, and it is
     still not the client's — nothing here comes from the request body. */
  /* THE PAGE'S OWN COPY, WHEN IT SENDS ONE. `shown` is the version and hash the page loaded; if either is not
     current, nothing is written and the caller says so, so a row never names words the page did not show. The
     insert is conditioned on the current-pointer row it was compared against, so a save landing between the
     read and the write refuses this agreement instead of filing it under the newer words. A caller that sends
     no `shown` keeps the older behaviour: the row names what is current when it is written. */
  const pin = await kvGet(pointerKey(doc.id), null);
  const cur = await currentNotice(doc.id);
  if (shown && (String(shown.version || "") !== cur.version || String(shown.sha256 || "") !== cur.sha256)) {
    return { stale: true, version: cur.version, sha256: cur.sha256 };
  }
  const rows = await sql`
    INSERT INTO acceptances (username, doc_id, version, text_sha256, ip, user_agent, assent_method)
    SELECT ${String(username)}, ${doc.id}, ${cur.version}, ${cur.sha256},
            ${String(ip || "").slice(0, 60)}, ${String(userAgent || "").slice(0, 300)},
            ${ASSENT_METHOD}
     WHERE ${!shown} OR (SELECT value FROM kv WHERE key = ${pointerKey(doc.id)}) IS NOT DISTINCT FROM ${pin === null ? null : JSON.stringify(pin)}::jsonb
    RETURNING version, accepted_at`;
  if (!rows.length) {
    const now = await currentNotice(doc.id);
    return { stale: true, version: now.version, sha256: now.sha256 };
  }
  return {
    version: (rows[0] && rows[0].version) || cur.version,
    acceptedAt: rows[0] && rows[0].accepted_at ? new Date(rows[0].accepted_at).toISOString() : "",
  };
}

/* ---------- SPILL-AI-POLICY-ACCEPTANCE · AN AGREEMENT MADE ON BADGER SPILL ----------
 *
 * 10 October 2026. His words: "I also would like all Student Supporters to have to agree to the Badger SPILL AI
 * policy which you can find in the intranet, set it up where if you agree on SPILL it also clears it on the
 * intranet". Badger SPILL shows `spill-ai-use` word for word, records the agreement there (an unticked box and a
 * button, as here) and sends it with its hourly sync through `spillPolicyAcceptance` (netlify/actions/spill.mjs).
 *
 * THE ROW `recordAcceptance` WRITES, with three differences, each so the row says only what is true:
 * `accepted_at` is when the person agreed on Badger SPILL, not when the sync arrived; `ip` and `user_agent` are
 * blank, because the request is Badger SPILL's server and its address is not the member's; and `assent_method`
 * names where the box was ticked, so the row is never read as one made on this site.
 *
 * ONLY THE WORDS THAT ARE CURRENT HERE. The caller names the version and the hash it showed, and they must be the
 * store's current pair (currentNotice), or nothing is written: the row says "they agreed to THIS", and that holds
 * only while Badger SPILL's copy and this site's are the same bytes.
 *
 * ONE ROW PER PERSON AND WORDS. The button writes a row for every press; a sync that is sent again (Badger SPILL
 * retries anything not answered `recorded` or `existing`) must not record one agreement twice, so the insert
 * carries its own NOT EXISTS and says which of the two happened. */
export const SPILL_ASSENT_METHOD = "badger-spill:tickbox-and-button";
/* The one notice document Badger SPILL may record an agreement to, and the one whose agreement it is sent (contract
   §12, both ways). Read by spillPolicyAcceptance and spillAiPolicy (netlify/actions/spill.mjs), and by acceptNotice
   (netlify/actions/content.mjs), which moves the member in Badger SPILL's feed when they agree here. */
export const SPILL_POLICY_DOC = "spill-ai-use";

export async function recordSpillAcceptance({ username, docId, version, sha256, acceptedAt, current = null }) {
  const doc = requireNoticeDoc(docId);
  const cur = current || await currentNotice(doc.id);
  if (String(version || "") !== cur.version || String(sha256 || "") !== cur.sha256) return "stale";
  const who = String(username);
  const rows = await sql`
    INSERT INTO acceptances (username, doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method)
    SELECT ${who}, ${doc.id}, ${cur.version}, ${cur.sha256}, ${acceptedAt}::timestamptz, '', '', ${SPILL_ASSENT_METHOD}
     WHERE NOT EXISTS (
       SELECT 1 FROM acceptances
        WHERE username = ${who} AND doc_id = ${doc.id} AND version = ${cur.version} AND text_sha256 = ${cur.sha256})
    RETURNING id`;
  return rows.length ? "recorded" : "existing";
}

/* ---------- THE BADGER SPILL AI POLICY'S ORDER, FOR THE REVISION FEED ----------
 *
 * Badger SPILL keeps its own copy of `spill-ai-use` and needs to know which revision is current and whether an
 * answer it receives is newer than the one it holds. `{ epoch, sequence }` is that order: `epoch` is minted once per
 * document and never changes; `sequence` goes up by one every time the current version or hash is seen to differ
 * from the one it last stamped, including a move back to older words. It never goes down.
 *
 * WHY A SEPARATE RECORD UNDER `ver:`. The current pointer lives at `notice:current:<doc>`, which a site restore
 * rewrites or removes like any other row. The order lives at `ver:notice-order:<doc>`, a prefix the backup does not
 * copy and the restore does not touch, so a restore can change which words are current but can never put the
 * sequence back. The next read sees the new words and advances.
 *
 * Every write is conditioned on the row it read, so two callers advancing at once cannot both take one number. */
const orderKey = (docId) => `ver:notice-order:${docId}`;
const ORDER_OK = (o) => !!o && typeof o === "object" && /^[0-9a-f]{32}$/.test(String(o.epoch || "")) &&
  Number.isSafeInteger(o.sequence) && o.sequence >= 0;

export async function currentNoticeOrder(docId = SPILL_POLICY_DOC) {
  const doc = requireNoticeDoc(docId);
  for (let attempt = 0; attempt < 5; attempt++) {
    const cur = await currentNotice(doc.id);
    const rows = await sql`SELECT value FROM kv WHERE key = ${orderKey(doc.id)}`;
    const was = rows.length ? rows[0].value : null;
    if (ORDER_OK(was) && was.version === cur.version && was.sha256 === cur.sha256) {
      return { current: cur, sourceOrder: { epoch: was.epoch, sequence: was.sequence } };
    }
    const next = ORDER_OK(was)
      ? { epoch: was.epoch, sequence: was.sequence + 1, version: cur.version, sha256: cur.sha256 }
      : { epoch: crypto.randomBytes(16).toString("hex"), sequence: 0, version: cur.version, sha256: cur.sha256 };
    const wrote = await asMaintenance(() => (rows.length
      ? sql`UPDATE kv SET value = ${JSON.stringify(next)}::jsonb, updated_at = NOW()
             WHERE key = ${orderKey(doc.id)} AND value IS NOT DISTINCT FROM ${JSON.stringify(was)}::jsonb RETURNING key`
      : sql`INSERT INTO kv (key, value, updated_at) VALUES (${orderKey(doc.id)}, ${JSON.stringify(next)}::jsonb, NOW())
             ON CONFLICT (key) DO NOTHING RETURNING key`));
    if (wrote.length) return { current: cur, sourceOrder: { epoch: next.epoch, sequence: next.sequence } };
  }
  throw new Error("notice order: could not settle after five attempts");
}

/* One stored revision of a document, by its exact hash, with the facts the table holds about it. null when the
   document has no such revision. The body is returned as stored; `sha256` is recomputed from those bytes. */
export async function noticeRevision(docId, hash) {
  const doc = requireNoticeDoc(docId);
  const want = String(hash || "");
  if (!/^[0-9a-f]{64}$/.test(want)) return null;
  const rows = await sql`
    SELECT version, text_sha256, body, material, minted_at FROM notice_versions
     WHERE doc_id = ${doc.id} AND text_sha256 = ${want} LIMIT 1`;
  const row = rows[0];
  if (!row) return null;
  const body = String(row.body == null ? "" : row.body);
  return { docId: doc.id, version: String(row.version || ""), sha256: sha256(body), storedSha256: String(row.text_sha256),
           body, material: typeof row.material === "boolean" ? row.material : null,
           mintedAt: row.minted_at ? new Date(row.minted_at).toISOString() : null };
}

/* ---------- AN AGREEMENT ALREADY RECORDED ON BADGER SPILL, ARRIVING LATE ----------
 *
 * Different from the button: the person agreed on Badger SPILL to the words SPILL showed, at the time SPILL stored,
 * and this row records exactly that, even if the current words here have moved since. It is written only when the
 * named version and hash are one revision this site holds, so the row can never name words that did not exist.
 * Words a same-version correction replaced are not a revision this site holds: an ordinary save under the
 * 28 November 2026 ruling edits the current version's row in place, so the replaced words are gone, and evidence
 * naming them answers `unknown-revision`, exactly as words that were never held do. The agreement stays Badger
 * SPILL's own record; only this site's corroborating row is refused.
 * `origin_ref` is SPILL's own id for that agreement: the same ref with the same facts answers `existing`, and the same
 * ref with different facts is refused rather than written. Whether the person counts as agreed now is still decided
 * by accepts() against the current version, never by this row's arrival. */
export async function recordSpillEvidence({ username, version, sha256: hash, acceptedAt, ref }) {
  const doc = requireNoticeDoc(SPILL_POLICY_DOC);
  const known = await sql`SELECT 1 FROM notice_versions WHERE doc_id = ${doc.id} AND version = ${String(version)} AND text_sha256 = ${String(hash)} LIMIT 1`;
  if (!known.length) return "unknown-revision";
  const who = String(username), originRef = String(ref);
  const rows = await sql`
    INSERT INTO acceptances (username, doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method, origin_ref)
    VALUES (${who}, ${doc.id}, ${String(version)}, ${String(hash)}, ${acceptedAt}::timestamptz, '', '', ${SPILL_ASSENT_METHOD}, ${originRef})
    ON CONFLICT (username, doc_id, assent_method, origin_ref) WHERE origin_ref IS NOT NULL DO NOTHING
    RETURNING id`;
  if (rows.length) return "recorded";
  const held = (await sql`SELECT version, text_sha256, accepted_at FROM acceptances
    WHERE username = ${who} AND doc_id = ${doc.id} AND assent_method = ${SPILL_ASSENT_METHOD} AND origin_ref = ${originRef} LIMIT 1`)[0];
  const same = held && held.version === String(version) && held.text_sha256 === String(hash) &&
    new Date(held.accepted_at).getTime() === new Date(acceptedAt).getTime();
  return same ? "existing" : "ref-reused";
}
