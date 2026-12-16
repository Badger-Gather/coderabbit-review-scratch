/* The editable content: overrides, area pages, contacts, links, quick checks, resources,
 * announcements, shoutouts, profile photos, preferences.
 *
 * Every one of these was a JSON blob under a name in Apps Script, and every one of them is a
 * row in `kv` here. The interesting part is never the storage — it is the validation, which is
 * re-done server-side because a check in the browser is a deterrent and this is the gate.
 */

/* `asMaintenance` IS AS LOAD-BEARING HERE AS `sql`. Every write that CARRIES the site rather
   than editing it goes through it — staging and sweeping the parts of a backup on its way out,
   the parts of a file on its way in, and the restore's own cursor row — so the edit log keeps
   the one row that says a copy was taken instead of twenty rows that say a part arrived. See
   THE FILE TRAVELS IN PARTS below. It is named on this line and nowhere else: the last edit to
   drop the last caller of it also dropped it from here, and the next edit to add one back could
   not tell, because a missing import is not a syntax error — it is a ReferenceError thrown at
   the moment a super admin presses Download, swallowed by the router into "Something went
   wrong. Try again." If you remove the last use of it, run the backup once before you tidy
   this line. */
import { hiringEventChanged } from "./hiring.mjs";
import { sql, asMaintenance, asCheckIn } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { markActivity, cleanMark, markClean } from "../lib/quiet.mjs";
import {
  kvGet, kvSet, kvDel, kvPrefix, acadYear, shownName, rosterNameOf, nameKey,
  hasSpillRole, SPILL_RESPONSE, spillRoleOf, randomId, wouldEmptySuper,
  WEB_ADMIN_TIER, WEB_ADMIN_ACCOUNT, isSuperTier,
  AREA_IDS, shortId, checkImage, IMG_MAX_CHARS, PHOTO_MAX_CHARS, normalizeImageUrl,
  checkAnnouncementImage, isTestProfile, isSpillUnlisted, portraitUploadOf, portraitDriveUrl, writeProfilePhoto } from "../lib/store.mjs";
/* The warm hold for shared reads (netlify/lib/warmhold.mjs, 8 December 2026): the read
   routes below answer from its note when one stands, and this file's writers that bypass
   kvSet — kvChange, the resources library's versioned save, a restore — empty it by name.
   Writers that go through kvSet/kvDel are covered by store.mjs's own hook. */
import { sharedState, sharedRow, sharedImages, spoilShared, emptyShared } from "../lib/warmhold.mjs";
import { normalizeWebUrl, LINK_ADDR_RE, socialUrlOf, instagramHandleOf } from "../lib/weburl.mjs";
import { isSafeKey, firstUnsafeKey, unsafeKeyMessage, PROTOTYPE_KEYS } from "../lib/safekey.mjs";
import { sanitizeHTML, plain, sanitizeNoticeBody } from "../lib/sanitize.mjs";
import { itemsFor, setItem, setItems, reservedProgressKey, quizProgressKey, ackProgressKey, walkItemsExceptAck } from "../lib/progress.mjs";
import { fmtSrv, noteSrvTextSaved } from "../lib/srvtext.mjs";
/* GATED_CONTENT is imported BESIDE gatedContentOf so the set of training pages this backend
   will accept a visibility flip for is DERIVED from the one place those pages are declared,
   never hand-copied. A second list of the six ids is the defect class this repo has paid for
   four times; see MODULE_VIS_IDS below. */
import { GATED_CONTENT, gatedContentOf, GATED_SHIPPED_HIDDEN } from "../lib/builtin-content.mjs";
import { adminTextAll } from "../lib/builtin-admintext.mjs";
import { SEARCH_VOCABULARY } from "../lib/builtin-vocabulary.mjs";
import { HOME_CARD_IDS } from "../lib/builtin-homecards.mjs";
/* The style guide's key universe and its carried-over snapshots, derived from
   repo/modules/style-guide.json by netlify/lib/derive-builtin-modules.mjs (style guide
   merge, ruling D3, 23 November 2026). The restore below is scoped to exactly these keys. */
import { GUIDE_KEYS, GUIDE_SEED, guideBaseKey } from "../lib/builtin-modules.mjs";
/* The field registry, read here for one thing: which profile keys a backup file WITHOUT the
   whole-profile mark speaks for (BACKUP_OLD_PROFILE_KEYS below). A file that carries the mark
   carries every profile key, so no list decides what it holds. */
import { FIELDS, PROFILE_FIELDS, readCell } from "../lib/fields.mjs";
import {
  NOTICE_DOC_ID, accepts, latestAcceptance, recordAcceptance,
  currentNotice, currentNoticeVersion, noticeVersionRows, noticeVersionByHash, saveNotice, publishNoticeVersion,
  acceptanceIndex, noticeVersionWarning, compareVersions, seedBuiltIn, noticeNothingToAdoptMessage,
  NOTICE_DOC_IDS, isNoticeDoc, noticeDocOf, noticeOutstandingFor, SPILL_POLICY_DOC,
} from "../lib/notice.mjs";
/* `parseCsv` IS RENAMED ON THE WAY IN — content.mjs already has its own OLDER, LOCAL
   `export function parseCsv` far below (the resources importer's own parser, predating this
   shared one). b4_do says to use THIS ONE, csv.mjs's, and NOT that older local parser — keeping
   both names distinct is what makes it possible to tell, at any call site, which one is running,
   rather than the second declaration silently shadowing the first. */
import { toCsv, csvCell, csvUncell, readCsvCell, parseCsv as parseNoticeCsv, headerOf, cellReader } from "../lib/csv.mjs";
import { recordVersion, versionRows, versionMeta, versionOne, VER_KEEP } from "../lib/versions.mjs";
import { kbNormalize, kbFingerprint, kbMetaOf, kbExpired, kbCollection, kbDecideOpen, kbFetchJson,
  kbCollectionUrl, kbEntityUrl, kbSearchUrl, KB_DISCOVERY_TERMS, KB_SOURCE } from "../lib/kbfresh.mjs";
import { BUILTIN_RESOURCES } from "../lib/builtin-resources.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import { MAIL_COLOR, MAIL_FONT, MAIL_SITE, mailEsc, mailShell } from "../lib/mailtpl.mjs";
import { rateToday } from "../lib/ratelimit.mjs";
import { stableStringify, digest, isChangeEntry, mergeBucket, mergeNoticeDoc, noticeDocRows, noticeLeafKeys,
         listDiff, listMigrate, mergeList,
         mergeListOv, mergeListOvNoBase, listOvKeyId } from "../lib/merge.mjs";
/* DATA-002 — the rows the static site ships for the three editable lists, derived into the
   bundle because the server cannot read repo/modules/*.json at runtime. See
   netlify/lib/derive-builtin-lists.mjs. */
import { shippedList } from "../lib/builtin-lists.mjs";
/* The one store in SITE_STORES that is no longer a kv row — see readSiteState below. */
import { readEvents, replaceAllEvents } from "../lib/evstore.mjs";
import { rewardShoutout } from "../lib/rewards.mjs";
import { cleanElogView } from "../lib/elogview.mjs";
/* training.mjs imports this file, so the training-reward check is reached by a dynamic import at
   call time rather than a static cycle. Best-effort: a reward that fails never fails the save. */
async function trainingRewardsAfter(username) {
  try { return await (await import("./training.mjs")).syncTrainingRewards(username); } catch { return []; }
}
/* C-6 — the volunteer reconcile after a whole-list events write (a restore's events phase, a
   whole-site rollback) is reached the same way: volunteer.mjs reads reminders.mjs and opens.mjs,
   which read this file dynamically in their turn, so no static import closes the loop. NOT
   best-effort like the reward above: a restore that moved events and could not settle their
   sign-ups must stop and say so, not finish quietly with the sign-ups left behind. */
async function volReconcileAfterReplaceRun(actor) {
  return (await import("./volunteer.mjs")).volReconcileAfterReplace(actor);
}

const nowIso = () => new Date().toISOString();
const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
/* The copy-key prefixes the public wording read (publicCopyText, at the edit layer
   below) may answer: the five standalone pages' and the accessibility panel's. One
   list, read by that action alone — the pages name the same prefixes in
   repo/assets/js/page-text.js, and a prefix added here without keys behind it
   answers nothing. */
const PUBLIC_COPY_PREFIXES = ["appstatus:", "invite:", "onb:", "formfile:", "exit:", "a11y:"];

/* How long a shoutout may be. UX-CAP-1 — see postShoutout below. Twin: SHOUT_MAX in
   repo/assets/js/app.js, which is both the Mock's cap and the textarea's maxlength. */
const SHOUTOUT_MAX = 400;
/* AND HOW LONG THE NAME ON IT MAY BE. UX-CAP-2, 3 September 2026 — this field had THREE caps:
   `plain(body.who, 120)` here, `.slice(0, 80)` in the Mock, and maxlength="80" on the box. The
   server was the most permissive, so nothing was being silently dropped from a form somebody
   typed into — but a direct call storing 120 characters produced a shoutout the demo could not
   have made and the box would not accept, which is the same class as UX-CAP-1 one field over.
   Eighty, because that is what the box has always promised. Twin: SHOUT_WHO_MAX in
   repo/assets/js/app.js. */
const SHOUTOUT_WHO_MAX = 80;

/* ---------- WHAT ONE MEMBER MAY LEARN ABOUT ANOTHER ----------
 *
 * PRIV-001, 3 September 2026. `directory` is composed into `boot`, so every signed-in page load
 * handed every member the whole roster's weekly hours and peer support group memberships. Two
 * different kinds of fact, and neither is a directory entry:
 *
 *   HOURS are somebody's arrangement with the organisation. `minHours`/`maxHours` are blanked
 *   on every row but the caller's own — no screen a member can open renders another person's
 *   hours (the person page drops a fact with no value), so nothing visible changes for them.
 *
 *   A PEER SUPPORT GROUP is closer to a health fact than to a job title, and it is the one this
 *   item is really about. `psg` is blanked on every row but the caller's own AND the rows of the
 *   people who RUN a group.
 *
 * WHY FACILITATORS KEEP THEIRS, when the item asked for the flag to go too. Measured before
 * deciding, out/batch3/probes/item06_directory.mjs: with `psg` and `peerFacilitator` blanked on
 * every other row, the Peer Support Groups card on #/area/wellness — a page every member can
 * open — draws a member's own group as a tile reading "0 facilitators" and "Lead: Not Set", and
 * a member in no group gets "No Peer Support Groups Are Set Up Yet", which is false. The card is
 * BUILT from facilitators: it groups by slot, counts facilitators, and resolves the lead and the
 * Wellness & Support contact from among them, and it has published those names to every member
 * since 15 August 2026 by his own ruling. Who RUNS a group is a role this site already prints;
 * who ATTENDS one is the private fact. Blanking the role would have removed a feature and left
 * three false statements on a member's screen, rather than closing a leak.
 *
 * IT BLANKS RATHER THAN DELETES. Every row keeps every key, so the reply's shape is exactly what
 * it was — one shape for both tiers, nothing for a renderer to find `undefined` in, and nothing
 * for gates/parity.mjs or the Mock to disagree about.
 *
 * PROF DEV INTERESTS JOINS THE BLANKED SET, 15 November 2026. The person page's admin view
 * reads the tags from this payload, and the tags are an admin's working notes for the
 * professional-development newsletter — set by an admin, read by the member only about
 * themselves (on My Account, from their own record, not from this payload). So the full
 * shape carries them and every other row is blanked, on the same terms as the hours: no
 * member's browser ever holds another person's tags. The phone number, the fun fact and
 * the favourite programme are NOT blanked: all three are facts the member supplied about
 * themselves for other members — the phone already appears to signed-in members in the
 * contact and resource lists — and the person page's Contact card and biography margin
 * are drawn from them for every signed-in reader, by his ruling of 15 November 2026.
 *
 * Twin: mockDirectoryPrivate() in repo/assets/js/app.js. */
const psgRuns = (row) => /^(yes|true|1|x|y|done|complete|completed)$/i.test(String(row.peerFacilitator || "").trim());
function privateFor(row) {
  return { ...row, minHours: "", maxHours: "", psg: psgRuns(row) ? row.psg : "", profDevInterests: "" };
}

/* fmt(key, tpl, vars) — WAVE3-COPY §0. This file's own B4/B5 messages shipped bare, reasoning
   (in app.js's mirroring comment) that "a server file has no ed()/edt()/fmt() call of its own
   to be" — gates/coverage.mjs proved that wrong: nine sentences went unkeyed and it caught every
   one. The fix is not a new mechanism, just this file finally having the one app.js's Mock
   already does: key is not read here, it is an anchor for the copy export only, matching the
   `srv:notice:*` keys the Mock already carries for these same sentences so both halves reach the
   sheet under one name rather than two. An unsupplied placeholder is left visible, same as fmt()
   everywhere else. */
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* plainOnly / hasMarkup — WHAT "PLAIN TEXT" MEANS ON THIS SITE, ONE COPY OF IT.
 *
 * SEC1, 31 August 2026. THIS HALF MIRRORS repo/assets/js/app.js, which carries the full
 * reasoning; ops/p17_storedtext.mjs lifts both and runs them over one corpus, requiring the same
 * bytes out, because two hand-written copies of a rule is how SEC-007 survived — the Mock refused
 * and the server did not, so the demo taught that the site was safe.
 *
 * WHOLE TAGS FIRST, THEN ANY ANGLE BRACKET LEFT STANDING. `/<[^>]*>/` needs a closing `>` to
 * match, and a value painted into the middle of a page finds one in the markup that follows it —
 * `Pantry<img src=x onerror=alert(1) ` carries no `>` at all and still becomes a live <img> once
 * the renderer's own `</span>` supplies one.
 *
 * WHY THIS IS NOT netlify/lib/sanitize.mjs's plain(). That one is for text the site STORES and
 * later escapes; it strips whole tags, keeps a stray bracket, trims and clips to a length. This
 * is the rule for text that reaches a member's browser unescaped, and it may not trim or clip:
 * `edt()`'s defaults include a label written with a trailing space on purpose.
 *
 * hasMarkup() is defined off plainOnly() so the save rule refuses exactly what the render rule
 * would have had to remove. One fact, one place — CLAUDE.md rule 3. */
function plainOnly(s) {
  return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");
}
function hasMarkup(v) {
  const s = String(v == null ? "" : v);
  return plainOnly(s) !== s;
}

/* S3 — what all three progress doors say when they are handed a `req:` key. ONE sentence, for
   the same reason MSG_LAST_SUPER is one in netlify/actions/people.mjs: three doors refusing the
   same thing must not be three slightly different refusals. `saveProgress` counts its refusals
   rather than sending this, because a batch answers with a tally, not a sentence. */
const MSG_NOT_A_MODULE_ITEM = fmt("srv:progress:not-a-module-item",
  "That is a training requirement, not a module item.");

/* ---------- Q31-3: the theme editor's save-time AA contrast check (A077) ----------
   repo/assets/js/app.js's Mock carries an IDENTICAL copy of THEME_PAIRS and these three
   functions; a Mock more permissive than the server is a second product, so keep the two in
   sync. See that file's own comment for the full reasoning behind each pairing — restated
   briefly here: --charcoal is body's OWN ink on --cream (intranet.css:
   body{color:var(--charcoal);background:var(--cream)}); --red/--red-dark/--muted are read as
   ink on that same --cream; --cream/--cream-deep/--white are read as backgrounds against that
   same --charcoal; --done-green/--done-green-dark are read as backgrounds against --white,
   matching the value's OWN already-measured precedent ("7.83:1 white-on-green"). --line has
   no pair (it is a border-only token, never text or a background) and is never checked. */
const THEME_PAIRS = {
  "--red": "--cream", "--red-dark": "--cream", "--charcoal": "--cream", "--muted": "--cream",
  "--cream": "--charcoal", "--cream-deep": "--charcoal", "--white": "--charcoal",
  "--done-green": "--white", "--done-green-dark": "--white",
};
/* The server has no window and no CSS to read, so — unlike the client Mock, which can reuse
   window.EDIT_TOKENS — it keeps this small mirror of the SAME default values
   (repo/assets/js/app.js's editConfig() / intranet.css's :root). Only used as a fallback when
   a token's partner has never been overridden at all. */
const THEME_DEFAULTS = {
  "--red": "#B60000", "--red-dark": "#8F0000", "--cream": "#F2EBE1", "--cream-deep": "#EAE0D0",
  "--white": "#FFFFFF", "--charcoal": "#393737", "--muted": "#5C5755",
  "--done-green": "#2C5B42", "--done-green-dark": "#225536",
};
function themeHexToRgb(hex) {
  const h0 = String(hex == null ? "" : hex).trim().replace("#", "");
  const h = h0.length === 3 ? h0[0] + h0[0] + h0[1] + h0[1] + h0[2] + h0[2] : h0;
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function themeRelLum(rgb) {
  const c = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function themeContrastRatio(hexA, hexB) {
  const a = themeHexToRgb(hexA), b = themeHexToRgb(hexB);
  if (!a || !b) return null;
  const la = themeRelLum(a), lb = themeRelLum(b);
  const lighter = Math.max(la, lb), darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}
/* Only a token actually CHANGING this save is checked, against its partner's EFFECTIVE value
   (the partner's own incoming value if it too is changing this save, else its last-saved
   value, else the default) — an untouched prior override is never re-examined and so can
   never be silently deleted by an unrelated edit elsewhere in the same save. A refused token
   keeps its previous saved value (or is simply absent, same as never set) — the same
   partial-refusal shape `dropped` already uses for oversize text. */
function themeContrastCheck(existingTheme, incomingTheme) {
  const kept = {}, refused = [];
  for (const [k, v] of Object.entries(incomingTheme)) {
    const partnerVar = THEME_PAIRS[k];
    const changed = !existingTheme || existingTheme[k] !== v;
    if (changed && partnerVar) {
      const partnerVal = Object.prototype.hasOwnProperty.call(incomingTheme, partnerVar) ? incomingTheme[partnerVar]
        : (existingTheme && Object.prototype.hasOwnProperty.call(existingTheme, partnerVar) ? existingTheme[partnerVar] : THEME_DEFAULTS[partnerVar]);
      const ratio = themeContrastRatio(v, partnerVal);
      if (ratio != null && ratio < 4.5) {
        refused.push({ v: k, ratio: Math.round(ratio * 100) / 100 });
        if (existingTheme && Object.prototype.hasOwnProperty.call(existingTheme, k)) kept[k] = existingTheme[k];
        continue;
      }
    }
    kept[k] = v;
  }
  return { kept, refused };
}

/* ---------- who this person is, for the fields the client shows ---------- */

async function personRow(username) {
  const rows = await sql`SELECT * FROM people WHERE username = ${username}`;
  return rows[0] || null;
}

export async function photoOf(username) {
  return (await kvGet(`photo:${username}`, "")) || "";
}

/* WHAT BADGER SPILL IS SENT CHANGED, BUT NOT ON THE PEOPLE ROW. The account feed Badger SPILL reads is ordered by
   `people.updated_at` (spillAccountFeed, netlify/actions/spill.mjs), so a change it must hear about that lives
   elsewhere moves that marker, as a password or a profile save already does, and the member comes through the feed
   again. Two callers: a photo, which lives in `kv` — uploading, replacing or removing one, a link included (PHOTO-SPILL,
   contract §14, his requests of 16 and 17 Oct 2026) — and an agreement to the Badger SPILL AI Policy made here, which
   lives in `acceptances` (acceptNotice; contract §12, his answer of 16 Oct 2026, "Either site clears both").
   Housekeeping, not a second edit: asMaintenance keeps it out of the write count. */
async function movedForSpill(username) {
  await asMaintenance(() => sql`UPDATE people SET updated_at = NOW() WHERE username = ${username}`);
}

/* The team-photo note (netlify/actions/public.mjs) is reached the same way as the training
   reward above — a dynamic import at call time. public.mjs stands in a static loop (public →
   formwords → publicsite → hiring → invites → public); a static import from here lets
   evaluation reach formwords before publicsite has initialised, the crash the wording suites
   showed on this branch's first full check. The note never throws, so the import is the only
   new failure mode, and a missed note is bounded by the website's freshness window. */
async function noteTeamPhotoAfter(username) {
  try { await (await import("./public.mjs")).noteTeamPhoto(username); } catch { /* as above */ }
}

/* ---------- W2A · which document a caller named ----------
   ONE READER OF `body.docId`, so the validation is written once and every notice action (eleven
   of them, after B2/B3/B4/B5) refuses in the same words. Absent means the privacy notice, which
   is what every client shipped before this document existed still sends. An id the build did not
   publish returns null and the action refuses — never a fall back to the privacy notice, because
   somebody ticking a box under one document's heading while the row names another's is the
   failure this whole check exists to stop, and the acceptances table is append-only. */
function noticeDocFromBody(body) {
  const asked = body && body.docId != null ? String(body.docId) : "";
  if (!asked) return noticeDocOf(NOTICE_DOC_ID);
  return isNoticeDoc(asked) ? noticeDocOf(asked) : null;
}
const noticeDocRefusal = (body) =>
  `There is no document called "${String((body && body.docId) || "")}" on this site. ` +
  `The documents that can be agreed to are: ${NOTICE_DOC_IDS.join(", ")}.`;

/* ---------- B5 · two small helpers, used only by adminNoticeDocImport ----------

   THE TAG SEQUENCE, not a string. "Same tags, same counts, same nesting order" (b5's own words)
   means comparing an ORDERED LIST of open/close tokens, so `<p><strong>x</strong></p>` and
   `<strong><p>x</p></strong>` — same four tags, same counts, wrong order — correctly differ, and
   reordering an element's OWN attributes (which this codebase's allow-list mostly strips anyway,
   see sanitize.mjs) correctly does not matter, because attributes are not in this list at all. */
function tagSequence(html) {
  const out = [];
  const re = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  let m;
  while ((m = re.exec(String(html == null ? "" : html)))) {
    out.push((m[1] ? "/" : "") + m[2].toLowerCase());
  }
  return out;
}

/* Writes ONE leaf into a (mutable) document clone, at the address noticeDocRows() would have
   printed it under. Returns whether it found somewhere to write — false only if the document's
   own shape does not match what leafKeys() promised, which should not happen against a document
   this same request just derived leafKeys() from, and is checked anyway rather than assumed. */
function setLeafValue(doc, scope, id, field, value) {
  if (scope === "top") { doc[field] = value; return true; }
  const list = Array.isArray(doc[scope]) ? doc[scope] : null;
  if (!list) return false;
  const entry = list.find((e) => e && String(e.id) === String(id));
  if (!entry) return false;
  entry[field] = value;
  return true;
}

/* WHICH TRAINING PAGES CAN BE SHOWN OR HIDDEN — THE CLOSED SET, DERIVED, NEVER TYPED.
   PH-2, 3 September 2026. `Object.keys` of the generated GATED_CONTENT: the six authored
   trainings ops/build_public.mjs derives into netlify/lib/builtin-content.mjs from
   repo/modules/*.json. The client validates against its own GATED_MODULE map before it asks;
   if the two sets ever disagree, the id arrives here unknown and adminSetModuleVisibility
   refuses it BY NAME rather than writing a row nothing will ever read. A second hand-written
   list of the six ids is the defect class this repo has already paid for four times.
   Declared here rather than beside the action because contentRoutes is an object literal. */
const MODULE_VIS_IDS = Object.keys(GATED_CONTENT);
const MODULE_VIS_STATES = ["shown", "hidden"];

/* ================ DATA-002 · THE THREE EDITABLE LISTS, AS DIFFERENCES ====================
 *
 * His ruling, 3 September 2026: "the FILE wins; the editor writes only differences."
 *
 * Before today each of these three lists was stored WHOLE — kvSet("contacts_list", theList) —
 * and the client REPLACED the shipped file with the stored copy. So a row added to
 * repo/modules/contacts.json by a commit never reached the live site once any director had
 * pressed Save: the database held a list that predated the commit and the page preferred it.
 * That is how the SPILL contacts vanished between 24 and 28 August. The live database held no
 * such copy on 31 August, but the Links pencil has been writing one again since the clean-up.
 *
 * WHAT IS STORED NOW is a per-row override map — netlify/lib/merge.mjs's listDiff(), whose
 * header carries the shape and the reasoning, and which is keyed by the row's own id exactly
 * as mergeEntryArray() beside it is. WHAT THE CLIENT GETS is that same map: it holds the
 * shipped file and merges the two on read, so a row added to the file appears with no
 * database change at all.
 *
 * THE EDITORS DID NOT CHANGE. All three still send the whole list they were showing, because
 * that is what a person edited; turning it back into differences is a rule, and rules belong
 * to the server (docs/ARCHITECTURE.md §3). The rows the differences are FROM are derived into
 * this bundle — netlify/lib/builtin-lists.mjs — because the server cannot read the site's own
 * data files at runtime.
 */

/* The kv key each override map lives under, and the OLD key each list used to be stored whole
   in. The two are deliberately different names: a half-migrated database has to be readable,
   and BOTH have to be able to exist at once, because the old one is what a build published
   before 3 September 2026 reads and it is never taken away. */
const LIST_OV_KEY = { contacts: "contacts_ov", links: "links_ov", workshops: "workshops_ov" };
const LIST_WHOLE_KEY = { contacts: "contacts_list", links: "linkRegistry", workshops: "workshops" };
/* Where the rows sit inside a wholesale copy. "" is the contacts list, which was stored as a
   bare array; the other two wore an object with the rows under their page's own name. */
const LIST_WHOLE_ROWS = { contacts: "", links: "entries", workshops: "items" };

/* The rows inside a WHOLESALE copy, whatever shape that list was stored in. Each of the three
   wore its page's own shape — a bare array, `{entries:[…]}`, `{items:[…]}` — which is exactly
   why the migration has to know all three rather than guess. Anything else reads as no rows,
   and no rows converts to an empty override map, which leaves the file showing whole: the safe
   direction for a value nobody can make sense of. */
function wholesaleRows(kind, v) {
  if (v == null) return null;
  if (kind === "contacts") return Array.isArray(v) ? v : (Array.isArray(v.contacts) ? v.contacts : []);
  if (kind === "links") return Array.isArray(v && v.entries) ? v.entries : [];
  return Array.isArray(v && v.items) ? v.items : [];
}

/* THE OVERRIDE MAP FOR ONE LIST — READ NEW-THEN-OLD, AND NEVER WRITTEN FROM A READ.
 *
 * REBUILT 4 September 2026, and this is the one that held the batch. It used to convert a
 * wholesale copy and then DELETE it, on whichever request arrived first — including an
 * ordinary member's page load. Reverting the release then left the Links list, the Who-to-Ask
 * cards and the Workshops list reading the shipped files with every director edit gone, and
 * one Save in that state wrote the shipped defaults back over them for good. A push that
 * cannot be backed out of has to be right the first time, and this one was not.
 *
 * SO: the old key is never deleted and never converted in place. The map is read first; if
 * there is none, a wholesale copy is converted IN MEMORY and handed back, exactly as before,
 * but nothing is stored and nothing is removed. The conversion becomes durable the first time
 * a DIRECTOR SAVES — saveListOverrides() below writes the map — which is the shared contract's
 * rule 2: a migration converts on a write, never on a read. Removing the old key is a separate,
 * later, deliberate step that nobody takes today.
 *
 * THE MAP WINS WHEN BOTH EXIST, which is the contract's "read new-then-old" and is the reverse
 * of what this said yesterday. It is safe in both directions because saveListOverrides() writes
 * BOTH shapes: after any save the two hold the same list, so which one is read cannot matter.
 * They can only differ if something wrote the wholesale key alone — a restore of a snapshot
 * taken before 3 September (which carries no map, so the map is absent and the copy is read),
 * or a Save made while this release is rolled back (whose edits the map then does not carry;
 * clearing the map key is what adopts them, and it is a deliberate act, not an automatic one).
 *
 * NO WRITE AT ALL, so no asMaintenance() and no edit-log row: a read is a read.
 * Twin in the Mock (repo/assets/js/app.js, mockListOv). */
/* `shared`, 8 December 2026 — the warm hold's note (netlify/lib/warmhold.mjs), when one
   stands. Both rows this read wants are held, so the new-then-old order above is kept by
   reading the note's copies in the same order; with no note the two live reads run exactly
   as before. Save paths never pass it: listNow and saveListOverrides' own reads stay live,
   because a save decided from a held copy could write over a change it had not seen. */
async function listOverrides(kind, shared) {
  const ov = shared ? sharedRow(shared, LIST_OV_KEY[kind]) : await kvGet(LIST_OV_KEY[kind], null);
  if (ov) return ov;
  /* listMigrate, NOT listDiff. A copy is not a save: it states the rows it carries and
     nothing at all about the rows it does not, because the file has gained rows since it was
     written. listDiff would read those absences as deliberate hides and take every such row
     off every member's page — see listMigrate's own header in netlify/lib/merge.mjs for the
     full reasoning and for the price of the other direction. */
  const rows = wholesaleRows(kind, shared ? sharedRow(shared, LIST_WHOLE_KEY[kind]) : await kvGet(LIST_WHOLE_KEY[kind], null));
  return rows ? listMigrate(shippedList(kind), rows) : null;
}

/* The warm hold's note for a read route: the one boot already fetched, when this call is
   riding inside boot (boot puts it on ctx), else fetched here. Null when no note stands,
   and every read that takes it then reads live. */
async function heldShared(ctx) {
  if (ctx && "shared" in ctx) return ctx.shared;
  return sharedState();
}

/* The list as it actually stands — the shipped rows with the stored differences written over
   them, hidden rows still present and carrying the flag. What the server needs this for is
   its own rules: which ids exist, and whether anything would still be showing after a save. */
async function listNow(kind) {
  return mergeList(shippedList(kind), await listOverrides(kind));
}

/* THE COMPATIBILITY COPY — the same list, in the shape a build published before 3 September
 * 2026 reads, written beside the map on every save.
 *
 * IT IS WHAT MAKES THIS RELEASE REVERSIBLE, and that is the only thing it is for. The old code
 * reads ONLY this key; without it, backing the release out would leave every director's edit
 * invisible behind the shipped defaults. With it, the old code reads the current list, and a
 * Save under the old code stores the same list back rather than the shipped defaults.
 *
 * WHAT GOES IN IT, per list, because the three were stored differently and the old readers
 * differ with them: links and workshops carry every row, hidden ones flagged, because both of
 * those editors had a Hide and their pages filtered on the flag. Contacts carry only the rows
 * that show: that list had no hidden flag before DATA-002 — its Remove deleted the row — so a
 * flag would mean nothing to the reader this copy exists for.
 *
 * ANY OTHER FIELD THE OLD VALUE CARRIED IS KEPT (`entries` and `items` sat inside an object
 * that also held the file's own heading and note). Nothing is taken from the request body:
 * this is derived from what is stored, so a save cannot put unvetted client JSON in the kv
 * store through a key nothing validates. A database that never held a pre-3-September copy
 * gets the rows alone, and the two fields the workshops page reads off that object
 * (`publicEntry`, `requestEntry`) both have shipped defaults. */
async function writeCompatCopy(kind, ov) {
  const rows = mergeList(shippedList(kind), ov);
  const keep = kind === "contacts" ? rows.filter((r) => !r.hidden) : rows;
  if (!LIST_WHOLE_ROWS[kind]) { await kvSet(LIST_WHOLE_KEY[kind], keep); return; }
  const prev = await kvGet(LIST_WHOLE_KEY[kind], null);
  const out = (prev && typeof prev === "object" && !Array.isArray(prev)) ? { ...prev } : {};
  out[LIST_WHOLE_ROWS[kind]] = keep;
  await kvSet(LIST_WHOLE_KEY[kind], out);
}

/* THE FLOOR UNDER A SAVE THAT STORES DIFFERENCES. The shared contract's rule 3, and finding 6.
 *
 * A save states a complete intent, so listDiff reads a row it does not carry as a row somebody
 * removed. That is right when the pane was showing the list and wrong when the pane was showing
 * NOTHING — and adminSaveContacts had no floor at all, so `ensureData("contacts")` failing left
 * #/admin/contacts painting an empty pane with a live Save button, and one press hid all twelve
 * shipped contacts site-wide: the SPILL desk, the injury row, every Who-to-Ask card on Home,
 * People and all six directorate pages, with no way back through any screen.
 *
 * SO AN ABSENCE IS NOT ENOUGH ANY MORE. A save may take a row off the site only by NAMING it —
 * `remove: ["c3", …]`, which is what a pane's Remove button now sends. A row that is showing
 * today, is missing from the save, and is named by nobody is the empty-pane case: the save is
 * refused, and the refusal says how many rows it would have taken off and names one of them.
 * The named ids are hidden whether or not the save also carries them, so a pane may either
 * leave the row out or keep it on screen marked hidden, whichever suits it.
 *
 * AND AT LEAST ONE ROW SHOWS AFTERWARDS, on all three lists, which links and workshops have
 * always demanded and contacts never did.
 *
 * Returns a sentence to refuse with, or "" to go ahead. Twin in the Mock (mockListFloor). */
async function listFloor(kind, list, remove) {
  const showing = (await listNow(kind)).filter((r) => !r.hidden);
  const sent = new Set((Array.isArray(list) ? list : []).map((r) => String((r && r.id) || "")));
  const named = new Set((Array.isArray(remove) ? remove : []).map((v) => String(v)));
  const label = { contacts: "need", links: "label", workshops: "title" }[kind];
  const orphan = showing.filter((r) => !sent.has(String(r.id)) && !named.has(String(r.id)));
  if (orphan.length) {
    /* ONE LITERAL, NOT TWO JOINED WITH `+`. gates/coverage.mjs reads the default out of the
       call site, and a sentence assembled from two halves is a sentence that exists nowhere as
       a string — which is the thing this repo keys copy to avoid. */
    return fmt("srv:lists:absent-with-no-remove",
      'Unable to Save. That would have taken {n} row{s} off the site that nothing asked to remove, starting with "{name}". Press Remove on a row to take that row off.',
      { n: orphan.length, s: orphan.length === 1 ? "" : "s",
        name: String(orphan[0][label] || orphan[0].label || orphan[0].id || "") });
  }
  const left = (Array.isArray(list) ? list : [])
    .filter((r) => r && !r.hidden && !named.has(String(r.id || "")));
  if (!left.length) {
    return kind === "contacts"
      ? fmt("srv:contacts:leave-one-showing", "Unable to Save. Leave at least one contact showing.")
      : kind === "links"
      ? fmt("srv:links:leave-one-showing", "Unable to Save. Leave at least one link showing.")
      : fmt("srv:workshops:leave-one-showing", "Unable to Save. Leave at least one workshop showing.");
  }
  return "";
}

/* Store one saved list as differences — and, beside it, the compatibility copy above.
   THE HIDDEN SET COMES OFF THE SAVE: a row the save carries with its `hidden` flag, a shipped
   row the save does not carry at all, and every shipped row `hide` NAMES (listFloor above).
   There used to be a `keepHidden` argument that REPLACED the set, and it is gone — see
   adminSaveLinks, whose caller was the only one, and finding 5 for what it cost.
   Only a SHIPPED id can be hidden: a row a director added and then removed only ever existed
   in this map, so it is gone rather than flagged, and a stray key is not left behind for it. */
/* EDIT-1, 16 September 2026 · AND IT IS MERGED ONTO WHAT IS STORED, NEVER WRITTEN OVER IT.
 *
 * This used to be `kvSet(LIST_OV_KEY[kind], listDiff(shipped, list))` — the whole map derived
 * from the shipped file and THIS client's list, with the stored map never read. Two directors
 * editing different rows and the second save silently reverted the first, with nothing on
 * screen and nothing in the log. netlify/lib/merge.mjs's own EDIT-1 header carries the
 * reproduction and the mechanism; this is its call site.
 *
 * `base` IS THE OVERRIDE MAP THE SAVING CLIENT LOADED, which every pane already holds. Four
 * things arrive here and each has its own answer:
 *   · a base (`null` included — "I loaded a list nobody had edited") — merged per key, and a
 *     key somebody else moved since is a conflict, returned by row id and NOT applied;
 *   · NO base at all, `undefined`, which is a tab holding an app.js from before this change —
 *     merged onto the store without deletions, and the reply says so (mergeListOvNoBase);
 *   · `hide`, the ids a Remove was actually pressed on, folded into the save's own map before
 *     the merge so an explicit hide travels as an ordinary change with an ordinary base;
 *   · a server-side caller — adminSetLinkHidden and the two import actions — which reads the
 *     current list in this same request and passes the map it read, so its base IS the store
 *     and every key it carries applies. Without that they would take the no-base path and
 *     adminSetLinkHidden, whose whole job is to UN-hide, could no longer remove a key.
 *
 * Returns the stored map, what did not apply, and the sentence to say — never a bare map, so a
 * caller cannot forget that a save may be partial. `prev` is the map as it stood, for the edit
 * log's before-image (EDIT-4). */
async function saveListOverrides(kind, list, hide, base) {
  const mine = listDiff(shippedList(kind), list);
  const shippedIds = new Set(shippedList(kind).map((r) => String((r && r.id) || "")));
  for (const id of Array.isArray(hide) ? hide : []) {
    const k = String(id);
    if (shippedIds.has(k) && isSafeKey(k)) mine.hidden[k] = true;
  }
  const prev = await listOverrides(kind);
  let ov, conflictIds = [], orderClash = false, merged = false;
  if (base === undefined) {
    ov = mergeListOvNoBase(prev, mine);
    merged = true;
  } else {
    const r = mergeListOv(prev, base, mine);
    ov = r.ov;
    for (const key of Object.keys(r.conflicts)) {
      const id = listOvKeyId(key);
      if (!id) { orderClash = true; continue; }
      if (conflictIds.indexOf(id) === -1) conflictIds.push(id);
    }
  }
  await kvSet(LIST_OV_KEY[kind], ov);
  await writeCompatCopy(kind, ov);
  /* The row is named from what is stored NOW, which is the version the person is about to be
     shown — naming it from their own copy would name the words they are being told did not
     save. Same label field per list as listFloor()'s. */
  const label = { contacts: "need", links: "label", workshops: "title" }[kind];
  const now = new Map(mergeList(shippedList(kind), ov).map((r) => [String(r.id), r]));
  const conflicts = conflictIds.map((id) => {
    const row = now.get(id) || {};
    return { id, name: String(row[label] || row.label || row.title || id) };
  });
  return { ov, prev, conflicts, merged, note: listSaveNote({ conflicts, orderClash, merged }) };
}

/* The three fields a list save adds to its reply, present only when they say something — so a
   clean save on a current page answers exactly what it answered before this change, and a pane
   that reads `note` shows the server's sentence instead of its own "Changes Saved". */
function listSaveReply(saved) {
  /* EDIT-4, 16 September 2026 · THE BEFORE-IMAGE, on all four list actions at once.
     `prev` was written by 1 of 125 actions, so for the other 124 the log could say who and
     when but not what it was — and migration 003 documents a NULL `prev` as "nothing was
     there", which turns every overwrite into a creation. The override map is small by
     construction (differences only) and IS the thing a list save changes, so it is the whole
     before-image; editlog.mjs's own redact() still runs over it, and EDIT-1b raised the array
     ceiling for exactly these keys so `added` and `order` survive it. `null` here is honest:
     it means no override map was stored, which is what the schema says NULL means. */
  const out = { _log: { prev: saved.prev } };
  if (saved.conflicts.length) out.conflicts = saved.conflicts;
  if (saved.merged) out.merged = true;
  if (saved.note) out.note = saved.note;
  return out;
}

/* WHAT A PARTIAL SAVE SAYS, IN ONE PLACE AND ONE SENTENCE EACH. No singular/plural branch, the
   same reading the conflict dialog's own copy was corrected to on 7 August 2026: a save that
   stopped is a save that stopped, whether it stopped on one row or four. Twin in the Mock
   (mockListSaveNote). */
function listSaveNote({ conflicts, orderClash, merged }) {
  if (conflicts.length) {
    return fmt("srv:lists:row-changed-elsewhere",
      'Some rows were not saved. Somebody else changed them while this was open, starting with "{name}". Those rows now show their version; everything else was saved.',
      { name: conflicts[0].name });
  }
  if (orderClash) {
    return fmt("srv:lists:order-changed-elsewhere",
      "The arrangement was not saved. Somebody else moved these rows while this was open, and the list now shows their order; every other change was saved.");
  }
  /* CORRECTED 16 September 2026 by the independent review of this batch. It read
     "…so no row was taken off the site. Reload the page and press Remove again if one needs to
     come off." — which is false for the client it is addressed to. The no-base path writes
     every key the save CARRIES and removes none, and a Remove IS a key it carries: `remove`
     predates this change, so an old tab sends it, listDiff turns it into `h:<id>` and
     mergeListOvNoBase writes it. Measured on a local rig: an old client sending
     remove:["team-canva"] hid the row and was told no row had been taken off. What the path
     really cannot do is REMOVE a key — show a hidden row again, put a row back to the file's
     own words, take an added row off, or clear the arrangement. The sentence now says that,
     and says nothing about somebody else's save, which it was asserting on every no-base save
     whether or not anybody had made one. Twin in mockListSaveNote. */
  if (merged) {
    return fmt("srv:lists:merged-without-removals",
      "Changes Saved. This page is an older copy of the site, so a row it showed again, or returned to the site's own words, was left as it is. Reload the page and make that change again.");
  }
  return "";
}

/* ============ B-06 · A COPY OF THE WHOLE INTRANET, AND A WAY BACK FROM IT ================
 *
 * The restore points above cover fifteen kv rows and the events table. They are the right
 * answer to "a director spent an afternoon editing and wants it back", and they are not a
 * BACKUP: they live in the same database they protect, they cover none of the people, the
 * sign-ins, the training progress, the preferences, the announcements or the images, and
 * nothing about them leaves the building. A student handed this site in September needs a
 * file they can keep and a way to put it back.
 *
 * WHAT THE FILE CARRIES, and every exclusion below is a decision rather than an oversight:
 *   · every kv row EXCEPT the version history (`ver:`) — announcements, shoutouts, photos,
 *     event images, the taxonomies, the wording overrides, all three list override maps;
 *   · `people`, each with its WHOLE profile: the registry's fields and every key a feature keeps
 *     beside them — `area`, `grants`, the test-account mark, SPILL Admin, not on People yet, the
 *     SPILL status and suspension, the time a member set their own links, and whatever is added
 *     next. No list decides what leaves, so no list can leave one behind. See backupPerson();
 *   · `person_alias`, `prefs`, `progress`, and the events table;
 *   · `acceptances` and `notice_versions` — SCHEMA-4 / REQ-3, 16 September 2026. These used to
 *     be on the list below, on the reasoning that an append-only table "cannot be restored over
 *     and must not pretend to". That confused two different things. Nothing here rolls one
 *     back: the restore's writers for these two INSERT … ON CONFLICT DO NOTHING, they are
 *     absent from RESTORE_SWEEPS, and the dry run counts what is already here as KEPT rather
 *     than as removed. What the old reasoning actually produced was a site that, after a lost
 *     or rebuilt database, could no longer answer "who agreed to the privacy notice, and to
 *     exactly which words" — the only question those two tables exist to answer, and
 *     `notice_versions.body` is the only store anywhere of the exact bytes each version served.
 *     A backup that cannot bring back the consent record is not a backup of the consent record.
 *
 * WHAT IT NEVER CARRIES, and every one of these is left out because a restore could not write
 * it without falsifying it:
 *   · `credentials` — a password hash. Not a field, not a column, not "hashed so it is fine".
 *     A backup file lives on a laptop and in a downloads folder, and an offline attack on a
 *     hash is the whole reason PBKDF2 has an iteration count.
 *   · `sessions` — the hash of a live cookie. Restoring one would resurrect a session
 *     somebody had signed out of.
 *   · `edits` — the audit log. Restoring it would falsify the record of who changed what.
 *   · `usage` — which features people have used. Operational, not anybody's record, and rule 5
 *     is why it is not worth carrying: nothing on this site restores a count of what was shown.
 *   · `signins` — the sign-in log, and F1-5 (4 September 2026) is why it is on THIS list rather
 *     than the one above. It used to travel in the file "so the record survives a rebuild",
 *     while the restore deliberately never wrote it — and a store nothing can put back is dead
 *     weight in every download and every upload of the way back from a mistake, with a line on
 *     the confirmation screen ("N in the file, not written by a restore") asking the reader to
 *     read past it. Either write it or leave it out. Writing a sign-in log is falsifying it, so
 *     it is left out, and the copy is smaller and says only true things about itself. The log
 *     itself is unchanged and is still read by Admin › Sign-in Activity and by
 *     `adminSignins`; migration 007 already trims it on its own schedule.
 *   · `rate:` — today's request meter. See BACKUP_RATE_SKIP below.
 *   · `rem:` — every remember-me token. See BACKUP_REM_SKIP below.
 *
 * WHAT ELSE IT DOES NOT CARRY (CF-39, 21 November 2026). Whole record families used to be in
 * neither list — not carried, and not named — while the file and its screens presented the two
 * lists as the complete account. They are named now, here and on the screens (fullNote in
 * repo/assets/js/app.js): `passkey_credentials` and `google_identities` (every member's
 * passkeys and Google bindings — public-key material a restore could write back truthfully,
 * so their absence is a scope choice, not a falsification bar); `goals` and `goal_updates`;
 * `vol_signups`, `vol_credits` and `vol_setups`; the rewards ledger and `badge_awards`; the
 * Compass tables, the people-quiz tables and the challenge tables; `issue_reports`;
 * `resource_suggestions`; `mail_outbox`; `account_invites`; the `form_sync_*` tables; the
 * hiring state; `public_form_submissions`; and the `spill_*` tables. A rebuild from this file
 * alone loses those families and every member's sign-in bindings. The complete copy is the
 * weekly database dump kept outside the app; this file is the roster-and-content copy a
 * leader can hold, and it now says so.
 *
 * WHAT A RESTORE WRITES is narrower than what the file holds, and the file says so on the
 * screen before anything happens:
 *   · kv, prefs, person_alias, progress and events are REPLACED to match the file;
 *   · `acceptances` and `notice_versions` are ADDED and never changed and never removed. Both
 *     are append-only by database trigger (migrations 008 and 009), so the writers below are
 *     INSERT … ON CONFLICT DO NOTHING and the sweep does not walk them. A restore can put back
 *     a consent record a rebuilt database has lost; it cannot alter or unsay one.
 *   · `people` are added and updated and NEVER removed. Deleting a person cascades to their
 *     credentials and their progress, and this site does not delete people anywhere else —
 *     `adminSetActive` pauses them. A restore is not the place to invent the exception.
 *     A person's profile becomes the file's whole profile, or, from a file without the
 *     whole-profile mark, changes only in the keys such a file carried — see
 *     BACKUP_OLD_PROFILE_KEYS.
 *   · a person whose permission or access the file changes has their session ended in the same
 *     statement as their row — see restoreWritePeople.
 * EVERY PART OF THE FILE IS A PART THE RESTORE WRITES. That is now true rather than nearly
 * true, and it is what lets the confirmation screen be a list of things that will happen.
 *
 * TIER: `super`, both actions, and that is not consistency for its own sake. The file holds
 * every person's roster row, so taking a copy is `adminRosterExport`'s question asked of the
 * whole database at once; and a restore WRITES `people.tier`, so an admin-tier restore would
 * be a director quietly promoting themselves out of a file they wrote. `adminRollbackEvents`
 * stays `admin` under the ruling that the way back must not be narrower than the mistake —
 * that ruling is about the events list a director maintains, and it is unchanged. The
 * whole-site restore keeps the tier the whole-site rollback beside it already has.
 */
const BACKUP_FORMAT = 1;
/* THE WHOLE-PROFILE MARK. A file carrying `profiles: "whole"` holds every person's whole profile
   (backupPerson), so a restore of it makes each profile exactly the file's, and a key the file
   does not hold is a key the restore takes off. The format number is unchanged on purpose: a
   build that predates the mark replaces whole profiles too, so it restores such a file
   correctly. */
const BACKUP_PROFILES = "whole";
/* THE MIGRATION RULE FOR A FILE WITHOUT THAT MARK, which is every file written before it, and
   the safety copy taken before it. Such a file speaks for these keys and no others — the
   registry's fields, `area` and `grants`, which is what its writer copied, leaving out a key
   that had no value. GUARANTEE: a restore of it sets these keys from the file (absent means
   blank, as that writer meant), and every other key on a person keeps the value it holds when
   the restore runs; so a file that never carried a flag never clears one. The write
   (restoreWritePeople), the preview and the check after a restore (backupDiff) all read it
   through backupProfileKeys(). TWIN: BK_OLD_PROFILE_KEYS in the Mock (repo/assets/js/app.js). */
const BACKUP_OLD_PROFILE_KEYS = [...FIELDS.filter((f) => !f.core).map((f) => f.key), "area", "grants"];
/* The profile keys a file speaks for: null for a whole-profile file, the list above otherwise. */
function backupProfileKeys(file) {
  return file && file.profiles === BACKUP_PROFILES ? null : BACKUP_OLD_PROFILE_KEYS;
}
/* The profile a restore leaves on a person who already has `current`, under the rule above. The
   statement in restoreWritePeople is this function written in SQL; the two change together. */
function restoredProfile(current, fromFile, keys) {
  if (!keys) return fromFile;
  const out = {};
  for (const k of Object.keys(current || {})) if (!keys.includes(k)) out[k] = current[k];
  return Object.assign(out, fromFile);
}
/* The one kv prefix the file leaves behind. The version history is the safety net a restore
   is standing on: carrying it would let a restore delete the restore point taken moments
   before it, which is the one thing that must survive. */
const BACKUP_KV_SKIP = "ver:";
/* AND TODAY'S REQUEST METER. netlify/lib/ratelimit.mjs counts into `rate:d:<day>` on every
   request, including the one taking this copy — so a file that carried it could never be
   restored to a state that matches, and restoring one would rewrite a meter for a day that has
   already happened. It is operational state, not the site's content or anybody's record. */
const BACKUP_RATE_SKIP = "rate:";
/* AND EVERY REMEMBER-ME TOKEN. F1-3, 4 September 2026, and it is the same kind of thing as the
   request meter one line above: operational state, not the site's content and not anybody's
   record. issueRemember (netlify/functions/api.mjs) stores a 30-day credential as `rem:<sha256
   of the token>`, and this reader used to carry every one of them.

   WHAT THAT MEANT. A member signs out on a shared machine — `forget` spends the token and
   deletes the row — or an account is absorbed by adminMergePeople, which deletes those rows by
   the account named inside them. Weeks later a super admin restores a backup taken before that
   revocation, to undo a content mistake. Every revoked token is written back and is live again,
   and anyone still holding one calls `resume` and gets a full session on an account that was
   supposed to have been signed out. A restore is a way back from a content mistake; it is not
   a decision about whose devices are trusted.

   LEFT OUT OF THE FILE **AND** LEFT ALONE BY THE SWEEP, which is the pair that makes it right.
   Out of the file, so a restore cannot resurrect a revoked device; out of the sweep, so a
   restore is not a mass sign-out of every device that is still legitimately trusted. Whoever
   was remembered before the restore is remembered after it, and nobody else. */
const BACKUP_REM_SKIP = "rem:";
/* AND THE PRE-RESTORE COPY ITSELF. It is a whole copy of the site inside one kv row: carrying
   it in the file would double the download and nest a backup inside a backup, and DELETING it
   on the way past would throw away the safety net taken seconds earlier. Named once, read by
   the reader and the writer, so the two cannot disagree. */
const BACKUP_PREV_KEY = "backup_before_restore";
/* AND THE PARTS OF A FILE IN FLIGHT — see THE FILE TRAVELS IN PARTS below. A copy on its way
   out (`bkp:`) and a copy on its way in (`rst:`) are both held in kv while they are being
   carried, and neither is site content: carrying one would put a copy of the site inside the
   copy of the site, and DELETING one on the way past would throw away the upload the restore is
   reading itself out of. Named once here, read by the reader and by the writer's sweep, so the
   two cannot disagree. */
const BACKUP_PART_SKIP = ["bkp:", "rst:"];
/* Per store, so the preview says WHICH parts of the site would move rather than "seven
   stores" — the same reason siteDiff() prints a label. */
const BACKUP_LABELS = {
  kv: fmt("srv:backup:part-kv", "Site content, announcements and images"),
  people: fmt("srv:backup:part-people", "People"),
  person_alias: fmt("srv:backup:part-alias", "Old addresses"),
  prefs: fmt("srv:backup:part-prefs", "Personal preferences"),
  progress: fmt("srv:backup:part-progress", "Training progress"),
  events: fmt("srv:backup:part-events", "Events"),
  acceptances: fmt("srv:backup:part-acceptances", "Who agreed to the privacy notice and terms"),
  notice_versions: fmt("srv:backup:part-notice", "Every version of the notice and terms"),
};
/* Which stores a restore writes, and what identifies a row in each. It is the same list as
   BACKUP_LABELS above and that is the point — F1-5: the file used to hold one store the restore
   never wrote, and the two lists differing by one row is what a preview line reading "not
   written by a restore" was made of. */
const BACKUP_KEYED = {
  kv: (r) => String(r.key),
  people: (r) => String(r.username),
  person_alias: (r) => String(r.alias),
  prefs: (r) => String(r.username),
  progress: (r) => [r.year, r.username, r.module_id, r.item_id].join("|"),
  events: (r) => String(r.id),
  /* A ROW'S IDENTITY IS WHATEVER ITS OWN TABLE MADE UNIQUE, and the two append-only tables
     answer that differently — which is why they are keyed differently rather than uniformly.
     `acceptances` has one unique key and it is the serial `id` (migration 008); nothing else
     about a consent row is guaranteed distinct, and a natural-tuple key would let two accepts
     inside one millisecond read as the same row and get the whole file REFUSED by
     backupRefusal's repeated-row check — a false refusal on the file somebody is restoring
     from is the worst outcome on this path.
     `notice_versions` has a real one: `notice_versions_doc_hash ON (doc_id, text_sha256)`,
     which migration 009 created so that seeding the built-in notice is idempotent. Keying that
     table by `id` instead would collide with the seed — a rebuilt database mints the built-in
     row on its first read, and a file carrying that same document under a different id would
     insert past ON CONFLICT (id) straight into the UNIQUE index and fail the restore. So this
     one travels WITHOUT its id and is keyed by the pair the database itself made unique. */
  acceptances: (r) => String(r.id),
  notice_versions: (r) => [r.doc_id, r.text_sha256].join("|"),
};
/* THE SIX A FILE MUST HAVE. backupRefusal() below refuses a file that is missing a store,
   because restoring one would empty that part of the site — but the two append-only stores
   joined the file on 16 September 2026 and every backup written before that has neither.
   Refusing those files would take away the way back from the person who needs it most, and
   there is nothing to empty: both are add-only, so absent reads as "this file adds none". */
const BACKUP_REQUIRED = ["kv", "people", "person_alias", "prefs", "progress", "events"];
/* AND THE STORES A RESTORE ADDS TO WITHOUT EVER REMOVING, so the dry run says KEPT where it
   would otherwise say removed. `people` was the only one until the two append-only tables
   joined; a preview that told a super admin 58 consent records "would be removed" would be
   describing something no code here can do. */
const BACKUP_ADD_ONLY = new Set(["people", "acceptances", "notice_versions"]);

/* A person, with the whole profile as it is stored. NOTHING IS PICKED OUT OF IT, because the
   restore of a whole-profile file replaces the whole column and both sides of backupDiff() come
   through here: a key this function left behind would be taken off every account by a restore
   and would be invisible to the preview and to the check after it. Credentials and sessions are
   tables of their own and never part of a profile. */
function backupPerson(p) {
  return { username: p.username, name: p.name || "", tier: p.tier,
           active: !!p.active, must_change: !!p.must_change, profile: p.profile || {} };
}

async function readBackup() {
  const kv = await sql`SELECT key, value FROM kv
                       WHERE key NOT LIKE ${BACKUP_KV_SKIP + "%"}
                         AND key NOT LIKE ${BACKUP_RATE_SKIP + "%"}
                         AND key NOT LIKE ${BACKUP_REM_SKIP + "%"}
                         AND key NOT LIKE ${BACKUP_PART_SKIP[0] + "%"}
                         AND key NOT LIKE ${BACKUP_PART_SKIP[1] + "%"}
                         AND key <> ${BACKUP_PREV_KEY}
                       ORDER BY key`;
  const people = await sql`SELECT username, name, tier, active, must_change, profile FROM people ORDER BY username`;
  const alias = await sql`SELECT alias, username, note FROM person_alias ORDER BY alias`;
  const prefs = await sql`SELECT username, value FROM prefs ORDER BY username`;
  /* `note` IS PART OF A TRAINING RECORD, NOT DECORATION — SCHEMA-3, 16 September 2026.
     migration 004_ack adds it, netlify/lib/progress.mjs writes it, notesFor() reads it and it
     reaches the member as `itemNotes`. It was not selected here, so the only copy of "Katie
     Bell acknowledged this on paper" that the site can produce did not contain it, and
     ops/suite_backup.mjs's "byte-equal to the file" was green because BOTH sides were missing
     the same column. That is the `bio` defect of 15 September in a second place.
     CARRIED ONLY WHEN THERE IS ONE, below, and that is not economy. A file written before this
     change has no `note` key at all; if every row here grew `"note":null` the dry run of such a
     file would announce every training record as changed and the verify phase would report them
     as left over. A key that appears only on the rows that have a note keeps the two shapes
     identical wherever there is nothing to say. */
  const progress = await sql`SELECT year, username, module_id, item_id, done, note FROM progress
                             ORDER BY year, username, module_id, item_id`;
  return {
    format: BACKUP_FORMAT,
    profiles: BACKUP_PROFILES,
    takenAt: nowIso(),
    site: process.env.URL || process.env.DEPLOY_URL || "",
    kv: kv.map((r) => ({ key: r.key, value: r.value })),
    people: people.map(backupPerson),
    person_alias: alias.map((r) => ({ alias: r.alias, username: r.username, note: r.note || "" })),
    prefs: prefs.map((r) => ({ username: r.username, value: r.value || {} })),
    progress: progress.map((r) => {
      const row = { year: r.year, username: r.username, module_id: r.module_id,
                    item_id: r.item_id, done: !!r.done };
      if (r.note != null) row.note = String(r.note);
      return row;
    }),
    events: await readEvents(),
    /* THE CONSENT RECORD AND THE WORDS IT POINTS AT — SCHEMA-4 / REQ-3. Read together, and
       they have to be: an acceptance row names a `text_sha256` and `notice_versions.body` is
       the only place the bytes behind that digest are kept, so a file with one and not the
       other records that somebody agreed to a document nobody can produce.
       `acceptances` carries its `id` because that is the only thing its table made unique;
       `notice_versions` does NOT, because its unique key is (doc_id, text_sha256) and a
       restored id would collide with the built-in row a rebuilt database mints on first read.
       See BACKUP_KEYED above. Ordered by the key each one is compared on, so the file is
       byte-stable across two reads of the same database.
       AND THE TIMESTAMPS GO OVER AS STRINGS, NOT AS Date OBJECTS. Every other value this file
       carries is a plain JSON scalar and these two have to be as well, for a reason that is
       invisible until it bites: the pre-restore safety copy lives in `kv`, `kv.value` is jsonb,
       and Postgres reorders an object's keys — so `sameRow()` falls through to `rowKeyOrder()`,
       which walks own enumerable keys and turns a Date into `{}`. The copy then reads as
       different from the site it was taken from, on every row. Measured on 16 September 2026:
       the dry run of the safety copy announced 28 consent records and 2 revisions as changed.
       `new Date(x).toISOString()` also settles the other half of this, which is that the two
       drivers do not agree — PGlite hands back a Date and @netlify/database a string — so
       normalising here is what makes the local file and the deployed file the same shape. */
    acceptances: (await sql`SELECT id, username, doc_id, version, text_sha256, accepted_at,
                                   ip, user_agent, assent_method, origin_ref
                              FROM acceptances ORDER BY id`)
      .map((r) => ({ id: Number(r.id), username: r.username, doc_id: r.doc_id,
                     version: r.version, text_sha256: r.text_sha256,
                     accepted_at: new Date(r.accepted_at).toISOString(),
                     ip: r.ip || "", user_agent: r.user_agent || "",
                     assent_method: r.assent_method, ...(r.origin_ref ? { origin_ref: r.origin_ref } : {}) })),
    notice_versions: (await sql`SELECT doc_id, version, text_sha256, body, material, note,
                                       minted_by, minted_at
                                  FROM notice_versions ORDER BY doc_id, text_sha256`)
      .map((r) => ({ doc_id: r.doc_id, version: r.version, text_sha256: r.text_sha256,
                     body: r.body, material: !!r.material, note: r.note || "",
                     minted_by: r.minted_by || "",
                     minted_at: new Date(r.minted_at).toISOString() })),
  };
}

/* THE SAME ROW, WHATEVER ORDER ITS KEYS ARRIVED IN — 4 September 2026, with
   adminPreviousBackup, and found by driving it.
   The rows below used to be compared as `JSON.stringify(row)`, which is an ordered comparison
   of an unordered thing. That was harmless while every file this site could produce came
   straight out of readBackup(), because both sides were then built by the same JavaScript in
   the same order. The pre-restore copy is the first file that does NOT: it is stored in `kv`,
   `kv.value` is `jsonb`, and Postgres stores an object's keys in ITS order — shortest first,
   then bytewise — so `{username,name,tier,active,must_change,profile}` comes back as
   `{name,tier,active,profile,username,must_change}`. Every one of the site's own rows then read
   as CHANGED: a dry run of the safety copy against the site it was taken from announced 41
   people and 2,000 training records would move, and the restore's verify phase reported the
   same rows as left over when nothing was. That is a number somebody acts on, which is the
   standard this function's own header sets for the "left alone" count.
   IT IS THE COMPARISON THAT WAS WRONG, not the copy: two rows carrying the same fields with the
   same values ARE the same row. A hand-edited file, or one that has been through any tool that
   sorts keys, hits this identically.
   THE FAST PATH IS THE OLD ONE. Identical bytes are still one string compare, so the store that
   costs anything here — `kv`, which carries every stored version of the resource list and is
   megabytes — pays nothing at all, because its values are jsonb on both sides and already
   match. Re-ordering keys cannot change the LENGTH of the text, so a difference in length is a
   real difference and settles it without building anything. Only a row that looks changed and
   might not be is canonicalised. */
function rowKeyOrder(v) {
  if (Array.isArray(v)) return v.map(rowKeyOrder);
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = rowKeyOrder(v[k]);
    return out;
  }
  return v;
}
function sameRow(x, y) {
  const a = JSON.stringify(x), b = JSON.stringify(y);
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return JSON.stringify(rowKeyOrder(x)) === JSON.stringify(rowKeyOrder(y));
}

/* THE DRY RUN. Rows added, changed and removed, per store, comparing what the file holds
   against what is here now — and it says how many rows it would LEAVE ALONE where a store is
   add-and-update only, because a count of removals that silently means "none, ever" is the
   kind of number somebody acts on. */
/* THE FILE'S PEOPLE AS THE RESTORE WOULD LEAVE THEM, so the preview and the check after a restore
   compare what will really be stored rather than the file's own rows: a whole-profile file's
   rows are that already, and an older file's are merged into each person's current profile by
   restoredProfile(). Without this an older file would show every flagged person as changed when
   the restore keeps their flags, and a removed flag would have nothing to show it. */
function peopleAsRestored(nowPeople, file) {
  const theirs = Array.isArray(file.people) ? file.people : [];
  const keys = backupProfileKeys(file);
  if (!keys) return theirs;
  const mine = new Map(nowPeople.map((r) => [BACKUP_KEYED.people(r), r]));
  return theirs.map((r) => {
    const was = r && mine.get(BACKUP_KEYED.people(r));
    if (!was) return r;
    const fromFile = r.profile && typeof r.profile === "object" ? r.profile : {};
    return { ...r, profile: restoredProfile(was.profile, fromFile, keys) };
  });
}

function backupDiff(now, file) {
  const stores = [];
  for (const store of Object.keys(BACKUP_KEYED)) {
    const keyOf = BACKUP_KEYED[store];
    const mine = Array.isArray(now[store]) ? now[store] : [];
    const theirs = store === "people" ? peopleAsRestored(mine, file)
                 : Array.isArray(file[store]) ? file[store] : [];
    const row = { store, label: BACKUP_LABELS[store] || store,
                  from: mine.length, to: theirs.length,
                  added: 0, changed: 0, removed: 0, kept: 0 };
    const a = new Map(mine.map((r) => [keyOf(r), r]));
    const b = new Map(theirs.map((r) => [keyOf(r), r]));
    for (const [k, v] of b) {
      if (!a.has(k)) row.added++;
      else if (!sameRow(a.get(k), v)) row.changed++;
    }
    for (const k of a.keys()) if (!b.has(k)) (BACKUP_ADD_ONLY.has(store) ? row.kept++ : row.removed++);
    stores.push(row);
  }
  return { stores, changed: stores.filter((s) => s.added || s.changed || s.removed) };
}

/* ---------- EVERY WRITE A RESTORE MAKES, AND WHY IT IS SHAPED LIKE THIS ----------
 *
 * F1-2, 4 September 2026. It used to be `DELETE FROM kv`, `DELETE FROM person_alias`,
 * `DELETE FROM prefs`, `DELETE FROM progress`, each followed by a JavaScript `for` loop
 * awaiting one `sql` template per row. Two things were wrong with that and they compound.
 *
 *   · THERE IS NO TRANSACTION HERE AND THERE CANNOT BE. netlify/lib/db.mjs exposes a tagged
 *     template and nothing else, and on the deployed site every statement is its own HTTPS
 *     round trip through @netlify/database — a driver that cannot span a BEGIN at all. So the
 *     four deletes were not "the first half of a swap", they were four permanent losses
 *     followed by an attempt.
 *   · IT COULD NOT FINISH. The database ops/suite_backup.mjs seeds — forty people, a year of
 *     training — is about 2,100 rows, and one function invocation has a hard limit measured in
 *     seconds. Thousands of sequential round trips do not fit inside it, and what is on the
 *     other side of the timeout is a database that has been emptied.
 *
 * SO: WRITE EVERYTHING FIRST, SWEEP AFTERWARDS, IN PAGES, ACROSS AS MANY CALLS AS IT TAKES.
 *
 *   1. THE ORDER IS THE SAFETY. Every row the file carries is written before a single row is
 *      deleted. An interrupted restore therefore leaves a database that holds everything in the
 *      file plus some rows that should have gone — never one that is missing something. There
 *      is no point at which the site is emptier than both the file and where it started.
 *   2. ONE STATEMENT PER PAGE. `jsonb_to_recordset` and `jsonb_array_elements` let a page of
 *      rows go over as one statement, which Postgres applies atomically. That is as close to a
 *      transaction as this backend has, and it is the same shape netlify/lib/evstore.mjs's
 *      replaceAllEvents already uses for the events list.
 *   3. A PAGE IS BOUNDED BY COUNT *AND* BY SIZE, because the stores are nothing alike: a
 *      progress row is eighty bytes and a `resver:` row is four hundred kilobytes, and a page
 *      of two hundred of the second is a statement no driver should be handed.
 *   4. THE CURSOR IS STATED AND IT IS THE SERVER'S. It lives in the upload's own job row, is
 *      returned in every reply — which part of the site, how far through it, how many rows
 *      written — and the screen shows it. A cursor the client held could be lost by a reload
 *      halfway through; this one cannot be.
 *   5. A FAILURE NAMES WHAT IT COULD NOT WRITE. It does not roll back — nothing here can — so
 *      it says which part of the site and which row it stopped on, leaves the cursor where it
 *      is, and the same button carries on from there.
 */

/* How much one call and one statement may do. The per-call numbers are what keeps a restore
   inside a function invocation; the per-statement ones are what keeps a single statement
   sane. Deliberately small enough that a real restore takes several calls — a path that only
   ever runs once is a path nobody has watched resume. */
const RESTORE_ROWS_PER_STATEMENT = 200;
const RESTORE_CHARS_PER_STATEMENT = 1024 * 1024;
const RESTORE_ROWS_PER_CALL = 1200;
const RESTORE_CHARS_PER_CALL = 2 * 1024 * 1024;
/* How many existing rows one sweep statement looks at. The sweep reads keys, never values, so
   this page is cheap however big the rows behind it are. */
const RESTORE_SWEEP_PAGE = 500;

/* THE ORDER OF THE WORK. `point` takes the copy of what is about to be overwritten, the six
   middle phases write every row the file carries, `sweep` then removes what the file does not,
   and `verify` reads the site back and reports what is left over. A phase is a name a person
   can read on a screen, which is why the labels beside them are the same ones the preview
   uses. */
const RESTORE_PHASES = ["point", "people", "kv", "person_alias", "prefs", "progress", "events",
                        "acceptances", "notice_versions",
                        "sweep", "verify", "actor", "done"];
/* Which stores the sweep walks, and in which order. `people` is absent for the reason the
   runbook gives: deleting a person takes their password and their training record with them,
   and nothing on this site deletes a person. */
const RESTORE_SWEEPS = ["kv", "person_alias", "prefs", "progress"];

/* A page of rows bounded by both a count and a size. The first row always goes, even if it is
   bigger than the whole budget on its own — a single 400 KB `resver:` row has to be writable
   or the restore stops on it for ever. */
function restorePage(list, from) {
  const out = [];
  let chars = 0;
  for (let i = from; i < list.length && out.length < RESTORE_ROWS_PER_STATEMENT; i++) {
    const size = JSON.stringify(list[i] == null ? null : list[i]).length;
    if (out.length && chars + size > RESTORE_CHARS_PER_STATEMENT) break;
    out.push(list[i]);
    chars += size;
  }
  return { rows: out, chars };
}

/* ---- the six writers, one statement each ---- */

/* AND THE SESSIONS THAT ROW GOVERNS, IN THE SAME STATEMENT AS THE ROW.
 *
 * F1-4. The router authorises from `session.t` and `session.a`, and readSession() in
 * netlify/lib/auth.mjs reads both from the person's row (`people.tier`, `people.active`) on every
 * request, so a demotion or a pause written here bites at that person's next request whether or
 * not their sessions are touched. The sessions of a person whose tier or active flag the page
 * changes are still ended, off one comparison, because a permission change that leaves the old
 * sign-in open is a permission change somebody has to remember happened.
 *
 * ONE STATEMENT, WHICH IS THE ONLY KIND OF ATOMICITY THIS BACKEND HAS. `gone` reads `people`
 * in the same snapshot the INSERT is applied against, so it sees the tier and the active flag
 * as they were BEFORE this page rewrote them; the DELETE then removes exactly the sessions of
 * the people this page actually changed. Splitting it into a read, a write and a delete would
 * put two windows in the middle of a permission change.
 *
 * AND NO PAGE WRITES THE ROW OF THE PERSON RUNNING IT. A destructive bulk action excludes the
 * actor and stops rather than continuing past a step that changes who is acting. A restore runs
 * over several calls and each call is authorised from the runner's row as it is then, so a page
 * that demoted or paused them would refuse every call after it and abandon the restore half way.
 * Their row, and their sessions with it, are written LAST, by the `actor` phase, after
 * everything else has finished (restoreWriteActor). */
/* WHAT A `people` ROW IN A FILE BECOMES ON THE WAY IN, named once because two things read it:
   the writer below, and the last-super refusal above it, which has to predict exactly what the
   writer would do. A refusal computed off a differently normalised row is a refusal about a
   different file — the tier clamp is the part that matters, because a hand-edited `tier` of
   "Super" lands as `member` and that is a demotion the refusal has to see. */
function restorePeopleRows(rows) {
  return (rows || []).map((r) => ({
    username: String((r && r.username) || "").toLowerCase(),
    name: String((r && r.name) || ""),
    tier: ["member", "director", "super", "webadmin"].includes(r && r.tier) ? r.tier : "member",
    active: !!(r && r.active), must_change: !!(r && r.must_change),
    profile: (r && r.profile && typeof r.profile === "object") ? r.profile : {},
  })).filter((r) => r.username)
  /* THE WEB ADMINISTRATOR PIN, AT THE FIFTH DOOR (14 November 2026). A backup taken before
     the tier existed carries the pinned account as a super admin, and a restore is run by a
     super admin — who may not move a web administrator's tier or status at any door. So the
     pinned account's row is normalised to the state the tier rules hold it in (web
     administrator, active), whatever the file says: the restore writes its name and profile
     and leaves its tier and flag where the pin holds them. Done here, in the one normaliser
     the writer, the preview and backupEmptiesSuper all read, so the three cannot disagree. */
    .map((r) => r.username === WEB_ADMIN_ACCOUNT ? { ...r, tier: WEB_ADMIN_TIER, active: true } : r);
}

async function restoreWritePeople(rows, actor, file) {
  const me = String(actor || "");
  await restoreUpsertPeople(restorePeopleRows(rows).filter((r) => r.username !== me), file);
}

/* The runner's own row, from the file, by the same statement as every other person's, so the last-super rule is asked
   of it and their sessions end with it when its tier or active flag changes. A file that does not carry the runner
   leaves their row as it is. Returns how many sessions it ended. */
async function restoreWriteActor(file, actor) {
  const me = String(actor || "");
  return restoreUpsertPeople(restorePeopleRows(file && file.people).filter((r) => r.username === me), file);
}

/* One page of normalised rows, written in one statement with the sessions of everyone whose tier or active flag it
   changes. Throws `lastSuper` and writes nothing when the page would leave no active super admin. Returns how many
   sessions it ended. */
async function restoreUpsertPeople(src, file) {
  if (!src.length) return 0;
  /* THE PROFILE, BY THE RULE ABOVE BACKUP_OLD_PROFILE_KEYS, inside the statement so a key the
     file does not speak for keeps the value it holds at the moment of the write. restoredProfile()
     is the same rule for the preview. */
  const keys = backupProfileKeys(file);
  /* THE LAST-SUPER RULE AGAIN INSIDE THE WRITE (netlify/actions/people.mjs, THE SAME RULE, ASKED AGAIN INSIDE THE
     WRITE): `supers` locks every active super admin's row before the page is written, and `keeps` is true when the page
     takes none of them away, leaves another, or makes one itself. When it is false nothing on the page is written, no
     session ends, and the restore stops on this statement with backupEmptiesSuper's sentence (restoreLastSuper). */
  const done = await sql`
    WITH src AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(src)}::jsonb)
        AS t(username text, name text, tier text, active boolean, must_change boolean, profile jsonb)
    ),
    supers AS MATERIALIZED (
      SELECT username FROM people WHERE tier = 'super' AND active ORDER BY username FOR UPDATE
    ),
    keeps AS (
      SELECT COUNT(*) FILTER (WHERE s.username IS NOT NULL AND NOT (s.tier = 'super' AND s.active)) = 0
          OR COUNT(*) FILTER (WHERE s.username IS NULL) > 0
          OR EXISTS (SELECT 1 FROM src WHERE tier = 'super' AND active) AS ok
        FROM supers k LEFT JOIN src s ON s.username = k.username
    ),
    gone AS (
      SELECT p.username FROM people p JOIN src s ON s.username = p.username
       WHERE p.tier IS DISTINCT FROM s.tier OR p.active IS DISTINCT FROM s.active
    ),
    up AS (
      INSERT INTO people (username, name, tier, active, must_change, profile, updated_at)
      SELECT username, name, tier, active, must_change, profile, NOW() FROM src WHERE (SELECT ok FROM keeps)
      ON CONFLICT (username) DO UPDATE SET
        name = EXCLUDED.name, tier = EXCLUDED.tier, active = EXCLUDED.active,
        must_change = EXCLUDED.must_change,
        profile = CASE WHEN ${!keys}::boolean THEN EXCLUDED.profile
                       ELSE (COALESCE(people.profile, '{}'::jsonb) - ${keys || []}::text[]) || EXCLUDED.profile END,
        updated_at = NOW()
      RETURNING username
    ),
    ended AS (
      DELETE FROM sessions
       WHERE username IN (SELECT username FROM gone)
         AND username IN (SELECT username FROM up)
      RETURNING 1
    )
    SELECT (SELECT ok FROM keeps) AS ok, (SELECT COUNT(*) FROM ended)::int AS ended`;
  if (!done[0].ok) throw Object.assign(new Error("restore-last-super"), { lastSuper: true });
  return Number(done[0].ended || 0);
}

/* The people a restore writes, with those who end as active super admins first, so a file that demotes one and promotes
   another never passes through a page that leaves none. A stable order of the file's own rows, so every call of one
   restore pages the same list. */
function restorePeopleOrder(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const top = (r) => !!r && isSuperTier(r.tier) && !!r.active;
  return [...list.filter(top), ...list.filter((r) => !top(r))];
}

/* SWP-2 (SEC-5, addendum 9 Batch 1, 5 Oct 2026) — WHAT A RESTORE MAY WRITE IS WHAT A BACKUP CARRIES, and nothing else.
   restoreWriteKv took any safe-looking key, so a crafted file could write a request-meter row or a remember-me token —
   rows the reader never puts in a file. One predicate now answers "is this a row a copy of the site holds?", from the
   same five exclusions the reader, the sweep and the stored-copy download already name; a row it refuses is not written. */
function backupKeyOk(key) {
  const k = String(key || "");
  return !!k && isSafeKey(k) && k !== BACKUP_PREV_KEY && ![BACKUP_KV_SKIP, BACKUP_RATE_SKIP, BACKUP_REM_SKIP, ...BACKUP_PART_SKIP].some((p) => k.startsWith(p));
}
async function restoreWriteKv(rows) {
  const src = rows.filter((r) => r && backupKeyOk(r.key))
    .map((r) => ({ k: String(r.key), v: r.value === undefined ? null : r.value }));
  if (!src.length) return;
  await sql`
    INSERT INTO kv (key, value, updated_at)
    SELECT (x->>'k'), (x->'v'), NOW()
      FROM jsonb_array_elements(${JSON.stringify(src)}::jsonb) AS t(x)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
  /* A restore can rewrite any row the warm hold holds, and writes it with this bulk
     statement rather than through kvSet, so the note is emptied outright (8 December
     2026) — the next shared read refreshes it from what the restore left. */
  await emptyShared();
}

async function restoreWriteAlias(rows) {
  const src = rows.map((r) => ({ a: String((r && r.alias) || "").toLowerCase(),
                                 u: String((r && r.username) || "").toLowerCase(),
                                 n: String((r && r.note) || "") })).filter((r) => r.a && r.u);
  if (!src.length) return;
  await sql`
    INSERT INTO person_alias (alias, username, note)
    SELECT (x->>'a'), (x->>'u'), (x->>'n')
      FROM jsonb_array_elements(${JSON.stringify(src)}::jsonb) AS t(x)
    ON CONFLICT (alias) DO UPDATE SET username = EXCLUDED.username, note = EXCLUDED.note`;
}

async function restoreWritePrefs(rows) {
  const src = rows.map((r) => ({ u: String((r && r.username) || "").toLowerCase(),
                                 v: (r && r.value) || {} })).filter((r) => r.u);
  if (!src.length) return;
  await sql`
    INSERT INTO prefs (username, value, updated_at)
    SELECT (x->>'u'), (x->'v'), NOW()
      FROM jsonb_array_elements(${JSON.stringify(src)}::jsonb) AS t(x)
    ON CONFLICT (username) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
}

async function restoreWriteProgress(rows) {
  /* THE FIELD NAMES ARE THE COLUMN NAMES, and they have to be: `jsonb_to_recordset` matches
     by NAME, so a short key here inserts a row of nulls and the not-null constraint is the only
     thing that says so. Measured, on the way in — the first run of ops/suite_backup.mjs against
     this writer stopped on "null value in column year". */
  /* AND `note` IS REPLACED, NOT COALESCED, which is the one place this writer deliberately
     differs from netlify/lib/progress.mjs's setItem(). There the rule is `note = COALESCE(
     EXCLUDED.note, progress.note)`, because a later TICK carries no note and must not blank the
     name somebody typed. A restore is the opposite kind of write: the file carries the answer
     for every column, and the header above says kv, prefs, person_alias, progress and events
     are REPLACED to match the file. Coalescing here would leave a note the file does not have,
     the verify phase would report that row as left over, and the screen would end on a number
     nobody could act on. A file written before 16 September 2026 has no `note` key, so
     restoring one clears the notes it cannot carry — and the dry run says so, row by row,
     before anything is written. */
  const src = rows.map((r) => ({ year: Number((r && r.year) || 0),
                                 username: String((r && r.username) || "").toLowerCase(),
                                 module_id: String((r && r.module_id) || ""),
                                 item_id: String((r && r.item_id) || ""),
                                 done: !!(r && r.done),
                                 note: (r && r.note) == null ? null : String(r.note),
                               })).filter((r) => r.username);
  if (!src.length) return;
  await sql`
    INSERT INTO progress (year, username, module_id, item_id, done, note, updated_at)
    SELECT year, username, module_id, item_id, done, note, NOW()
      FROM jsonb_to_recordset(${JSON.stringify(src)}::jsonb)
        AS t(year integer, username text, module_id text, item_id text, done boolean, note text)
    ON CONFLICT (year, username, module_id, item_id)
      DO UPDATE SET done = EXCLUDED.done, note = EXCLUDED.note, updated_at = NOW()`;
}

/* ---- the two append-only stores: ADD WHAT IS MISSING, CHANGE NOTHING, REMOVE NOTHING ----
 *
 * SCHEMA-4 / REQ-3, 16 September 2026. Migrations 008 and 009 each install a statement-level
 * trigger that RAISEs on UPDATE, DELETE and TRUNCATE, so there is exactly one statement shape
 * these writers may have: INSERT … ON CONFLICT DO NOTHING. `DO UPDATE` would fire the trigger
 * and take the whole restore down mid-phase, which is why neither of these is written with the
 * upsert every other store above uses, and why neither appears in RESTORE_SWEEPS.
 *
 * WHAT THAT MEANS ON THE SCREEN, said here because it is the honest limit: a restore can put a
 * consent record BACK into a database that lost it. It cannot take one away, cannot correct one
 * and cannot make an older file's version of one win. The dry run counts a row that is already
 * here as KEPT, never as removed, for the same reason `people` does.
 */
async function restoreWriteAcceptances(rows) {
  const src = rows.map((r) => ({
    id: Number((r && r.id) || 0),
    username: String((r && r.username) || "").toLowerCase(),
    doc_id: String((r && r.doc_id) || ""),
    version: String((r && r.version) || ""),
    text_sha256: String((r && r.text_sha256) || ""),
    accepted_at: (r && r.accepted_at) ? String(r.accepted_at) : null,
    ip: String((r && r.ip) || ""),
    user_agent: String((r && r.user_agent) || ""),
    assent_method: String((r && r.assent_method) || ""),
    /* Absent from a file written before the column existed, and then null, as on every row but a delivered one. */
    origin_ref: r && r.origin_ref ? String(r.origin_ref).slice(0, 100) : null,
  })).filter((r) => r.id > 0 && r.username && r.doc_id && r.text_sha256 && r.assent_method);
  if (!src.length) return;
  /* `id` IS WRITTEN, not left to the sequence, because it is the key the file is compared on
     and the only unique thing about a consent row. COALESCE on accepted_at so a row that
     somehow arrived without one lands at NOW() rather than violating NOT NULL mid-restore. */
  await sql`
    INSERT INTO acceptances (id, username, doc_id, version, text_sha256, accepted_at,
                             ip, user_agent, assent_method, origin_ref)
    SELECT id, username, doc_id, version, text_sha256, COALESCE(accepted_at, NOW()),
           ip, user_agent, assent_method, origin_ref
      FROM jsonb_to_recordset(${JSON.stringify(src)}::jsonb)
        AS t(id bigint, username text, doc_id text, version text, text_sha256 text,
             accepted_at timestamptz, ip text, user_agent text, assent_method text, origin_ref text)
    ON CONFLICT DO NOTHING`;
  /* AND THE SEQUENCE MOVES PAST WHAT WAS JUST WRITTEN. Writing explicit ids leaves
     `acceptances_id_seq` where it was, so on a REBUILT database — the whole reason this store
     is in the file — the next member to tick the box would be handed id 1 and refused by the
     primary key. Measured as the failure mode before this line existed: the restore succeeds
     and the notice screen breaks for everybody afterwards. Separate statement because setval
     inside the INSERT's own statement would read the table as it was before it. */
  await sql`SELECT setval(pg_get_serial_sequence('acceptances', 'id'),
                          GREATEST((SELECT COALESCE(MAX(id), 1) FROM acceptances), 1))`;
}

async function restoreWriteNoticeVersions(rows) {
  const src = rows.map((r) => ({
    doc_id: String((r && r.doc_id) || ""),
    version: String((r && r.version) || ""),
    text_sha256: String((r && r.text_sha256) || ""),
    body: String((r && r.body) || ""),
    material: !!(r && r.material),
    note: String((r && r.note) || ""),
    minted_by: String((r && r.minted_by) || ""),
    minted_at: (r && r.minted_at) ? String(r.minted_at) : null,
  })).filter((r) => r.doc_id && r.text_sha256 && r.body);
  if (!src.length) return;
  /* NO `id`, AND ON CONFLICT ON THE PAIR THE DATABASE ITSELF MADE UNIQUE — the same clause
     netlify/lib/notice.mjs's seedBuiltIn() uses, for the same reason. A rebuilt database mints
     the built-in notice on its first read; a file carrying that document under a different id
     would insert past ON CONFLICT (id) and hit notice_versions_doc_hash, which no ON CONFLICT
     target here would catch, and the restore would stop mid-phase. */
  await sql`
    INSERT INTO notice_versions (doc_id, version, text_sha256, body, material, note,
                                 minted_by, minted_at)
    SELECT doc_id, version, text_sha256, body, material, note,
           minted_by, COALESCE(minted_at, NOW())
      FROM jsonb_to_recordset(${JSON.stringify(src)}::jsonb)
        AS t(doc_id text, version text, text_sha256 text, body text, material boolean,
             note text, minted_by text, minted_at timestamptz)
    ON CONFLICT (doc_id, text_sha256) DO NOTHING`;
}

const RESTORE_WRITERS = {
  people: restoreWritePeople, kv: restoreWriteKv, person_alias: restoreWriteAlias,
  prefs: restoreWritePrefs, progress: restoreWriteProgress,
  acceptances: restoreWriteAcceptances, notice_versions: restoreWriteNoticeVersions,
};

/* ---- the sweep: everything the file does not carry, once everything it does carry is in ----
   Paged over the rows that ARE here rather than over the keys the file holds, so the size of
   the statement follows the size of the database and not the size of the upload — and so the
   cursor is a place in the table a later call can carry on from. */
async function restoreSweep(store, keep, after) {
  if (store === "progress") {
    const rows = await sql`SELECT year, username, module_id, item_id FROM progress
                            WHERE (year, username, module_id, item_id) >
                                  (${Number(after[0] || 0)}::integer, ${String(after[1] || "")}::text,
                                   ${String(after[2] || "")}::text, ${String(after[3] || "")}::text)
                            ORDER BY year, username, module_id, item_id
                            LIMIT ${RESTORE_SWEEP_PAGE}`;
    if (!rows.length) return { done: true, deleted: 0, after, seen: 0 };
    const doomed = rows.filter((r) => !keep.has([r.year, r.username, r.module_id, r.item_id].join("|")));
    if (doomed.length) {
      await sql`
        DELETE FROM progress p
         USING jsonb_to_recordset(${JSON.stringify(doomed)}::jsonb)
           AS d(year integer, username text, module_id text, item_id text)
         WHERE p.year = d.year AND p.username = d.username
           AND p.module_id = d.module_id AND p.item_id = d.item_id`;
    }
    const last = rows[rows.length - 1];
    return { done: rows.length < RESTORE_SWEEP_PAGE, deleted: doomed.length, seen: rows.length,
             after: [last.year, last.username, last.module_id, last.item_id] };
  }

  const col = store === "kv" ? "key" : store === "person_alias" ? "alias" : "username";
  const at = String(after[0] || "");
  let rows;
  if (store === "kv") {
    /* The same five exclusions the reader makes, for the same five reasons — the version
       history a restore is standing on, today's request meter, every remember-me token, the
       copy taken moments ago, and the parts of the file this restore is reading itself out of.
       Named once in BACKUP_KV_SKIP / BACKUP_RATE_SKIP / BACKUP_REM_SKIP / BACKUP_PREV_KEY /
       BACKUP_PART_SKIP so the reader and the sweep cannot disagree about what a restore is
       allowed to touch. */
    rows = await sql`SELECT key AS k FROM kv
                      WHERE key > ${at}
                        AND key NOT LIKE ${BACKUP_KV_SKIP + "%"}
                        AND key NOT LIKE ${BACKUP_RATE_SKIP + "%"}
                        AND key NOT LIKE ${BACKUP_REM_SKIP + "%"}
                        AND key NOT LIKE ${BACKUP_PART_SKIP[0] + "%"}
                        AND key NOT LIKE ${BACKUP_PART_SKIP[1] + "%"}
                        AND key <> ${BACKUP_PREV_KEY}
                      ORDER BY key LIMIT ${RESTORE_SWEEP_PAGE}`;
  } else if (store === "person_alias") {
    rows = await sql`SELECT alias AS k FROM person_alias WHERE alias > ${at} ORDER BY alias LIMIT ${RESTORE_SWEEP_PAGE}`;
  } else {
    rows = await sql`SELECT username AS k FROM prefs WHERE username > ${at} ORDER BY username LIMIT ${RESTORE_SWEEP_PAGE}`;
  }
  if (!rows.length) return { done: true, deleted: 0, after, seen: 0 };
  const doomed = rows.map((r) => r.k).filter((k) => !keep.has(String(k)));
  if (doomed.length) {
    if (store === "kv") { await sql`DELETE FROM kv WHERE key = ANY(${doomed})`; await emptyShared(); }
    else if (store === "person_alias") await sql`DELETE FROM person_alias WHERE alias = ANY(${doomed})`;
    else await sql`DELETE FROM prefs WHERE username = ANY(${doomed})`;
  }
  return { done: rows.length < RESTORE_SWEEP_PAGE, deleted: doomed.length, seen: rows.length,
           after: [String(rows[rows.length - 1].k)] };
}

/* Every key the file carries for one store, as a Set, so the sweep can answer "is this row in
   the file" without walking it. Built from the SAME BACKUP_KEYED functions the preview counts
   with, so what the preview says would be removed is what is removed. */
function restoreKeep(file, store) {
  const keyOf = BACKUP_KEYED[store];
  const out = new Set();
  for (const row of (Array.isArray(file[store]) ? file[store] : [])) out.add(keyOf(row));
  return out;
}

/* WHEN THE COPY FROM BEFORE THE LAST RESTORE IS KEPT RATHER THAN REPLACED — SEPT-3, his ruling of
   16 October 2026: "A restore from the safety copy never overwrites the safety copy."
   There is one such copy and every restore's `point` phase used to replace it, which had one sharp
   edge, written down above adminPreviousBackup until this landed: restoring FROM that copy is itself
   a restore, so its first phase replaced the good copy with the part-way state before writing
   anything, and if that second attempt also stopped, the row held the broken state.
   So the copy is kept, and nothing is written over it, in two cases and only these:
     · "same" — the file being put back IS that copy. Its `takenAt` is the copy's own: readBackup()
       stamped it when the copy was read, and adminPreviousBackup hands the data back unchanged.
     · "unfinished" — the restore the copy was taken before has not finished, so the site may hold
       part of a file and part of what was there, which is not a state to keep in place of a whole
       one. `finished` is written false with the copy and set true when a restore reaches `done`.
   A copy written before this change carries no `finished` and is treated as finished, which is what
   every earlier build assumed. The dry run asks the same question, so the confirm panel says which
   case it is before anybody presses the button. Read inside Postgres: the row is a whole copy of the
   site and this needs six short fields of it. TWIN: bkPointPlan in the Mock (repo/assets/js/app.js). */
async function restorePointPlan(file) {
  const rows = await sql`SELECT value->'data'->>'takenAt' AS taken, value->>'at' AS at, value->>'by' AS by,
                                value->>'finished' AS finished,
                                jsonb_array_length(value->'data'->'people') AS people,
                                jsonb_array_length(value->'data'->'kv') AS kv
                           FROM kv WHERE key = ${BACKUP_PREV_KEY}`;
  const p = rows[0];
  if (!p) return { keep: false, why: "" };
  const why = file && file.takenAt && p.taken === String(file.takenAt) ? "same"
            : p.finished === "false" ? "unfinished" : "";
  return why ? { keep: true, why, at: p.at || "", by: p.by || "", people: Number(p.people || 0), kv: Number(p.kv || 0) }
             : { keep: false, why: "" };
}

/* ONE CALL'S WORTH OF WORK. Returns the job as it now stands; the caller stores it and hands
   the same numbers back to the screen. */
async function restoreStep(file, job, session) {
  // A restored account/profile must wait for newly checked SPILL metadata, including resumed older jobs.
  if (!job.spillFormsCleared) {
    await sql`DELETE FROM spill_own_forms`;
    job.spillFormsCleared = true;
  }
  let rows = 0, chars = 0;
  while (job.phase !== "done") {
    const phase = job.phase;

    if (phase === "point") {
      /* THE RESTORE POINT, BEFORE ANYTHING IS WRITTEN, and it is a whole phase because it is a
         whole read of the site. One copy, replaced each time: twelve copies of a database
         inside the database it protects is a different problem. EXCEPT in the two cases
         restorePointPlan() names, where the copy already there is the one worth keeping. */
      const now = await readBackup();
      const plan = await restorePointPlan(file);
      if (plan.keep) {
        job.point = { at: plan.at, by: plan.by, people: plan.people, kv: plan.kv, kept: plan.why };
      } else {
        await kvSet(BACKUP_PREV_KEY,
          { at: nowIso(), by: session.u, from: file.takenAt || "", finished: false, data: now });
        job.point = { at: nowIso(), by: session.u, people: (now.people || []).length,
                      kv: (now.kv || []).length };
      }
      job.phase = "people"; job.index = 0;
      return job;                                   /* a whole copy of the site is one call's work */
    }

    if (phase === "sweep") {
      const store = job.sweepStore || RESTORE_SWEEPS[0];
      const keep = restoreKeep(file, store);
      const r = await restoreSweep(store, keep, job.sweepAfter || [""]);
      job.removed = (job.removed || 0) + r.deleted;
      rows += r.seen;
      if (r.done) {
        const next = RESTORE_SWEEPS[RESTORE_SWEEPS.indexOf(store) + 1];
        job.sweepStore = next || "";
        /* The cursor is reset for the store about to be walked, not the one just finished —
           `progress` is keyed on four columns and the other three on one, and starting the
           four-column walk from a one-column cursor would skip rows. */
        job.sweepAfter = next === "progress" ? [0, "", "", ""] : [""];
        if (!next) { job.phase = "verify"; job.index = 0; }
      } else {
        job.sweepStore = store;
        job.sweepAfter = r.after;
      }
      job.index = RESTORE_SWEEPS.indexOf(job.sweepStore || RESTORE_SWEEPS[RESTORE_SWEEPS.length - 1]) + 1;
      if (rows >= RESTORE_ROWS_PER_CALL) return job;
      continue;
    }

    if (phase === "verify") {
      const after = await readBackup();
      /* The runner's own row is the one row the file carries that is not written yet: the `actor` phase writes it next,
         in one statement that either lands whole or stops the restore with the cursor on it. So when the file carries
         it, it is left out of both sides here rather than reported as left over. */
      const me = session.u;
      const mine = (r) => String((r || {}).username || "").toLowerCase() === me;
      const notMine = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => !mine(r));
      job.left = (Array.isArray(file.people) && file.people.some(mine))
        ? backupDiff({ ...after, people: notMine(after.people) }, { ...file, people: notMine(file.people) }).changed
        : backupDiff(after, file).changed;
      job.phase = "actor";
      return job;
    }

    if (phase === "actor") {
      /* LAST: THE RUNNER'S OWN ROW, the one step that can change who is acting, after there is nothing left to abandon.
         Every page above left it out (restoreWritePeople), so each call until now was authorised from the row as it was
         when the restore began. Their sessions end in the same statement when the file changes their tier or active
         flag, and this call still answers, because it was authorised before the write. */
      if ((await restoreWriteActor(file, session.u)) > 0) job.signedOutYou = true;
      job.phase = "done";
      return job;
    }

    if (phase === "events") {
      /* One statement already — netlify/lib/evstore.mjs's replaceAllEvents upserts every row
         and deletes what it did not touch, in one go, which is the shape everything above is
         reaching for. The list is small enough that it does not need paging. */
      const beforeTrainingEvents = await readEvents();
      await replaceAllEvents(Array.isArray(file.events) ? file.events : []);
      for (const id of new Set(beforeTrainingEvents.concat(file.events || []).map(e => e.id))) await hiringEventChanged(id);
      /* C-6 — a restore moves events like any whole-list write, and the backup file carries no
         volunteer rows, so the setups are settled against the list as restored: sign-ups follow
         the events back, and a setup whose event the file does not have is retired. */
      await volReconcileAfterReplaceRun(session.u);
      job.wrote += (file.events || []).length;
      job.phase = RESTORE_PHASES[RESTORE_PHASES.indexOf("events") + 1];
      job.index = 0;
      /* THE CALL ENDS HERE, and it ends here even when there is budget left. Two append-only
         stores now sit between this and the sweep, so this is no longer literally the line
         between writing and removing — but it is still the end of the largest write and the
         one place a check can stop at and look at the database, and nothing has been deleted
         at this point or at any point before the sweep. */
      return job;
    }

    const list = phase === "people" ? restorePeopleOrder(file.people) : Array.isArray(file[phase]) ? file[phase] : [];
    if (job.index >= list.length) {
      job.phase = RESTORE_PHASES[RESTORE_PHASES.indexOf(phase) + 1];
      job.index = 0;
      /* AND THE CALL ENDS AT THE LINE BETWEEN WRITING AND REMOVING. That line is the whole
         safety argument of this file — up to it nothing has been deleted, and after it
         everything from the file is already in — so it is worth being a place a person can see
         on the screen and a place a check can stop at and look at the database. It used to be
         the `events` phase's own return, which stopped being that line on 16 September 2026
         when two append-only phases joined the file behind it. Stated as the phase it is about
         rather than as whichever phase happens to be last. */
      if (job.phase === "sweep") return job;
      continue;
    }
    const page = restorePage(list, job.index);
    await RESTORE_WRITERS[phase](page.rows, session.u, file);
    job.index += page.rows.length;
    job.wrote += page.rows.length;
    rows += page.rows.length;
    chars += page.chars;
    if (rows >= RESTORE_ROWS_PER_CALL || chars >= RESTORE_CHARS_PER_CALL) return job;
  }
  return job;
}

/* What the screen shows while it runs: which part of the site, how far through it, and the
   running total. `of` is the number of rows in that part of the FILE, so the two numbers mean
   the same thing on every phase. */
function restoreProgress(file, job) {
  const phase = job.phase;
  const list = Array.isArray(file[phase]) ? file[phase] : null;
  const of = phase === "sweep" ? RESTORE_SWEEPS.length
           : list ? list.length
           : phase === "events" ? (file.events || []).length : 0;
  return {
    phase,
    phaseLabel: BACKUP_LABELS[phase] || RESTORE_PHASE_WORDS[phase] || phase,
    at: Number(job.index || 0), of,
    wrote: Number(job.wrote || 0), removed: Number(job.removed || 0),
  };
}

/* The phases that are not a store, said in words a person reads rather than in the name of a
   column — and keyed, like every other sentence this file returns, because they are painted on
   a screen. `events` is not here: it IS a store and BACKUP_LABELS already names it. */
const RESTORE_PHASE_WORDS = {
  point: fmt("srv:backup:phase-point", "Saving a copy of Connect as it is now"),
  actor: fmt("srv:backup:phase-actor", "Applying the change to your own account"),
  sweep: fmt("srv:backup:phase-sweep", "Removing what the file does not have"),
  verify: fmt("srv:backup:phase-verify", "Checking nothing is left over"),
  done: fmt("srv:backup:phase-done", "Finished"),
};

/* ---------- THE FILE TRAVELS IN PARTS ----------
 *
 * F1-1, 4 September 2026, and it is the reason a restore could never have run on the live site.
 * `netlify/functions/api.mjs` refuses any request body over BODY_MAX_BYTES = 1 MB before
 * dispatch, and the restore used to post the whole parsed file as one body — so both the dry
 * run and the apply came back 413 and the sentence a director read was "That was too large to
 * send. If you were adding a photo, try a smaller one.", which points at the wrong thing
 * entirely. Measured on a seeded rig by ops/suite_backup.mjs: a forty-person site whose resource
 * list has been saved a dozen times weighs 5.5 MB, because every director-tier save of that list
 * stores ANOTHER whole copy of it under `resver:NNNN` and twelve are kept.
 *
 * THE CEILING IS NOT RAISED, AND NOTHING IS EXEMPT FROM IT. out/f1/CONTRACT.md forbids doing
 * either quietly, and an exemption would only move the wall: above Netlify's own 6 MB edge cap
 * the reply is not JSON at all and no sentence this file writes is ever read. So the file is cut
 * into parts that are each far below the ceiling, the server puts them back together, and the
 * restore is addressed by the ID OF THE UPLOAD rather than by a body carrying the site.
 *
 * BOTH DIRECTIONS, because a reply has a ceiling too. Netlify refuses a response over 6 MB at
 * the edge, with a platform error rather than anything written here, and the measured file above
 * is 5.5 MB — a download that works until somebody adds four more photos is not a backup either.
 * So `adminSiteBackup` reads the site ONCE, stages the text, and hands it over a part at a time:
 * re-reading the database per part would hand back a file whose halves came from two moments.
 *
 * 300,000 CHARACTERS A PART. JSON-escaping a slice can double it in the worst case — a string of
 * nothing but quotes and backslashes — so the largest body one part can produce is about 600 KB,
 * comfortably inside the 1 MB ceiling with the action name and the envelope on top.
 * 240 PARTS, which is 72 MB of text: far above anything this site can hold, and low enough that
 * a client with a loop in it stops rather than filling the database.
 *
 * IT IS ALL MAINTENANCE. Cutting a file into parts is CARRYING it, not editing the site: these
 * writes go through asMaintenance() so the edit log keeps the one row that says a copy was taken
 * or put back, instead of twenty rows that say a part arrived.
 *
 * THE LIMIT THIS SLICE HAS, AND WHAT IT LOOKS LIKE. `text.slice` cuts by UTF-16 CODE UNIT, so a
 * boundary that falls between the two halves of a surrogate pair — an emoji or any astral
 * character sitting exactly at a multiple of PART_CHARS — leaves one part ending on a lone high
 * surrogate and the next beginning on a lone low one, and NEITHER CAN BE STORED: the part goes
 * into a `jsonb` column and Postgres refuses it with `invalid input syntax for type json ·
 * Unicode low surrogate must follow a high surrogate`, which the router turns into "Something
 * went wrong. Try again." It fails the same way in both directions, because `stageParts` above
 * cuts the DOWNLOAD the same way. Reproduced on a local rig 16 September 2026; present
 * unchanged at d2c8913, so it is not this round's. NOT FIXED HERE because a slice that avoids
 * the pair makes a part 299,999 or 300,001 characters long, and readUpload below requires every
 * part but the last to be EXACTLY PART_CHARS — as does the Mock's twin, and adminRestoreBegin
 * derives the part COUNT from the declared length the same way. That is a change to the
 * transfer format on both sides, not a guard. */
const PART_CHARS = 300000;
const PART_MAX = 240;
/* Six hours. A browser closed halfway through leaves parts behind, and the moment a new
   transfer starts is the only moment anybody is waiting on this store anyway. */
const PART_TTL_MS = 6 * 60 * 60 * 1000;
const PART_OUT = "bkp:";
const PART_IN = "rst:";
const partHead = (kind, id) => `${kind}${id}:head`;
const partKey = (kind, id, n) => `${kind}${id}:p:${String(n).padStart(4, "0")}`;
/* Generated here and never taken off a request body: it goes straight into a LIKE pattern and
   into a kv key, so its shape is checked on the way back in rather than trusted. */
const newTransferId = () => randomId(12);
const okTransferId = (id) => /^[0-9a-f]{24}$/.test(String(id == null ? "" : id));

/* One sentence for every way a transfer can be gone — the id is unknown, it belongs to somebody
   else, it has been swept, or the part asked for is not one of its parts. They are the same
   thing to the person reading it and the same thing to do about it. */
const MSG_NO_TRANSFER = fmt("srv:backup:no-transfer",
  "That file is no longer here. Start again — press the button once and let it finish.");

async function stageParts(kind, text, by) {
  const id = newTransferId();
  const parts = Math.max(1, Math.ceil(text.length / PART_CHARS));
  await asMaintenance(async () => {
    await kvSet(partHead(kind, id), { at: nowIso(), by, of: parts, chars: text.length });
    for (let i = 0; i < parts; i++) {
      await kvSet(partKey(kind, id, i), { t: text.slice(i * PART_CHARS, (i + 1) * PART_CHARS) });
    }
  });
  return { id, parts };
}

async function readPart(kind, id, n) {
  const row = await kvGet(partKey(kind, id, n), null);
  return row ? String(row.t || "") : null;
}

async function dropParts(kind, id) {
  if (!okTransferId(id)) return;
  await asMaintenance(() => sql`DELETE FROM kv WHERE key LIKE ${kind + id + ":%"}`);
}

/* Anything a closed browser left behind. Swept when a new transfer starts and nowhere else — a
   sweep on a member's read is what CONTRACT.md rule 2 forbids, and this store is only ever
   touched by a super admin taking or putting back a copy. */
async function dropStaleParts() {
  const cut = Date.now() - PART_TTL_MS;
  const heads = await sql`SELECT key, value FROM kv
                          WHERE key LIKE ${PART_OUT + "%:head"} OR key LIKE ${PART_IN + "%:head"}`;
  for (const h of heads) {
    const at = new Date(String((h.value || {}).at || 0)).getTime();
    if (Number.isFinite(at) && at > cut) continue;
    const key = String(h.key);
    const kind = key.slice(0, key.indexOf(":") + 1);
    const id = key.slice(kind.length, key.indexOf(":head"));
    await dropParts(kind, id);
  }
}

/* THE UPLOAD, PUT BACK TOGETHER. Every part has to be here — a file that arrived with a hole in
   it is refused by name and by count, never parsed and half-applied. */
async function readUpload(id, by) {
  if (!okTransferId(id)) return { error: MSG_NO_TRANSFER };
  const head = await kvGet(partHead(PART_IN, id), null);
  if (!head || head.by !== by) return { error: MSG_NO_TRANSFER };
  const rows = await sql`SELECT key, value FROM kv WHERE key LIKE ${PART_IN + id + ":p:%"} ORDER BY key ASC`;
  const of = Number(head.of || 0);
  if (!of || rows.length !== of) {
    return { error: fmt("srv:backup:parts-missing",
      "That file did not arrive whole — {have} of {of} parts are here. Choose it again.",
      { have: rows.length, of }) };
  }
  let text = "";
  for (const r of rows) text += String((r.value || {}).t || "");
  /* AND IT HAS TO BE THE LENGTH THE SENDER SAID IT WOULD BE — EDIT-3, 16 September 2026, and it
     is the honest residue of observation 313, "the restore path could not restore, and left his
     file broken". Until today `adminRestoreBegin` recorded `chars` and nothing ever read it:
     the only test was `rows.length !== of`, a count. A part that arrived TRUNCATED, or a part
     re-uploaded at a `seq` that displaced another, passes a count and fails at JSON.parse — and
     what the director then reads is "That file could not be read as a backup", which points at
     their file when the fault is the transfer. One comparison turns a confusing refusal into a
     specific one, before anything is parsed.
     CHARACTERS, NOT BYTES, and the field's name is the contract: `PART_CHARS` bounds a part in
     characters, `text.slice` cuts in characters, and repo/assets/js/app.js's bkFullSend declares
     `bytes: text.length`, which is a JavaScript string length. Comparing UTF-8 bytes here would
     refuse every real backup of this site the moment one em dash was in it. ops/suite_backup.mjs
     was the one caller that declared `Buffer.byteLength(text, "utf8")` into a field called
     `chars` while slicing by characters, and it is corrected in the same edit — a test client
     that speaks a different dialect from the shipped one is a test of the wrong thing. */
  if (text.length !== Number(head.chars || 0)) {
    /* WHICH PART, by name, because "the file is short" is not something anybody can act on.
       Every part but the last is exactly PART_CHARS long; the last is whatever is left. The
       first one that is not is the one that went wrong, and if every part is the right length
       then the count and the total disagree and the file itself is named instead. */
    const want = Number(head.chars || 0);
    let at = -1;
    for (let i = 0; i < rows.length; i++) {
      const got = String((rows[i].value || {}).t || "").length;
      const should = i < of - 1 ? PART_CHARS : Math.max(0, want - PART_CHARS * (of - 1));
      if (got !== should) { at = i; break; }
    }
    if (at >= 0) {
      const got = String((rows[at].value || {}).t || "").length;
      const should = at < of - 1 ? PART_CHARS : Math.max(0, want - PART_CHARS * (of - 1));
      return { error: fmt("srv:backup:part-short",
        "That file did not arrive whole — part {n} of {of} carries {have} characters where {want} were sent. Choose it again.",
        { n: at + 1, of, have: got, want: should }) };
    }
    return { error: fmt("srv:backup:file-short",
      "That file did not arrive whole — {have} characters arrived where {want} were sent. Choose it again.",
      { have: text.length, want }) };
  }
  try { return { file: JSON.parse(text) }; }
  catch { return { error: fmt("srv:backup:unreadable", "That file could not be read as a backup.") }; }
}

/* Is this a backup of THIS site, and not somebody's spreadsheet renamed? Refused by name
   rather than half-applied — a restore that gets half way through a file it cannot read is
   the worst outcome available. */
function backupRefusal(file) {
  if (!file || typeof file !== "object" || Array.isArray(file)) {
    return fmt("srv:backup:not-a-file", "That is not a backup of Connect.");
  }
  if (Number(file.format) !== BACKUP_FORMAT) {
    return fmt("srv:backup:wrong-format",
      "That file was written by a different version of this site and cannot be restored here.");
  }
  for (const store of BACKUP_REQUIRED) {
    if (!Array.isArray(file[store])) {
      return fmt("srv:backup:missing-store",
        'That backup is incomplete — it has no "{store}" in it, so restoring it would empty one.',
        { store: BACKUP_LABELS[store] || store });
    }
  }
  if (!file.people.length) {
    return fmt("srv:backup:no-people",
      "That backup has nobody in it. Restoring it would leave Connect with no accounts.");
  }
  /* TWO CHECKS THAT USED TO BE THE DATABASE'S, MADE HERE INSTEAD — F1-2, 4 September 2026.
     Both of these are errors Postgres would raise part way through the writing, and part way
     through is the one outcome a restore may not have. Reading the whole file for them costs
     one pass over something already in memory.

     A REPEATED ROW. `ON CONFLICT DO UPDATE` refuses a statement that would touch the same row
     twice, so two rows with one key would fail whichever page they landed in. A file this site
     wrote cannot contain one — every store is read out with a key — so this only ever bites a
     hand-edited file, which is exactly the file that needs telling.

     A ROW ABOUT SOMEBODY THE FILE DOES NOT CARRY. `prefs`, `progress` and `person_alias` all
     reference `people(username)`, and people are added and never removed, so the account has to
     be either in the file or already here. Named, because "a foreign key constraint failed" is
     not a sentence anybody can act on. */
  for (const store of Object.keys(BACKUP_KEYED)) {
    if (!Array.isArray(file[store])) continue;      /* an older file has neither append-only store */
    const keyOf = BACKUP_KEYED[store];
    const seen = new Set();
    for (const row of file[store]) {
      const k = keyOf(row);
      if (seen.has(k)) {
        return fmt("srv:backup:repeated-row",
          'That backup has the same row twice in "{store}" — "{key}". One row, one key.',
          { store: BACKUP_LABELS[store] || store, key: String(k).slice(0, 80) });
      }
      seen.add(k);
    }
  }
  return "";
}

/* THE SECOND HALF OF THAT CHECK, AND IT NEEDS THE DATABASE, so it is its own function and it
   runs before the first write rather than inside backupRefusal(), which is a read of the file
   alone. */
async function backupOrphan(file) {
  const known = new Set((file.people || []).map((p) => String(p.username || "").toLowerCase()));
  for (const r of await sql`SELECT username FROM people`) known.add(String(r.username));
  for (const [store, field] of [["person_alias", "username"], ["prefs", "username"], ["progress", "username"]]) {
    for (const row of (file[store] || [])) {
      const u = String((row || {})[field] || "").toLowerCase();
      if (u && !known.has(u)) {
        return fmt("srv:backup:orphan-row",
          'That backup has a "{store}" row for {who}, who is not in the file and not on the roster. Nothing was written.',
          { store: BACKUP_LABELS[store] || store, who: u });
      }
    }
  }
  return "";
}

/* SCHEMA-1, 16 September 2026 — THE FIFTH DOOR ONTO `people.tier`, AND IT DID NOT ASK.
 *
 * `restoreWritePeople` writes tier and active for the whole roster in one statement, and its
 * only tier logic is a membership test on the file's own value. So an ORDINARY backup, taken
 * before somebody was promoted, restores the site to zero active super admins: reproduced on a
 * rig, where the dry run accepted the file, the restore reported done, the last super signed
 * back in as a member, promoting anybody answered "This page is for directors." and `bootstrap`
 * answered "Unknown action." because it refuses once more than two people exist. The way back
 * is the Netlify connection string.
 *
 * It asks the same predicate the other four doors ask — netlify/lib/store.mjs, where it moved
 * for this — over the rows the file would really write. IT IS ASKED BEFORE THE DRY RUN RETURNS
 * as well as before the first write, which is the roster upload's rule ("said in the preview as
 * well as at the write ... so nobody has to click Apply to find out") and the reason this is not
 * inside backupOrphan(), which only runs on apply.
 *
 * ITS OWN SENTENCE RATHER THAN MSG_LAST_SUPER. Every other refusal on this path names the FILE —
 * "That backup has nobody in it", "That backup is incomplete" — and "That is the last super
 * admin" names a person the operator did not pick out and is about to restore forty rows over.
 * Same family, same instruction, aimed at the thing that is actually wrong. */
async function backupEmptiesSuper(file) {
  const src = restorePeopleRows(file && file.people);
  if (!src.length) return "";
  const after = src.map((r) => ({ username: r.username, tier: r.tier, active: r.active }));
  if (!(await wouldEmptySuper(after))) return "";
  return restoreLastSuper();
}
/* Said by backupEmptiesSuper before anything is written, and by a restore whose people page was refused at its write
   because another request changed who is a super admin in the meantime. */
function restoreLastSuper() {
  return fmt("srv:backup:no-super",
    "That backup would leave no active super admin. Promote someone in it first.");
}

/* ---------- the actions ---------- */

/* ---------- THE QUICK CHECKS: ONE SET OF RULES, AND THIS HALF NOW RUNS IT ----------
 *
 * API-5, 16 September 2026. repo/assets/js/app.js's quizFault() is the rule, the editor calls
 * it so a person is told before they lose their typing, and its own header says "**when one
 * changes, change the other**: two validators that disagree let a question through one door
 * that the other refuses, and the member sees whichever won." This half had four inline tests
 * that were not that rule and eight sentences that were not those sentences.
 *
 * WHAT THIS HALF LET THROUGH AND THE BROWSER DID NOT, reproduced against the real handler:
 *   · SEVEN OPTIONS. There was no maximum here at all, so a question the editor's Add button
 *     stops at six was accepted by a direct call and refused in the preview.
 *   · answer: 1.5. `typeof q.answer !== "number"` passes a fraction, and `0 <= 1.5 < 2` passes
 *     the range — so the stored index pointed at no option and every member got that question
 *     wrong, with no screen anywhere able to explain why.
 *   · answer: [0, 1], which reached the generic "needs one of its answers marked correct"
 *     instead of saying two were marked.
 *
 * MIRRORED, NOT PARAPHRASED: the eight sentences and their copy keys are the Mock's, so the
 * copy sheet reaches both halves under one name. Change one of these and change the other. */
const QUIZ_MIN_OPTS = 2, QUIZ_MAX_OPTS = 6;
function quizFault(q, n) {
  const where = fmt("srv:quiz:question-n", "Question {n}", { n: n });
  if (!q || typeof q !== "object") return where + ": " + fmt("srv:quiz:not-a-question", "not a question.");
  if (!String(q.q || "").trim()) return where + ": " + fmt("srv:quiz:needs-a-question", "needs a question to ask.");
  const opts = q.options;
  if (!Array.isArray(opts)) return where + ": " + fmt("srv:quiz:needs-options", "needs a list of options.");
  if (opts.length < QUIZ_MIN_OPTS || opts.length > QUIZ_MAX_OPTS)
    return where + ": " + fmt("srv:quiz:option-count", "needs between {min} and {max} options — it has {n}.",
                              { min: QUIZ_MIN_OPTS, max: QUIZ_MAX_OPTS, n: opts.length });
  for (let i = 0; i < opts.length; i++) {
    if (!String(opts[i] == null ? "" : opts[i]).trim())
      return where + ": " + fmt("srv:quiz:blank-option", "option {n} is blank.", { n: i + 1 });
  }
  if (Array.isArray(q.answer))
    return where + ": " + fmt("srv:quiz:two-correct", "has more than one correct answer marked. Mark exactly one.");
  const a = q.answer;
  if (typeof a !== "number" || a !== Math.floor(a) || a < 0 || a >= opts.length)
    return where + ": " + fmt("srv:quiz:no-correct", "has no correct answer marked. Mark exactly one.");
  return "";
}

/* TRAINING-GATE, 14 November 2026 — THE ANSWER LEAVES BEFORE THE QUESTIONS DO.
 *
 * A Quick Check is graded by the server now (quizCheck in netlify/actions/training.mjs,
 * against the key netlify/lib/quizkeys.mjs holds), so a member's copy of a check has no
 * use for the field that says which option is right — and a copy that carries it is a
 * copy a member can read the answers out of, which is how the page came to be trusted
 * as its own grader in the first place. These two strips are the serving half of that
 * change: one for a check inside gated module content (moduleContent, below), one for
 * a director's edited copy in the `quizov` store (the `quiz` read, below — which `boot`
 * composes, so the boot answer is stripped by the same hand).
 *
 * DIRECTORS AND SUPER ADMINS KEEP THE FIELD. The questions editor renders its
 * correct-option radios from it, and the people who may open that editor are the people
 * who may write the answers in the first place. The predicate is the one moduleContent
 * already uses for a hidden page: `session.a || session.t === "super"`.
 *
 * THE STORED COPIES ARE NEVER TOUCHED. gatedContentOf returns the one object this
 * process holds for a page, shared by every caller; the content strip works on a
 * parsed copy, and the store strip builds new question objects, so what is graded
 * against later in the same process still carries its key. */
const questionWithoutAnswer = (q) => {
  if (!q || typeof q !== "object" || !("answer" in q)) return q;
  const copy = { ...q };
  delete copy.answer;
  return copy;
};
function quizStoreWithoutAnswers(store) {
  const out = {};
  for (const [key, list] of Object.entries(store || {})) {
    out[key] = Array.isArray(list) ? list.map(questionWithoutAnswer) : list;
  }
  return out;
}
function contentWithoutAnswers(content) {
  if (!content || !Array.isArray(content.modules)) return content;
  if (!content.modules.some((m) => m && Array.isArray(m.quiz) && m.quiz.length)) return content;
  const copy = JSON.parse(JSON.stringify(content));
  for (const m of copy.modules) {
    if (m && Array.isArray(m.quiz)) m.quiz = m.quiz.map(questionWithoutAnswer);
  }
  return copy;
}
const sessionDirects = (session) => !!(session && (session.a || isSuperTier(session.t)));

/* THE FOUR COLOUR BANDS A DIRECTORATE CARD MAY CARRY, and the empty one for none.
   Byte-for-byte the ids repo/assets/css/intranet.css declares as `.acard-imp`, `.acard-note`,
   `.acard-tip` and `.acard-info`, and byte-for-byte AREA_TONES in repo/assets/js/app.js, which
   is also what the editor's picker offers. A fifth name here without a class there paints a
   card that looks like every other card and reports nothing. */
const AREA_TONES = ["", "imp", "note", "tip", "info"];

/* ============================ NOTES MODE (editor tooling) ============================
   15 November 2026 — the server half of Notes mode (~/workspace/NOTES-MODE-SPEC-2026-11-15.md;
   all seven assumptions ruled by Nicholas the same day). An editor who already sees the edit
   tool turns on Notes in the edit bar, clicks anywhere on a page, and pins a note to the
   element under the click. The notes are WORK RECORDS, not content: they live in one KV
   document (`editor_notes`) outside the overrides object, so a note can never change what
   a visitor sees, and nothing here is read by any member surface.

   THE AUDIENCE IS THE EDITOR'S OWN. Page editing is a super-admin job (AUTH-003), so all
   four actions are tier `super` — exactly the audience that gets the editor, no wider.
   Their twins are the `action === "notes…"` branches in the Mock in repo/assets/js/app.js.

   THE SHAPE. `{ version, notes: [...] }`. Every write carries the version it read and is
   refused when the store has moved — the C5-1 discipline the overrides save uses — so two
   editors noting at once cannot silently drop each other's notes. A note record:
     { id, site:"connect", page:{name,route}, anchor:{kind,id,text}, selector,
       pos:{dx,dy}, text, author, createdAt, fingerprint, state:"open"|"cleared", clearedAt }
   The fingerprint is computed in the browser (repo/assets/js/editor.js, noteFingerprint())
   over the anchored element's normalised text, its link destinations and image sources,
   and its styling-relevant state (class, inline style, and a fixed set of computed
   properties) — ruling 7, 15 November 2026: a fix that changes only styling, a link's
   destination, or an image clears the note exactly as a wording fix does. The server
   stores the digest and never computes one: what counts as "the same element, unchanged"
   is a fact about the rendered page, which only the browser can see.

   AN UPDATE CHANGES THE TEXT, AND NOTHING ELSE. notesSave with an existing id rewrites
   `text` alone (and, when the client sends state:"cleared", stamps the clearing) — the
   author, the creation time and the creation fingerprint stay as they were, so a reworded
   note cannot clear itself and a cleared note keeps the record of what it was pinned to.
   Cleared notes are kept, never deleted by the clearing (archive, never delete); removal
   is a person's deliberate act, one note at a time, or notesClear for the set. */
const NOTES_KEY = "editor_notes";
const NOTES_MAX = 500;
const NOTES_TEXT_MAX = 2000;
const NOTES_STALE = "Unable to Save. Somebody else changed the notes since you opened them. Try again.";
const NOTES_GONE = "That note is not there any more.";

async function notesDoc() {
  const doc = await kvGet(NOTES_KEY, null);
  if (doc && typeof doc === "object" && Array.isArray(doc.notes)) {
    return { version: Number(doc.version) || 0, notes: doc.notes };
  }
  return { version: 0, notes: [] };
}

/* THE COPY MARKER (17 November 2026, Nicholas's ruling) — what one editor last copied,
   kept per person in a KV document of its own beside the notes
   (`editor_notes_copied:<username>`), so it follows the person from device to device.
   The shape: `{ copied: { <note id>: <text hash> } }` — the ids and text hashes of the
   open notes in the block that person last copied, and nothing else: no note text, no
   names, nobody else's marker. The hash is the browser's own digest of the note's text
   (editor.js, noteDigest()), stored as sent, for the fingerprint's reason: what counts
   as "the same words" is a fact about the text, and an edit deliberately preserves a
   note's creation time and creation fingerprint, so only a wording comparison can tell
   a changed note from an unchanged one. notesList reads the caller's marker back in its
   reply; the client flags another editor's open note whose id is missing from it, or
   whose words have moved since the copy. */
const NOTES_COPIED_KEY = "editor_notes_copied:";

/* What may be stored in a marker, read off the write path — the cleanNote discipline:
   the ids this server and its Mock issue (`n` plus hex or base36), a hash cut to its
   ceiling, at most NOTES_MAX entries. Anything else is dropped, entry by entry, never
   refused whole: a marker that loses an entry costs one note flagging as new once,
   where a refused write would cost the copy the confirmation it already gave. The id
   shape is also what keeps a crafted key out of the stored object. */
function cleanNotesCopied(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const id of Object.keys(raw)) {
    if (Object.keys(out).length >= NOTES_MAX) break;
    const hash = raw[id];
    if (!/^n[0-9a-z]+$/i.test(id) || typeof hash !== "string" || !hash) continue;
    out[id] = hash.slice(0, 64);
  }
  return out;
}

async function notesCopiedDoc(u) {
  const doc = await kvGet(NOTES_COPIED_KEY + u, null);
  if (doc && typeof doc === "object" && !Array.isArray(doc)) return cleanNotesCopied(doc.copied);
  return {};
}

/* What may be stored, read off the write path: plain strings, cut to their ceilings, the
   position clamped into the element's box. Anything not in this shape is refused whole. */
function cleanNote(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const text = str(raw.text, NOTES_TEXT_MAX);
  if (!text) return null;
  const page = raw.page && typeof raw.page === "object" ? raw.page : {};
  const anchor = raw.anchor && typeof raw.anchor === "object" ? raw.anchor : {};
  const kind = anchor.kind === "edit-key" ? "edit-key" : "selector";
  const pos = raw.pos && typeof raw.pos === "object" ? raw.pos : {};
  const clamp = (v) => { const n = Number(v); return isFinite(n) ? Math.min(1, Math.max(0, n)) : 0; };
  return {
    text,
    page: { name: str(page.name, 120), route: str(page.route, 300) },
    anchor: { kind, id: kind === "edit-key" ? str(anchor.id, 300) : "", text: str(anchor.text, 80) },
    selector: str(raw.selector, 500),
    pos: { dx: clamp(pos.dx), dy: clamp(pos.dy) },
    fingerprint: str(raw.fingerprint, 64),
  };
}

/* ---------- the notice save, shared by its two actions ----------
 *
 * ONE FRONT HALF, TWO EXITS. adminSaveNotice (the ordinary save) and
 * adminPublishNoticeVersion (the deliberate mint) differ ONLY in which write they
 * finish with, so everything before the write — the document resolution, the
 * allow-list, the retrievable-base requirement, the three-way merge — is written
 * once, here, and both actions run it. Two saves that share a merge and differ in
 * their ending cannot drift into disagreeing about what the document is.
 *
 * WHICH EXIT IS THE PERSON'S ANSWER, CARRIED IN THE ACTION NAME. Before the ruling
 * of 28 November 2026 the save took a `material` boolean and refused anything else,
 * because the answer decided whether the whole organisation was asked to agree
 * again. The ruling — "I only want members to have to accept a new version when I
 * explicitly say so" — moved the answer out of the payload entirely: an ordinary
 * save edits the current version in place and never mints; publishing a new
 * version is its own action. There is no field left to default, coerce or forget:
 * a caller either called the mint or it did not.
 *
 * THE MERGE ITSELF IS UNCHANGED. C5-2's three-way merge, the L3-C allow-list gate
 * and the retrievable-base refusal below are the code adminSaveNotice always ran,
 * moved, not rewritten — their own comments travel with them. */
async function runNoticeSave(body, session, publish) {
  body = body || {};
  const doc = noticeDocFromBody(body);
  if (!doc) return no(noticeDocRefusal(body));
  const text = String(body.body == null ? "" : body.body);
  if (!text.trim()) return no("The notice cannot be saved empty.");

  /* L3-C · THE GATE, not the deterrent. Each section's `html` is written into every
     member's browser unescaped by noticeDocHTML(), so the allow-list runs here as well as
     in the browser — the client cleans a paste, this decides what may be stored.
     AND WHAT IT DROPPED COMES BACK. `stripped` is the tag names the allow-list removed. A
     save that quietly loses half of what somebody pasted and still answers ok:true costs
     them their work and reads as the site being broken. The SENTENCE is the client's; this
     returns the names, so there is no new server string for anybody to keep in two places.
     Sanitizing MINE here, before anything else touches it, is also what lets the merge
     below skip re-sanitizing afterwards: BASE and THEIRS are already-stored revisions, and
     nothing reaches notice_versions except through this same sanitizer or the build's own
     trusted seed, so all three sides of the merge are clean and so is whatever it picks. */
  const clean = sanitizeNoticeBody(text);

  /* THE BASE MUST BE RETRIEVABLE, OR THIS REFUSES. Requirement 2, verbatim: "a three-way
     merge with no base is a two-way overwrite wearing a hat." A client that sent no
     baseSha256, or named a sha this store has never held, gets no merge and no save —
     never a silent fall-back to replacing the document, which is the exact fault this
     task exists to close. C5-2-9.
     B2 · doc-scoped: a base named by hash alone, with no document to check it against,
     could resolve to a REVISION OF THE WRONG DOCUMENT the moment a second one existed — the
     hash is unique per (doc_id, text_sha256), not globally, so this now also confirms the
     base row it found actually belongs to the document this save names. */
  const baseSha = String(body.baseSha256 == null ? "" : body.baseSha256);
  const baseRev = baseSha ? await noticeVersionByHash(baseSha, doc.id) : null;
  if (!baseRev) {
    return no("This pane's copy of the notice is too old to merge safely — reopen the notice editor and try again.");
  }
  let mineDoc;
  try { mineDoc = JSON.parse(clean.body); } catch (e) { mineDoc = null; }
  if (!mineDoc || typeof mineDoc !== "object" || !(Array.isArray(mineDoc.sections) || Array.isArray(mineDoc.terms))) {
    return no("The notice could not be read as the document it should be — nothing was saved.");
  }
  let baseDoc; try { baseDoc = JSON.parse(baseRev.body); } catch (e) { baseDoc = {}; }
  const theirsRev = await currentNotice(doc.id);
  let theirsDoc; try { theirsDoc = JSON.parse(theirsRev.body); } catch (e) { theirsDoc = {}; }

  /* PER LEAF FIELD, KEYED BY STABLE ID, NEVER ARRAY POSITION — C5-2-8. mergeNoticeDoc()'s
     own header (netlify/lib/merge.mjs) carries the full rule table and the reasoning; this
     call site's only job is to hand it the three real documents. */
  const merge = mergeNoticeDoc(baseDoc, theirsDoc, mineDoc);
  const mergedText = JSON.stringify(merge.merged);

  const res = await (publish ? publishNoticeVersion : saveNotice)({
    body: mergedText,
    note: body.note,
    by: (session && session.u) || "",
    docId: doc.id,
  });

  /* THE MINT'S TWO REFUSALS, IN PLAIN WORDS. publishNoticeVersion() answers them in its
     return shape rather than throwing; here they become the reply, because the editor has
     a sentence for each and a stored save would be a lie.
     `alreadyStored` refuses even with merge conflicts outstanding: the words the merge
     produced ARE a version already, and the pane's quarrel is with the current version —
     landing on the stored one is the ordinary save's case (b), one button over.
     `unchanged` stands down when the merge reported conflicts: the pane still has a
     conflict to show its author, and the resend after they resolve it is judged on its
     own words. */
  if (publish && res.alreadyStored) {
    return no(`These words are already stored as version ${res.alreadyStored}. A new version needs new wording — or use Save Wording to make them current.`);
  }
  if (publish && res.unchanged && !(merge.conflicts || []).length) {
    return no(`The wording is unchanged from version ${res.version} — there is nothing to publish as a new version.`);
  }

  /* WHAT WAS NOT WRITTEN IS REPORTED, never swallowed. Saving bytes that are already a
     revision mints nothing, and a bare ok:true would tell a director their edit was stored
     when the store did not change at all — see saveNotice()'s own two-case comment for the
     re-typed-words wrinkle this now closes (requirement 3).
     `body` is the merged document that IS now current — the exact bytes just handed to the
     save, in every branch it can take, so `res.sha256` names precisely this string
     — which lets the saving pane close its own stale snapshot (requirement 7) from this one
     reply, with no second round trip. `applied`/`conflicts` are always present, even empty,
     matching C5-1's own wire format (ops/sdd/C5-1-report.yml's `wire_format` key).
     `docId` is added (B2) so a pane holding more than one document's editor state open can
     tell which document this reply is about without having sent it back to itself first. */
  return ok({ docId: doc.id, version: res.version, sha256: res.sha256, minted: res.minted,
              unchanged: res.unchanged, storedAs: res.storedAs || "",
              stripped: clean.stripped, body: mergedText,
              applied: merge.applied, conflicts: merge.conflicts });
}

export const contentRoutes = {

  /* ----- the content the CDN does not carry -----
     Q20 part two. The compliance training and the Skills Guide are not in `public/` at all —
     `ops/build_public.mjs` refuses to copy them and derives them into this bundle instead, so
     this action is the only way to read them and it costs a session to call.

     Tier `user`, not `public`: that is the whole point, and it is the one line in this change
     that does the work. Everything else is plumbing around it.

     The client asks for this ON ARRIVAL AT THE PAGE, never at boot. The comment above
     loadServerData() in app.js says why in full: a server read before there is a session
     answers auth:true, the client turns that into signOut(), and a remembered device is
     signed out and forgotten on every visit. That break has been paid for once. */

  moduleContent: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.id || "");
      /* SWP-59 (AUTHZ-5; his ruling of 5 Oct 2026, 14:50) — A HIDDEN TRAINING PAGE CANNOT BE OPENED BY ITS ADDRESS. Below
         director, a gated page that resolves to hidden — "hidden" stored, or nothing stored and the file shipping it hidden —
         answers exactly as an id this backend does not hold: `content: null`, which the client draws as Page Not Found.
         Directors and super admins still open it; showing it again restores a member's access at the next page load. */
      if (!(session && (session.a || isSuperTier(session.t)))) {
        const v = ((await kvGet("module_visibility", {})) || {})[id];
        if (v === "hidden" || (v !== "shown" && GATED_SHIPPED_HIDDEN.includes(id))) return ok({ id, content: null });
      }
      /* ONE SHAPE, ALWAYS: what this server holds for that id, or null. Not an ok/error pair,
         and that is deliberate on two counts.

         The set of gated ids is generated from a checked list and compared against the
         client's own list at build time, so "an id this does not hold" is unreachable from
         the site. Writing a sentence for it would put a new uncovered string in the backend —
         the ratchet in gates/coverage.mjs exists to stop exactly that, and a phase that
         raises its own baseline has turned a check into a formality.

         The client paints its own keyed message when nothing comes back, which is the copy a
         member would actually read. A second sentence here would be a message with no reader.

         It also refuses to enumerate: a caller poking by hand learns what this holds for the
         id they named and nothing about the rest. */
      const content = gatedContentOf(id);
      /* TRAINING-GATE, 14 November 2026 — a member's copy of a track carries its Quick
         Checks WITHOUT their answers (contentWithoutAnswers, beside quizFault above):
         the server grades a check now, so the field that names the right option is a
         director's working field, not part of what a member is served. */
      return ok({ id, content: sessionDirects(session) ? content : contentWithoutAnswers(content) });
    },
  },

  /* THE BUNDLE SPLIT. Ruled 2026-08-14 and confirmed twice — "admin strings are served from
     the function's response, not from the static files", and then "Actually I want it before
     the screens." Before this, ops/build_public.mjs copied one index.html and one assets/ tree
     for every tier, so all 21 admin page titles and every sentence in that panel were readable
     by anybody signed out, with no account at all.

     TIER `admin`, WHICH IS THE WHOLE POINT rather than a detail: the router refuses this for a
     member and for a signed-out visitor, so the words exist in exactly one place a stranger
     cannot reach. It is a read with no arguments and no per-person shaping, so it takes none —
     a body would only be a thing to get wrong.

     WHOLESALE, NOT PER KEY, and unlike moduleContent above this one DOES enumerate. That is a
     deliberate difference, not an oversight: everyone who can call it can already open every
     pane these words label, so key-by-key retrieval would buy nothing and cost a round trip
     per string on a screen that draws hundreds.

     THE MAP IS DERIVED, NEVER HAND-MAINTAINED. ops/build_public.mjs reads the region between
     app.js's ADMIN-TEXT:BEGIN and ADMIN-TEXT:END markers, strips each built-in default out of
     the published bundle, and writes what it stripped here — so the two copies match by
     construction and cannot drift. It refuses to build if a key it stripped is also used
     outside that region, which is what stops a member-facing string being blanked. */
  adminText: {
    tier: "admin",
    async run() {
      return ok({ text: adminTextAll() });
    },
  },

  /* The resource finder's tag vocabulary. Its one reader is the admin pane that imports
     the resource CSV, which sends these ids so the import can refuse a `tags` value
     nothing defines. The file also carries the finder's construction notes, so it is
     served the same way rather than published; the fold derives it into
     netlify/lib/builtin-vocabulary.mjs. Its reader fails soft without it, as it did when
     the static fetch failed. */
  editorSearchVocabulary: {
    tier: "admin",
    async run() {
      return ok({ vocabulary: SEARCH_VOCABULARY });
    },
  },

  /* ----- L2 · the privacy notice and terms -----
     Two actions, both tier `user`, and both on netlify/lib/notice.mjs's PRE_ACCEPTANCE_OK
     allowlist — which is the only reason a person who has not yet agreed can reach them at all.
     The router refuses everything else (netlify/functions/api.mjs), so these two plus
     changePassword plus the four tier-`public` actions are the entire surface available before
     somebody agrees.

     `user` and not `public`, deliberately. An acceptance is recorded AGAINST AN ACCOUNT, and a
     public write here would be a consent row with nobody's name on it. The document itself is
     already readable signed out — repo/modules/legal.json is published to the CDN and
     #/module/legal routes without a session — so nothing about the notice's TEXT depends on
     these; they are about which version is current and who has agreed to it.

     ----- W2A, 8 August 2026 · THE CALLER MAY NAME A DOCUMENT, AND NOTHING ELSE -----
     All three actions below take an OPTIONAL `docId`. Absent, it is the privacy notice, so
     EVERY CLIENT SHIPPED TODAY IS UNAFFECTED — they send no such field and get exactly the
     replies they got yesterday.

     WHICH DOCUMENT IS STILL THE ONLY THING THE CLIENT SUPPLIES, and it is checked against the
     published registry before it reaches anything. The version, the hash and the body all still
     come from the server, as the comment on `acceptNotice` below has always said. A
     pass-through `docId` into the INSERT would let a caller file consent against a document
     nobody published, and the row would look exactly like a real one — so an unknown id is
     REFUSED, in words, rather than falling back to the privacy notice. Falling back would be
     worse than the refusal: somebody would tick a box under one document's heading and the row
     would name another's, and acceptances is append-only. */

  /* ---------- the SPILL Response Coordinator's desk ----------
     TIER `user` AND ITS OWN GATE, deliberately. `admin` would have let every director in and
     `super` would have shut the Response Coordinator out — neither is the rule he set on
     24 August 2026, which names one post. So the tier is the floor (you are signed in) and the
     line below is the rule.

     THE THREE ADDRESSES NEVER REACH A BROWSER THAT IS NOT ALLOWED THEM. repo/modules/
     spill-desk.json is named in GATED_MODULES, so ops/build_public.mjs does not copy it into
     public/, and this is the only path that reads it. Hiding a box in the page would have left
     the addresses in the page.

     Its twin is the `action === "spillDesk"` branch in the Mock inside repo/assets/js/app.js. */
  spillDesk: {
    tier: "user",
    async run({ session }) {
      /* `personRow` is the function this file defines (line 135). It read `personOf` until
         28 August 2026, and `personOf` is defined nowhere and imported nowhere — so this line
         threw a ReferenceError, the router caught it, and every caller got "Something went
         wrong. Try again." at HTTP 200, including the Response Coordinator the desk exists for.
         Invisible for as long as it lasted because the Mock half uses `rec` and works, so the
         folded preview painted the desk opening. ops/suite_safety.mjs drives the server. */
      const me = await personRow(session.u);
      const isResponse = hasSpillRole(me && me.profile, SPILL_RESPONSE);   // one of their roles (WTB-19)
      if (!isSuperTier(session.t) && !isResponse) {
        return no(fmt("srv:spill:desk-is-for-the-response-coordinator",
          "This is for the SPILL Response Coordinator."));
      }
      /* THE ADDRESSES ARE IN THE DATABASE AND NOWHERE ELSE. Not in repo/, not in public/,
         not in the folded preview. A super admin sets them in Admin once; this is the only
         read, and the line above is the only gate. */
      const desk = await kvGet("spill_desk", []);
      return ok({ links: (Array.isArray(desk) ? desk : []).map((l) => ({ id: l.id, label: l.label, url: l.url })) });
    },
  },

  /* SUPER ONLY, and that is his rule of thumb rather than a guess: anything that can
     overwrite a roster, a file or a whole store stays with him until he says otherwise.
     Three rows, each a label and an address, and an empty label drops the row — which is how
     a link is removed without a delete button. */
  adminSaveSpillDesk: {
    tier: "super",
    async run({ body }) {
      const rows = Array.isArray(body && body.links) ? body.links : [];
      const clean = [];
      for (const [i, r] of rows.slice(0, 8).entries()) {
        const label = plain(r && r.label, 80);
        const url = String((r && r.url) || "").trim();
        if (!label) continue;
        if (!/^https:\/\//i.test(url)) {
          return no(fmt("srv:spill:desk-needs-https",
            "Unable to Save. Every address must begin with https://."));
        }
        /* A link's id is kept only in a shape that is safe wherever it is later written. Twin: the Mock's sdClean. */
        const sentId = r && r.id;
        clean.push({ id: typeof sentId === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(sentId) ? sentId : `d${i + 1}`, label, url });
      }
      /* the desk's links before the write, for Change History (AD4OCT-9) */
      const deskWas = (await kvGet("spill_desk", [])) || [];
      /* PLAT-C2 Build 2 — the same base, over the list as it stood. */
      if (body.base != null && body.base !== digest(deskWas)) {
        return no(fmt("srv:spill-desk:stale", "Unable to Save. Somebody else changed the desk links since you opened them. Reload and make your change again."));
      }
      await kvSet("spill_desk", clean);
      return ok({ links: clean, _log: { prev: { links: deskWas } } });
    },
  },

  noticeState: {
    tier: "user",
    async run({ session, body }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      /* THE CURRENT VERSION COMES FROM THE STORE, not from the build — L3-A. A director can
         mint one at runtime, and this action's whole job is to tell the screen which version it
         is asking somebody to agree to. Answering with the build's constant would ask them to
         agree to 1.0 while the router refuses them for not holding 1.1.

         W2A: `outstanding` is derived HERE rather than left to the caller — the comparison is
         one line and the client could do it, but then the rule "is this person up to date"
         would live on both sides of the wire and the side that decides whether to REFUSE is
         this one. It is now `noticeOutstandingFor()`, which reads and compares inside ONE
         doc-scoped call, so the two version strings this used to hold side by side can no
         longer come from two different documents. */
      return ok(await noticeOutstandingFor(session.u, doc.id));
    },
  },

  acceptNotice: {
    tier: "user",
    async run({ session, req, body }) {
      /* NOTHING FROM `body` EXCEPT WHICH DOCUMENT, and that is checked against the published
         registry before it goes anywhere near the INSERT (W2A). Not the version, not the hash,
         not the assent method. What is written comes from the build-time derivation
         (netlify/lib/builtin-notice.mjs) and from the request's own headers, so a caller can
         choose neither what they are agreeing to nor what the record says they agreed to — only
         WHICH of the documents this build published they are answering about.

         AN UNKNOWN ID IS REFUSED, NOT DEFAULTED. Filing the row under the privacy notice because
         the named document does not exist would be the worst available answer: the member would
         be told they had agreed to something, the row would name something else, and the table
         is append-only so it could never be put right.

         NOT IDEMPOTENT, ON PURPOSE. Agreeing twice writes two rows. The table is append-only at
         the database (migration 008_acceptance), so "already accepted, do nothing" would have
         to be a read-then-skip in here — and a guard that silently discards a real assent event
         is a guard that makes the record less complete than the truth. Two rows is the honest
         answer to somebody who pressed the button twice. */
      const ip = req && req.headers && req.headers.get
        ? (req.headers.get("x-nf-client-connection-ip")
           || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "")
        : "";
      const ua = req && req.headers && req.headers.get ? (req.headers.get("user-agent") || "") : "";
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      /* `shown` is the only other thing read from the body: the version and hash the page loaded. It chooses
         nothing that is written; it can only stop the write when the words have moved since the page loaded. */
      const sh = body && body.shown && typeof body.shown === "object" && !Array.isArray(body.shown)
        ? { version: String(body.shown.version || "").slice(0, 20), sha256: String(body.shown.sha256 || "").slice(0, 64) } : null;
      const written = await recordAcceptance({ username: session.u, ip, userAgent: ua, docId: doc.id, shown: sh });
      if (written.stale) {
        return { ok: false, stale: true, docId: doc.id, version: written.version, sha256: written.sha256,
                 error: fmt("srv:notice:stale", "Unable to Save. These words changed while the page was open. Reload the page to read the current version.") };
      }
      /* An agreement to the Badger SPILL AI Policy reaches Badger SPILL with its next sync (spillAiPolicy, contract §12). */
      if (doc.id === SPILL_POLICY_DOC) await movedForSpill(session.u);
      /* The same shape noticeState answers with, so the screen can replace its state from
         either reply rather than carrying two parsers. `written.version` is what the store said
         was current at the moment the row was written, so this is self-consistent even if a
         director minted a version between the screen loading and the button being pressed. */
      /* A signature can complete a derived requirement (completeFrom) — a verified completion. */
      const rewards = await trainingRewardsAfter(session.u);
      return ok({ docId: doc.id, version: written.version, accepted: written.version,
                  acceptedAt: written.acceptedAt, outstanding: false, rewards });
    },
  },

  /* ----- L3-A · the notice's text, served live -----
     ONE SERVING SEAM. A live edit is worthless if members still read the copy the CDN was built
     with, so this is where the words come from and `repo/modules/legal.json` becomes the seed
     and the fallback rather than the source of truth.

     TIER `public`, AND IT LEAKS NOTHING. This exact document is already served publicly from
     the CDN — `public/modules/legal.json` is on the allowlist, `#/module/legal` renders signed
     out, and ops/_probe_publiclegal.mjs proves both. A `user` tier here would make the legal
     page unreadable to the signed-out visitor it exists for, which is the one thing this route
     may not do.

     IT IS EXEMPT FROM THE ACCEPTANCE GATE BY STRUCTURE, NEVER BY NAME. The router's check runs
     inside `if (route.tier !== "public")`, so a public action never reaches it. Adding this to
     PRE_ACCEPTANCE_OK would say nothing and would suggest to the next reader that removing it
     would do something — the same argument that keeps `login` and `resume` off that list.

     ----- W2A · AND THAT PUBLIC TIER IS EXACTLY WHY THIS ONE DOES NOT SERVE EVERY DOCUMENT -----
     The optional `docId` is honoured, and an unknown id is refused, like the two actions above.
     But a document the build did NOT publish to the CDN is refused as well, and the reason is
     this action's own tier: `public` means no session, and answering with a members-only
     document's text here would put it on an unauthenticated URL — undoing, in one line, the
     decision that kept it off the CDN in the first place. The tier of this action and the
     publishing tier of the document are therefore decided by ONE fact, `cdn` in the generated
     registry, so the two cannot drift apart.

     WHAT THAT LEAVES FOR WAVE2-B, said here rather than left to be discovered: the AI policy's
     BODY has no signed-in serving path yet. Every other piece is built — the registry carries
     the body, `noticeState`/`acceptNotice` take the id, and the acceptance records correctly.
     A members-only way to read the words is the screen's own to build, and the honest options
     are a `user`-tier serving seam or reusing `moduleContent` (which would mean adding
     `ai-policy` to GATED_MODULES in ops/publish.mjs, a file W2A was not allowed to edit). It is
     raised in ops/sdd/WAVE2-A-report.yml rather than guessed at here. */
  noticeDoc: {
    tier: "public",
    /* Answered quietly (burn hunt round 2, 11 December 2026): the signed-out
       legal page reads this on load, and the current version changes only by
       a save, which spoils the note — so the version a page is shown is
       still the version in force. Only a served document is noted; refusals
       stay live and counted. Public by design, so no key. */
    async quiet({ body, deploy, token }) {
      const doc = noticeDocFromBody(body);
      if (!doc || !doc.cdn) return null;
      const mark = await cleanMark("notice-doc", doc.id, deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ body, quiet }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      if (!doc.cdn) {
        return no(`"${doc.id}" is not a document this address serves. It is published to members ` +
                  `who are signed in, and this request carries no session.`);
      }
      const cur = await currentNotice(doc.id);
      const reply = ok({ docId: cur.docId, version: cur.version, sha256: cur.sha256, body: cur.body });
      if (quiet && quiet.token !== undefined) {
        await markClean("notice-doc", doc.id, quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },

  /* ----- L3-A · editing the notice -----
     Three admin actions. The screen that drives them is L3-B; these are the store's edge. */

  /* C5-2, 7 August 2026 — THE THREE-WAY MERGE. This used to REPLACE the stored document
     wholesale with whatever the saving pane's own snapshot held (readNoticeForm() in
     repo/assets/js/app.js, reconstructed from NOTICE_EDIT.doc — loaded once when the pane
     opened, never refreshed) — so a second director, saving from a pane that never saw the
     first director's edit, silently reverted it. Full reproduction: ops/sdd/P1-A4-report.yml
     demonstration (b).
     (CORRECTED 16 September 2026, EDIT-3: this named ops/_probe_termsrevert.mjs beside it, which
     does not exist in this tree; nor does the report. ops/p24_listrevert.mjs is NOT a
     replacement for it HERE — it drives two editors over the flat override buckets and the
     three editable lists, and knows nothing about a notice document. Nothing in this tree
     re-runs C5-2's own reproduction today.)

     Nicholas's ruling (7 Aug 2026), matched here and not redesigned: keep both people's work;
     stop only on a REAL clash on the SAME field. Unlike adminSaveOverrides (C5-1), a notice is
     a STRUCTURED document — sections/terms are arrays of {id, tone, h, html} — so the merge
     runs per LEAF FIELD inside each entry, keyed by that entry's own stable `id`, never by
     array position (the same fault class as the master prompt's Cause 5/C1). See
     netlify/lib/merge.mjs's mergeNoticeDoc() for the merge itself, the four-way per-field rule
     and why no digest is needed here: the base is not a fingerprint, it is a REVISION THE
     SERVER ALREADY HAS IN FULL, named by the whole-document text_sha256 the pane has tracked
     since it opened (or since its own last save — requirement 7 closes the stale-snapshot
     loop by returning that same sha in every reply, see `sha256` below). */
  /* ================= B2, 9 August 2026 · DOC-SCOPED, ALL FIVE =================
     N-2 from the queue: `adminNoticeStatus` and `adminNoticeCsv` were hard-wired to the privacy
     notice and answered about it even when asked about `ai-use` — a WRONG answer, worse than no
     answer, and `adminSaveNotice` took no docId at all so the editor could reach the privacy
     notice only. Every one of the five below now takes an optional `docId`, resolved the one way
     `noticeDoc` already resolves it — `noticeDocFromBody()`, above — and DEFAULTS TO "legal" when
     absent, so every caller that existed before this change keeps its exact behaviour unedited.
     An id the build did not publish is REFUSED, in words, never a silent fall-back to the privacy
     notice — falling back would be the exact wrong-answer defect N-2 names, just moved one level
     up. Tiers are unchanged; all five stay `admin`.
     (28 November 2026: a sixth action joins the set — `adminPublishNoticeVersion`, the
     deliberate mint, directly under `adminSaveNotice` below — also `admin`, resolved
     through the same `noticeDocFromBody()`.) */
  adminSaveNotice: {
    tier: "admin",
    /* THE ORDINARY SAVE. runNoticeSave() above carries the shared front half;
       netlify/lib/notice.mjs's saveNotice() carries the write: the current version's
       row edited in place, no new version, nobody asked to agree again. Since the
       ruling of 28 November 2026 this action takes no `material` — a client that
       still sends the field has it ignored, because the field named a question this
       action no longer asks. */
    async run({ body, session }) {
      return runNoticeSave(body, session, false);
    },
  },

  /* THE EXPLICIT ACT. Publish as New Version is a separate action, not a flag on the
     save, so the wire carries the person's intent in the address they called rather
     than in a field a caller could set by accident — the same reason the old switch
     had no default, carried one step further: there is no longer a switch to
     default. Only this action mints a version, and only a minted version asks
     members to agree again (Nicholas's ruling, 28 November 2026). */
  adminPublishNoticeVersion: {
    tier: "admin",
    async run({ body, session }) {
      return runNoticeSave(body, session, true);
    },
  },

  adminNoticeVersions: {
    tier: "admin",
    async run({ body }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      /* NO BODIES. A history list draws dates and notes; pulling eleven kilobytes per row to
         render them would be the resource list's old mistake. The text of any one of them is a
         single hash lookup away — `adminNoticeVersion` below. */
      const rows = await noticeVersionRows(doc.id);
      return ok({ docId: doc.id, current: await currentNoticeVersion(doc.id), rows });
    },
  },

  adminNoticeVersion: {
    tier: "admin",
    async run({ body }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      /* THE FUNCTION THAT MAKES AN ACCEPTANCE ROW MEAN SOMETHING. A row carries `text_sha256`;
         this turns that digest back into the words. Without it the record can only ever be
         checked against a text somebody already has, which is not the same as being able to
         produce one.
         B2 · doc-scoped: the digest is only unique WITHIN a document (UNIQUE (doc_id,
         text_sha256), migration 009), so resolving it without the document could, once a second
         document existed, return the wrong one's text for a hash that happened to collide across
         documents. It cannot: `noticeVersionByHash` is handed doc.id and looks inside that
         document alone. */
      const hash = String(body.sha256 || "");
      if (!hash) return no("Name the version to open, by its fingerprint.");
      const row = await noticeVersionByHash(hash, doc.id);
      if (!row) return no("No version of the notice with that fingerprint has been stored.");
      return ok({ docId: doc.id, version: row.version, sha256: row.sha256, body: row.body, mintedAt: row.mintedAt });
    },
  },

  /* ================= L3-B · the director's view =================
     Two actions, both READ-ONLY, and that is a property worth stating rather than noticing.
     Neither runs a modifying statement, so neither can produce an edit-log row — which is what
     keeps iron rule 9 true here. Opening this screen leaves no trace of who opened it, how
     often, or how long they looked; the only thing recorded anywhere is the ACT a member
     performed when they agreed, which L2 already writes. */

  adminNoticeStatus: {
    tier: "admin",
    async run({ body }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      const cur = await currentNotice(doc.id);
      /* THE DENOMINATOR IS ACTIVE PEOPLE, following the precedent already in this codebase
         (`WHERE active = TRUE` — adminSetTier in netlify/actions/people.mjs, and the directory
         above). A departure is `active = FALSE`, never a deletion, and somebody who has left is
         not outstanding: counting them would grow a permanent, unclosable gap and the number
         would stop being believed. The screen states the denominator in words so nobody has to
         guess what "41" counts. The FILE is the honest counterweight — it carries the inactive
         too, marked, so it cannot be mistaken for a complete roster. */
      const people = await sql`
        SELECT username, name, tier FROM people WHERE active = TRUE ORDER BY username`;
      const held = await acceptanceIndex(doc.id);

      const outstanding = [];
      const acceptedRows = [];
      for (const p of people) {
        const who = String(p.username);
        const row = held.get(who);
        const shown = shownName(p.name || who.split("@")[0]);
        /* B2 · BOTH SIDES ARE ALREADY SCOPED TO `doc.id` BEFORE THEY REACH accepts() — `held`
           by acceptanceIndex(doc.id) above, `cur` by currentNotice(doc.id). accepts() itself
           treats a bare version string as belonging to the privacy notice (see its own header,
           netlify/lib/notice.mjs) precisely so `netlify/functions/api.mjs`'s gate — which
           cannot be edited and must keep comparing two bare strings — is unchanged; that
           reading is harmless here only because neither side was ever allowed to be the WRONG
           document's row in the first place. Do not "simplify" this by handing it a
           currentNoticeVersion() call with no docId — that would silently go back to comparing
           against the privacy notice for every document. */
        if (row && accepts(row.version, cur.version)) {
          acceptedRows.push({ username: who, name: shown, version: row.version,
                              acceptedAt: row.acceptedAt, sha256: row.sha256 });
        } else {
          /* NO STATUS CHROME AND NO RANKING. What travels to the screen is a name and a tier —
             no pill, no colour, no "days waiting", no ordering by when somebody agreed. The
             list is people who have not agreed yet, in roster order, and nothing about it
             compares one person with another. */
          outstanding.push({ username: who, name: shown, tier: String(p.tier || "member") });
        }
      }
      /* Newest first: "when" is a fact about an act somebody performed, and the most recent
         agreements are the ones a director is reading this screen to see. */
      acceptedRows.sort((a, b) => String(b.acceptedAt).localeCompare(String(a.acceptedAt)));
      outstanding.sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)));

      return ok({
        docId: doc.id, version: cur.version, sha256: cur.sha256,
        total: people.length, accepted: acceptedRows.length,
        outstanding, acceptedRows,
        versionWarning: await noticeVersionWarning(doc.id),
        /* B3 · WHAT THE SUPER-ADMIN ADOPT CONTROL NEEDS TO SAY SOMETHING TRUE BEFORE IT IS
           PRESSED, rather than only discovering "there is nothing to adopt" after a click and a
           refusal. `builtVersion` is the version THIS DEPLOY shipped (doc.version, from the
           registry, not from the store); `canAdopt` is exactly adminAdoptShippedNotice's own
           pre-check, read here rather than duplicated with different wording. */
        builtVersion: doc.version,
        canAdopt: compareVersions(doc.version, cur.version) > 0,
      });
    },
  },

  adminNoticeCsv: {
    tier: "admin",
    async run({ body }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      const cur = await currentNotice(doc.id);
      /* EVERY PERSON, INACTIVE INCLUDED AND MARKED — adminTrainingCsv's own shape, and its
         reasoning applies here more strongly. A consent record is a record of what happened;
         leaving somebody out because they have since left turns the file into a claim that
         they never agreed. `active` is a column, so anyone who wants only current members
         filters it — and the count on the screen, which does not include them, is reproducible
         from this file rather than contradicted by it. */
      const people = await sql`SELECT username, name, tier, active FROM people ORDER BY username`;
      const held = await acceptanceIndex(doc.id);
      const rows = people.map((p) => {
        const who = String(p.username);
        const row = held.get(who) || { version: "", sha256: "", acceptedAt: "" };
        return {
          username: who,
          name: rosterNameOf(p.name || who.split("@")[0]) || shownName(p.name || ""),
          active: p.active ? "yes" : "no",
          tier: String(p.tier || "member"),
          accepted: accepts(row.version, cur.version) ? "yes" : "no",
          versionAccepted: row.version,
          acceptedAt: row.acceptedAt,
          /* THE HASH IS WHAT MAKES THE ROW AUDITABLE. A version number says which document was
             agreed to by name; the digest says which BYTES, and adminNoticeVersion turns it
             back into the words. A row without it is a claim; a row with it is evidence. */
          textSha256: row.sha256,
        };
      });
      const cols = ["username", "name", "active", "tier", "accepted",
                    "versionAccepted", "acceptedAt", "textSha256"];
      /* THE SHARED WRITER — netlify/lib/csv.mjs, the same toCsv events.mjs and training.mjs
         use. Not the bespoke quoter in editlog.mjs: two quoters that disagree about a cell
         containing a comma produce a file that reads as the parser being broken, which is the
         exact failure csv.mjs was written to end.
         B2 · THE FILENAME NAMES THE DOCUMENT, so two downloads in the same Downloads folder are
         told apart — but the PRIVACY NOTICE'S OWN FILENAME IS UNCHANGED: ops/_probe_notice_admin.
         mjs:166 asserts the literal string "badger-supports-notice-acceptances.csv", and that
         probe is not on this task's files list to edit. Only a document that is not the default
         gets a suffix. */
      /* AUD-001 — who has agreed to what, for everybody, as a file. The row says which
         document and how many people; the consent record itself never enters the log. */
      return ok({ docId: doc.id,
                  filename: doc.id === NOTICE_DOC_ID
                    ? "badger-supports-notice-acceptances.csv"
                    : `badger-supports-notice-acceptances-${doc.id}.csv`,
                  csv: toCsv(cols, rows), rows: rows.length, people: people.length,
                  version: cur.version,
                  _log: { export: true, target: doc.id,
                          summary: `${rows.length} people, ${doc.id} version ${cur.version}`,
                          next: { rows: rows.length, docId: doc.id, version: cur.version } } });
    },
  },

  /* ================= B4, 9 August 2026 · THE WORDING, AS A SPREADSHEET =================
     His ruling, asked as its own question 11 August 2026: "A spreadsheet, with a change
     preview." One row per piece of the document — NOT the acceptances, which is what
     `adminNoticeCsv` above already exports and continues to export unchanged. Two different
     files, two different buttons; B6's copy is what makes the difference obvious on screen. */
  adminNoticeDocCsv: {
    tier: "admin",
    async run({ body }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      const cur = await currentNotice(doc.id);
      let parsed;
      try { parsed = JSON.parse(cur.body); } catch (e) { parsed = null; }
      if (!parsed || typeof parsed !== "object") {
        return no(fmt("srv:notice:not-a-document-2", "The document could not be read as the document it should be — nothing was exported."));
      }
      /* THE LEAVES COME FROM merge.mjs, THE SAME CODE THE MERGE ITSELF WALKS — b4_do, verbatim:
         "never hand-list them." A leaf noticeDocRows() cannot see is a leaf mergeNoticeDoc()
         cannot see either, so the export and the three-way merge can never silently disagree
         about what the document is made of. */
      const rows = noticeDocRows(parsed);
      const cols = ["scope", "id", "field", "label", "text"];
      /* A UTF-8 BOM, FOR EXCEL. The document contains U+00B7, en dashes, em dashes and curly
         quotes, and Excel misreads them as Windows-1252 without a BOM to say otherwise. csv.mjs's
         own parseCsv() already strips a leading BOM on the way back in (csv.mjs:28,
         `.replace(/^﻿/, "")`), so the round trip stays symmetric — this is the one place
         that BOM is written, and this comment is why. */
      const BOM = "﻿";
      return ok({
        docId: doc.id,
        filename: `badger-supports-${doc.id}-wording.csv`,
        csv: BOM + toCsv(cols, rows),
        rows: rows.length,
        version: cur.version,
      });
    },
  },

  /* ================= B5, 9 August 2026 · UPLOAD IT BACK =================
     Shape copied from adminImportResources (above, "resources"): parse, validate, build a
     preview, and `if (!body.apply) return ok({ preview, applied: false })` — nothing is written
     on the preview call. The `only` array is the roster importer's own convention (netlify/
     actions/people.mjs's `adminImportPeople`) — absent means everything eligible, present means
     exactly those rows, named by their `scope:id:field` key rather than a username.

     THE REFUSAL RULE IS NON-NEGOTIABLE (the brief's own words). A bulk edit that silently
     degrades legal text whose bytes are hashed into every append-only acceptance row is the
     worst failure available here, and those rows cannot be repaired. So the import REFUSES any
     row whose `html` no longer parses to the SAME TAG SET as the value it would replace — same
     tags, same counts, same nesting order, a normalised SEQUENCE compared, never a string. A row
     that fails is refused BY ITSELF, named, with what changed about its markup; the rest of the
     file may still apply. Only the HEADER being wrong or the document id not matching refuses
     the whole file.

     THE MERGE IS THE EXISTING ONE, not a second one: the uploaded, repaired values are fed in as
     MINE, the stored document as THEIRS, the base the preview was built against as BASE — the
     same mergeNoticeDoc() adminSaveNotice uses, so a conflict here surfaces exactly as it does
     on screen, and a 90-row re-upload changed in three places applies exactly three. */
  adminNoticeDocImport: {
    tier: "admin",
    async run({ body, session }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));

      const raw = String(body.csv == null ? "" : body.csv);
      if (!raw.trim()) return no(fmt("srv:notice:nothing-to-read", "There is nothing to read in that file."));
      const parsedRows = parseNoticeCsv(raw);
      if (!parsedRows.length) return no(fmt("srv:notice:no-rows", "That file has no rows to read."));
      const head = headerOf(parsedRows);
      const need = ["scope", "id", "field", "text"];
      const missingCols = need.filter((c) => head.indexOf(c) === -1);
      /* WHOLE-FILE REFUSALS ARE THE ONLY KIND THAT REFUSE THE WHOLE FILE — b5's own rule. A
         header missing a column this format requires means the file cannot be read as this
         spreadsheet at all, which is different from any one row being wrong. `label` is not
         required here even though the export always writes it: it is for the reader alone and
         is never read back (b4_do), so a spreadsheet a person trimmed of that column still
         imports. */
      if (missingCols.length) {
        return no(`This does not read as the Privacy and Terms spreadsheet — it is missing the column${missingCols.length > 1 ? "s" : ""} ${missingCols.join(", ")}.`);
      }

      const cur = await currentNotice(doc.id);
      let theirsDoc; try { theirsDoc = JSON.parse(cur.body); } catch (e) { theirsDoc = null; }
      if (!theirsDoc || typeof theirsDoc !== "object") {
        return no(fmt("srv:notice:store-unreadable", "The stored document could not be read — nothing was imported."));
      }
      /* THE BASE. A client that tracked a preview's baseSha256 and echoes it back gets a real
         three-way merge against the revision it actually previewed from, exactly like the
         on-screen editor's own baseSha256 (adminSaveNotice, above). One that does not — the
         ordinary case for a first upload — merges against CURRENT, which is what makes preview
         and apply agree when nobody else has touched the document in between. */
      const baseSha = String(body.baseSha256 == null ? "" : body.baseSha256);
      const baseRev = baseSha ? await noticeVersionByHash(baseSha, doc.id) : null;
      let baseDoc = theirsDoc;
      if (baseSha) {
        if (!baseRev) return no(fmt("srv:notice:preview-too-old", "This preview is too old to apply safely — download the spreadsheet again and re-check it."));
        try { baseDoc = JSON.parse(baseRev.body); } catch (e) { baseDoc = theirsDoc; }
      }

      const leafKeys = noticeLeafKeys(baseDoc);
      const baseRowsByKey = new Map(noticeDocRows(baseDoc).map((r) => [r.scope + ":" + r.id + ":" + r.field, r]));
      const theirsRowsByKey = new Map(noticeDocRows(theirsDoc).map((r) => [r.scope + ":" + r.id + ":" + r.field, r]));

      const seenKeys = new Set();
      const refused = [];             // { key, scope, id, field, label, reason }
      const repairs = { apostrophe: [], entity: [], newline: [] };   // arrays of keys, named
      const surviving = [];           // { scope, id, field, label, text } — ready to feed to mine

      for (let i = 1; i < parsedRows.length; i++) {
        const read = cellReader(head, parsedRows[i]);
        const scope = read("scope").trim();
        const id = read("id").trim();
        const field = read("field").trim();
        const label = read("label").trim();
        /* NOT `read("text")` — cellReader() trims every value it returns (csv.mjs), which is
           right for an address column like `scope` or `id` and wrong for the WORDING itself:
           trimming it would be one more silent mangling on top of the ones this action already
           has to name. The address columns are trimmed on purpose, above; the text is read raw. */
        let text = String(parsedRows[i][head.indexOf("text")] == null ? "" : parsedRows[i][head.indexOf("text")]);
        const key = scope + ":" + id + ":" + field;
        if (seenKeys.has(key)) continue;               // a duplicated row names the same leaf twice; first wins
        seenKeys.add(key);

        if (!leafKeys.has(key)) {
          refused.push({ key, scope, id, field, label,
            reason: fmt("srv:notice:leaf-gone", "There is no such wording in this document any more — nothing here to change.") });
          continue;
        }
        const storedText = (theirsRowsByKey.get(key) || {}).text || "";

        /* EXCEL'S LEADING APOSTROPHE — and, since 28 August, this site's own: csvCell() puts
           one on any cell that would otherwise open a formula, so a heading beginning `=` is
           exported with one and arrives back here carrying it.

           THE RULE IS csvUncell()'s, and the list of characters with it — this used to carry
           its own narrower `[-=+@]`, which missed the leading tab and carriage return the
           export also guards. What stays here is the EXTRA condition only this importer can
           apply: it holds the stored text beside the uploaded one, so a heading that genuinely
           begins with an apostrophe is left exactly as uploaded rather than losing it. That is
           the residual csv.mjs declares, and this is the one door that does not pay it. */
        if (!storedText.startsWith("'")) {
          const stripped = csvUncell(text);
          if (stripped !== text) { text = stripped; repairs.apostrophe.push(key); }
        }

        /* ENTITY CONVERSION, BOTH DIRECTIONS. A spreadsheet program may double-encode an entity
           it re-saves (&amp; -> &amp;amp;) or decode one when it opens the file (&amp; -> a bare
           &) — collapse the first, then re-escape any bare & that is not already the start of a
           recognised entity, which repairs the second without touching an entity that was
           already correct. */
        {
          const before = text;
          text = text.replace(/&amp;(amp|lt|gt|quot|#39|#x27);/gi, "&$1;");
          text = text.replace(/&amp;(amp|lt|gt|quot|#39|#x27);/gi, "&$1;");
          text = text.replace(/&(?!amp;|lt;|gt;|quot;|#39;|#x27;|#\d+;)/g, "&amp;");
          if (text !== before) repairs.entity.push(key);
        }

        /* NEWLINE REFLOW INSIDE A QUOTED CELL. csv.mjs's own parseCsv() already normalises
           \r\n and lone \r to \n unconditionally, before it tokenises anything (csv.mjs:28) —
           so by the time `text` reaches here Excel's CRLF has always already been reflowed.
           This still NAMES the rows it happened in, without a second CSV parser: parsing the
           SAME raw text again with every literal \r first swapped for a sentinel character
           (so parseCsv's own \r-normalising regex has nothing left to match) reveals, by
           comparing the two parses cell for cell, exactly which cells originally carried one. */
        // (newline detection runs once for the whole file, below, and merges into `repairs.newline`)

        surviving.push({ scope, id, field, label, key, text, storedText });
      }

      /* THE NEWLINE DETECTOR — one pass, reusing parseCsv() itself rather than a second parser
         (b4_do's own rule extends naturally to b5: one CSV reader for the whole backend). A
         private-use sentinel has no other meaning in this pipeline and is discarded the moment
         this loop ends. */
      {
        const sentinelText = raw.replace(/\r/g, "");
        const sentinelRows = parseNoticeCsv(sentinelText);
        const sHead = headerOf(sentinelRows);
        for (let i = 1; i < Math.min(parsedRows.length, sentinelRows.length); i++) {
          const sRead = cellReader(sHead, sentinelRows[i]);
          const sText = String(sentinelRows[i][sHead.indexOf("text")] == null ? "" : sentinelRows[i][sHead.indexOf("text")]);
          if (sText.indexOf("") === -1) continue;
          const key = sRead("scope").trim() + ":" + sRead("id").trim() + ":" + sRead("field").trim();
          if (repairs.newline.indexOf(key) === -1) repairs.newline.push(key);
        }
      }

      /* THE TAG-SET REFUSAL, ON THE REPAIRED TEXT, BEFORE SANITIZING. Comparing pre-sanitize
         catches a structural change the sanitiser would otherwise absorb silently — a wrapper
         div added while editing text in a spreadsheet, say — which is exactly the "changing the
         list structure" this spreadsheet is not for (b5's own plain-English rule). Only `html`
         leaves carry markup; a heading or a top-level field is plain text and has no tag set to
         compare. */
      const changes = [];              // { scope, id, field, label, oldText, newText } — for the preview table
      const applyPool = [];            // rows that passed every check, candidates for `only`
      for (const row of surviving) {
        if (row.field === "html") {
          const oldTags = tagSequence(row.storedText);
          const newTags = tagSequence(row.text);
          if (oldTags.join(",") !== newTags.join(",")) {
            refused.push({ key: row.key, scope: row.scope, id: row.id, field: row.field, label: row.label,
              reason: `The formatting changed shape — it had ${oldTags.length ? oldTags.join(", ") : "no tags"}, `
                    + `the upload has ${newTags.length ? newTags.join(", ") : "no tags"}. Change the wording in `
                    + `the editor on the page, not the bold, the links or the list structure here.` });
            continue;
          }
        }
        applyPool.push(row);
        if (row.text !== row.storedText) {
          changes.push({ scope: row.scope, id: row.id, field: row.field, label: row.label,
                          oldText: row.storedText, newText: row.text });
        }
      }

      /* THE LEAF THE FILE NEVER MENTIONED. A count cannot see a truncated upload that happens to
         read as "no changes" — this can, because it is asked about the ADDRESS SET, not about
         what changed. Named with the same human label the export itself used. */
      const missingLeaves = [...leafKeys].filter((k) => !seenKeys.has(k)).map((k) => {
        const r = baseRowsByKey.get(k);
        return { key: k, label: r ? r.label : k };
      });

      const preview = {
        changes, refused, repairs, missingLeaves,
        total: surviving.length + refused.length,
        changedCount: changes.length,
        refusedCount: refused.length,
      };
      if (!body.apply) return ok({ docId: doc.id, preview, applied: false });

      /* APPLYING IS AN ORDINARY SAVE — there is no `material` answer here any more, and a
         `material` key in the body is ignored rather than read. Until 3 December 2026 this
         press asked the person to classify the change and routed the answer to the mint;
         Nicholas's ruling that day closed that door: the spreadsheet path follows the same
         rule as the on-screen editor's ordinary save, and the only press that asks members
         to agree again is Publish as New Version, on screen, pressed on purpose. Imported
         words can be published afterwards exactly like hand-typed ones. */
      const only = Array.isArray(body.only)
        ? new Set(body.only.map((k) => String(k || "").trim()).filter(Boolean))
        : null;

      /* MINE IS BASE, WITH EXACTLY THE TICKED SURVIVING ROWS PATCHED IN. Every leaf `only`
         excludes — or every leaf the file never touched at all — stays identical to BASE, so
         mergeLeaf's own first rule ("mine equals base, take theirs") leaves it exactly as
         currently stored; this is what makes "a 90-row re-upload changed in three places
         applies exactly three" true here as well as in the on-screen editor. */
      const mineDoc = JSON.parse(JSON.stringify(baseDoc));
      let appliedCount = 0;
      for (const row of applyPool) {
        if (only && !only.has(row.key)) continue;
        if (!setLeafValue(mineDoc, row.scope, row.id, row.field, row.text)) continue;
        appliedCount++;
      }

      /* THE SAME SANITISER EVERY HAND EDIT GOES THROUGH, ONE TIME, OVER THE WHOLE DOCUMENT —
         B1's allow-list runs here exactly as it does for a paste in the on-screen editor, so an
         uploaded row cannot carry anything a hand edit could not. */
      const clean = sanitizeNoticeBody(JSON.stringify(mineDoc));
      let mineClean; try { mineClean = JSON.parse(clean.body); } catch (e) { mineClean = mineDoc; }

      const merge = mergeNoticeDoc(baseDoc, theirsDoc, mineClean);
      const mergedText = JSON.stringify(merge.merged);

      /* THE ON-SCREEN EDITOR'S ORDINARY SAVE, THE SAME FUNCTION — b5_after_apply, verbatim:
         "do not add a second write path." saveNotice() edits the current version in place:
         no new version, nobody asked to agree again, and words matching an older stored
         revision move the pointer to it exactly as the editor's own save does, so the two
         paths cannot disagree about what a save did. The edit log records it exactly as a
         hand edit would, because it IS the same function. publishNoticeVersion() is not
         reachable from here at all (3 December 2026). */
      const res = await saveNotice({
        body: mergedText,
        note: body.note || fmt("srv:notice:imported-default", "Imported from the wording spreadsheet"),
        by: (session && session.u) || "",
        docId: doc.id,
      });

      /* `applied` (boolean) MATCHES adminImportResources'S OWN WORD FOR "was this written" —
         the same key, the same meaning, on the same preview/apply shape. The merge's OWN list of
         which leaves it actually changed is a different thing and needs a different name so the
         two cannot collide in this one object: `mergeApplied`, matching `conflicts` beside it. */
      return ok({
        docId: doc.id, preview, applied: true, appliedCount, skipped: applyPool.length - appliedCount,
        version: res.version, sha256: res.sha256, minted: res.minted, unchanged: res.unchanged,
        storedAs: res.storedAs || "", stripped: clean.stripped, body: mergedText,
        mergeApplied: merge.applied, conflicts: merge.conflicts,
      });
    },
  },

  /* ================= B3, 9 August 2026 · A SHIPPED DOCUMENT CAN BECOME THE LIVE ONE =========
     LEGAL-A found this and it is why 2.0 would otherwise ship dead: currentNotice() only seeds
     the built-in document when the store is COMPLETELY empty (notice.mjs:509-510), and the real
     database has sign-ins — it is never empty. Forcing 2.0 through the ordinary admin Save would
     be WORSE than doing nothing (see notice.mjs's own seedBuiltIn() comment for why: every 1.0 id
     would look like a deliberate delete to the per-field merge). This action is the missing
     control: it calls seedBuiltIn(doc.id) DIRECTLY, the one existing function built for exactly
     this, bypassing only the empty-store gate — no new SQL, no migration. Super admin only,
     because there is no more consequential a button on the site: it moves what every member is
     shown, and re-prompts every one of them the next time they sign in. */
  adminAdoptShippedNotice: {
    tier: "super",
    async run({ body, session }) {
      const doc = noticeDocFromBody(body);
      if (!doc) return no(noticeDocRefusal(body));
      const before = await currentNotice(doc.id);
      /* THE REFUSAL COMPARES AGAINST WHAT IS ACTUALLY CURRENT (before.version) — NOT against
         highestMintedVersion(), which seedBuiltIn() itself checks internally for a narrower
         reason (never inserting a row BEHIND the highest one ever minted). Those two are not
         always the same version once a C5-2 pointer has ever moved current to an older,
         still-existing revision, and "is there anything to adopt" has to mean "is the shipped
         text newer than what people are being shown", not "newer than the highest number this
         table has ever seen". */
      if (compareVersions(doc.version, before.version) <= 0) {
        return no(noticeNothingToAdoptMessage(doc.version, before.version, doc.id));
      }
      const wrote = await seedBuiltIn(doc.id);
      if (!wrote) {
        /* seedBuiltIn()'s OWN guard refused — it can only do that for a reason this action's own
           check above did not already rule out: docId is right, doc.version is newer than
           `before.version`, and yet the built-in is behind the HIGHEST version ever minted (an
           already-superseded shipped version, older than something a director minted at runtime
           after this build was cut). Named honestly rather than reported as success. */
        return no(noticeNothingToAdoptMessage(doc.version, before.version, doc.id));
      }
      const after = await currentNotice(doc.id);
      return ok({ docId: doc.id, before: before.version, version: after.version, sha256: after.sha256 });
    },
  },

  /* ----- progress ----- */

  /* S3 — the same refusal on both doors, from one predicate.
     `complete` and `uncomplete` write `<moduleId>:<itemId>`, so `moduleId: "req"` writes a
     training requirement's key — the one `saveProgress` below has always refused, for a reason
     its own comment states. The rule now lives in netlify/lib/progress.mjs and is asked here as
     well, rather than being written out twice and drifting once. */
  complete: {
    tier: "user",
    async run({ body, session }) {
      if (!body.moduleId || !body.itemId) return no("Missing item.");
      if (reservedProgressKey(body.moduleId)) return no(MSG_NOT_A_MODULE_ITEM);
      /* TRAINING-GATE, 14 November 2026 — TWO KEYS THIS DOOR NO LONGER WRITES, both asked
         of the one predicate pair in netlify/lib/progress.mjs, as the reserved namespace
         above is. A Quick Check's item is recorded by `quizCheck` after the server has
         graded the member's answers; a tick here would be the member's word for a pass
         nobody checked, which is the bypass the training-gate audit proved end to end.
         A track's acknowledgement is writable only once every other item of its track
         stands on the member's own record — the same walk `completeRequirement` asks
         for, asked at the door that writes the signature-shaped row, so a typed name
         cannot be banked before the walk it signs for. */
      const itemKey = `${body.moduleId}:${body.itemId}`;
      if (quizProgressKey(itemKey)) {
        return no(fmt("srv:progress:quiz-is-answered", "Unable to Save. A Quick Check is recorded by answering its questions."));
      }
      const ackTrack = ackProgressKey(itemKey);
      if (ackTrack) {
        const have = new Set(await itemsFor(session.u));
        if (walkItemsExceptAck(ackTrack).some((k) => !have.has(k))) {
          return no(fmt("srv:progress:ack-comes-last", "Unable to Save. The acknowledgment is recorded after the rest of the training is finished."));
        }
      }
      /* The action name carries the intent, not the `done` field. This action and the Mock both
         hardcode it from the case, and the Skills Guide relies on that by sending
         action:"complete" with done:false to un-tick — which writes true in both halves
         today. Kept identical rather than quietly fixed: changing it here alone would make
         the live site behave differently from the preview, which is the divergence this
         project keeps paying for. Raised in the state file instead. */
      /* The acknowledgement carries a typed name. Every other item sends nothing and stores
         nothing, so this is one optional field rather than a second action. */
      await setItem(session.u, itemKey, true,
                    undefined, body.note == null ? null : String(body.note));
      /* The last item of a module finishes it: a verified completion pays its training reward. */
      const rewards = await trainingRewardsAfter(session.u);
      return ok({ rewards });
    },
  },

  uncomplete: {
    tier: "user",
    async run({ body, session }) {
      if (!body.moduleId || !body.itemId) return no("Missing item.");
      /* BOTH DIRECTIONS. An un-tick of `req:<id>` is a write to the same guarded key, and a
         guard that only refuses the tick leaves the door open half the time. */
      if (reservedProgressKey(body.moduleId)) return no(MSG_NOT_A_MODULE_ITEM);
      await setItem(session.u, `${body.moduleId}:${body.itemId}`, false);
      return ok();
    },
  },

  /* Q21 — a sitting's worth of ticks, in one request instead of one per tick.
   *
   * Nicholas's design, 1 August 2026: only talk to the server when somebody ENTERS or LEAVES
   * the training area. The browser holds each tick the instant it happens, so nothing waits on
   * the network and nothing is lost if the laptop shuts; this is where the held batch lands.
   *
   * IT CANNOT WRITE A REQUIREMENT. Keys are forced into `<moduleId>:<itemId>` shape here and a
   * `req:` key is refused, because `completeRequirement` carries a guard — you may not tick a
   * module-backed requirement without having walked the module — and a batch endpoint that
   * accepted arbitrary keys would be a way around it. That guard was enforced by the browser
   * alone once already on this project, and the fix cost a session. The refusal is COUNTED and
   * RETURNED rather than skipped, because a write path that drops part of its input and still
   * answers ok is how somebody loses work and blames the site.
   *
   * The cap is a runaway guard, not a limit anybody can reach: the longest module has nowhere
   * near 500 items, and a client sending more than that has a loop, not a learner. */
  saveProgress: {
    tier: "user",
    async run({ body, session }) {
      const raw = Array.isArray(body.items) ? body.items : [];
      if (raw.length > 500) return no("That is more progress than one sitting can hold. Reload the page and try again.");

      const good = [], refused = [];
      for (const it of raw) {
        const moduleId = String((it && it.moduleId) || "").trim();
        const itemId = String((it && it.itemId) || "").trim();
        /* `req` and nothing else. A colon inside moduleId is LEGITIMATE and load-bearing: a
           compliance section arrives as moduleId "compliance:<module>", and the key splits at
           the FIRST colon, so it stores under module_id "compliance" with the rest as the item.
           An earlier draft of this refused any colon and would have silently stopped every
           training section from saving — caught by running it, not by reading it. */
        if (!moduleId || !itemId || reservedProgressKey(moduleId)) { refused.push(it); continue; }
        good.push({ key: `${moduleId}:${itemId}`, done: !!(it && it.done) });
      }

      /* TRAINING-GATE, 14 November 2026 — THE SAME TWO KEYS `complete` REFUSES, refused
         here and counted the same way, because a batch door that wrote them would be the
         same bypass with more items in it. Only a tick (done) is gated; an un-tick banks
         nothing. A Quick Check's row is written by `quizCheck` alone, after grading. An
         acknowledgement is written only when the rest of its track stands — on the
         member's record already, or elsewhere in this same batch, which is how the
         honest sitting that finishes a track and signs in one flush arrives. A check
         tick riding in the batch does NOT count towards that coverage: it is refused
         just above, so it is not standing when the acknowledgement is asked about. */
      const standing = new Set(await itemsFor(session.u));
      const kept = [];
      for (const g of good) {
        if (g.done && quizProgressKey(g.key)) { refused.push(g); continue; }
        kept.push(g);
        if (g.done) standing.add(g.key);
      }
      const batch = [];
      for (const g of kept) {
        const ackTrack = g.done ? ackProgressKey(g.key) : null;
        if (ackTrack && walkItemsExceptAck(ackTrack).some((k) => !standing.has(k))) { refused.push(g); continue; }
        batch.push(g);
      }

      const written = await setItems(session.u, batch);
      const rewards = await trainingRewardsAfter(session.u);
      return ok({ written, refused: refused.length, items: await itemsFor(session.u), rewards });
    },
  },

  /* ----- preferences: stated, never observed ----- */

  /* ONE FIELD, YOUR OWN ROW. His ruling, 15 September 2026: a member writes their own
     biography. Everything else on the roster stays director-only, so this is not a widening of
     `adminSavePerson` — it is a second, much smaller door.
     THE ROW IS CHOSEN BY THE SESSION AND NEVER BY THE BODY. There is no `username` parameter to
     get wrong: `session.u` is the only address this can write to, which is the whole of the
     guard and the reason it can be tier `user` at all.
     PLAIN TEXT, through the same plainOnly() every other member-visible stored string goes
     through — R-12's reasoning applies unchanged: the biography is printed through esc(), so a
     `<strong>` would be stored and then shown as the letters. 4000 characters is the textarea's
     own maxlength; the cap is repeated here because a client cap is not a limit.
     Twin: the `saveMyBio` branch in the Mock in repo/assets/js/app.js, above the admin guard. */
  saveMyBio: {
    tier: "user",
    async run({ body, session }) {
      const bio = plainOnly(String(body.bio == null ? "" : body.bio)).trim().slice(0, 4000);
      const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
      if (!rows.length) return no("No matching account.");
      const was = rows[0].profile || {}, profile = { ...was };
      if (bio) profile.bio = bio; else delete profile.bio;
      /* Only `bio` is written, and only while it still holds what was read (writeProfilePatch, netlify/actions/people.mjs,
         reached at call time because people.mjs imports this file), so an overlapping save to any other field keeps. */
      const { writeProfilePatch, rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      const refused = await writeProfilePatch(session.u, was, profile);
      rigWrote();
      if (refused) return no(refused);
      return ok({ bio });
    },
  },

  /* AM7-16 — A MEMBER'S OWN PROFILE LINKS: Instagram and LinkedIn, their own row only (no username parameter, as
     saveMyBio), each checked by socialUrlOf and stored as the profile's own address; an empty one clears it. The time is
     kept (`linksSelfAt`) so a later roster import never writes over what the member set (adminImportPeople).
     Twin: the `saveMyLinks` branch in the Mock, beside saveMyBio's. */
  saveMyLinks: {
    tier: "user",
    async run({ body, session }) {
      const out = {};
      for (const k of ["instagram", "linkedin"]) {
        if (!body || !(k in body)) continue;
        const raw = String(body[k] == null ? "" : body[k]).trim();
        const url = raw ? socialUrlOf(k, raw) : "";
        if (raw && !url) return no(k === "instagram" ? fmt("srv:links:bad-ig", "Unable to Save. That is not an Instagram handle or profile address.")
                                                     : fmt("srv:links:bad-li", "Unable to Save. That is not a LinkedIn profile address."));
        out[k] = url;
      }
      const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
      if (!rows.length) return no(fmt("srv:links:no-account", "No matching account."));
      const was = rows[0].profile || {}, profile = { ...was };
      for (const [k, v] of Object.entries(out)) { if (v) profile[k] = v; else delete profile[k]; }
      profile.linksSelfAt = new Date().toISOString();
      /* Only the keys moved above are written, under the same check as saveMyBio's, so an overlapping save to any
         other field keeps. */
      const { writeProfilePatch, rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      const refused = await writeProfilePatch(session.u, was, profile);
      rigWrote();
      if (refused) return no(refused);
      return ok({ instagram: socialUrlOf("instagram", profile.instagram), linkedin: socialUrlOf("linkedin", profile.linkedin) });
    },
  },

  /* MY ACCOUNT VARIANT 2 \— A MEMBER'S OWN DETAILS, 14 November 2026. Nicholas's ruling on the
     My Account variants: the fields the registry classes as the member's own (tone "you") open to
     the member; everything else stays the organisation's. The third small door beside saveMyBio
     and saveMyLinks, on the same terms: THE ROW IS CHOSEN BY THE SESSION AND NEVER BY THE BODY
     \— there is no username parameter, so a body naming somebody else writes the caller's own
     row or nothing. THE SET IS DERIVED FROM THE REGISTRY, never listed here: a field the
     registry later classes "you" opens with no edit, and one reclassed closes. `bio` is
     excluded \— it has its own door (saveMyBio) and its own editor.
     A key outside the set refuses the WHOLE save and names the field: a write path that drops
     part of its input returns what it dropped, and a silent skip here would let a crafted
     request move an organisational field one key at a time.
     Values are cleaned by the registry's own readCell \— the same normalisation the roster
     importer applies \— except Instagram and LinkedIn, which keep saveMyLinks' rule (checked
     by socialUrlOf, stored as the profile's own address). A closed-list field (T-shirt size)
     takes one of its choices or nothing.
     TREATMENT B, 15 November 2026 \— Instagram splits from LinkedIn here, on Nicholas's
     ruling: LinkedIn is a link (the member enters their LinkedIn link; stored as its address,
     as above), while Instagram is a handle \— the form's field carries the "@", the member
     types only the handle, and what is stored is the bare handle (instagramHandleOf), the
     shape the roster holds and an upload keeps as typed. Validation is unchanged: anything
     socialUrlOf refuses is refused by the same named sentence, and a full profile address
     pasted into the field is read down to its handle. Every reader of the stored value
     passes it through socialUrlOf, which reads a handle exactly as it reads the address, so
     the directory, the person page and the public payload are unchanged. saveMyLinks (the
     person page's own editor) is a separate door and keeps its stored shape.
     The time is kept (`fieldsSelfAt`, and `linksSelfAt` when a link moved) so a later roster
     import never writes over what the member set \— adminImportPeople holds the other half.
     Twin: the `saveMyFields` branch in the Mock in repo/assets/js/app.js, beside saveMyLinks'. */
  saveMyFields: {
    tier: "user",
    async run({ body, session }) {
      const given = (body && body.fields && typeof body.fields === "object" && !Array.isArray(body.fields)) ? body.fields : {};
      const mine = PROFILE_FIELDS.filter((f) => f.tone === "you" && f.key !== "bio");
      const byKey = {}; mine.forEach((f) => { byKey[f.key] = f; });
      const keys = Object.keys(given);
      if (!keys.length) return no("Unable to Save. Nothing was changed.");
      for (const k of keys) {
        if (!byKey[k]) {
          const f = PROFILE_FIELDS.find((x) => x.key === k);
          return no(fmt("srv:fields:not-yours", "Unable to Save. {label} is set by the organisation. Ask a director to change it.", { label: f ? f.label : k }));
        }
      }
      const cleaned = {};
      for (const k of keys) {
        const f = byKey[k], raw = String(given[k] == null ? "" : given[k]).trim();
        if (k === "instagram" || k === "linkedin") {
          const url = raw ? socialUrlOf(k, raw) : "";
          if (raw && !url) return no(k === "instagram" ? fmt("srv:links:bad-ig", "Unable to Save. That is not an Instagram handle or profile address.")
                                                       : fmt("srv:links:bad-li", "Unable to Save. That is not a LinkedIn profile address."));
          /* Treatment B: Instagram is stored as the bare handle; LinkedIn as its address. */
          cleaned[k] = k === "instagram" ? instagramHandleOf(raw) : url;
          continue;
        }
        if ((f.pick === "closed" || f.pick === "fixed") && Array.isArray(f.choices) && f.choices.length && raw && !f.choices.includes(raw)) {
          return no(fmt("srv:fields:choice", "Unable to Save. Choose {label} from its list: {choices}.", { label: f.label, choices: f.choices.join(", ") }));
        }
        cleaned[k] = readCell(f, raw).value;
      }
      const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
      if (!rows.length) return no("No matching account.");
      const was = rows[0].profile || {}, profile = { ...was };
      for (const [k, v] of Object.entries(cleaned)) { if (v) profile[k] = v; else delete profile[k]; }
      profile.fieldsSelfAt = new Date().toISOString();
      if ("instagram" in cleaned || "linkedin" in cleaned) profile.linksSelfAt = profile.fieldsSelfAt;
      /* Only the keys moved above are written, under the same check as saveMyBio's, so an overlapping save to any
         other field keeps. */
      const { writeProfilePatch, rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      const refused = await writeProfilePatch(session.u, was, profile);
      rigWrote();
      if (refused) return no(refused);
      const out = {}; for (const k of keys) out[k] = profile[k] || "";
      return ok({ fields: out });
    },
  },

  /* ONE'S OWN CHOICES ABOUT THE PUBLIC WEBSITE'S TEAM PAGE (his ruling, 12 November 2026): there is no switch
     that takes a person off the page and no address to type in. What a member chooses here is whether the words
     Student Supporter appear with their other role (`publicSupporter`), and whether their own Connect address —
     the account's sign-in address, the only one that can ever be shown — appears beside their profile
     (`publicEmail`, read by publicEmailShown in netlify/actions/public.mjs; on by default — an unanswered
     member's address shows). `publicContact` stays stored and untouched. `publicOff` is no longer the
     member's to write: since his ruling of 12 November 2026 (17:34) it is the admin's removal flag, written
     only by adminSetPublicOff in netlify/actions/people.mjs. The change history is
     the record of a change; no director approves it. Who appears: teamEntry in netlify/actions/public.mjs.
     Twin: the `saveMyPublicProfile` branch in the Mock. */
  saveMyPublicProfile: {
    tier: "user",
    async run({ body, session }) {
      const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
      if (!rows.length) return no(fmt("srv:auth:no-matching-account", "No matching account."));
      const was = rows[0].profile || {}, profile = { ...was };
      const { publicEmailShown } = await import("./public.mjs");
      const wasEmail = publicEmailShown({ username: session.u, profile: was });
      const supporter = body.supporter === true;
      if (supporter) profile.publicSupporter = true; else delete profile.publicSupporter;
      if (typeof body.email === "boolean") profile.publicEmail = body.email;
      const { writeProfilePatch } = await import("./people.mjs");
      const refused = await writeProfilePatch(session.u, was, profile);
      if (refused) return no(refused);
      const email = publicEmailShown({ username: session.u, profile });
      return ok({ supporter, email,
                  _log: { target: session.u, prev: { supporter: was.publicSupporter === true, email: wasEmail }, next: { supporter, email } } });
    },
  },

  savePref: {
    tier: "user",
    async run({ body, session }) {
      const key = String(body.key || "").slice(0, 40);
      if (!key) return no("A preference needs a name.");
      /* SEC-001 — `prefs[key]` with a name off the request body. */
      if (!isSafeKey(key)) return no(unsafeKeyMessage(key));
      const rows = await sql`SELECT value FROM prefs WHERE username = ${session.u}`;
      const prefs = (rows[0] && rows[0].value) || {};
      prefs[key] = String(body.value == null ? "" : body.value).slice(0, 120);
      await sql`
        INSERT INTO prefs (username, value, updated_at) VALUES (${session.u}, ${JSON.stringify(prefs)}::jsonb, NOW())
        ON CONFLICT (username) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
      return ok({ prefs });
    },
  },

  /* --------------------------------------------------------------------------
     savePrefObject — RULED 11 August 2026, built 14 August 2026 for Home batch 4.

     savePref stores a STRING and caps it at 120 characters. A card arrangement is
     about 4 KB of JSON, so it does not fit, and four features already depend on
     that 120-character path — so this is a second action and savePref is left
     exactly as it is.

     Three things it does that savePref does not, and each one is the point:

     1 · THE KEY IS ALLOWLISTED BY NAME. Anything else is refused. This is not a
         length check that happens to pass; an unknown key never reaches the row.
     2 · THE SHAPE IS VALIDATED BEFORE THE WRITE, PER KEY, and homeLayout's ids
         are checked against HOME_CARD_IDS — derived at build time from
         repo/modules/registry.json, because THE SERVER DOES NOT READ THE SITE'S
         OWN DATA FILES and a list hand-maintained here would drift.
     3 · A WRITE PATH THAT DROPS PART OF ITS INPUT RETURNS WHAT IT DROPPED. An
         unknown card id is refused with a sentence NAMING it. It is never
         accepted, silently skipped, and answered ok:true — that costs somebody
         their arrangement and reads as the site being broken.

     Site rule 9: a chosen arrangement is a STATED preference. Nothing here
     records what anyone looked at, and `hidden` is written when a person clicks
     Hide, never when a card is merely not shown.
     -------------------------------------------------------------------------- */
  savePrefObject: {
    tier: "user",
    async run({ body, session }) {
      const PREF_MAX = 4096;
      const key = String(body.key || "");
      /* `wizardDraft` — ADDED 3 September 2026 for save-and-resume in the step-by-steps.
         A director filling in a long admin form gets their answers back when they open the
         same ✨ again, on any device, because a preference row follows the account rather
         than the browser. It is a STATED entry, never observed behaviour: the row is written
         when somebody types and answers a step, and it is deleted the moment the thing is
         made or the draft is discarded (site rule 5).
         WHAT IT MAY HOLD IS BOUNDED BELOW, not trusted: eight panes, forty answers each,
         scalars and lists of short strings, inside the same 4 KB cap every preference has. */
      /* `elogView` — CH-4, his addendum of 4 October 2026: how this viewer reads Change History
         (their rules, named views, dashboard layout, the "reviewed" marker they set). Stated
         preferences for that viewer only; the shape is netlify/lib/elogview.mjs's. */
      const ALLOWED = ["homeLayout", "homeResources", "wizardDraft", "elogView", "projectView"];
      if (ALLOWED.indexOf(key) === -1) return no(`Unable to Save. "${key || "That"}" is not a preference this site stores.`);

      const value = body.value;
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return no("Unable to Save. A preference of this kind has to be an object.");
      }

      /* Serialise ONCE and measure the bytes that will actually be stored —
         a character count is not a byte count the moment anybody types an em dash. */
      let text;
      try { text = JSON.stringify(value); } catch { return no("Unable to Save. That preference could not be stored."); }
      const bytes = Buffer.byteLength(text, "utf8");
      if (bytes > PREF_MAX) return no(`Unable to Save. That is ${bytes} bytes and the limit is ${PREF_MAX}.`);

      const clean = {};
      if (key === "homeLayout") {
        /* { order:[id], full:[id], hidden:[id] } and nothing else. */
        const listOf = (name) => {
          const v = value[name];
          if (v === undefined) return [];
          if (!Array.isArray(v)) throw new Error(`Unable to Save. "${name}" has to be a list of cards.`);
          return v.map((x) => String(x));
        };
        let order, full, hidden;
        try { order = listOf("order"); full = listOf("full"); hidden = listOf("hidden"); }
        catch (e) { return no(e.message); }

        for (const name of Object.keys(value)) {
          if (["order", "full", "hidden"].indexOf(name) === -1) {
            return no(`Unable to Save. A card arrangement does not carry "${name}".`);
          }
        }
        for (const [name, list] of [["order", order], ["full", full], ["hidden", hidden]]) {
          for (const id of list) {
            if (HOME_CARD_IDS.indexOf(id) === -1) return no(`Unable to Save. This site has no card called "${id}".`);
          }
          if (new Set(list).size !== list.length) return no(`Unable to Save. "${name}" names the same card twice.`);
        }
        /* A card cannot be hidden AND placed. Refusing beats picking a winner. */
        for (const id of hidden) {
          if (order.indexOf(id) !== -1) return no(`Unable to Save. "${id}" is both hidden and in the order.`);
        }
        clean.order = order; clean.full = full; clean.hidden = hidden;
      } else if (key === "homeResources") {
        /* homeResources — { pinned:[string] }, ids the server does not mint and
           therefore cannot check against a list. Bounded instead: 40 entries,
           120 characters each, which is what the Resources pencil can produce. */
        for (const name of Object.keys(value)) {
          if (name !== "pinned") return no(`Unable to Save. Pinned resources do not carry "${name}".`);
        }
        const pinned = value.pinned === undefined ? [] : value.pinned;
        if (!Array.isArray(pinned)) return no('Unable to Save. "pinned" has to be a list.');
        if (pinned.length > 40) return no(`Unable to Save. That is ${pinned.length} pinned resources and the limit is 40.`);
        clean.pinned = pinned.map((x) => String(x).slice(0, 120));
      } else if (key === "wizardDraft") {
        /* { "<pane>": { at: "<iso>", state: { field: string | number | boolean | [string] } } }
           and nothing else. A draft is a copy of what somebody typed into a form, so what may
           be in it is whatever a form field holds — never an object, never a function, never
           another draft. Its twin is in the Mock, in that half's words. */
        const panes = Object.keys(value);
        if (panes.length > 8) return no(`Unable to Save. That is ${panes.length} drafts and the limit is 8.`);
        for (const pane of panes) {
          if (!isSafeKey(pane) || pane.length > 40) return no(unsafeKeyMessage(pane));
          const draft = value[pane];
          if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
            return no(`Unable to Save. The draft for "${pane}" is not a draft.`);
          }
          for (const name of Object.keys(draft)) {
            if (["at", "state"].indexOf(name) === -1) {
              return no(`Unable to Save. A draft does not carry "${name}".`);
            }
          }
          const state = draft.state === undefined ? {} : draft.state;
          if (!state || typeof state !== "object" || Array.isArray(state)) {
            return no(`Unable to Save. The answers in the draft for "${pane}" are not answers.`);
          }
          const fields = Object.keys(state);
          if (fields.length > 40) return no(`Unable to Save. That draft has ${fields.length} answers and the limit is 40.`);
          const out = {};
          for (const f of fields) {
            if (f.length > 40) return no(`Unable to Save. A draft answer is named "${f.slice(0, 40)}…", which is too long.`);
            const v = state[f];
            if (typeof v === "string") out[f] = v.slice(0, 2000);
            else if (typeof v === "number" || typeof v === "boolean") out[f] = v;
            else if (Array.isArray(v)) out[f] = v.slice(0, 40).map((x) => String(x).slice(0, 200));
            else if (v === null || v === undefined) continue;
            else return no(`Unable to Save. The answer "${f}" is not something a form field holds.`);
          }
          clean[pane] = { at: String(draft.at || "").slice(0, 40), state: out };
        }
      } else if (key === "elogView") {
        const got = cleanElogView(value);
        if (got.error) {
          return no(got.error === "object"
            ? fmt("srv:prefs:elogview-object", "Unable to Save. A Change History view has to be an object.")
            : fmt("srv:prefs:elogview-carries", 'Unable to Save. A Change History view does not carry "{name}".', { name: got.name }));
        }
        Object.assign(clean, got.view);
      } else if (key === "projectView") {
        /* `projectView` — PROJECT-DASHBOARD: this viewer's own Project Dashboard columns and whether
           they finished first-use setup. Stated choices only: the columns they picked, never what
           they looked at. The column ids are the board's registry (netlify/lib/projcore.mjs
           PROJ_COLUMN_IDS, restated here because the server does not read the site's files);
           `assignees` is refused outright — an assignee's own view never carries that column, and
           the board read enforces the same exclusion again. */
        const PROJ_COLS = ["period", "name", "next", "postDate", "status", "assignees", "file", "comments", "format", "category", "description", "example"];
        for (const name of Object.keys(value)) {
          if (["cols", "setupDone"].indexOf(name) === -1) {
            return no(`Unable to Save. A Project Dashboard view does not carry "${name}".`);
          }
        }
        const cols = value.cols === undefined ? [] : value.cols;
        if (!Array.isArray(cols)) return no('Unable to Save. "cols" has to be a list of columns.');
        for (const id of cols) {
          if (PROJ_COLS.indexOf(id) === -1) return no(`Unable to Save. There is no Project Dashboard column called "${id}".`);
          if (id === "assignees") return no('Unable to Save. "Assigned to" is not a column an assignee view can carry.');
        }
        if (new Set(cols).size !== cols.length) return no("Unable to Save. That list names the same column twice.");
        clean.cols = cols.map((x) => String(x));
        clean.setupDone = value.setupDone === true;
      }

      const rows = await sql`SELECT value FROM prefs WHERE username = ${session.u}`;
      const prefs = (rows[0] && rows[0].value) || {};
      prefs[key] = clean;
      const write = () => sql`
        INSERT INTO prefs (username, value, updated_at) VALUES (${session.u}, ${JSON.stringify(prefs)}::jsonb, NOW())
        ON CONFLICT (username) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
      /* A CHANGE HISTORY VIEW IS PRESENTATION, NOT A CHANGE — CH-1, his addendum of 4 October 2026:
         "Filters never remove a record: the All changes count is identical before and after any
         rule edit." A viewer saving how THEY read the log is not a change to the site, so it is
         written under asMaintenance() and leaves no row; the organization default, which changes
         what others see, is adminSetEditLogDefaults and is recorded. Twin: the Mock's quietPut. */
      if (key === "elogView") await asMaintenance(write); else await write();
      return ok({ prefs });
    },
  },

  /* ----- the directory ----- */

  directory: {
    tier: "user",
    async run({ session }) {
      const rows = await sql`SELECT username, name, profile FROM people WHERE active = TRUE`;
      /* `photo:<name>` IS A MEMBER'S FACE AND NOTHING ELSE MAY CLAIM TO BE ONE. EDIT-5,
         16 September 2026: adminMergePeople archives an absorbed account's photo under
         `photo:<name>:merged:<ts>` rather than deleting it, so the ARCHIVE SHAPE is skipped here
         and a stale face can never be mapped onto a member. It is not belt-and-braces: a tail
         like `a@b.c:merged:1` satisfies this site's own address rule, so without the skip an
         archived key could be served as somebody's face.
         NARROWED 16 September 2026 by review (R3). This read `!r.key.slice(6).includes(":")` on
         the sentence "an address has no colon in it". This codebase's own rule is
         `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` (netlify/actions/people.mjs:869), which permits exactly
         one — a local part spelled `we:ird` imports as `create` — and that member's face was
         filtered out of a directory it had been in the day before. The skip is now the archive
         shape and nothing else. What is left is far narrower and is stated rather than hidden: a
         username that itself ends `:merged:<digits>` would still be skipped.
         (ops/suite_safety.mjs holds the fictional account and the case.) */
      const photos = new Map((await kvPrefix("photo:"))
        .filter((r) => !/:merged:\d+$/.test(r.key.slice(6)))
        .map((r) => [r.key.slice(6), r.value]));
      /* PRIV-001, 3 September 2026 — WHAT EVERY MEMBER GETS ABOUT EVERY OTHER MEMBER.
       * `boot` composes this on every signed-in page load, so until today every member's
       * browser held the whole roster's weekly hours and peer support group memberships. Hours
       * are somebody's arrangement with the organisation and a support group is closer to a
       * health fact than to a job title. Neither is a directory entry.
       * A DIRECTOR OR SUPER GETS THE FULL SHAPE — `session.a` — because that is the roster
       * they administer, and their own panes read it.
       * See privateFor() below for the rule, and for why the facilitator flag is not on the
       * same footing as the other two. */
      const full = !!(session && session.a);
      const me = String((session && session.u) || "").toLowerCase();
      /* AM7-2 — a test account is in a director's or super admin's roster, labelled, and in nobody else's directory
         (a test account still sees itself). A supporter Badger SPILL has not activated yet is in nobody's but their own,
         a director's included: the owner's "only actually deploy on the People feed after they have been activated"
         (isSpillUnlisted, netlify/lib/store.mjs). Admin's roster is another read and keeps them. */
      const people = rows.filter((p) => p.username === me || (!isSpillUnlisted(p.profile) && (full || !isTestProfile(p.profile)))).map((p) => {
        const prof = p.profile || {};
        return {
          ...(full && isTestProfile(prof) ? { test: true } : {}),
          name: shownName(p.name || p.username.split("@")[0]),
          rosterName: rosterNameOf(p.name || p.username.split("@")[0]),
          email: p.username,
          title: prof.internalTitle || "",
          directorate: prof.directorate || "",
          roleLevel: prof.roleLevel || "",
          /* memberType JOINS THE PAYLOAD, 12 September 2026. The client's titleRank() and
             levelOf() both read it now, and a field the deciding half cannot see is a field
             that decides nothing: without this line a Volunteer whose title says "SPILL
             Coordinator" would still have been grouped by the word "Coordinator" on the one
             screen members actually read. Iron rule 2 — the Mock carries the same key. */
          memberType: prof.memberType || "",
          /* ADDED 24 August 2026 AND THIS WAS A ONE-SIDED EDIT FOR AN HOUR. The Mock's
             mockDirectory() gained these two and this half did not, so the SPILL mark and the
             two People-page groups worked in the preview and would have been blank on the live
             site — the exact failure iron rule 2 exists to stop, found by re-reading the pair
             rather than by any check. `area` is the stored assignment, never the free-text
             cell; `spillRole` is what says somebody is in Badger SPILL, sent as the roles it holds
             (spillRoleOf) so a label saved before 9 October 2026 arrives under its role's name. */
          area: prof.area || "",
          spillRole: spillRoleOf(prof),
          pronouns: prof.pronouns || "",
          /* WIDENED 1 August 2026. The person page has shown an Expected graduation row since
             it was written and it never once rendered, because neither half of the backend
             sent the field — a row that is filtered out for being empty looks exactly like a
             row nobody filled in. Found by driving the in-place pencil, not by reading. These
             four are the rest of what that page displays. */
          expectedGrad: prof.expectedGrad || "",
          /* `minHrs` FIRST. That is the key the field registry defines and the key the roster
             upload writes; `minHours` is read second so any row that already stored the longer
             spelling still resolves. The note four lines above describes this exact class of
             defect on four other fields — this is the fifth, and it survived because the row it
             feeds is dropped when empty. */
          minHours: prof.minHrs || prof.minHours || "",
          maxHours: prof.maxHrs || prof.maxHours || "",
          psg: prof.psgSlot || "",
          /* ADDED for the Wellness & Support page, 15 August 2026. The roster has carried
             `peerFacilitator` since the field registry was written, and this response has never
             sent it — so the client could see WHICH SESSIONS a person holds (`psg`) but not
             whether they facilitate one, and no screen could tell a group's members from the
             people who merely attend it. Everything the Peer Support Groups card shows is
             derived from these two fields together. Landed in both halves in the same edit:
             the Mock's copy is in repo/assets/js/app.js, in the roster response beside `psg`. */
          peerFacilitator: prof.peerFacilitator || "",
          /* THE BIOGRAPHY AND THE MAJORS, added 15 September 2026 IN BOTH HALVES IN ONE EDIT —
             iron rule 2, and the note about `area` and `spillRole` twenty lines above is the
             record of what happens when that is not done. `majors` has been on the roster since
             the field registry was written and has never been sent; the person page now stands
             it in the biography margin beside the expected graduation. */
          bio: prof.bio || "",
          majors: prof.majors || "",
          /* THE PERSON PAGE'S CONTACT CARD AND BIOGRAPHY MARGIN, 15 November 2026, in both
             halves in one edit, like the four above. `phone`, `funFact` and `favProgram`
             have been roster fields since the registry was written and this response has
             never sent them, so the page could not show a fact the record already held:
             the phone a member gave for other members to reach them, and the two facts
             the member wrote about themselves that belong beside the biography. `profDevInterests`
             rides the same edit on the opposite terms — it is read by the page's ADMIN
             view only, and privateFor() above blanks it on every row a member receives. */
          phone: prof.phone || "",
          funFact: prof.funFact || "",
          favProgram: prof.favProgram || "",
          profDevInterests: prof.profDevInterests || "",
          /* AM7-16 — the two profile links, only as their checked address; anything else is not sent */
          instagram: socialUrlOf("instagram", prof.instagram),
          linkedin: socialUrlOf("linkedin", prof.linkedin),
          photo: photos.get(p.username) || "",
        };
      }).map((row) => (full || row.email.toLowerCase() === me) ? row : privateFor(row))
        .sort((a, b) => nameKey(a.rosterName || a.name).localeCompare(nameKey(b.rosterName || b.name)));
      return ok({ people });
    },
  },

  profilePortrait: {
    tier: "user",
    async run({ body, session }) {
      const username = String(body.username || session.u).trim().toLowerCase();
      const row = (await sql`SELECT p.username, p.profile, thumb.value AS thumbnail, large.value AS portrait
        FROM people p
        LEFT JOIN kv thumb ON thumb.key = 'photo:' || p.username
        LEFT JOIN kv large ON large.key = 'portrait:' || p.username
        WHERE p.username = ${username} AND p.active = TRUE`)[0];
      if (!row || (row.username !== session.u && (isSpillUnlisted(row.profile) || (!session.a && isTestProfile(row.profile))))) return ok({ photo: "" });
      return ok({ photo: portraitUploadOf(row.portrait) || portraitDriveUrl(row.thumbnail) || String(row.thumbnail || "") });
    },
  },
  setPhoto: {
    tier: "user",
    async run({ body, session }) {
      const err = checkImage(body.dataUrl, PHOTO_MAX_CHARS);
      if (err) return no(err);
      if (!body.dataUrl) return no("That image didn't process. Try a different photo.");
      if (body.portrait && !portraitUploadOf(body.portrait)) return no(fmt("srv:photo:that-image-didn-t-process", "That image didn't process. Try a different photo."));
      await writeProfilePhoto(session.u, body.dataUrl, body.portrait || "");
      await movedForSpill(session.u);
      await noteTeamPhotoAfter(session.u);
      return ok();
    },
  },

  removePhoto: {
    tier: "user",
    async run({ session }) {
      await sql`WITH changed AS (UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${JSON.stringify({ publicPhotoRevision: shortId(16) })}::jsonb, updated_at = NOW() WHERE username = ${session.u} RETURNING username)
        DELETE FROM kv WHERE key IN (${`photo:${session.u}`}, ${`portrait:${session.u}`}) AND EXISTS (SELECT 1 FROM changed)`;
      await movedForSpill(session.u); await noteTeamPhotoAfter(session.u); return ok();
    },
  },

  /* ----- the four editable datasets ----- */

  /* DATA-002 — WHAT THIS ANSWERS WITH IS THE OVERRIDE MAP, NOT THE LIST. The client holds
     repo/modules/link-registry.json and merges the two; `null` means nobody has edited the
     registry and the file is the whole answer. The field is still called `registry` because
     that is the name boot's own table and every caller already use. */
  linkRegistry: { tier: "user", async run(ctx) { return ok({ registry: await listOverrides("links", await heldShared(ctx)) }); } },

  /* THE WORKSHOPS. Four records transcribed from badgersupports.org/request-a-workshop, shipped
     as repo/modules/workshops.json and editable on the Programs page from 16 August 2026.

     THE SHIPPED FILE IS THE FLOOR AND THIS IS THE OVERRIDE, exactly as the link registry works:
     null here means nobody has edited them and the page uses the file it was built with. That is
     what makes a database that has never been written to indistinguishable from one that has,
     which is the property the whole site is built on. */
  workshops: { tier: "user", async run(ctx) { return ok({ workshops: await listOverrides("workshops", await heldShared(ctx)) }); } },

  adminSaveWorkshops: {
    tier: "admin",
    async run({ body }) {
      const ws = body.workshops || {};
      const items = Array.isArray(ws.items) ? ws.items : null;
      /* NOT `|| !items.length` any more. An EMPTY list is a real save with a real consequence —
         it would take every workshop off the site — and the floor below says so by count and by
         name. "Nothing to save." is for a body that carries no list at all, which is a request
         this site does not understand rather than an instruction it will not obey. One mistake,
         one sentence, and the more useful one wins. */
      if (!items) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      /* THE SERVER RE-CHECKS WHAT THE FORM CHECKED. A client-side check is a deterrent; this is
         the gate — the same three rules, enforced where they cannot be skipped, and worded the
         same way in both places so a person never meets two sentences for one mistake. */
      const seen = new Set();
      for (const w of items) {
        if (!w || !String(w.id || "").trim() || !String(w.title || "").trim()) {
          return no(fmt("srv:workshops:needs-a-name", "Unable to Save. A workshop needs a name."));
        }
        if (!Array.isArray(w.outcomes) || !w.outcomes.filter((o) => String(o || "").trim()).length) {
          return no(fmt("srv:workshops:needs-takeaways",
            "Unable to Save. Say what a group takes away from it."));
        }
        /* SEC-3, 16 September 2026 — AND THE LINK, which this loop never looked at. `behindUrl`
           goes straight into an href on the Programs workshop dialog (repo/assets/js/app.js's
           "Read the Full Page" button) and the Add-a-workshop form posts it with no check of its
           own, so a tier-`admin` director could store `javascript:alert(1)` and it ran in every
           member's session. Same class as SEC-1, one store over, and no CSV needed.

           REFUSED, NOT BLANKED, and named by its workshop the way the duplicate-id refusal above
           is: a link quietly dropped to "" saves the workshop with a missing button and tells
           nobody. Normalised in place, so a director who pasted `badgersupports.org/x` out of a
           browser bar gets the https:// put on rather than their work thrown away.
           Its twin is the `action === "adminSaveWorkshops"` branch in the Mock, word for word. */
        if (Object.prototype.hasOwnProperty.call(w, "behindUrl")) {
          /* Written back only when the record carries the key. `saveListOverrides` stores the
             DIFFERENCES against the shipped file, so adding `behindUrl: ""` to the one shipped
             workshop that has never had one would invent an override nobody asked for. */
          const behind = normalizeWebUrl(w.behindUrl).url;
          if (String(w.behindUrl || "").trim() && !behind) {
            return no(fmt("srv:workshops:needs-an-address",
              'Unable to Save. The link on "{name}" is not a web address.', { name: w.title }));
          }
          w.behindUrl = behind;
        }
        const id = String(w.id).trim();
        if (seen.has(id)) {
          return no(fmt("srv:workshops:two-share-an-id",
            'Unable to Save. Two workshops share the name "{name}".', { name: w.title }));
        }
        seen.add(id);
      }
      /* THE FLOOR, and the at-least-one-showing rule it now carries for all three lists.
         Hiding every workshop would leave a heading over nothing; and a save that drops a
         workshop nobody pressed Remove on is a pane that failed to load, not an instruction. */
      const wsBad = await listFloor("workshops", items, body.remove);
      if (wsBad) return no(wsBad);
      /* DATA-002 — the differences, never the catalogue. The title, the note and the intro
         stay in repo/modules/workshops.json, where they always were and where no control on
         this site can reach them; what a director changes is the four records. */
      const wsSaved = await saveListOverrides("workshops", items, body.remove, body.base);
      return ok({ workshops: wsSaved.ov, ...listSaveReply(wsSaved) });
    },
  },

  /* ----- the Wall of Support -----
     ONE ACTION, AND IT RETURNS NOTHING BUT NOTES. Not the address, not the counts the same
     endpoint also serves, not the mood configuration beside them — a member gets an array of
     strings and there is nothing else in the response to leak.

     THE ADDRESS IS AN ENVIRONMENT VARIABLE, `WALL_NOTES_URL`. The same Apps Script deployment
     answers doPost and appends a row to the log sheet with no authentication, so anyone holding
     it can write to it. It does not belong in repo/, which ships to every visitor, and it does
     not belong in the link registry, which is served to every member.

     CACHED TEN MINUTES. A wall on a page everybody opens must not be one outside request per
     visit, and Apps Script is slow enough that it would be felt. */
  wallNotes: {
    tier: "user",
    async run() {
      const cached = await kvGet("wall_notes", null);
      const fresh = cached && cached.at && (Date.now() - Date.parse(cached.at) < 10 * 60 * 1000);
      if (fresh) return ok({ notes: cached.notes });

      const url = process.env.WALL_NOTES_URL || "";
      /* Not set is the wall switched OFF, which is not a failure and must not read as one. */
      if (!/^https:\/\//.test(url)) return ok({ notes: [], off: true });

      try {
        /* FOUR SECONDS, AND NOT LONGER — API-9, 16 September 2026. This is the only outbound
           call the backend makes, it is on `wallNotes` at tier `user`, and every directorate
           page load reaches it. With no bound, a slow Apps Script held a function invocation
           open for whatever the platform allowed, and the catch below — which already has the
           right answer, yesterday's notes or an empty wall — only ran once the fetch finally
           gave up. AbortSignal.timeout() rejects the fetch with an AbortError, so the abort is
           the existing `failed` state and there is no new branch and no new message: stale
           cache if there is one, `{ notes: [], failed: true }` if there is not. */
        const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(4000) });
        if (!r.ok) throw new Error("status " + r.status);
        const data = await r.json();
        /* The endpoint also returns `counts` and `config`. Only `notes` is read, so widening
           what it serves later cannot widen what this site shows. */
        const notes = (Array.isArray(data && data.notes) ? data.notes : [])
          .map((n) => String(n == null ? "" : n).trim())
          .filter(Boolean)
          .map((n) => n.slice(0, 280))     /* a spreadsheet cell is a box somebody can paste a
                                              novel into, and this lands on a members' page */
          .slice(0, 200);
        if (!notes.length) throw new Error("no notes in the answer");
        const at = nowIso();
        /* THE CACHE REFRESH IS NOT A CHANGE ANYBODY MADE. LOG-002, 7 September 2026.
           This kvSet is the only write on the path, so the router counted it and the edit log
           recorded a row — labelled "Wall notes", attributed to whichever member happened to
           open Home in the first ten minutes after the cache went stale. NINETEEN of them were
           in the live change log when this was found, four against ordinary members who had
           done nothing but look at a page.
           That is iron rule 5 — stated actions are stored, observed behaviour is not — arriving
           through the back door of the feature built to respect it, and it is the SAME defect
           asMaintenance() exists for: db.mjs's header names the events-image sweep and says
           "anything else that starts writing on a read has to make the same declaration". This
           is the anything else. The Mock answers wallNotes without a put() and so never wrote a
           row, which is the other half of the bug: the two halves disagreed and the server was
           the wrong one. */
        /* An unchanged wall is a check-in, not a change (burn hunt round 3, 11 December 2026):
           the refresh writes a fresh stamp over the same notes most turns, and counted as a
           change it spoiled every quiet note — the public draws and the timers then read the
           database again for a wall that had not moved. Notes that did move still spoil, so
           the public wall draw sees them on its next ask. */
        const sameWall = cached && Array.isArray(cached.notes)
          && JSON.stringify(cached.notes) === JSON.stringify(notes);
        /* Written as two calls, not a chosen wrapper (set-20 fix, 12 December 2026):
           the ternary form ran the same wrappers, but the declaration the change
           log and its check read — the wrapper's own name at the call — was not
           there to read, so the refresh read as an undeclared write on a handler
           that takes no input. */
        if (sameWall) await asCheckIn(() => kvSet("wall_notes", { notes, at }));
        else await asMaintenance(() => kvSet("wall_notes", { notes, at }));
        return ok({ notes });
      } catch (e) {
        /* Yesterday's notes beat an empty wall: a source that is briefly slow must not empty a
           page that was fine a minute ago. */
        if (cached && cached.notes && cached.notes.length) return ok({ notes: cached.notes, stale: true });
        return ok({ notes: [], failed: true });
      }
    },
  },

  resources:    { tier: "user", async run(ctx) { const shared = await heldShared(ctx); return ok({ resources: shared ? sharedRow(shared, "resources") : await kvGet("resources", null) }); } },
  /* TRAINING-GATE, 14 November 2026 — the edited checks ride WITHOUT their answers to a
     member (quizStoreWithoutAnswers, beside quizFault above), for the same reason
     moduleContent strips the authored copies: the server grades a check now. `boot`
     composes this handler, so the boot answer is stripped by the same hand; a director
     or super admin still receives the store whole, because the questions editor works
     from it. */
  quiz:         { tier: "user", async run(ctx) {
                    const { session } = ctx;
                    const shared = await heldShared(ctx);
                    /* The held copy is the raw store, as the live read is: the strip below
                       is applied after the read either way, so a member is never handed
                       the answers out of the note (8 December 2026). */
                    const store = (shared ? sharedRow(shared, "quizov") : await kvGet("quizov", {})) || {};
                    return ok({ quiz: sessionDirects(session) ? store : quizStoreWithoutAnswers(store) });
                  } },
  contacts:     { tier: "user", async run(ctx) { return ok({ contacts: await listOverrides("contacts", await heldShared(ctx)) }); } },
  /* Coming Up's settings — D13, 11 August 2026. A DIRECTOR'S choice, shared by
     everybody, so it lives in the kv store beside the link registry and the
     contacts list and NOT in the prefs row: what Home shows is not one person's
     arrangement, and putting it in prefs would give every member their own copy
     of a decision only a director may make. `null` when nothing is stored, so
     the client paints the shipped default rather than an empty card. */
  homeEvents:   { tier: "user", async run(ctx) { const shared = await heldShared(ctx); return ok({ homeEvents: shared ? sharedRow(shared, "homeEvents") : await kvGet("homeEvents", null) }); } },

  /* --------------------------------------------------------------------------
     adminSaveHomeEvents — the round pencil on Coming Up. D13, 11 August 2026:
     "they should be able to choose events from All Events", plus the heading,
     how many show, whether location and start time appear, and hiding one.

     TIER admin, because it changes what everybody sees. The checkbox that used
     to sit under the card is gone — "The checkbox under the Coming Up is
     unnecessary it can all just live in the edit option".

     EVERY FIELD IS BOUNDED AND THE REFUSAL NAMES WHAT WAS WRONG. `count` is
     clamped to a range rather than trusted; the heading is capped and stripped
     of markup by `plain`, because it is rendered as a heading on the front door;
     `hidden` is a list of event ids and is capped so one bad post cannot fill
     the row. Unknown fields are refused rather than dropped — a write path that
     silently discards part of its input costs somebody their work and reads as
     the tool being broken.
     -------------------------------------------------------------------------- */
  adminSaveHomeEvents: {
    tier: "admin",
    async run({ body }) {
      const v = body.settings;
      if (!v || typeof v !== "object" || Array.isArray(v)) return no("Unable to Save. Those settings could not be read.");
      const FIELDS = ["heading", "count", "showWhere", "showTime", "hidden", "pick"];
      for (const k of Object.keys(v)) {
        if (FIELDS.indexOf(k) === -1) return no(`Unable to Save. Coming Up does not carry "${k}".`);
      }
      const count = Math.round(Number(v.count));
      if (v.count !== undefined && (!Number.isFinite(count) || count < 1 || count > 8)) {
        return no("Unable to Save. Show between one and eight events.");
      }
      const hidden = v.hidden === undefined ? [] : v.hidden;
      if (!Array.isArray(hidden)) return no('Unable to Save. "hidden" has to be a list of events.');
      if (hidden.length > 200) return no(`Unable to Save. That is ${hidden.length} hidden events and the limit is 200.`);
      /* THE CHOSEN EVENTS — his instruction, 14 August 2026. An ORDERED list; the client
         shows these first and tops the row up from the next upcoming events. Bounded at
         eight for the same reason `count` is: eight is the most the card can ever show, so
         a longer list is a list that cannot mean anything. The ids are NOT checked against
         the events table on purpose — an event may legitimately be added, withdrawn or
         pass between the save and the next paint, and the client resolves the pick against
         the live list every time it draws. */
      const pick = v.pick === undefined ? [] : v.pick;
      if (!Array.isArray(pick)) return no('Unable to Save. "pick" has to be a list of events.');
      if (pick.length > 8) return no(`Unable to Save. That is ${pick.length} chosen events and the limit is 8.`);
      const clean = {
        heading: plain(String(v.heading == null ? "" : v.heading)).slice(0, 60),
        count: v.count === undefined ? 3 : count,
        showWhere: v.showWhere === undefined ? true : !!v.showWhere,
        showTime: v.showTime === undefined ? true : !!v.showTime,
        hidden: hidden.map((x) => String(x).slice(0, 64)),
        pick: pick.map((x) => String(x).slice(0, 64)),
      };
      /* Coming Up's settings before the write, for Change History (AD4OCT-9) */
      const homeEventsWas = (await kvGet("homeEvents", null)) || {};
      /* PLAT-C2 Build 2 — a whole-document save names the document it opened (its digest,
         through `base`) when it has one, and a document that has moved since refuses
         rather than overwriting: the events pattern (adminSaveEventSettings' baseRev),
         at document scope. A caller sending no base still writes, as callers the editor
         does not serve always have. */
      if (body.base != null && body.base !== digest(homeEventsWas)) {
        return no(fmt("srv:home-events:stale", "Unable to Save. Somebody else changed the Coming Up settings since you opened them. Reload and make your change again."));
      }
      await kvSet("homeEvents", clean);
      return ok({ homeEvents: clean, _log: { prev: { settings: homeEventsWas } } });
    },
  },

  /* --------------------------------------------------------------------------
     THE ROUND PENCIL ON ANNOUNCEMENTS & NEWSLETTERS — his instruction, 3 October 2026: "I also
     want newsletter and announcements to have the same editing features as coming up." The
     same five controls Coming Up's pencil has, read the same way: a heading, how many show,
     two switches (the leaders-list emails, and the summary line under each), and per entry
     Choose and Hide. A DIRECTOR'S CHOICE SHARED BY EVERYBODY, so it is a kv row beside
     `homeEvents` and never a prefs row, and tier `admin` like adminSaveHomeEvents.
     HIDING HERE HIDES FROM HOME ONLY. The post keeps its place on Announcements & Newsletters;
     hiding an imported email from everyone is adminHideNewsletter, a different decision.
     Same bounds and the same kind of refusal as Coming Up — every field bounded, unknown
     fields refused by name, never silently dropped. Twin: the Mock's `adminSaveHomeAnns`.
     -------------------------------------------------------------------------- */
  homeAnns: { tier: "user", async run() { return ok({ homeAnns: await kvGet("homeAnns", null) }); } },
  adminSaveHomeAnns: {
    tier: "admin",
    async run({ body }) {
      const v = body.settings;
      if (!v || typeof v !== "object" || Array.isArray(v)) return no(fmt("srv:homeann:unreadable", "Unable to Save. Those settings could not be read."));
      const FIELDS = ["heading", "count", "showNewsletters", "showSummary", "hidden", "pick"];
      for (const k of Object.keys(v)) {
        if (FIELDS.indexOf(k) === -1) return no(fmt("srv:homeann:does-not-carry", 'Unable to Save. Announcements & Newsletters does not carry "{name}".', { name: k }));
      }
      const count = Math.round(Number(v.count));
      if (v.count !== undefined && (!Number.isFinite(count) || count < 1 || count > 8)) {
        return no(fmt("srv:homeann:count-range", "Unable to Save. Show between one and eight posts."));
      }
      const hidden = v.hidden === undefined ? [] : v.hidden;
      if (!Array.isArray(hidden)) return no(fmt("srv:homeann:hidden-list", 'Unable to Save. "hidden" has to be a list of posts.'));
      if (hidden.length > 200) return no(fmt("srv:homeann:too-many-hidden", "Unable to Save. That is {n} hidden posts and the limit is 200.", { n: hidden.length }));
      const pick = v.pick === undefined ? [] : v.pick;
      if (!Array.isArray(pick)) return no(fmt("srv:homeann:pick-list", 'Unable to Save. "pick" has to be a list of posts.'));
      if (pick.length > 8) return no(fmt("srv:homeann:too-many-picked", "Unable to Save. That is {n} chosen posts and the limit is 8.", { n: pick.length }));
      const clean = {
        heading: plain(String(v.heading == null ? "" : v.heading)).slice(0, 60),
        count: v.count === undefined ? 3 : count,
        showNewsletters: v.showNewsletters === undefined ? true : !!v.showNewsletters,
        showSummary: v.showSummary === undefined ? true : !!v.showSummary,
        hidden: hidden.map((x) => String(x).slice(0, 64)),
        pick: pick.map((x) => String(x).slice(0, 64)),
      };
      /* the card's settings before the write, for Change History (AD4OCT-9) */
      const homeAnnsWas = (await kvGet("homeAnns", null)) || {};
      /* PLAT-C2 Build 2 — the same base as adminSaveHomeEvents, for the same reason. */
      if (body.base != null && body.base !== digest(homeAnnsWas)) {
        return no(fmt("srv:home-anns:stale", "Unable to Save. Somebody else changed the Announcements & Newsletters settings since you opened them. Reload and make your change again."));
      }
      await kvSet("homeAnns", clean);
      return ok({ homeAnns: clean, _log: { prev: { settings: homeAnnsWas } } });
    },
  },

  /* WHO MAY DO WHAT, AND WHY IT IS SHAPED THIS WAY.
     Nicholas ruled on 15 August 2026 that only a super admin may switch a link off the Links
     board. The first attempt raised no tier and put an inline `super` check in here — and
     gates/parity.mjs called it, correctly: it reads a super-only refusal as the action's tier,
     the two halves then disagreed, and a check that cannot tell a field guard from an action
     guard is right to refuse.

     So the power is split instead of guarded. THIS action cannot write `hidden` at all — the
     flag is taken from what is stored, never from the request — and `adminSetLinkHidden` below
     is a separate action declared `super`, so the dispatcher enforces it before any handler
     runs. Error prevention over error message.

     The tier here is deliberately UNCHANGED. grants.mjs carries a `links` grant, "Keep the
     links list", whose only action is this one, so a granted director edits the registry today
     and still can. Nothing was taken away. */
  /* HIDING A LINK. Super admin only, declared rather than checked — his ruling of 15 August
     2026, enforced by the dispatcher. It writes the flag and nothing else, so it cannot be the
     route by which a label or an address changes. Not named in any grant: grants.mjs refuses a
     grant that reaches a super-only action, which is the check that keeps this honest. */
  /* ===== SOY-4, 26 August 2026 - THE CONTACTS SHEET =========================================
     NEW. Reads the sheet, and on apply hands the finished array to adminSaveContacts' own
     run(), which replaces the list and mints an id for any row that has none. Nothing about
     adminSaveContacts changes. */
  adminImportContacts: {
    tier: "admin",
    async run({ body, session }) {
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const head = grid[0].map((h) => String(h == null ? "" : h).trim().toLowerCase());
      const at = (n) => head.indexOf(n);
      const iId = at("id"), iNeed = at("need");
      if (iId < 0 || iNeed < 0) {
        return no(fmt("srv:soy:contacts-header",
          "Unable to Read the Contacts Sheet. Download the spreadsheet again."));
      }
      /* FIX 5, 26 August 2026 - THE STORE IS A BARE ARRAY. adminSaveContacts writes
         `kvSet("contacts_list", clean)` where clean is the array itself, while
         repo/modules/contacts.json - the file that shadows it on the client - is
         `{ contacts: [ … ] }`. Reading `.contacts` off the array gave undefined, so every
         stored contact looked new and `removed` was always nought. Since adminSaveContacts
         REPLACES the list, that is the count that should have warned a director who deleted
         rows from the sheet. Both shapes are accepted here because both exist in the wild:
         an array from the store, an object from anything that hands over the module file.

         DATA-002, 3 September 2026 - AND THE STORE IS NEITHER SHAPE NOW. What a sheet is
         compared against is the list AS IT STANDS: the shipped contacts with the stored
         differences over them. That is what the director downloaded, and counting a shipped
         row as `created` because the database had never heard of it was the same mistake in
         the other direction. */
      /* EDIT-1 (review) — ONE READ, and the list derived from it, for the reason written at
         adminSetLinkHidden: the base must be the map THIS list came from, or a save landing
         between the two reads is reverted rather than reported. */
      const ctOvNow = await listOverrides("contacts");
      const curList = mergeList(shippedList("contacts"), ctOvNow).filter((c) => !c.hidden);
      const before = new Map(curList.map((c) => [String(c.id || ""), c]));
      const contacts = [], problems = [], refusedIds = new Set();
      let created = 0, updated = 0, unchanged = 0;
      grid.slice(1).forEach((row, n) => {
        if (!row || !row.length || row.every((c) => !String(c == null ? "" : c).trim())) return;
        /* csvUncell — this file is one the site exports and reads back. See
           netlify/lib/csv.mjs. */
        const cell = (i) => (i < 0 ? "" : readCsvCell(row[i]));
        const need = cell(iNeed);
        /* AD2-9 — A ROW THAT IS ALREADY STORED WITHOUT A NEED, AND STILL HAS NONE, IS UNCHANGED, not refused: the shipped
           c14 carries its card's words in `label`, which this sheet does not have, so refusing it made the Contacts sheet
           impossible to finish. It is kept exactly as stored. A need somebody blanked is still refused. */
        if (!need && cell(iId) && before.has(cell(iId)) && !String(before.get(cell(iId)).need || "").trim()) {
          refusedIds.add(cell(iId)); contacts.push({ ...before.get(cell(iId)) }); unchanged++; return;
        }
        if (!need) {
          problems.push({ row: n + 2, message: fmt("srv:soy:contacts-needs-need",
            "Row {row} needs a need. That is the words a member reads on the card.", { row: n + 2 }) });
          /* AD2-9 — A REFUSED ROW KEEPS ITS STORED RECORD. It is still in the sheet, so it is not "left out"; before this
             it fell into goneIds below, and applying an untouched Start of Year file deleted a stored contact whose
             need is blank (reproduced on a local copy: "1 refused, 1 removed" for a sheet nobody edited). */
          /* and it goes back to the save exactly as stored, because adminSaveContacts refuses a list that leaves a stored
             row out without naming it for removal (reproduced: "would have taken 2 rows off the site") */
          if (cell(iId)) { refusedIds.add(cell(iId)); if (before.has(cell(iId))) contacts.push({ ...before.get(cell(iId)) }); }
          return;
        }
        /* AD2-9 — A STORED ROW KEEPS WHAT THE SHEET DOES NOT CARRY. The sheet has no `label` or `note` column, and a row
           built from the sheet alone sent both to the save blank, so any import wiped an external contact's label. */
        const stored = before.get(cell(iId)) || {};
        const one = {
          label: stored.label || "", note: stored.note || "",
          id: cell(iId), need,
          area: cell(at("area")), url: cell(at("url")), urlLabel: cell(at("urllabel")),
          tone: cell(at("tone")), role: cell(at("role")), kind: cell(at("kind")),
          match: cell(at("match")).split(";").map((s) => s.trim()).filter(Boolean),
        };
        contacts.push(one);
        const was = before.get(one.id);
        if (!was) { created++; return; }
        /* FIX 5 - a deliberate mirror of adminSaveContacts's own line, which is the only
           place `kind` is decided: anything that is not "external" is stored as "". */
        const asStored = (k) => (String(k || "") === "external" ? "external" : "");
        const same = ["need", "area", "url", "urlLabel", "tone", "role"]
            .every((k) => String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]))
          && asStored(was.kind) === asStored(one.kind)
          && (was.match || []).join("|") === one.match.join("|");
        same ? unchanged++ : updated++;
      });
      /* THE IDS, NOT JUST THE COUNT — 4 September 2026. A row the sheet leaves out is taken off
         the site, and the floor under adminSaveContacts now requires the caller to SAY SO by
         name rather than leaving it to be inferred from an absence. The director has already
         seen this same set as `removed` in the preview and pressed apply. */
      const goneIds = curList
        .filter((c) => !contacts.some((x) => x.id && x.id === String(c.id || "")) && !refusedIds.has(String(c.id || "")))
        .map((c) => String(c.id || ""));
      const removed = goneIds.length;
      const counted = { created, updated, unchanged, rejected: problems.length, problems,
                        preview: { added: new Array(created), changed: new Array(updated),
                                   removed: new Array(removed) } };
      if (!body.apply) return ok({ applied: false, ...counted });
      if (!contacts.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      /* EDIT-1 — ITS BASE IS THE STORE, read in this same request (curList above came out of
         it). An import that sent no base would take the no-base path, where nothing can be
         removed, and the `removed` count this pane has already shown the director would be a
         lie on the very next line. */
      const saved = await contentRoutes.adminSaveContacts.run(
        { body: { contacts, remove: goneIds, base: ctOvNow }, session });
      if (!saved.ok) return saved;
      return ok({ applied: true, ...counted });
    },
  },

  /* ===== SOY-4, 26 August 2026 - THE LINKS SHEET ==============================================
     NEW, tier SUPER, and the tier is not a choice: applying it calls adminSetLinkHidden, which
     is super, so anything less would be an action that can refuse itself halfway. The Start of
     Year pane is superOnly, so nothing is lost.

     TWO CALLS, IN THIS ORDER, AND THE ORDER IS THE WHOLE SAFETY.
     adminSaveLinks force-preserves `hidden` off the STORED registry and cannot un-hide - that
     is why a `hidden` column needs a second call at all. adminSetLinkHidden can, but it takes
     an ABSOLUTE MAP: its loop walks every stored entry and un-hides every one the map does not
     name. So this sends ONE call carrying the complete post-import hidden set, and sends it
     AFTER the save, because its guards read the STORED registry and refuse an id they have
     never seen. Neither existing action is edited; this is the two-call sequence decision I3
     names, written the only way that is not destructive. */
  adminImportLinks: {
    tier: "super",
    async run({ body, session }) {
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const head = grid[0].map((h) => String(h == null ? "" : h).trim().toLowerCase());
      const at = (n) => head.indexOf(n);
      const iId = at("id"), iLabel = at("label"), iUrl = at("url");
      if (iId < 0 || iLabel < 0 || iUrl < 0) {
        return no(fmt("srv:soy:links-header",
          "Unable to Read the Links Sheet. Download the spreadsheet again."));
      }
      /* DATA-002 - the registry AS IT STANDS: shipped rows with the stored differences over
         them. Reading a stored whole copy meant a shipped row the database had never been
         told about counted as `created` and could have its id minted a second time. */
      /* EDIT-1 (review) — ONE READ, and the list derived from it, for the reason written at
         adminSetLinkHidden: the base must be the map THIS list came from, or a save landing
         between the two reads is reverted rather than reported. */
      const lkOvNow = await listOverrides("links");
      const stored = { entries: mergeList(shippedList("links"), lkOvNow) };
      const before = new Map((stored.entries || []).map((e) => [String(e.id || ""), e]));
      const used = new Set(before.keys());
      /* adminSaveLinks REFUSES a row with no id and mints nothing, while the help sheet tells a
         director an empty id is what makes a row new. So a blank id becomes a slug of the
         label here, in this new action, rather than by changing that one. */
      const slug = (label) => {
        const base = String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "").slice(0, 40) || "link";
        let id = base, n = 2;
        /* SWP-4 — the three prototype names count as taken: the router refuses them as a key anywhere in a request. */
        while (used.has(id) || PROTOTYPE_KEYS.includes(id)) { id = base + "-" + n; n++; }
        used.add(id);
        return id;
      };
      const entries = [], hidden = {}, problems = [];
      let created = 0, updated = 0, unchanged = 0;
      grid.slice(1).forEach((row, n) => {
        if (!row || !row.length || row.every((c) => !String(c == null ? "" : c).trim())) return;
        /* csvUncell — this file is one the site exports and reads back. See
           netlify/lib/csv.mjs. */
        const cell = (i) => (i < 0 ? "" : readCsvCell(row[i]));
        const label = cell(iLabel), url = cell(iUrl);
        if (!label || !url) {
          problems.push({ row: n + 2, message: fmt("srv:soy:links-needs-both",
            "Row {row} needs a label and an address.", { row: n + 2 }) });
          return;
        }
        const id = cell(iId) || slug(label);
        const one = { id, label, url,
                      short: cell(at("short")), owner: cell(at("owner")) };
        const lastChecked = before.get(id) && before.get(id).lastChecked;
        if (lastChecked) one.lastChecked = lastChecked;
        entries.push(one);
        /* THE COMPLETE MAP: every entry, hidden or not. An id left out of it is un-hidden by
           the action's own loop, so "not hidden" has to be said, not omitted. */
        if (/^(yes|true|1|hidden)$/i.test(cell(at("hidden")))) hidden[id] = true;
        const was = before.get(id);
        if (!was) { created++; return; }
        const same = ["label", "url", "short", "owner"]
          .every((k) => String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]))
          && !!was.hidden === !!hidden[id];
        same ? unchanged++ : updated++;
      });
      /* DATA-002 - A ROW THE SHEET LEAVES OUT IS HIDDEN, NEVER DELETED, and this is where that
         has to be SAID. The two-call sequence below ends with adminSetLinkHidden, whose map is
         ABSOLUTE: an id it does not name is un-hidden. So an id the sheet dropped has to be in
         the map as hidden, or the save's own hide would be undone one line later and the row
         would come back. `removed` counts the same ids and still means what a director reads
         it as: these stop showing on the Links board. */
      const gone = (stored.entries || [])
        .filter((e) => !entries.some((x) => x.id === String(e.id || "")));
      gone.forEach((e) => { hidden[String(e.id || "")] = true; });
      const removed = gone.length;
      const counted = { created, updated, unchanged, rejected: problems.length, problems,
                        preview: { added: new Array(created), changed: new Array(updated),
                                   removed: new Array(removed) } };
      if (!body.apply) return ok({ applied: false, ...counted });
      if (!entries.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      /* EDIT-1 — ITS BASE IS THE STORE, read in this same request (`stored` above came out of
         it), for adminImportContacts' reason: an import that sent no base could not take a row
         off the site, and this pane has already shown the director a `removed` count. */
      const saved = await contentRoutes.adminSaveLinks.run({
        body: { registry: { ...stored, entries }, remove: gone.map((e) => String(e.id || "")),
                base: lkOvNow }, session });
      if (!saved.ok) return saved;
      /* ONE call, the whole map, after the save. Its refusals are the caller's to surface. */
      const hid = await contentRoutes.adminSetLinkHidden.run({ body: { hidden }, session });
      if (!hid.ok) return hid;
      return ok({ applied: true, registry: hid.registry, ...counted });
    },
  },

  adminSetLinkHidden: {
    tier: "super",
    async run({ body }) {
      const want = body.hidden;
      if (!want || typeof want !== "object" || !Object.keys(want).length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      /* DATA-002 — the known ids are the SHIPPED registry plus whatever a director has added,
         which is what listNow() returns. Reading them out of a stored whole copy is what let a
         shipped row stop existing as far as this action was concerned. */
      /* EDIT-1 (review, 16 September 2026) — ONE READ, AND THE LIST IS DERIVED FROM IT.
         The rows and the `base` handed to saveListOverrides below used to be two separate reads
         of the same key, and a save landing between them makes the base NEWER than the rows:
         mergeBucket then reads a key that is in the base and absent from this list as a
         deliberate revert and DELETES it, with no conflict and nothing said. It is the same
         pairing the link editor dialog had on the browser side. Two requests on this site are
         two function instances against one database, so the gap between two awaits is real. */
      const ovNow = await listOverrides("links");
      const reg = { entries: mergeList(shippedList("links"), ovNow) };
      if (!reg.entries || !reg.entries.length) return no(fmt("srv:links:no-links-yet", "There are no links to change yet."));
      const known = new Set(reg.entries.map((e) => e.id));
      const unknown = Object.keys(want).filter((id) => !known.has(id));
      if (unknown.length) return no(fmt("srv:links:no-link-called", 'Unable to Save. No link is called "{id}".', { id: unknown[0] }));
      /* SWP-5 (R3 residual 3, addendum 9 Batch 1, 5 Oct 2026) — EACH NAMED ROW TO THE STATE IT ASKS FOR: `true` hides it,
         `false` shows it, and a row the body does not name is left exactly as stored. The whole set used to be rebuilt from
         the body, so a stale editor dialog showed again a link another director had hidden since it opened, and a link the
         dialog never listed was shown by omission. Sending the same state twice leaves it there. */
      const named = (e) => Object.prototype.hasOwnProperty.call(want, e.id);
      const showing = reg.entries.filter((e) => (named(e) ? want[e.id] !== true : !e.hidden)).length;
      if (!showing) return no(fmt("srv:links:leave-one-showing", "Unable to Save. Leave at least one link showing."));
      reg.entries.forEach((e) => { if (!named(e)) return; if (want[e.id] === true) e.hidden = true; else delete e.hidden; });
      /* THE MAP IS ABSOLUTE and this is the one action allowed to write it, so the hidden set
         comes off these rows rather than being carried through. NO FLOOR HERE, deliberately:
         this action IS the explicit per-row Hide the floor sends a director to, it carries
         every row, and it has refused a map that leaves nothing showing four lines above. */
      const hidSaved = await saveListOverrides("links", reg.entries, [], ovNow);
      return ok({ registry: hidSaved.ov, ...listSaveReply(hidSaved) });
    },
  },

  adminSaveLinks: {
    tier: "admin",
    async run({ body }) {
      const reg = body.registry || {};
      /* NOT `|| !reg.entries.length` any more — see adminSaveWorkshops above for why an empty
         list is answered by the floor and not by this sentence. */
      if (!Array.isArray(reg.entries)) return no("Nothing to save.");
      /* DATA-002 — the list AS IT STANDS, which is the shipped registry with the stored
         differences over it, not a copy of the whole thing out of the database. */
      const stored = { entries: await listNow("links") };
      const wasHidden = new Map((stored.entries || []).map((e) => [e.id, !!e.hidden]));
      reg.entries.forEach((e) => {
        if (wasHidden.get(e.id)) e.hidden = true; else delete e.hidden;
      });
      const seen = new Set();
      let badRow = 0, badLabel = 0, dupe = "";
      reg.entries.forEach((e, i) => {
        /* PUT THE SCHEME ON FIRST, THEN JUDGE THE ROW. A registry row pasted as
           `style.badgersupports.org` used to fail the whole save; now it is stored with its
           https:// and only a row with no address, or an address this build will not open,
           is refused. What an address may BE is LINK_ADDR_RE in ../lib/weburl.mjs — https://
           because these are the organisation's own addresses, and mailto: because one of them
           is a person to write to. Its twin is in the Mock, in that half's words. */
        e.url = normalizeWebUrl(e.url, { allowInSite: false }).url;
        if (!badRow && (!e.id || !e.label || !LINK_ADDR_RE.test(String(e.url || "")))) badRow = i + 1;
        /* SEC1, 31 August 2026 — the same rule on the other store that feeds edt(). A registry
           label is painted raw into the Governing Documents cards on Executive
           (repo/assets/js/app.js dpAuthority), this action is tier `admin`, and it has never
           looked at a label beyond checking that there is one. Counted separately from `badRow`
           so the refusal can say what is actually wrong with the row. */
        if (!badLabel && hasMarkup(e.label)) badLabel = i + 1;
        const k = String(e.url || "").replace(/\/+$/, "").toLowerCase();
        if (k && seen.has(k)) dupe = e.label || e.id;
        if (k) seen.add(k);
      });
      if (badRow) return no(`Row ${badRow} needs an id, a label, and an address starting with https:// or mailto:.`);
      if (badLabel) return no(fmt("srv:links:no-markup-in-the-label", "Row {row} cannot have < or > in its label.", { row: badLabel }));
      if (reg.entries.some((e) => e.url && !LINK_ADDR_RE.test(String(e.url)))) {
        return no("Links need to start with https:// or mailto:");
      }
      if (dupe) return no(`Two entries share an address (${dupe}). One address, one entry.`);
      /* DATA-002 — the differences. THE HIDDEN SET IS NOT REPLACED HERE ANY MORE, 4 September
         2026, and this is finding 5 of the preflight review.
         It used to be handed `keepHidden = prev.hidden`, which saveListOverrides() wrote over
         `ov.hidden` wholesale — so the hide listDiff had just derived from the row's ABSENCE was
         thrown away. Remove on the Link Registry pane spliced the row out, this action reported
         "Changes Saved. Linked pages updated.", and the link was back on the Links list and on
         every directorate page the next time anybody loaded one. A plain admin therefore had no
         working way to take a link off the site at all.
         WHAT KEEPS HIS 15 AUGUST RULING is the loop twenty lines above: every row this save
         carries has its `hidden` flag restored from what is stored, so this action still cannot
         UN-hide one — that is adminSetLinkHidden, declared super. What it can do, and now does,
         is record the hide a director made by pressing Remove: an absence is a hide, which is
         listDiff's own rule and the same rule the contacts pane has always relied on. AND IT
         MUST BE NAMED: `remove` is the ids the pane's Hide was actually pressed on, and an
         absence nobody named is refused rather than obeyed (listFloor, finding 6). */
      const lkBad = await listFloor("links", reg.entries, body.remove);
      if (lkBad) return no(lkBad);
      const lkSaved = await saveListOverrides("links", reg.entries, body.remove, body.base);
      return ok({ registry: lkSaved.ov, ...listSaveReply(lkSaved) });
    },
  },

  adminSaveContacts: {
    tier: "admin",
    async run({ body }) {
      const list = Array.isArray(body.contacts) ? body.contacts : [];
      /* THE ID SURVIVES A SAVE. It used to be dropped here and in the Mock, which was
         harmless only while nothing referenced one. A training section now names a contact by
         id, so a dropped id is a sentence that stops resolving the first time a director
         edits this list — and it would have failed silently, on their screen, weeks later.
         Ids are minted, never renumbered and never reused: renumbering is the same bug wearing
         a different hat, because a token points at a number. */
      /* DATA-002 — AND EVERY ID THE SHIPPED FILE HOLDS, hidden ones included. A shipped row a
         director removed is now HIDDEN rather than deleted, so its id is still taken; minting
         it again would make a brand new contact silently overwrite the hidden one, and "ids are
         minted, never renumbered and never reused" would stop being true the first time
         somebody used Remove and then Add. */
      const shippedIds = new Set(shippedList("contacts").map((c) => String(c && c.id || "")));
      const used = new Set([...list.map((c) => String(c && c.id || "")), ...shippedIds]
        .filter((s) => /^c\d+$/.test(s)));
      let next = 1;
      const mint = () => {
        while (used.has("c" + next)) next++;
        used.add("c" + next);
        return "c" + next;
      };
      /* REFUSED, NOT BLANKED — API-2, 16 September 2026. adminSaveArea states this rule further
         down this same file and this handler broke it four ways at once, every one of them
         answering ok: an empty `need` dropped the whole row, an address that is not a link was
         stored as "", an area the site does not have was blanked, and a row with no keywords
         was kept and could never resolve to anybody. The Mock refused all four by name; this
         half now runs the Mock's predicate, with the Mock's sentence, over the same inputs.
         FIRST offending row, not the last, in both halves.
         THE SHIPPED ROWS ARE EXEMPT FROM THE DESCRIPTION TEST, NOT FROM THE ADDRESS ONE. `Add a
         need` puts an empty row on the pane and the description test is what refuses it if
         nobody fills it in. A row the FILE ships is a different thing: one of them — the SPILL
         desk's c14 — carries no `need` at all and is rendered from its `label` and `role`
         instead (counted 4 September 2026; c15 and c16, named here until then, have carried
         needs since). Dropping those used to delete them from the stored whole list, which is
         exactly how the SPILL contacts went missing between 24 and 28 August 2026; under
         DATA-002 it would HIDE them, which is the same disappearance wearing a better name.
         Keeping them by id is the fix. Twin in the Mock. */
      const clean = [];
      let badRow = 0, badArea = false;
      list.slice(0, 60).forEach((raw, i) => {
        const c = raw || {};
        const shippedRow = shippedIds.has(String(c.id || ""));
        const need = plain(c.need, 80);
        const match = (Array.isArray(c.match) ? c.match : []).slice(0, 12)
          .map((m) => plain(m, 40)).filter(Boolean);
        /* An external contact has nobody on the roster to match against, so it is the one row
           that may carry no keywords. It needs a label instead — the check moves, it does not
           disappear. */
        const ext = c.kind === "external";
        if (!shippedRow && (!need || (!match.length && !ext))) { if (!badRow) badRow = i + 1; return; }
        const url = String(c.url || "").trim();
        if (url && !/^(https?:\/\/|mailto:)/.test(url)) { if (!badRow) badRow = i + 1; return; }
        if (c.area && !AREA_IDS.includes(c.area)) { badArea = true; return; }
        clean.push({
          id: /^c\d+$/.test(String(c.id || "")) ? String(c.id) : mint(),
          need,
          match,
          tone: plain(c.tone, 20),
          area: AREA_IDS.includes(c.area) ? c.area : "",
          url,
          /* F4 (Q18/O54) — a shipped row may carry `ref` into the link registry instead of an
             address (contacts c1); carrying it here keeps a pane save from dropping it. */
          ref: plain(c.ref, 60),
          urlLabel: plain(c.urlLabel, 60),
          /* An external contact is someone not on the roster — UW or UHS staff — so the label
             and target are set explicitly instead of resolved against the roster. Same
             registry, same pane; never a second contacts system. */
          kind: ext ? "external" : "",
          label: plain(c.label, 80),
          /* What a sentence says when nobody holds the post. Without it a vacant post either
             reads blank or invents a holder, and both are worse than naming the role. */
          role: plain(c.role, 80),
          note: plain(c.note, 400),
        });
      });
      if (badRow) return no(fmt("srv:resources:row-needs-a-description-at", "Row {row} needs a description, at least one keyword, and a link that starts with https:// if it has one.", { row: badRow }));
      if (badArea) return no(fmt("srv:general:that-is-not-an-area", "That is not an area."));
      /* DATA-002 — the differences, never the list. A shipped contact this save left out is
         HIDDEN rather than deleted (listDiff's own rule), so the Remove button on the pane
         still removes it from every page and a single key puts it back.
         AND THE FLOOR, 4 September 2026 — finding 6. This action had no length check and no
         leave-one-showing rule, so an empty pane and one press hid all twelve shipped contacts
         site-wide. A row is taken off only when the save NAMES it in `remove`; an absence
         nobody named is refused, by name and by count. */
      const ctBad = await listFloor("contacts", clean, body.remove);
      if (ctBad) return no(ctBad);
      const ctSaved = await saveListOverrides("contacts", clean, body.remove, body.base);
      return ok({ contacts: ctSaved.ov, ...listSaveReply(ctSaved) });
    },
  },

  adminSaveQuiz: {
    tier: "admin",
    async run({ body }) {
      const key = String(body.key || "").trim();
      if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(key)) return no(fmt("srv:quiz:bad-key", "That is not a module the checks belong to."));
      const list = body.quiz;
      if (!Array.isArray(list) || !list.length) return no(fmt("srv:quiz:nothing-to-save", "A module needs at least one question."));
      if (list.length > 20) return no(fmt("srv:quiz:too-many", "A module takes at most 20 questions."));

      const seen = new Set();
      const clean = [];
      for (let i = 0; i < list.length; i++) {
        const fault = quizFault(list[i], i + 1);
        if (fault) return no(fault);
        const q = list[i] || {};
        /* An incoming id is PRESERVED — progress and bookmarks key on it, so minting a new
           one on every save would silently reset who has answered what. */
        let id = String(q.id || "").trim();
        if (!id || seen.has(id)) id = `q${i + 1}x${shortId(5)}`;
        seen.add(id);
        /* R-12, 3 September 2026 — QUIZ TEXT IS PLAIN, AND THE STORE IS WHERE THAT IS DECIDED.
           Every one of these five fields went through sanitizeHTML(), which KEEPS an allowed
           tag; and every one of them is printed through esc() in repo/assets/js/app.js's
           quizHTML(). So a `<strong>` a director typed was stored as a tag and then painted as
           the LETTERS "<strong>" in the middle of the question — never dangerous, and never
           what anybody meant. The copy rules say quiz text carries no markup, so plainOnly() is
           the rule that matches: it removes the brackets and keeps every other character, which
           is why "Food & Shelter" still reads as it was typed. The escape on output STAYS —
           this is the belt, not a replacement for the braces. */
        clean.push({
          id,
          q: plainOnly(String(q.q)).slice(0, 400),
          options: q.options.map((o) => plainOnly(String(o)).slice(0, 200)),
          answer: q.answer,
          why: plainOnly(String(q.why || "")).slice(0, 900),
          /* whyWrong takes a string (unchanged) or an array of per-option strings, mirrored from
             the Mock in app.js so a string still round-trips as a string and an array survives
             the same 900-char cap per entry. */
          whyWrong: Array.isArray(q.whyWrong)
            ? q.whyWrong.map((w) => plainOnly(String(w || "")).slice(0, 900))
            : plainOnly(String(q.whyWrong || "")).slice(0, 900),
          src: plainOnly(String(q.src || "")).slice(0, 200),
        });
      }

      const store = (await kvGet("quizov", {})) || {};
      /* this module's questions before the write, for Change History (AD4OCT-9) */
      const quizWas = store[key] || [];
      /* PLAT-C2 Build 2 — the base at this save's own scope: this module's list as it
         stood when the editor opened (an absent entry digests as null, which is what
         the editor's base digests while the shipped questions stand). Another
         module's save does not move it. */
      if (body.base != null && body.base !== digest(store[key] === undefined ? null : store[key])) {
        return no(fmt("srv:quiz:stale", "Unable to Save. Somebody else changed this module's checks since you opened them. Reload and make your change again."));
      }
      store[key] = clean;
      /* The store-wide refusal survives the move even though the 9 KB cap that caused it does
         not. The Mock enforces it, and a demo that accepts a set production would refuse is
         exactly the divergence the parity rule exists to prevent. Retire it in both halves in
         one edit or not at all. */
      if (JSON.stringify(store).length > 8500) {
        return no(fmt("srv:quiz:too-big", "The edited checks no longer fit. Shorten an explanation and try again."));
      }
      await kvSet("quizov", store);
      return ok({ quiz: store, _log: { target: key, prev: { key, quiz: quizWas } } });
    },
  },

  /* ----- resources ----- */

  adminSaveResources: {
    tier: "admin",
    async run({ body, session }) {
      const d = body.resources || {};
      if (!body.edits) {
        const err = checkResources(d);
        if (err) return no(err);
      }
      return resSaveVersioned(prev => {
        const edit = body.edits ? resApplyEdits(prev, body.edits, RES_URL_COLS) : { merged: d, conflicts: [] };
        if (edit.error) return { reply: no(edit.error) };
        if (edit.conflicts.length) return { reply: { ok: false, conflicts: edit.conflicts, current: prev,
          error: fmt("srv:resources:conflict", "Somebody else changed this resource while you had it open. Your copy has not been saved. Look at theirs first.") } };
        const next = edit.merged;
        const bad = checkResources(next);
        if (bad) return { reply: no(bad) };
        return { next, extra: { _log: { prev } } };
      }, body.current, (session && session.u) || "", RES_SOURCE_EDITED);
    },
  },

  /* PLAT-C1, 25 October 2026 — ONE RESOURCE, CHANGED FIELD BY FIELD. The pencil on a card used
     to send the whole library from the copy that director's page loaded, so a second director
     saving later put back every record the first had changed since — silently, and with a
     version that said it was theirs. This takes only the fields the editor changed, each with
     the digest of the value it was edited from, and merges them onto the stored record with
     the one rule netlify/lib/merge.mjs already holds (his ruling of 7 Aug 2026: "Keep both
     people's work. Stop only on a real clash."). Two people changing different fields both
     land; two changing the same field is a conflict, and NOTHING is written — the second
     editor's words stay in their open dialog, the first's stay in the library, and the reply
     carries the record as it now stands so the screen can show theirs.
     The stored document is still the one owning record and still versioned whole, so
     adminRollbackResources undoes this exactly as it undoes a list save. `editedBy` and
     `editedAt` are this record's who and when (BLK-FIND O37), stamped here and never taken from
     the browser; `hiddenBy` and `hiddenAt` moved here from the client for the same reason.
     The Admin list editor batches the same per-field merge. Legacy list callers and imports
     still deliberately replace the whole document. */
  adminSaveResource: {
    tier: "admin",
    async run({ body, session }) {
      const id = String(body.id || "");
      const fields = body.fields && typeof body.fields === "object" && !Array.isArray(body.fields) ? body.fields : null;
      if (!id || !fields || !Object.keys(fields).length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const bad = firstUnsafeKey(fields);
      if (bad) return no(unsafeKeyMessage(bad));
      return resSaveVersioned(prevDoc => {
        const at = (prevDoc.items || []).findIndex((it) => it && it.id === id);
        if (at < 0) return { reply: no(fmt("srv:resources:gone", "Unable to Save. That resource is no longer in the library.")) };
        const was = prevDoc.items[at];
        const incoming = {};
        for (const [f, entry] of Object.entries(fields)) {
          if (!RES_COLS.includes(f) || f === "id" || RES_GENERATED.has(f) || !isChangeEntry(entry)) {
            return { reply: no(fmt("srv:resources:not-a-field", "Unable to Save. {field} is not a field a resource can change here.", { field: f })) };
          }
          const v = entry.value;
          incoming[f] = {
            base: entry.base == null ? null : String(entry.base),
            value: RES_FLAGS.has(f) ? (v ? 1 : null)
              : RES_LISTS.has(f) ? (Array.isArray(v) ? v.map((x) => String(x)) : [])
              : (v == null ? "" : String(v)),
          };
        }
        const { merged, conflicts } = mergeBucket(was, incoming);
        if (Object.keys(conflicts).length) {
          return { reply: { ok: false, conflicts, current: was,
                   error: fmt("srv:resources:conflict", "Somebody else changed this resource while you had it open. Your copy has not been saved. Look at theirs first.") } };
        }
        const by = (session && session.u) || "";
        const now = new Date().toISOString();
        if (!merged.hidden) { delete merged.hiddenBy; delete merged.hiddenAt; }
        else if (!was.hidden) { merged.hiddenBy = by; merged.hiddenAt = now; }
        merged.editedBy = by;
        merged.editedAt = now;
        /* A whole copy: checkResources normalises addresses in place, and the version below
           diffs the document as it stood against this one. */
        const nextDoc = structuredClone(prevDoc);
        nextDoc.items[at] = merged;
        const err = checkResources(nextDoc);
        if (err) return { reply: no(err) };
        const next = nextDoc.items[at];
        return { next: nextDoc, extra: { resource: next, _log: { target: id, prev: was, next } } };
      }, body.current, (session && session.u) || "", RES_SOURCE_EDITED);
    },
  },

  adminResourcesCsv: {
    tier: "admin",
    async run({ body }) {
      const d = body.current || (await kvGet("resources", { items: [] })) || { items: [] };
      return ok({ csv: resourcesToCsv(d), columns: RES_COLS, rows: (d.items || []).length });
    },
  },

  adminImportResources: {
    tier: "admin",
    async run({ body, session }) {
      const current = body.current || (await kvGet("resources", { items: [] })) || { items: [] };
      let incoming;
      try { incoming = csvToResources(String(body.csv || ""), current); }
      catch (e) { return no(String(e.message || e)); }
      const unknown = incoming.__unknownColumns || [];
      delete incoming.__unknownColumns;
      const err = checkResources(incoming, definedTags(body.vocab, current));
      if (err) return no(err);
      const termsErr = importTerms(incoming, current, body.vocab);
      if (termsErr) return no(termsErr);

      const preview = diffResources(current, incoming);
      preview.unknownColumns = unknown;
      if (!body.apply) return ok({ preview, applied: false });
      return resSaveVersioned(() => ({ next: incoming, extra: { preview, applied: true } }),
        current, (session && session.u) || "", "Imported from a file");
    },
  },

  /* ------------------------------------------------------------ ROLL BACK THE WHOLE SITE
     His ask, 1 August 2026: "The aility to roll back the webiste as well".

     A SITE SNAPSHOT IS EVERY EDITABLE STORE, TAKEN TOGETHER, and "together" is the whole point.
     The resource list already had its own history and the events list now has one, but a
     director who has spent an afternoon editing has changed page wording, links, contacts, the
     quiz and three directorate pages, and rolling those back one at a time is not undoing an
     afternoon — it is six separate decisions taken in the wrong order. One snapshot restores
     the state, not the pieces.

     WHAT IS IN IT, and it is DERIVED from one list rather than remembered in three places:
     every key the site's own admin actions write. What is NOT in it, deliberately:
       · `people`, credentials, sessions, progress and preferences — those are members' own
         records, not the site's content, and rolling a person's training completion backwards
         because a director mistyped a heading would be a different and much worse bug;
       · announcements and shoutouts — they are dated posts, not settings, and restoring an
         old snapshot would resurrect a deleted one;
       · photos and event images — 60 KB of base64 each, and nothing in a wording mistake
             touches them. They are left exactly as they are by a restore.
     Each exclusion is a decision; none is an oversight, and this comment is the record. */
  /* What the site has spent today. A number a director can look at, not a record of behaviour:
     it is the current day only, it is not tied to any page, and it is never read again after
     midnight. */
  /* Who made how many requests today is for a super admin, whose screen shows it. A director gets the same figures with
     no person on them. */
  /* ---------------------------------------------- KNOWLEDGEBASE REVIEW QUEUE (EXPLORE-D).
     The queue the freshness check fills (the block above resSaveVersioned): read it, decide a
     finding, save the alert settings, or run the check now. Tier "admin", and named in the
     resources grant, so the grant is the capability, exactly as for the library itself. A
     decision writes only what its row proposed; the referral field is in no proposal and no
     code path here names it. */
  adminKbQueue: {
    tier: "admin",
    async run() {
      const settings = await kbReadSettings();
      const open = await sql`SELECT * FROM kb_review_queue WHERE status = 'open' ORDER BY detected_at, id`;
      const decided = await sql`SELECT * FROM kb_review_queue WHERE status IN ('approved', 'declined')
                                  ORDER BY decided_at DESC NULLS LAST, id LIMIT 20`;
      const doc = await kbLibraryDoc();
      const names = {};
      (doc.items || []).forEach((it) => { if (it && it.id) names[it.id] = it.name || ""; });
      const withNames = (rows) => rows.map((r) => ({ ...kbRowOut(r), resName: names[r.res_id] || "" }));
      return ok({ settings, open: withNames(open), decided: withNames(decided) });
    },
  },
  adminKbDecide: {
    tier: "admin",
    async run({ body, session }) {
      const id = String(body.id || "");
      const decision = body.decision === "decline" ? "declined" : body.decision === "approve" ? "approved" : "";
      if (!id || !decision) return no(fmt("srv:kb:nothing-to-decide", "Unable to Save. That decision was not understood."));
      const rows = await sql`SELECT * FROM kb_review_queue WHERE id = ${id}`;
      if (!rows.length) return no(fmt("srv:kb:gone", "Unable to Save. That finding is no longer in the queue."));
      const row = rows[0];
      if (row.status !== "open") return no(fmt("srv:kb:already-decided", "Unable to Save. That finding has already been decided."));
      const proposed = row.proposed || {};
      const doc = await kbLibraryDoc();
      if (decision === "approved" && row.kind !== "new") {
        const applied = await resSaveVersioned((prevDoc) => {
          const at = (prevDoc.items || []).findIndex((it) => it && it.id === row.res_id);
          if (at < 0) return { reply: no(fmt("srv:kb:resource-gone", "Unable to Save. That resource is no longer in the library.")) };
          const items = prevDoc.items.slice();
          const rec = { ...items[at] };
          if (row.kind === "changed") {
            if (proposed.name) rec.name = String(proposed.name);
            if (proposed.publisher) rec.publisher = String(proposed.publisher);
            if (proposed.officialUrl) { rec.officialUrl = String(proposed.officialUrl); rec.url = String(proposed.officialUrl); }
            if (proposed.reviewedAt) rec.reviewedAt = String(proposed.reviewedAt);
          } else if (row.kind === "changed-text") {
            if (proposed.what != null) rec.what = String(proposed.what);
          } else if (row.kind === "removed" || row.kind === "inaccessible") {
            rec.approvalStatus = "retired";
          }
          items[at] = rec;
          return { next: { ...prevDoc, items } };
        }, doc, session.u, "KnowledgeBase review");
        if (!applied.ok) return applied;
      }
      if (decision === "approved" && row.kind === "new") {
        const applied = await resSaveVersioned((prevDoc) => {
          const items = (prevDoc.items || []).slice();
          if (items.some((it) => it && String(it.externalId || "") === row.external_id)) {
            return { reply: no(fmt("srv:kb:already-carried", "Unable to Save. The library already carries that article.")) };
          }
          items.push({
            id: "kb-" + row.external_id, name: String(proposed.name || ""), what: String(proposed.what || ""),
            url: String(proposed.officialUrl || ""), officialUrl: String(proposed.officialUrl || ""),
            source: KB_SOURCE, publisher: String(proposed.publisher || ""), externalId: row.external_id,
            reviewedAt: String(proposed.reviewedAt || ""), reviewedByRole: "", approvalStatus: "approved",
            referral: "", cats: [], cat: "", tags: [], hidden: false,
            verified: new Date().toISOString().slice(0, 10),
          });
          return { next: { ...prevDoc, items } };
        }, doc, session.u, "KnowledgeBase review");
        if (!applied.ok) return applied;
      }
      await sql`UPDATE kb_review_queue SET status = ${decision}, reviewer_role = ${session.t || ""},
                  decided_by = ${session.u || ""}, decided_at = NOW() WHERE id = ${id}`;
      if (row.res_id) await kbMaybeClearMark(row.res_id, session.u);
      const after = await sql`SELECT * FROM kb_review_queue WHERE id = ${id}`;
      return { ...ok({ row: kbRowOut(after[0]) }),
        _log: { summary: fmt("srv:kb:log-decide", "KnowledgeBase review: {kind} finding for {name} {decision}",
                  { kind: row.kind, name: row.prev_state && row.prev_state.name || (proposed && proposed.name) || row.external_id,
                    decision: decision === "approved" ? "approved" : "declined" }),
                target: "kb_review_queue", prev: { status: "open" }, next: { status: decision } } };
    },
  },
  adminKbSaveSettings: {
    tier: "admin",
    async run({ body, session }) {
      const cur = await kbReadSettings();
      const alertsOn = body.alertsOn === true;
      const alertRecipient = String(body.alertRecipient || "").trim();
      const alertDirector = String(body.alertDirector || "").trim();
      const emailOk = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
      if (alertsOn && (!emailOk(alertRecipient) || !emailOk(alertDirector))) {
        return no(fmt("srv:kb:alerts-need-addresses", "Unable to Save. Alerts need both email addresses before they can be switched on."));
      }
      if (alertsOn && alertRecipient.toLowerCase() === alertDirector.toLowerCase()) {
        return no(fmt("srv:kb:alerts-must-differ", "Unable to Save. The two alert addresses must differ."));
      }
      const next = { ...cur, alertsOn, alertRecipient, alertDirector };
      await kbWriteSettings(next, session.u || "");
      return ok({ settings: await kbReadSettings() });
    },
  },
  adminKbRunCheck: {
    tier: "admin",
    async run() {
      const r = await asMaintenance(() => kbSweepNow());
      if (r && r.raised) await wakeMailSender();
      const settings = await kbReadSettings();
      return ok({ checked: r.checked, raised: r.raised, lastRunAt: settings.lastRunAt, nextDueAt: settings.nextDueAt });
    },
  },
  rateStatus: {
    tier: "admin",
    async run({ session }) {
      const today = await rateToday();
      return ok(isSuperTier(session.t) ? today : { ...today, people: [] });
    },
  },

  siteVersions: {
    tier: "super",
    async run() {
      const rows = await versionRows("site");
      return ok({ versions: rows.map(versionMeta).reverse(), keep: VER_KEEP, stores: SITE_STORES });
    },
  },

  adminSnapshotSite: {
    tier: "super",
    async run({ body, session }) {
      const now = await readSiteState();
      const rec = await recordVersion("site", null, now, session.u,
        plain(body.note, 120) || "Saved by hand", siteSummary);
      return ok({ version: rec.version, pruned: rec.pruned, stores: SITE_STORES.length });
    },
  },

  adminRollbackSite: {
    tier: "super",
    async run({ body, session }) {
      const n = Number(body.v || 0);
      const target = await versionOne("site", n);
      if (!target || !target.data) return no("That version is no longer stored.");
      const current = await readSiteState();
      const preview = siteDiff(current, target.data);
      if (!body.apply) return ok({ preview, applied: false, v: n });
      /* The CURRENT state is snapshotted first and the restore is recorded after, so the thing
         you rolled away from is reachable in one click. Same rule as every other history here:
         a restore is a new version, never an erasure. */
      for (const k of SITE_STORES) {
        if (!Object.prototype.hasOwnProperty.call(target.data, k)) continue;
        if (k === "events") {
          const beforeTrainingEvents = await readEvents();
          await replaceAllEvents(Array.isArray(target.data[k]) ? target.data[k] : []);
          for (const id of new Set(beforeTrainingEvents.concat(target.data[k] || []).map(e => e.id))) await hiringEventChanged(id);
          /* C-6 — the sign-ups follow a whole-site rollback as they follow an events one. */
          await volReconcileAfterReplaceRun(session.u);
        }
        else if (k === "ovimg") await replaceOvImages(target.data[k]);
        else await kvSet(k, target.data[k]);
      }
      const rec = await recordVersion("site", current, target.data, session.u,
                                      `Restored from version ${n}`, siteSummary);
      return ok({ preview, applied: true, v: n, version: rec.version, pruned: rec.pruned });
    },
  },

  /* B-06 — THE WHOLE INTRANET, AS A FILE. See the header above readBackup() for what is in it,
     what is not, and why each of those is a decision. `super`, for the reason stated there.

     AUD-001 — an export is an act, not a look. This one hands over every person's roster row
     and every consent record, so the edit log records who took it and how many rows, and never
     a name, an address or a field.
     IT DOES NOT HAND OVER A SIGN-IN. That is what this sentence said until 16 September 2026
     (REQ-10) and readBackup() has never read one — F1-5 took `signins` out of the file on
     4 September and repo/assets/js/app.js's own note beside the pane has said so ever since,
     so the repo held both readings of the same fact. The tier and the logging are right on the
     roster-row ground alone. */
  adminSiteBackup: {
    tier: "super",
    async run({ body, session }) {
      /* A PART OF A COPY ALREADY BEING CARRIED — see THE FILE TRAVELS IN PARTS above. The
         database is NOT read again: the file was taken in one pass when the first part was
         asked for, and slicing a second read would hand back a file whose halves came from two
         different moments. */
      if (body.id) {
        const id = String(body.id);
        const head = await kvGet(partHead(PART_OUT, id), null);
        if (!okTransferId(id) || !head || head.by !== session.u) return no(MSG_NO_TRANSFER);
        const n = Number(body.part);
        if (!Number.isInteger(n) || n < 1 || n >= Number(head.of || 0)) return no(MSG_NO_TRANSFER);
        const text = await readPart(PART_OUT, id, n);
        if (text == null) return no(MSG_NO_TRANSFER);
        /* The last part hands the file over and takes the staged copy out of the database in the
           same breath: a whole copy of the site sitting inside the site is exactly what the
           pre-restore key's comment warns about, and this one has no reason to outlive the
           download. */
        if (n === Number(head.of) - 1) await dropParts(PART_OUT, id);
        return ok({ id, part: n, parts: Number(head.of), text });
      }
      await dropStaleParts();
      const file = await readBackup();
      const counts = {};
      for (const k of Object.keys(BACKUP_LABELS)) counts[k] = (file[k] || []).length;
      const text = JSON.stringify(file);
      const { id, parts } = await stageParts(PART_OUT, text, session.u);
      const first = await readPart(PART_OUT, id, 0);
      if (parts === 1) await dropParts(PART_OUT, id);
      return ok({ id, part: 0, parts, partChars: PART_CHARS, chars: text.length, text: first,
                  counts, labels: BACKUP_LABELS,
                  _log: { export: true,
                          summary: fmt("srv:backup:log-copy",
                            "{people} people, {kv} stored rows, {progress} training records",
                            { people: counts.people, kv: counts.kv, progress: counts.progress }),
                          next: counts } });
    },
  },

  /* THE FILE, ON ITS WAY IN. `adminRestoreBegin` says how big a part may be and hands back the
     id everything after it is addressed by; `adminRestorePart` takes one slice. Neither reads
     the file and neither writes a thing to the site — the restore itself is the next action
     down, and it is the only one that can change anything. */
  adminRestoreBegin: {
    tier: "super",
    async run({ body, session }) {
      const parts = Math.max(1, Math.ceil(Number(body.bytes || 0) / PART_CHARS));
      if (parts > PART_MAX) {
        return no(fmt("srv:backup:too-many-parts",
          "That file is bigger than this site can carry back — it would take {parts} parts and the most it will take is {max}. Only a super admin can restore the whole site, so tell one what you were trying to put back.",
          { parts, max: PART_MAX }));
      }
      await dropStaleParts();
      const id = newTransferId();
      await asMaintenance(() => kvSet(partHead(PART_IN, id),
        { at: nowIso(), by: session.u, of: 0, chars: Number(body.bytes || 0) }));
      return ok({ id, partChars: PART_CHARS, partMax: PART_MAX, parts });
    },
  },

  adminRestorePart: {
    tier: "super",
    async run({ body, session }) {
      const id = String(body.id || "");
      const head = await kvGet(partHead(PART_IN, id), null);
      if (!okTransferId(id) || !head || head.by !== session.u) return no(MSG_NO_TRANSFER);
      const seq = Number(body.seq);
      const of = Number(body.of || 0);
      const text = String(body.text == null ? "" : body.text);
      if (!Number.isInteger(seq) || seq < 0 || seq >= PART_MAX || of < 1 || of > PART_MAX || seq >= of) {
        return no(MSG_NO_TRANSFER);
      }
      if (text.length > PART_CHARS) {
        return no(fmt("srv:backup:part-too-big",
          "That part of the file is longer than this site accepts. Choose the file again.",
          { max: PART_CHARS }));
      }
      await asMaintenance(async () => {
        await kvSet(partKey(PART_IN, id, seq), { t: text });
        await kvSet(partHead(PART_IN, id), { ...head, of });
      });
      const rows = await sql`SELECT COUNT(*)::int AS n FROM kv WHERE key LIKE ${PART_IN + id + ":p:%"}`;
      return ok({ id, have: Number((rows[0] || {}).n || 0), of });
    },
  },

  /* THE WAY BACK, AND IT SHOWS ITS WORKING FIRST. `apply` is false by default: the reply is
     the per-store list of what WOULD change and nothing is written. Applying takes a full
     copy of the current state first — returned in the reply so the browser can save it, AND
     kept in the database under one key, because a safety net that only exists in a download
     the person may close is not a safety net. */
  adminRestoreBackup: {
    tier: "super",
    async run({ body, session }) {
      /* THE FILE IS NEVER IN THIS BODY. It arrived in parts and is addressed by the id of the
         upload — see THE FILE TRAVELS IN PARTS above for the ceiling that makes that the only
         way it can arrive at all. */
      const got = await readUpload(String(body.upload || ""), session.u);
      if (got.error) return no(got.error);
      const file = got.file;
      const bad = backupRefusal(file);
      if (bad) return no(bad);
      /* SCHEMA-1 — above the dry run on purpose, so the preview refuses it too. See
         backupEmptiesSuper() for why this is not in backupOrphan() with the other database-read
         refusal, and for what an ordinary old backup does without it. */
      const noSuper = await backupEmptiesSuper(file);
      if (noSuper) return no(noSuper);
      const id = String(body.upload || "");
      /* THE DRY RUN. Nothing is written, so the whole preview is one read of the site against
         one read of the file, however many calls the apply will take afterwards. */
      if (!body.apply) {
        const preview = backupDiff(await readBackup(), file);
        return ok({ preview, applied: false, takenAt: file.takenAt || "", point: await restorePointPlan(file) });
      }
      const orphan = await backupOrphan(file);
      if (orphan) return no(orphan);

      /* ONE CALL'S WORTH OF WORK, AND THE CURSOR IS THE SERVER'S — see EVERY WRITE A RESTORE
         MAKES above. The screen presses this button once and then keeps calling until `done`,
         and the numbers it shows in between come back from here rather than from anything it
         is keeping itself. A reload halfway through loses nothing: the cursor is in the job
         row beside the upload, and choosing the same file again carries on. */
      const jobKey = `${PART_IN}${id}:job`;
      const job = (await kvGet(jobKey, null)) ||
        { started: nowIso(), by: session.u, from: file.takenAt || "",
          phase: RESTORE_PHASES[0], index: 0, wrote: 0, removed: 0, point: null, left: null };
      try {
        await restoreStep(file, job, session);
      } catch (e) {
        /* A people page, or the runner's own row in the `actor` phase, refused at its write: the cursor stays where it
           was, and nothing that statement carried was written. */
        if (e && e.lastSuper) {
          await asMaintenance(() => kvSet(jobKey, job));
          return no(restoreLastSuper());
        }
        /* IT DOES NOT ROLL BACK, BECAUSE NOTHING HERE CAN. It says which part of the site and
           which row it stopped on, leaves the cursor exactly where it is, and the same button
           carries on from there. Silence, or a generic failure, would leave somebody guessing
           at a database they cannot see.

           WHERE IT STOPPED, NOT WHERE IT STARTED. `job` is walked in place, so this reads it
           AFTER the throw; `at` above is where this call began and one call crosses several
           parts of the site. Measured: a failure inside the progress writer named the kv store,
           because that is the phase the call had opened on. */
        const stopped = restoreProgress(file, job);
        job.failed = { phase: stopped.phase, at: stopped.at,
                       message: String((e && e.message) || e).slice(0, 300) };
        await asMaintenance(() => kvSet(jobKey, job));
        console.error("restore-stopped", stopped.phase, stopped.at, e);
        return no(fmt("srv:backup:stopped",
          'The restore stopped while writing {store}, after {n} row(s) of it. Nothing was rolled back and nothing else was touched — press Restore Connect again to carry on from there.',
          { store: stopped.phaseLabel, n: stopped.at }));
      }
      job.failed = null;
      const done = job.phase === "done";
      await asMaintenance(() => kvSet(jobKey, job));
      /* SEPT-3 — a restore reached the end, so the site is whole again and the next restore may
         replace the copy from before the last one. restorePointPlan() reads this. */
      if (done) await asMaintenance(() => sql`UPDATE kv SET value = jsonb_set(value, '{finished}', 'true'::jsonb)
                                               WHERE key = ${BACKUP_PREV_KEY}`);
      const now = restoreProgress(file, job);

      if (!done) {
        /* EVERY CALL LEAVES A ROW, not only the last. A restore is the most destructive thing
           this site can do and it now happens over several requests: a log that recorded only
           the request that finished would have nothing at all to show for one that stopped
           half way, which is the case somebody would actually be reading it for. */
        return ok({ applied: true, done: false, takenAt: file.takenAt || "",
                    restorePoint: !!job.point, ...now,
                    _log: { summary: fmt("srv:backup:log-restore-part",
                      "restoring from a backup file — {store}, {n} row(s) written so far",
                      { store: now.phaseLabel, n: job.wrote }) } });
      }
      await dropParts(PART_IN, id);
      /* THE SAFETY NET, READ BACK OUT OF THE DATABASE RATHER THAN REMEMBERED. Counted inside
         Postgres so the 5 MB row it counts never crosses the wire — a reply that said "a copy
         was taken" without having looked would be exactly the kind of claim this whole lane
         exists to stop. */
      const pt = await sql`SELECT value->>'at' AS at, value->>'by' AS by,
                                  jsonb_array_length(value->'data'->'people') AS people,
                                  jsonb_array_length(value->'data'->'kv') AS kv
                             FROM kv WHERE key = ${BACKUP_PREV_KEY}`;
      return ok({ applied: true, done: true, takenAt: file.takenAt || "",
                  signedOutYou: !!job.signedOutYou,
                  restorePoint: pt.length ? { at: pt[0].at, by: pt[0].by,
                                              people: Number(pt[0].people), kv: Number(pt[0].kv) } : null,
                  left: job.left || [], ...now,
                  _log: { summary: fmt("srv:backup:log-restore",
                    "restored {n} row(s) of the site from a backup file, removing {r}",
                    { n: job.wrote, r: job.removed }) } });
    },
  },

  /* ----- THE COPY TAKEN BEFORE THE LAST RESTORE, AND SOMETHING THAT CAN READ IT -----
   *
   * 4 September 2026. WHAT WAS WRONG: `backup_before_restore` has been written on
   * every restore since B-06 shipped and READ BY NOTHING that can hand it back — the restore's
   * own reply counts it with a metadata-only SELECT and says a copy exists, and no action, no
   * pane and no script could fetch it — while the confirm panel ("A copy of the intranet as it
   * is now is saved first") and docs/RUNBOOK-backend.md ("Before it writes anything, it saves
   * the intranet as it is now — into the database under one key") both offer it as a way back.
   * A safety net with no handle is a promise, not a net.
   *
   * WHY WIRED RATHER THAN UNPROMISED. The pane writes a copy to the operator's computer BEFORE
   * it starts — repo/assets/js/app.js takes it with `adminSiteBackup` and saves
   * `…-before-restore-….json`, and refuses to begin at all if that copy could not be taken — so
   * that download is the way back most of the time and it always exists when the restore ran
   * from the pane. What it does not survive is everything that happens afterwards: the wrong
   * window closed, a cleared downloads folder, a second person on a second machine, or a
   * restore driven by anything other than that pane. The copy in the database is the one that
   * is still there in all four cases. Deleting the promise would have been the cheaper edit and
   * would have removed the better copy.
   *
   * IT TRAVELS IN PARTS, LIKE EVERY OTHER WHOLE COPY OF THIS SITE. See THE FILE TRAVELS IN
   * PARTS above: the measured file is 5.5 MB, Netlify refuses a reply over 6 MB at the edge with
   * a platform error no sentence in this file is ever read after, and that is exactly why
   * `adminSiteBackup` stages the text and hands it over a slice at a time. This row holds the
   * same kind of object, so it leaves the same way — read once, staged once, sliced from the
   * staged copy. Re-reading the row per part would hand back a file whose halves came from two
   * moments, and the second half could be from after the next restore overwrote it.
   *
   * THE REPLY IS THE SAME SHAPE `adminSiteBackup` HANDS OVER — `id`, `part`, `parts`,
   * `partChars`, `chars`, `text`, `counts`, `labels` — so whatever picks it up is the code that
   * already reassembles a download, and what it reassembles is a file `adminRestoreBegin` /
   * `adminRestorePart` will take straight back. `at`, `by` and `from` ride on the first part and
   * say when it was taken, who ran the restore it was taken before, and which file they were
   * restoring.
   *
   * THE BUTTON IS A CLIENT EDIT AND IS NOT IN THIS FILE. The pane lives in
   * repo/assets/js/app.js. The server side is complete and self-describing — tier, refusal
   * sentence, reply shape and log row are all settled here — so whether an operator can reach
   * this on the screen is a question about that file on the day you are reading, not about this
   * one. Stated that way on purpose: a comment that asserts "there is no button for this yet" is
   * a claim about another file that goes stale the moment somebody adds one, and a stale claim
   * in a comment is the same defect as a stale claim in a message.
   *
   * AND THE ONE SHARP EDGE, FIXED 16 OCTOBER 2026 (SEPT-3, his ruling). Restoring FROM this copy
   * is itself a restore, and its `point` phase used to replace `backup_before_restore` with the
   * part-way state before writing anything else — so if that second attempt also stopped, this
   * action handed back the broken state. The fix is in the snapshot policy, where this note said it
   * belonged, not in this reader: restorePointPlan() keeps the copy when the file IS the copy, and
   * while the restore it was taken before has not finished.
   *
   * AUD-001 — it hands over a whole copy of the site, so it declares `export: true`, which makes
   * it the EIGHTH action to do so. Three things land in the same edit or this ships wrong:
   * netlify/lib/editlog.mjs needs `adminPreviousBackup: "The copy from before the last restore,
   * downloaded"` in LABEL; repo/assets/js/app.js's EDIT_LABELS needs the identical entry in the
   * IDENTICAL POSITION, because ops/p5_editlog.mjs compares the two objects with
   * JSON.stringify and key order is part of that comparison; and editlog.mjs's own heading over
   * that block still reads "THE SEVEN EXPORTS … SIX WHEN THIS WAS WRITTEN, SEVEN SINCE", which
   * is a count that becomes false the moment this lands. ops/p5_editlog.mjs fails until the
   * label exists, by design — it reads this flag out of the router's own files. */
  adminPreviousBackup: {
    tier: "super",
    async run({ body, session }) {
      /* A PART OF A COPY ALREADY BEING CARRIED — the same branch, the same store and the same
         id checks as `adminSiteBackup`'s, because it is the same download mechanism and a
         second one would be a second set of rules about who may fetch whose parts. TWIN:
         adminSiteBackup above, the block under its own "A PART OF A COPY ALREADY BEING
         CARRIED". Two copies of one predicate is what rule 3 is about, so they are named at
         each other: change the ownership or index rule in one and the grep for that heading
         finds the other. */
      if (body.id) {
        const id = String(body.id);
        const head = await kvGet(partHead(PART_OUT, id), null);
        if (!okTransferId(id) || !head || head.by !== session.u) return no(MSG_NO_TRANSFER);
        const n = Number(body.part);
        if (!Number.isInteger(n) || n < 1 || n >= Number(head.of || 0)) return no(MSG_NO_TRANSFER);
        const text = await readPart(PART_OUT, id, n);
        if (text == null) return no(MSG_NO_TRANSFER);
        if (n === Number(head.of) - 1) await dropParts(PART_OUT, id);
        return ok({ id, part: n, parts: Number(head.of), text });
      }
      const row = await kvGet(BACKUP_PREV_KEY, null);
      if (!row || !row.data) {
        return no(fmt("srv:backup:no-previous",
          "There is no copy from before a restore. One is saved automatically the first time Connect is restored from a file."));
      }
      /* SEC-004 — AND THE SNAPSHOT IS CLEANED ON THE WAY OUT, not only on the way in. This row
         is written by whatever readBackup() looked like on the day the restore ran, and that
         reader has been narrowed twice since B-06 shipped: F1-3 took every `rem:` remember-me
         credential out of the file, F1-5 took the sign-in log out. A snapshot older than either
         still holds them, and handing it over would be this action re-opening a leak the reader
         above has already closed.
         BUILT FROM THE CONSTANTS WHOLE, NOT FROM THE TWO THAT HAVE BITTEN. The predicate is the
         same five names readBackup()'s SQL is built from and the sweep repeats — so the three
         cannot come to disagree about what a copy of this site contains, and the next prefix
         added to that list arrives here in the same edit. `bkp:` and `rst:` cannot appear in a
         stored snapshot at all — BACKUP_PART_SKIP was added in the same commit as the parts
         themselves — and they are in the expression anyway, because a hand-picked subset of a
         list is how the list and its copy drift apart.
         `resver:` IS NOT FILTERED, AND THAT IS THE DECISION, not an omission. `key NOT LIKE
         'ver:%'` does not match `resver:0001`, so the download beside this one hands those rows
         over today; filtering them here alone would make this action stricter than
         `adminSiteBackup` — a second, disagreeing answer to "what is a copy of this site" — and
         would make the round trip lossy, when the whole point of the reply is that it goes
         straight back through adminRestoreBegin / adminRestorePart. */
      const data = { ...row.data, kv: (Array.isArray(row.data.kv) ? row.data.kv : []).filter((r) => r && r.key != null && backupKeyOk(r.key)) };
      /* The sign-in log left the file with F1-5 and this deletes it from a row taken before
         that landed. It is a no-op on anything written since, and that is the point: an old
         row is the only kind this action ever has to clean. */
      delete data.signins;
      const counts = {};
      for (const k of Object.keys(BACKUP_LABELS)) counts[k] = (data[k] || []).length;
      /* Swept here rather than above the read: a refusal is not a transfer starting, and
         dropStaleParts()'s own comment is the rule it is being kept to. */
      await dropStaleParts();
      const text = JSON.stringify(data);
      const { id, parts } = await stageParts(PART_OUT, text, session.u);
      const first = await readPart(PART_OUT, id, 0);
      if (parts === 1) await dropParts(PART_OUT, id);
      /* TWO TIMES, AND THE ROW HAS TO SAY WHICH IS WHICH. `at` is when this copy was taken —
         the moment the restore's `point` phase ran — and `from` is the takenAt of the file that
         restore was putting back. A summary built on `at` alone would read "the copy taken
         before the restore of <its own timestamp>", which says nothing a reader can act on. */
      return ok({ id, part: 0, parts, partChars: PART_CHARS, chars: text.length, text: first,
                  counts, labels: BACKUP_LABELS,
                  at: row.at || "", by: row.by || "", from: row.from || "",
                  _log: { export: true,
                          summary: fmt("srv:backup:log-previous",
                            "the copy taken at {at}, before the restore of the file from {from}",
                            { at: row.at || "an unrecorded time",
                              from: row.from || "an unrecorded date" }),
                          next: counts } });
    },
  },

  /* The history itself. Metadata only — the stored lists are the big part and nothing that
     draws a history needs them. */
  resourceVersions: {
    tier: "admin",
    async run() {
      const rows = await resVersionRows();
      return ok({ versions: rows.map((r) => resVerMeta(r.n, r.v)).reverse(), keep: RES_VER_KEEP });
    },
  },

  /* Roll back. Previews first, exactly like an import, and applying writes a NEW version whose
     content is the old one — so the thing you rolled away from is still reachable. */
  adminRollbackResources: {
    tier: "admin",
    async run({ body, session }) {
      const n = Number(body.v || 0);
      const target = await kvGet(resVerKey(n), null);
      if (!target || !target.data) return no("That version is no longer stored.");
      const current = (await kvGet("resources", null)) || body.current || { items: [] };
      const err = checkResources(target.data);
      if (err) return no(`That version cannot be restored: ${err}`);
      const preview = diffResources(current, target.data);
      if (!body.apply) return ok({ preview, applied: false, v: n });
      return resSaveVersioned(prev => ({ next: target.data,
        extra: { preview: diffResources(prev, target.data), applied: true, v: n } }),
        body.current, (session && session.u) || "", `Restored from version ${n}`);
    },
  },

  /* ----- announcements ----- */

  announcements: {
    tier: "user",
    async run() { return ok({ announcements: await readAnnouncements() }); },
  },

  adminPostAnnouncement: {
    tier: "admin",
    async run({ body, session }) {
      const title = plain(body.title, 120);
      /* TITLE **OR** TEXT, on his ruling of 13 September 2026. This read `if (!title)` while the
         refusal it sends reads "Add a title or some text first" — so a director who typed the text
         and no title was told to do the thing they had just done. The consequence was not cosmetic:
         the FORM has no title rule of its own, so it could not post at all, while the ✨ always could,
         because the wizard gated the title itself and never sent an empty one. Four places, three
         rules — the Mock (app.js) has always accepted either, and the render layer accepts either too:
         showBanner() and showPopup() both fall back to "Notice" when b.title is empty.
         MEASURED ON THE SANITISED TEXT, not the raw body, so `<p></p>` is not "some text" — and the
         Mock runs the same transform, because gates/parity.mjs cannot see two halves disagreeing
         about a VALUE (iron rule 2's named blind spot). */
      const html = sanitizeHTML(String(body.html || "")).slice(0, 6000);
      /* KEYED, so the sheet reaches BOTH halves. The Mock has always carried this sentence
         under srv:general:add-a-title-or-some and this half carried the same words bare, so a
         director rewriting it changed the demo and not the live site — API-12's shape. */
      if (!title && !plainOnly(html).trim()) return no(fmt("srv:general:add-a-title-or-some", "Add a title or some text first."));
      /* NORMALISED HERE, NOT JUST CHECKED. This was checkImage(body.img, IMG_MAX_CHARS),
         which accepts a link on any allowed host and leaves the caller to store the raw string.
         Two things were wrong with that once the form starts sending links:
           1. It let any of the four IMG_HOSTS through, and the ruling is Drive only.
           2. It did not normalise. A /file/d/<id>/view address passed the check, was stored
              exactly as pasted, and rendered as a broken image on every member's home page -
              a save that reports success and shows nothing, which is the precise failure this
              file already carries a comment about at the 45,000-character boundary.
         checkAnnouncementImage returns the address that works and it is that address that is
         stored below. */
      const imgChk = checkAnnouncementImage(body.img);
      if (imgChk.err) return no(imgChk.err);
      /* CF-20 — an announcement may carry an expiry; the read path stops showing it then, the
         way invite expiry is filtered. No expiry is the behaviour it always had. */
      const expChk = annExpiresOf(body.expires);
      if (expChk.err) return no(expChk.err);
      const id = shortId(12);
      const ts = nowIso();
      await kvSet(`ann:${ts}_${id}`, {
        /* API-3, 16 September 2026 — THE THREE NAMES THE RENDERER KNOWS, AND NOTHING ELSE.
           This was `plain(body.type, 20) || "note"`: ANY string up to twenty characters, and a
           default of "note" that appears in no renderer on the site. annTypes() in
           repo/assets/js/app.js is the list — "The three places an announcement can appear, in
           the words the form's own picker uses" — and annOf() reads `a.type === "banner"` and
           `=== "popup"` off it. `type:"BANNER"` was therefore stored verbatim and rendered
           nowhere: a director posted a page banner, was told it worked, and no member ever saw
           it. Coerced rather than refused, which is the Mock's rule, now this half's too. */
        id, type: (body.type === "banner" || body.type === "popup") ? body.type : "post", title,
        html,
        img: imgChk.img, by: session.u, ts, expires: expChk.expires,
      });
      return ok({ announcements: await readAnnouncements() });
    },
  },

  /* BLK-ANN C4, 25 October 2026 — AN ANNOUNCEMENT CORRECTED AFTER IT IS POSTED. Before this
     the only way to fix a typo was Remove and post again, which loses the slot it was posted in
     and, for a pop-up, shows it again to every member who had already closed it, because a new
     post is a new id. This changes the words and the picture of the one stored row and nothing
     else: its id, its key, its kind, who posted it and when all stay, so it keeps its place in
     the list, a member who dismissed it is not shown it again (dismissal is keyed by id), and no
     mail reads these rows, so nothing is sent again.
     Field by field, on the same rule as adminSaveResource and netlify/lib/merge.mjs — each
     changed field arrives as { value, base }, two directors changing different fields both
     land, and the same field changed by both is a conflict that writes nothing and hands back
     the row as it stands. Every value goes through the SAME transform the post runs, so an edit
     cannot store what a post would have refused. The Mock's twin is in repo/assets/js/app.js. */
  adminEditAnnouncement: {
    tier: "admin",
    async run({ body, session }) {
      const id = String(body.id || "");
      const fields = body.fields && typeof body.fields === "object" && !Array.isArray(body.fields) ? body.fields : null;
      if (!id || !fields || !Object.keys(fields).length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const bad = firstUnsafeKey(fields);
      if (bad) return no(unsafeKeyMessage(bad));
      const rows = await kvPrefix("ann:");
      const hit = rows.find((r) => r.value && r.value.id === id);
      if (!hit) return no(fmt("srv:announcements:that-announcement-is-already-gone", "That announcement is already gone."));
      const was = hit.value;
      const incoming = {};
      for (const [f, entry] of Object.entries(fields)) {
        if (!ANN_EDITABLE.includes(f) || !isChangeEntry(entry)) {
          return no(fmt("srv:announcements:not-a-field", "Unable to Save. {field} is not a field an announcement can change.", { field: f }));
        }
        let v;
        if (f === "title") v = plain(entry.value, 120);
        else if (f === "html") v = sanitizeHTML(String(entry.value || "")).slice(0, 6000);
        else if (f === "expires") {
          const exp = annExpiresOf(entry.value);
          if (exp.err) return no(exp.err);
          v = exp.expires;
        }
        else {
          const chk = checkAnnouncementImage(entry.value);
          if (chk.err) return no(chk.err);
          v = chk.img;
        }
        incoming[f] = { base: entry.base == null ? null : String(entry.base), value: v };
      }
      const { merged, conflicts } = mergeBucket(was, incoming);
      if (Object.keys(conflicts).length) {
        return { ok: false, conflicts, current: was,
                 error: fmt("srv:announcements:conflict", "Somebody else changed this announcement while you had it open. Your copy has not been saved. Look at theirs first.") };
      }
      if (!merged.title && !plainOnly(merged.html || "").trim()) return no(fmt("srv:general:add-a-title-or-some", "Add a title or some text first."));
      merged.id = was.id; merged.type = was.type; merged.ts = was.ts; merged.by = was.by;
      merged.editedBy = (session && session.u) || "";
      merged.editedAt = nowIso();
      await kvSet(hit.key, merged);
      return ok({ announcement: merged, announcements: await readAnnouncements(),
                  _log: { target: id, prev: was, next: merged } });
    },
  },

  adminDeleteAnnouncement: {
    tier: "admin",
    async run({ body }) {
      const rows = await kvPrefix("ann:");
      const hit = rows.find((r) => r.value && r.value.id === String(body.id || ""));
      /* API-11, 16 September 2026. Say what happened — the same sentence shape, and the same
         reason, as deleteShoutout eight lines below, which was fixed and left this one alone.
         Two directors on the announcements pane, one deletes, the other presses Remove on the
         row their screen still shows: this used to answer ok and quietly do nothing, and since
         nothing was written the edit log has no row for it either. Twin in the Mock. */
      if (!hit) return no(fmt("srv:announcements:that-announcement-is-already-gone", "That announcement is already gone."));
      await kvDel(hit.key);
      return ok({ announcements: await readAnnouncements() });
    },
  },

  /* ----- shoutouts ----- */

  shoutouts: { tier: "user", async run() { return ok({ shoutouts: await readShoutouts() }); } },

  postShoutout: {
    tier: "user",
    async run({ body, session }) {
      /* THE BOX PROMISES 400 AND THIS TOOK 200. UX-CAP-1, 3 September 2026.
         repo/assets/js/app.js has drawn the shoutout box with maxlength="400" since it was
         written, and the Mock behind the preview stored 400 — so a member could type 400
         characters, watch the counter allow them, press Post, be told it worked, and have
         the second half of what they wrote silently thrown away. Only the live site did it,
         which is why nothing green ever showed it.
         AND IT REFUSES RATHER THAN TRIMS. Equal caps mean the form cannot reach this, but a
         longer value can still arrive from a direct call, and the rule this repository keeps
         (netlify/lib/sanitize.mjs, sanitizeNoticeBody: "the write path would drop somebody's
         words and still answer ok") says a save must not quietly shorten what it stores.
         The length is measured on the sanitised text, not the raw body, so a value that only
         goes over because of markup this strips out is not refused for a length it does not
         have. SHOUTOUT_MAX is the twin of SHOUT_MAX in the Mock. */
      const cleaned = plain(body.text, Infinity);
      const who = plain(body.who, Infinity);
      if (!who || !cleaned) return no("Write a line first.");
      if (cleaned.length > SHOUTOUT_MAX) {
        return no(`That shoutout is too long. Keep it to ${SHOUTOUT_MAX} characters.`);
      }
      /* UX-CAP-2 — the same rule, the same sentence shape and the same reason as the line
         above: refuse rather than store a shortened copy. Measured on the sanitised text, not
         the raw body, so a name that only goes over because of markup this strips out is not
         refused for a length it does not have. */
      if (who.length > SHOUTOUT_WHO_MAX) {
        return no(`That name is too long. Keep it to ${SHOUTOUT_WHO_MAX} characters.`);
      }
      const text = cleaned;
      const me = await personRow(session.u);
      const id = `s${shortId(10)}`;
      const ts = nowIso();
      await kvSet(`shout:${ts}_${id}`, {
        id, who, text, by: session.u,
        byName: shownName((me && me.name) || session.u.split("@")[0]), ts,
      });
      /* THE WEEKLY SHOUTOUT BONUS, his round-4 rule: the first shoutout a member publishes in a
         Chicago week pays — or as many as the week's limit he sets allows (REWARDS-7OCT round 5,
         one to start). Past it a shoutout is posted and earns nothing, and `rewardWhy` says so; a
         delete-and-repost finds the week's count already there. Never read from likes or replies. */
      const rw = await rewardShoutout(session.u);
      return ok({ shoutouts: await readShoutouts(), reward: rw.reward, rewardWhy: rw.why ? { why: "shout-limit", n: rw.n } : null });
    },
  },

  deleteShoutout: {
    tier: "user",
    async run({ body, session }) {
      const rows = await kvPrefix("shout:");
      const hit = rows.find((r) => r.value && r.value.id === String(body.id || ""));
      /* Say what happened. This used to answer ok either way, so removing someone else's
         post looked like it worked and quietly did nothing. */
      if (!hit) return no("That shoutout is already gone.");
      /* Your own, or a super admin's call — not any director's. Somebody thanking a
         colleague should not have it removed by a director of another team. */
      if (hit.value.by !== session.u && !isSuperTier(session.t)) return no("That one isn't yours to remove.");
      await kvDel(hit.key);
      return ok();
    },
  },

  /* ----- the edit layer ----- */

  overrides: {
    tier: "user",
    async run(ctx) { return ok({ overrides: await readOverrides(await heldShared(ctx)) }); },
  },

  /* THE STANDALONE PAGES' WORDING (editability fix, 3 December 2026). The five pages
     that stand alone — application status, the account-setup invite, leadership
     onboarding, the form attachment and the exit survey — and the accessibility
     panel load no editor, so their words stood outside the copy system until today.
     This is their read: public, because those pages are public and their built-in
     words already ship in readable script, and narrow — it answers ONLY the keys
     under the standalone pages' and the panel's prefixes out of the overrides
     document, so nothing member-only rides along. The pages' door is
     repo/assets/js/page-text.js (the panel reads through a11y.js itself); the keys
     are in the copy index like any other, so the copy editor is where they change. */
  publicCopyText: {
    tier: "public",
    /* Answered quietly (burn hunt round 2, 11 December 2026): every standalone
       page and the accessibility panel read this on load; the words change
       only by a save, which spoils the note. Public by design, so no key. */
    async quiet({ deploy, token }) {
      const mark = await cleanMark("public-copy", "all", deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ quiet }) {
      const doc = (await kvGet("overrides", null)) || {};
      const text = doc.text && typeof doc.text === "object" ? doc.text : {};
      const mine = {};
      for (const k of Object.keys(text)) {
        if (typeof text[k] === "string" && PUBLIC_COPY_PREFIXES.some((p) => k.startsWith(p))) mine[k] = text[k];
      }
      const reply = ok({ text: mine });
      if (quiet && quiet.token !== undefined) {
        await markClean("public-copy", "all", quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },

  /* C5-1, 7 August 2026 — THE PER-KEY MERGE. This used to REPLACE the stored
     text/links/icons/styles/blocks object wholesale with whatever the saving browser's own
     snapshot held (`state.data`, loaded once at sign-in — see repo/assets/js/app.js's
     loadOverrides()) — so a second director, saving from a snapshot that never saw the
     first director's edit, silently erased it. Full reproduction:
     ops/sdd/P1-A4-report.yml (candidate C5), and re-run by ops/p24_listrevert.mjs.
     (CORRECTED 16 September 2026, EDIT-3: this named ops/_probe_termsrevert.mjs, which does not
     exist in this tree; nor does the report. p24 re-runs the sequence over all four buckets.)

     Nicholas's ruling (7 Aug 2026), built here and not to be redesigned: keep both people's
     work; stop only on a REAL clash (the same key). See netlify/lib/merge.mjs's own header
     for the digest/merge mechanism and the wire shape — this handler's job is only to
     sanitize and ceiling-check each incoming value exactly as before, THEN hand the merge
     itself to that shared function, one bucket at a time.

     BACKWARD COMPATIBILITY, not incidental: three callers outside this task's files still
     post the OLD whole-value shape directly (ops/p2_smoke.mjs — retired 20 October 2026, and its
     round trip, which still posts that shape, now runs in ops/suite_matrix.mjs — ops/_probe_assets.mjs, and
     ops/_probe_q31_contrast.mjs for theme) and are not this task's to edit. mergeBucket()
     reads a bare value (not a `{value, base}` entry) as an unconditional write, so those
     calls behave exactly as before — MINUS the wholesale-replace of buckets/keys they never
     mentioned, which was always the fault, not a feature anyone relied on. */
  /* AUTH-003, 28 August 2026 — SUPER, NOT ADMIN, which is what the screen has always said.
     `mayEditPage()` is `isSuper()` and the line beside it says editing page copy is a
     super-admin job, so the pencil and the whole edit layer are shown to super admins alone. The
     tier here said `admin`, and a plain director who posted the action directly could rewrite
     every page's wording, links, icons, styles, block order and theme across the site.
     Reproduced on the rig. Hiding a control is presentation; the tier is the permission — the
     same reading that raised adminImportEvents on 11 August.
     Nicholas ruled on this the afternoon of 28 August 2026: supers only. No grant names this
     action, so nothing narrows — and `assertGrants` refuses to let the backend start if one ever
     does. Its twin is the `action === "adminSaveOverrides"` branch in the Mock. */
  adminSaveOverrides: {
    tier: "super",
    async run({ body }) {
      const inc = body.overrides || {};
      /* SEC-001 · EVERY BUCKET, CHECKED ONCE, BEFORE ANY OF THEM IS BUILT. Each of the five
         loops below turns a key off the request body into an object key — `textIn[k]`,
         `groupIn[k]` three times over, `incThemeRaw[k]` — and `mergeBucket` then writes them
         into a map built with `Object.assign({}, current)`, where `__proto__` is a setter.
         Checked here rather than inside each loop so one name cannot be refused in `text` and
         accepted in `styles`, and so a save is refused whole rather than half-applied. */
      for (const bucket of ["text", "links", "icons", "styles", "theme"]) {
        const badKey = firstUnsafeKey(inc[bucket]);
        if (badKey) return no(unsafeKeyMessage(badKey));
      }
      const dropped = [];

      /* text: sanitize + the 20,000-char ceiling, unchanged. Applied to `.value` for a
         new-shape entry or to the bare value for a legacy one, so the transformation a
         value undergoes is identical either way; only which keys are even considered for
         merging differs from before. (The ceiling used to be the one silent one — P1-A4's
         finding, CONNECT-ADMIN F21 — and is reported in `dropped` since the S4 bundle,
         13 November 2026: see the loop.) */
      const textIn = {};
      for (const [k, entry] of Object.entries(inc.text || {})) {
        /* S4-BUNDLE / CONNECT-ADMIN F21, 13 November 2026 — A TRUNCATION IS REPORTED.
           Every other bucket names what it refused in `dropped`; text alone was sliced
           in silence, so a 20,001-character wording saved as its first 20,000 with the
           editor told nothing. The slice is unchanged — the wording is still stored at
           the ceiling — and the cut is named `text:<key>`, which the save's toast
           already reads as "shorten the section". Twin: the Mock's loop in app.js. */
        const cut = (clean) => {
          if (clean != null && clean.length > 20000 && dropped.length < 20) dropped.push(`text:${k}`);
          return clean == null ? null : clean.slice(0, 20000);
        };
        if (isChangeEntry(entry)) {
          textIn[k] = { base: entry.base == null ? null : String(entry.base),
                        value: entry.value == null ? null : cut(sanitizeHTML(String(entry.value))) };
        } else {
          textIn[k] = entry == null ? null : cut(sanitizeHTML(String(entry)));
        }
      }

      /* links/icons/styles: same 2,000-char ceiling and `dropped` reporting as before, run on
         the value BEFORE it ever reaches the merge — a value refused for length was never a
         candidate to apply or conflict on. */
      const groupIns = {};
      for (const group of ["links", "icons", "styles"]) {
        const groupIn = {};
        for (const [k, entry] of Object.entries(inc[group] || {})) {
          const isNew = isChangeEntry(entry);
          const raw = isNew ? entry.value : entry;
          /* DATA-001 / DBGIT-2, 28 August 2026 — A STYLE IS A MAP, NOT A STRING.
             This ran `String(raw)` over all three buckets. A link and an icon ARE strings, so
             two of them were right; a style is a map of CSS property to value, and
             `String({color:"#B60000"})` is the eight characters "[object Object]". Every
             picture size and every colour a director set since 7 August 2026 was stored as that
             string, and the edit layer reads a style as a map and calls setProperty() per entry
             (repo/assets/js/editor.js applyStylesOne) — so there was nothing left to apply.
             Three rows in the live database are that string.
             The Mock has always passed the value through untouched, which is exactly why no
             gate saw this: every gate drives the Mock, and the Mock was the half that was right.
             MEASURED ON WHAT WOULD BE STORED. The ceiling was applied to `String(raw)`, which
             for any object at all is fifteen characters, so a 2,000-character limit has never
             once refused a style however large it was. */
          const isStyleMap = group === "styles" && raw !== null && typeof raw === "object" && !Array.isArray(raw);
          const s = raw == null ? null : (isStyleMap ? raw : String(raw));
          const size = s == null ? 0 : (isStyleMap ? JSON.stringify(s).length : s.length);
          if (s != null && size > 2000) { if (dropped.length < 20) dropped.push(`${group}:${k}`); continue; }
          /* SEC-2, 16 September 2026 — A LINK IS AN ADDRESS, AND THIS IS WHERE IT IS JUDGED.
             This bucket had a length ceiling and nothing else, and every value in it is handed
             to `applyLink()` in repo/assets/js/editor.js, which does `a.setAttribute("href", …)`
             on EVERY member's page at load — not on entering edit mode. So a super admin, or
             anything that could post one action as one, could turn any stamped link on the site
             into script running in every member's session. The client editor's own panel refused
             it (its UNSAFE_URL at editor.js:1007) and that is the deterrent; this is the gate.
             The same reading as adminSaveLinks and adminSaveArea, and this file already writes it
             out above the latter: "the client editor refused it, the Mock refused it … There was
             no gate."

             THE SITE'S ONE ADDRESS RULE, not a second blocklist beside it: normalizeWebUrl
             refuses any scheme it does not know and — since SEC-4 — anything protocol-relative,
             and it puts the https:// on a bare host rather than storing a broken relative link.

             REFUSED BY NAME, NOT BLANKED, and under its OWN prefix. `links:<key>` already means
             "too long to save", and the toast that reads this list says "Shorten the section" —
             meaningless advice about an address. `linkaddr:<key>` gets its own sentence in
             repo/assets/js/app.js's saveFn, the way `image:<key>` got one in SMALL-A. */
          let v = s;
          if (group === "links" && typeof v === "string" && v.trim()) {
            const r = normalizeWebUrl(v);
            if (!r.url) { if (dropped.length < 20) dropped.push(`linkaddr:${k}`); continue; }
            v = r.url;
          }
          groupIn[k] = isNew ? { base: entry.base == null ? null : String(entry.base), value: v } : v;
        }
        groupIns[group] = groupIn;
      }

      /* theme keeps its EXISTING path, untouched by this task: the same length ceiling, PLUS
         the save-time AA contrast check (THEME_PAIRS/themeContrastCheck, top of file). Not
         part of the per-key merge above — see that function's own comment for why only a
         CHANGING token is checked and what a refusal keeps instead. */
      const incThemeRaw = {};
      for (const [k, v] of Object.entries(inc.theme || {})) {
        const s = String(v == null ? "" : v);
        if (s.length > 2000) { if (dropped.length < 20) dropped.push(`theme:${k}`); continue; }
        incThemeRaw[k] = s;
      }

      /* blocks: one atomic key ("state") rather than four separately-merged fields — hide,
         reorder and duplicate touch several of hidden/order/clones/nseq at once, and merging
         them independently could recombine two edits into a state nobody actually chose. A
         `blocks` field ABSENT from the payload is untouched (the fix); a `blocks` field
         PRESENT — new-shape `{state:{value,base}}` or a legacy direct blob, `{}` included —
         is handled exactly as before: force-applied wholesale. That is the exact legacy shape
         ops/_probe_assets.mjs echoes back.
         (CORRECTED 16 September 2026, EDIT-3: this also said it was what let
         ops/_probe_termsrevert.mjs's own "clean baseline" resets (`blocks: {}`) keep working
         unedited. That probe is not in this tree, so it is not a reason for anything here;
         _probe_assets.mjs is, and it is enough on its own.) */
      let blocksEntry;
      if (Object.prototype.hasOwnProperty.call(inc, "blocks") && inc.blocks && typeof inc.blocks === "object") {
        const blocksIn = inc.blocks;
        if (isChangeEntry(blocksIn.state)) {
          blocksEntry = { base: blocksIn.state.base == null ? null : String(blocksIn.state.base),
                          value: blocksIn.state.value == null ? null : normalizeBlocks(blocksIn.state.value) };
        } else {
          blocksEntry = normalizeBlocks(blocksIn);
        }
      }

      /* Images are stored one row each, exactly as the sheet did — an override read should
         not drag every picture across the wire.

         SDD IMAGES, 9 August 2026 — DELETION IS NOW EXPLICIT, never implied by a key's
         absence. The old rule here ("a key present in the store but absent from this payload
         is deleted") was only safe if the payload were always the sender's fresh, complete
         view of every image, and it never was: the client resends its OWN last-loaded
         snapshot on every save, unconditionally (repo/assets/js/app.js's saveFn,
         `images: data.images`), and that snapshot was never refreshed after a save
         (repo/assets/js/editor.js's absorbSaveResult() reconciled text/links/icons/styles but
         never images). So a tab left open since before a colleague added an image would, on
         its own very next save of anything at all, resend a snapshot that omitted the new key
         — and this handler read that omission as "delete it". No warning, no error, no trace
         on screen. Full reproduction: ops/sdd/IMAGES-report.yml.

         Now a key is deleted ONLY when it is named in `imagesRemoved` — an explicit list of
         the keys the EDITOR ITSELF removed this session (repo/assets/js/editor.js tracks this
         at the two places an override image actually goes away: the image toolbar's Reset,
         and removing a duplicated block that carried one). A key present in the store but
         absent from BOTH `images` and `imagesRemoved` is left exactly as it is. A caller that
         never sends `imagesRemoved` at all — every caller built before this fix — can now add
         and replace images but can no longer delete one by omitting it: the correct and safe
         failure for that caller, not a compatibility path back to the old behaviour. */
      /* D3 — the guide's picture rows as they are BEFORE this save writes any of them, so
         the snapshot taken below holds the state the save replaced. Only the slots this
         save touches are read; a slot it never names cannot change. */
      const guideImgPre = {};
      for (const k of new Set([...Object.keys((inc && inc.images) || {}),
                               ...(Array.isArray(inc.imagesRemoved) ? inc.imagesRemoved : [])])) {
        if (typeof k !== "string" || !GUIDE_IMG_SET.has(guideBaseKey(k))) continue;
        const v = await kvGet(`ovimg:${k}`, null);
        if (v !== null && v !== undefined) guideImgPre[k] = v;
      }
      const incImages = inc.images && typeof inc.images === "object" ? inc.images : {};
      for (const [k, v] of Object.entries(incImages)) {
        const raw = typeof v === "string" ? v : (v && v.src) || "";
        /* Normalised on the way in — one stored shape, not four. */
        const src = normalizeImageUrl(raw);
        /* PNG is accepted here and nowhere else — icons and diagrams are PNG — and an
           oversize one is skipped rather than refused, so one bad picture does not lose the
           whole edit. It is named in `dropped` so nobody thinks it saved; the key it was sent
           under is simply never written, so whatever already lives there survives untouched —
           structurally, now, rather than by the ordering fix SMALL-A/SMALL-B once needed here. */
        if (checkImage(src, IMG_MAX_CHARS, true)) { if (dropped.length < 20) dropped.push(`image:${k}`); continue; }
        await kvSet(`ovimg:${k}`, typeof v === "string" ? { src } : { ...v, src });
      }
      /* Opt-in and exact: absent field deletes nothing; present field deletes only what it
         names. `kvDel` always runs against the hardcoded `ovimg:` prefix below, so nothing a
         caller puts in this list can reach `photo:` or `evimg:` rows — the boundary in
         ops/sdd/IMAGES-brief.yml holds structurally, not by convention. */
      if (Array.isArray(inc.imagesRemoved)) {
        for (const k of inc.imagesRemoved) {
          if (typeof k === "string" && k) await kvDel(`ovimg:${k}`);
        }
      }

      /* THE MERGE AND THE WRITE ARE ONE OPERATION (kvChange, below this route table): every bucket is merged against
         the stored row as it is at the write, so a save that overlaps another merges over its result rather than
         writing its own older read back over it. A key the other save moved is applied when this save's base still
         matches it and named under `conflicts` when it does not, exactly as a save that came second always was. */
      let current, textResult, groupResults, themeChk, blocksResult;
      await kvChange("overrides", (stored) => {
        const prevOverrides = stored || {};
        current = {
          text: prevOverrides.text || {}, links: prevOverrides.links || {},
          icons: prevOverrides.icons || {}, styles: prevOverrides.styles || {},
          blocks: prevOverrides.blocks || emptyBlocks(),
        };
        textResult = mergeBucket(current.text, textIn);
        groupResults = {};
        for (const group of ["links", "icons", "styles"]) groupResults[group] = mergeBucket(current[group], groupIns[group]);
        themeChk = themeContrastCheck(prevOverrides.theme || {}, incThemeRaw);
        blocksResult = blocksEntry === undefined
          ? { merged: { state: current.blocks }, applied: [], conflicts: {} }
          : mergeBucket({ state: current.blocks }, { state: blocksEntry });
        return {
          version: 2,
          text: textResult.merged, links: groupResults.links.merged,
          icons: groupResults.icons.merged, styles: groupResults.styles.merged,
          theme: themeChk.kept, blocks: blocksResult.merged.state || emptyBlocks(),
        };
      }, body);
      const contrastRefused = themeChk.refused;
      const saved = await readOverrides();
      /* D3 — A SAVE THAT CHANGED THE GUIDE KEEPS THE STATE IT REPLACED. The slices are
         compared rather than the applied lists, so a save that names a guide key but
         changes nothing (or loses it to a conflict) takes no snapshot, and a block-only
         change — which applies under one pseudo-key — is caught by what actually differs.
         The pre-save styles pass through styleMapsOnly so the comparison is against the
         same shape readOverrides returns. A failed push is named on the response rather
         than failed with the save: the save has landed either way. */
      let guideSnapshotFailed = false;
      {
        const preSlice = guideSlice({ ...current, styles: styleMapsOnly(current && current.styles) }, guideImgPre);
        const postSlice = guideSlice(saved, saved.images);
        if (JSON.stringify(preSlice) !== JSON.stringify(postSlice)) {
          try { await pushGuideSnapshot(preSlice, body); } catch (e) { guideSnapshotFailed = true; }
        }
      }
      /* Server text (srvtext.mjs) reads this same document: tell it the new wordings now, so a
         wording saved here is the wording the next email in this process is drawn with. */
      await noteSrvTextSaved(saved && saved.text);

      /* Named separately, as the brief requires: which keys landed, and which stopped on a
         real clash. Always all five buckets, even empty — one predictable shape for whoever
         builds the Notice-editor's own version of this (C5-2) to match without re-deriving it. */
      const applied = {
        text: textResult.applied, links: groupResults.links.applied,
        icons: groupResults.icons.applied, styles: groupResults.styles.applied,
        blocks: blocksResult.applied,
      };
      const conflicts = {
        text: textResult.conflicts, links: groupResults.links.conflicts,
        icons: groupResults.icons.conflicts, styles: groupResults.styles.conflicts,
        blocks: blocksResult.conflicts,
      };

      /* EDIT-4 · WHAT THE KEYS THAT APPLIED USED TO SAY. Only the applied ones: a key that
         CONFLICTED was not written, so its old value is still the stored value and is not a
         before-image of anything; a key this save never mentioned was never read. `current` is
         the pre-save bucket set, read at the top of this handler for the merge itself, so this
         costs no extra read. A key that did not exist before is `null`, which is the one place
         migration 003's "NULL means nothing was there" is literally true.
         redact() still applies, so a wording edit over 400 characters is recorded as its length
         rather than its words — the honest limit, and the same one `next` has always had. */
      const prevApplied = {};
      for (const [bucket, keys] of Object.entries(applied)) {
        if (!keys.length) continue;
        const was = bucket === "blocks" ? { state: current.blocks } : current[bucket];
        const m = {};
        for (const k of keys) m[k] = Object.prototype.hasOwnProperty.call(was, k) ? was[k] : null;
        prevApplied[bucket] = m;
      }
      const res = { overrides: saved, applied, conflicts, _log: { prev: prevApplied } };
      if (guideSnapshotFailed) res.guideSnapshotFailed = true;
      if (dropped.length) res.dropped = dropped;
      if (contrastRefused.length) res.contrastRefused = contrastRefused;
      return ok(res);
    },
  },

  /* ----- the style guide's version history (style guide merge, D3) -----
     The read half of the restore: the last five snapshots' dates and sizes, not their
     contents — the contents move only on the restore itself. Super, like the save it
     belongs to: this is the top tier's tool, and the module page only draws it for them.
     Its twin is the `action === "guideHistory"` branch in the Mock. */
  guideHistory: {
    tier: "super",
    async run() {
      const hist = await readGuideHistory();
      return ok({
        snapshots: hist.map((s, i) => ({
          index: i, at: s.at || null,
          keys: Object.keys(s.text || {}).length + Object.keys(s.images || {}).length,
        })),
      });
    },
  },

  /* Put one of the five snapshots back. Only the guide's own keys move: every other
     page's wording in the same document is carried through untouched, which is the whole
     reason the slice exists. The state being replaced becomes the newest snapshot first,
     so a restore can itself be undone from the same list. The blocks counter never moves
     backwards — it is global across the site, and a suffix another page already minted
     must never be handed out again. Its twin is the `action === "adminGuideRestore"`
     branch in the Mock. */
  adminGuideRestore: {
    tier: "super",
    async run({ body }) {
      const hist = await readGuideHistory();
      const idx = Number(body && body.index);
      if (!Number.isInteger(idx) || idx < 0 || idx >= hist.length) {
        return no(fmt("srv:guide:version-gone", "That version is no longer kept."));
      }
      const target = hist[idx];
      const before = await readOverrides();
      const preSlice = guideSlice(before, before.images);
      await kvChange("overrides", (stored) => {
        const prev = stored || {};
        const doc = {
          version: 2,
          text: { ...(prev.text || {}) }, links: { ...(prev.links || {}) },
          icons: { ...(prev.icons || {}) }, styles: { ...(prev.styles || {}) },
          theme: prev.theme || {}, blocks: normalizeBlocks(prev.blocks),
        };
        for (const bucket of ["text", "links", "icons", "styles"]) {
          for (const k of Object.keys(doc[bucket])) if (guideKeyOwned(k)) delete doc[bucket][k];
          Object.assign(doc[bucket], (target && target[bucket]) || {});
        }
        const nb = doc.blocks, tb = (target && target.blocks) || {};
        nb.hidden = (nb.hidden || []).filter((id) => !GUIDE_BLOCK_SET.has(guideBaseKey(id)))
          .concat(tb.hidden || []);
        for (const k of Object.keys(nb.order || {})) if (GUIDE_LIST_SET.has(k)) delete nb.order[k];
        nb.order = { ...(nb.order || {}), ...(tb.order || {}) };
        nb.clones = (nb.clones || []).filter((c) => !GUIDE_BLOCK_SET.has(guideBaseKey(c.of)) && !GUIDE_BLOCK_SET.has(guideBaseKey(c.id)))
          .concat(tb.clones || []);
        nb.nseq = Math.max(nb.nseq || 0, tb.nseq || 0);
        doc.blocks = nb;
        return doc;
      }, body);
      const slotKeys = new Set([...Object.keys(before.images || {}), ...Object.keys((target && target.images) || {})]);
      for (const k of slotKeys) {
        if (!GUIDE_IMG_SET.has(guideBaseKey(k))) continue;
        if (target.images && target.images[k]) await kvSet(`ovimg:${k}`, target.images[k]);
        else await kvDel(`ovimg:${k}`);
      }
      await pushGuideSnapshot(preSlice, body);
      const saved = await readOverrides();
      return ok({
        overrides: saved,
        _log: { prev: { text: preSlice.text, links: preSlice.links, icons: preSlice.icons,
                        styles: preSlice.styles, blocks: { state: preSlice.blocks } } },
      });
    },
  },

  /* ----- which training pages members can see -----
     PH-2, 3 September 2026. `hidden` on a module's row in repo/modules/registry.json is a
     BUILD-TIME flag: unveiling a rewritten training, or taking one back off the list, took a
     code push. This is the standing floor/override pattern the rest of the site already uses —
     THE FILE'S FLAG IS THE DEFAULT, THE kv ENTRY IS THE FACT, and an id with no entry keeps
     whatever the file says. So a page that has never been flipped is untouched by this store,
     and clearing the store returns every page to the shipped default.

     The value is one object, `{ "<registry id>": "shown" | "hidden" }`, and it is READ BY EVERY
     SIGNED-IN CLIENT IN THE BOOT PAYLOAD — `boot` in netlify/functions/api.mjs carries it beside
     the saved wording, at the same tier, because it decides what a member is OFFERED on the page
     being painted right now. There is deliberately NO read action of its own: one was written and
     then removed when the field joined `boot`, because an action nobody calls is a second way to
     ask the same question and the first thing to drift.

     Writing it is a super admin's, by the same rule that governs changing the words on a page.
     Its twin is the `action === "adminSetModuleVisibility"` branch in the Mock, and the closed
     set of ids it accepts is MODULE_VIS_IDS, above this object. */

  adminSetModuleVisibility: {
    tier: "super",
    async run({ body }) {
      const id = String(body.id || "");
      const state = String(body.state || "");
      /* TWO SENTENCES, because they answer two different questions: a request that names no page
         at all, and a request that names one this backend does not have. The second is the one
         that fires if the client's GATED_MODULE map and MODULE_VIS_IDS ever disagree, and it
         says which id it did not recognise — a refusal that does not name the id sends whoever
         reads it looking in the wrong place. */
      if (!id) return no(fmt("srv:modvis:pick-a-training-page", "Unable to Save. Choose a training page."));
      if (MODULE_VIS_IDS.indexOf(id) === -1) {
        return no(fmt("srv:modvis:not-a-training-page",
          'Unable to Save. "{name}" is not a training page.', { name: id }));
      }
      if (MODULE_VIS_STATES.indexOf(state) === -1) {
        return no(fmt("srv:modvis:shown-or-hidden",
          "Unable to Save. A training page is either shown or hidden."));
      }
      const store = (await kvGet("module_visibility", {})) || {};
      /* "" is not a third state — it is this id having no entry, which means the flag in
         repo/modules/registry.json still answers. Recorded as `null` in the log's `prev` so a
         reader can tell "was on the file's default" from "was explicitly shown". */
      const prev = MODULE_VIS_STATES.indexOf(store[id]) === -1 ? null : store[id];
      store[id] = state;
      await kvSet("module_visibility", store);
      return ok({
        visibility: store,
        _log: { target: id, summary: `${id}: ${prev || "the shipped default"} → ${state}`,
                prev: { [id]: prev }, next: { [id]: state } },
      });
    },
  },

  /* ----- area pages ----- */

  areaContent: {
    tier: "user",
    async run() { return ok({ areas: (await kvGet("area_content", {})) || {} }); },
  },

  adminSaveArea: {
    tier: "area",
    async run({ body, session }) {
      const areaId = String(body.area || "");
      const areas = (await kvGet("area_content", {})) || {};
      /* Two cards with one id means one of them silently wins on every render, and which
         one depends on order. Named rather than de-duplicated: somebody typed it. */
      const cardIds = (Array.isArray(body.cards) ? body.cards : []).map((c) => plain(c.id, 40)).filter(Boolean);
      const dupe = cardIds.find((id, i) => cardIds.indexOf(id) !== i);
      if (dupe) return no(fmt("srv:content:two-cards-share-the-id", "Two cards share the id “{id}”.", { id: dupe }));

      /* PARTIAL SAVE. `psg` is the Peer Support Group lead and contact a director has chosen —
         stored beside the cards and tabs because it is the same kind of thing: what this team
         decided about its own page. Cards and tabs are now only rebuilt when the caller SENDS
         them: the group editor sends `psg` alone, and the old unconditional rebuild would have
         written [] over every card the team had. A partial save that silently empties a page is
         a worse bug than the one this feature fixes. */
      const prev = areas[areaId] || {};
      const psg = {};
      if (body.psg && typeof body.psg === "object") {
        Object.keys(body.psg).slice(0, 40).forEach((slot) => {
          const v = body.psg[slot] || {};
          const row = {};
          if (v.lead) row.lead = plain(v.lead, 120);
          if (v.contact) row.contact = plain(v.contact, 120);
          /* PSG-4 — THE ROW ALSO HOLDS THE GROUP'S NOTE AND WHETHER IT IS HIDDEN, the
             admin screen's other two decisions about a group. A row holding only a note,
             or only the hidden flag, is still a decision and is kept: the rule this
             replaces dropped any row without a name, which would have un-hidden a group
             the moment its two overrides were cleared back to the worked-out names. */
          if (v.note) row.note = plain(v.note, 500);
          if (v.hidden) row.hidden = true;
          if (row.lead || row.contact || row.note || row.hidden) psg[plain(slot, 40)] = row;
        });
      }
      /* SEC-007, 28 August 2026 · THE ADDRESS RULE, ON THE HALF THAT SHIPS.
         This stored `String(c.url || "")` — no scheme test at all — and `areaCardHTML()` writes
         a card's url straight into `href`, so a director could plant
         `javascript:alert(document.cookie)` on their directorate page and every member who
         clicked ran script in their own session. Reproduced on the rig, 28 August.

         The rule was already written three times and missing from the only one that matters:
         the client editor refused it, the Mock refused it, and the comment above the client's
         own check said "the server checks all of this again — this half is the deterrent, that
         half is the gate." There was no gate. Same reading as adminSaveLinks: put the scheme on
         first (weburl.mjs turns `forms.gle/abc` into an address rather than throwing the work
         away), THEN judge the row — and a scheme weburl.mjs does not know is never prefixed,
         which is the whole of the safety argument.

         REFUSED, NOT BLANKED. Dropping a bad address to "" would save the card with a dead link
         and tell nobody, and the person who typed it would never learn the site did not take it.

         Above the write on purpose: `bootstrap` refused below its own deletes until 22 August
         2026 and left neither the old account nor a new one. */
      /* THE TABS ARE WORKED OUT FIRST, because a card may only point at a tab that is going to
         be there — and on a partial save that means the tabs already STORED, not an empty list.
         API-8, 16 September 2026: the Mock has had this test since it was written and this half
         accepted `tab: "nope"`, which renders the card under a heading that does not exist. */
      const tabs = Object.prototype.hasOwnProperty.call(body, "tabs")
        ? (Array.isArray(body.tabs) ? body.tabs : []).slice(0, 12).map((t) => ({
            id: plain(t.id, 40) || `t${shortId(6)}`, label: plain(t.label, 60),
          }))
        : (prev.tabs || []);
      const tabHas = new Set(tabs.map((t) => String((t && t.id) || "")));
      let cards = null;
      if (Object.prototype.hasOwnProperty.call(body, "cards")) {
        cards = [];
        for (const c of (Array.isArray(body.cards) ? body.cards : []).slice(0, 40)) {
          const title = plain(c.title, 120);
          const r = normalizeWebUrl(c.url);
          if (r.problem || (r.url && !/^https:\/\//.test(r.url) && r.url.charAt(0) !== "#")) {
            return no(fmt("srv:content:needs-a-link-that-starts", "“{title}” needs a link that starts with https:// or #.", { title }));
          }
          const tone = plain(c.tone, 20);
          const tab = plain(c.tab, 40);
          cards.push({
            id: plain(c.id, 40) || `c${shortId(6)}`,
            title,
            desc: plain(c.desc, 400),
            url: r.url,
            /* A TONE THE STYLESHEET HAS NO CLASS FOR IS A SILENT DEFECT. areaCardHTML() writes
               `acard-<tone>` and repo/assets/css/intranet.css declares exactly four — acard-imp,
               acard-note, acard-tip, acard-info — so any other value painted a card with a class
               nothing styles and nobody could see was wrong. This half took `plain(c.tone, 20)`,
               ANY string. AREA_TONES is the Mock's list, and the picker offers nothing else. */
            tone: AREA_TONES.includes(tone) ? tone : "",
            tab: tabHas.has(tab) ? tab : "",
          });
        }
      }
      areas[areaId] = {
        cards: cards !== null ? cards : (prev.cards || []),
        tabs,
        psg: Object.prototype.hasOwnProperty.call(body, "psg") ? psg : (prev.psg || {}),
        editedBy: session.u,
        editedAt: nowIso(),
      };
      await kvSet("area_content", areas);
      /* EDIT-4 — THIS directorate's page as it stood, not the whole store. `prev` is read
         twenty lines above for the partial-save rule, and the target column already names the
         area, so a row that carried every other directorate's cards too would be bulk that
         disagrees with its own target. */
      return ok({ areas, _log: { target: areaId, prev } });
    },
  },

  history: {
    tier: "user",
    async run({ body, session }) {
      const { allYearsFor } = await import("../lib/progress.mjs");
      const years = await allYearsFor(session.u);
      const want = String(body.year || "all");
      const filtered = want === "all" ? years : years.filter((y) => String(y.year) === want);
      return ok({ years: filtered.map((y) => ({ year: y.year, items: y.items.map((id) => ({ id, title: id, module: id.split(":")[0] })) })) });
    },
  },
  /* ----- Notes mode (15 November 2026) — see the NOTES MODE header above contentRoutes
     for the shape, the audience and the version discipline. ----- */

  notesList: {
    tier: "super",
    async run({ session }) {
      const doc = await notesDoc();
      return ok({ version: doc.version, notes: doc.notes, copied: await notesCopiedDoc(session.u) });
    },
  },

  notesSave: {
    tier: "super",
    async run({ body, session }) {
      const doc = await notesDoc();
      if (Number(body.version) !== doc.version) return no(NOTES_STALE);
      const clean = cleanNote(body.note);
      if (!clean) return no("Unable to save the note.");
      const id = body.note && typeof body.note.id === "string" ? body.note.id : "";
      const notes = doc.notes.slice();
      let saved;
      if (id) {
        const i = notes.findIndex((n) => n && n.id === id);
        if (i < 0) return no(NOTES_GONE);
        /* The text, and the clearing stamp when the browser's load-time check sends it —
           nothing else about the record moves (see the header: a reworded note must not
           clear itself, and a cleared note keeps what it was pinned to). */
        saved = { ...notes[i], text: clean.text };
        if (body.note.state === "cleared" && saved.state !== "cleared") {
          saved = { ...saved, state: "cleared", clearedAt: nowIso() };
        }
        notes[i] = saved;
      } else {
        if (notes.length >= NOTES_MAX) return no("Unable to save the note. The site already holds " + NOTES_MAX + " notes.");
        const me = await personRow(session.u);
        saved = {
          id: "n" + randomId(10),
          site: "connect",
          page: clean.page,
          anchor: clean.anchor,
          selector: clean.selector,
          pos: clean.pos,
          text: clean.text,
          author: me ? shownName(me.name || session.u) : String(session.u || ""),
          createdAt: nowIso(),
          fingerprint: clean.fingerprint,
          state: "open",
          clearedAt: null,
        };
        notes.push(saved);
      }
      const next = { version: doc.version + 1, notes };
      await kvSet(NOTES_KEY, next);
      return ok({ version: next.version, note: saved, notes: next.notes });
    },
  },

  notesRemove: {
    tier: "super",
    async run({ body }) {
      const doc = await notesDoc();
      if (Number(body.version) !== doc.version) return no(NOTES_STALE);
      const id = typeof body.id === "string" ? body.id : "";
      const i = doc.notes.findIndex((n) => n && n.id === id);
      if (i < 0) return no(NOTES_GONE);
      const notes = doc.notes.slice();
      notes.splice(i, 1);
      const next = { version: doc.version + 1, notes };
      await kvSet(NOTES_KEY, next);
      return ok({ version: next.version, notes: next.notes });
    },
  },

  notesClear: {
    tier: "super",
    async run({ body }) {
      const doc = await notesDoc();
      if (Number(body.version) !== doc.version) return no(NOTES_STALE);
      if (body.scope !== "cleared" && body.scope !== "all") return no("Unable to clear the notes.");
      const notes = body.scope === "all" ? [] : doc.notes.filter((n) => n && n.state !== "cleared");
      const removed = doc.notes.length - notes.length;
      const next = { version: doc.version + 1, notes };
      await kvSet(NOTES_KEY, next);
      return ok({ version: next.version, notes: next.notes, removed });
    },
  },

  /* The copy marker's write (17 November 2026): the browser sends the set it has just
     copied — every open note's id and text hash — and the set replaces the person's
     marker whole, because a copy is of the whole list. No version rides on it: the
     marker is one person's own record, and two copies by the same person cannot lose
     each other's notes the way two editors' notes can. It answers the cleaned set, so
     the browser judges newness against what was actually stored. */
  notesMarkCopied: {
    tier: "super",
    async run({ body, session }) {
      const copied = cleanNotesCopied(body && body.copied);
      await kvSet(NOTES_COPIED_KEY + session.u, { copied });
      return ok({ copied });
    },
  },
};

/* ---------- helpers ---------- */

/* BLK-ANN C4 — the three things an edit may change. Everything else on a stored announcement
   (its id, kind, poster and time) is its identity and stays as posted. */
const ANN_EDITABLE = ["title", "html", "img", "expires"];

/* CF-20 — an expiry as the screens send it: blank is no expiry; anything else must read as a
   date, and is stored as the instant it names. */
function annExpiresOf(v) {
  const s = String(v || "").trim();
  if (!s) return { expires: "" };
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return { err: fmt("srv:announcements:bad-expiry", "Unable to Save. The expiry date could not be read.") };
  return { expires: new Date(t).toISOString() };
}

async function readAnnouncements() {
  const rows = await kvPrefix("ann:");
  const now = Date.now();
  return rows.map((r) => r.value)
    .filter((a) => a && !(a.expires && Date.parse(a.expires) <= now))   // CF-20: an expired announcement is no longer read
    .reverse().slice(0, 40);   // newest first; keys sort by ISO timestamp
}

async function readShoutouts() {
  const rows = await kvPrefix("shout:");
  return rows.map((r) => r.value).reverse().slice(0, 60);
}

/* The blocks bucket's own empty shape, in one place — readOverrides() below and
   adminSaveOverrides's merge (C5-1) both need it, and a second literal copy is how the two
   drift. */
function emptyBlocks() { return { hidden: [], order: {}, clones: [], nseq: 0 }; }

/* Same field-by-field defaulting adminSaveOverrides always applied to an incoming `blocks`
   blob, extracted so C5-1's merge can run it on either the legacy direct shape or a new-shape
   entry's `.value` — the values a blocks object may hold have not changed, only where this
   runs from. */
function normalizeBlocks(b) {
  const blob = b && typeof b === "object" ? b : {};
  return {
    hidden: Array.isArray(blob.hidden) ? blob.hidden.slice(0, 500).map(String) : [],
    order: blob.order && typeof blob.order === "object" ? blob.order : {},
    clones: Array.isArray(blob.clones) ? blob.clones.slice(0, 500) : [],
    nseq: Number(blob.nseq || 0) || 0,
  };
}

/* DATA-001, THE ROWS THAT WERE ALREADY WRONG — 29 August 2026.
 *
 * W0-6 stopped new styles being flattened to the eight characters `[object Object]`. It did
 * nothing for the rows that already ARE that string, and there are three of them in the live
 * database — the very rows that commit is named after. They were served exactly as stored, and
 * the edit layer is `"use strict"`:
 *
 *     var m = state.data.styles[key] || {}; m[prop] = v;      (repo/assets/js/editor.js)
 *
 * `m` is a string, so that assignment throws `TypeError: Cannot create property 'color' on
 * string '[object Object]'`, nothing catches it, and `markDirty()` never runs. A super admin's
 * next colour, size, alignment or width click on one of those three elements showed on screen,
 * saved nothing, and reverted at the next render, with no message anywhere. Reproduced by
 * lifting setStyle out of the file and running it.
 *
 * SO THE BROWSER IS NEVER HANDED ONE. A style is a map of CSS property to value; anything that
 * is not a plain object cannot be applied by `setProperty` and cannot be added to, so it is
 * served as an empty map and the first save over it replaces the row for good.
 *
 * NOT A MIGRATION, DELIBERATELY. Rewriting three rows in place would be a write nobody asked
 * for against values whose originals are only in the edit log; serving them as empty costs the
 * same nothing they are already worth and lets the next ordinary click fix them.
 *
 * An array is checked for by name because `typeof [] === "object"`, which is exactly the test a
 * fix for this would otherwise reach for. The map is built with no prototype: its keys come from
 * a stored blob, and a legacy row could carry one written before SEC-001's guard existed. */
function styleMapsOnly(styles) {
  const out = Object.create(null);
  for (const [k, v] of Object.entries(styles || {})) {
    out[k] = v !== null && typeof v === "object" && !Array.isArray(v) ? v : {};
  }
  return out;
}

/* ONE kv ROW, READ, DECIDED AND WRITTEN AS ONE OPERATION. `decide(stored)` is handed the row's value (null when there is
   no row) and returns the value to store. The write goes ahead only while the row still holds exactly what that read
   found; when another write landed in between, nothing is written, the row is read again and `decide` runs again on
   what is there now, so an overlapping writer's change is decided over rather than written over. `decide` may therefore
   run more than once, and must not write anything itself. After KV_CHANGE_TRIES reads that each lost to another write
   it throws, storing nothing of this request, and the router answers with its own failure sentence. `body` may carry
   the rig's `_rigOverlap` (rigOverlap in netlify/actions/people.mjs, reached at call time because people.mjs imports
   this file), which holds the first attempt between its decision and its write. Returns the value it stored.
   adminSaveOverrides here and adminAssignTraining in netlify/actions/training.mjs write through it. */
const KV_CHANGE_TRIES = 5;
export async function kvChange(key, decide, body) {
  let release = null;
  try {
    for (let n = 0; n < KV_CHANGE_TRIES; n++) {
      const rows = await sql`SELECT value, md5(value::text) AS rev FROM kv WHERE key = ${key}`;
      const next = await decide(rows.length ? rows[0].value : null);
      if (!release) release = await (await import("./people.mjs")).rigOverlap(body);
      const json = JSON.stringify(next);
      const wrote = rows.length
        ? await sql`UPDATE kv SET value = ${json}::jsonb, updated_at = NOW()
                     WHERE key = ${key} AND md5(value::text) = ${rows[0].rev} RETURNING key`
        : await sql`INSERT INTO kv (key, value, updated_at) VALUES (${key}, ${json}::jsonb, NOW())
                     ON CONFLICT (key) DO NOTHING RETURNING key`;
      if (wrote.length) {
        /* A write through here bypasses kvSet, so the warm hold is emptied by name
           (8 December 2026) — a no-op unless the key is one the note holds, which
           `overrides` is and `guide-history` is not. */
        await spoilShared(key);
        return next;
      }
    }
  } finally {
    if (release) release();
  }
  throw new Error(`kvChange: the ${key} row moved under ${KV_CHANGE_TRIES} reads in a row`);
}

/* ---------- the style guide's version history (style guide merge, D3) ----------
   The standalone guide's editor kept the last five saved states and could put any of them
   back; the module keeps the same promise here. A snapshot is a SLICE of the one overrides
   document — only the keys the guide owns, read off the derived GUIDE_KEYS, never a second
   store of wording — plus the guide's picture rows. A key the editor minted by duplicating
   a guide block is its source key plus a "~n" suffix, so ownership is tested on the base
   key. The theme bucket is not sliced: it is the whole site's, not the guide's. */
const GUIDE_TEXT_SET = new Set(GUIDE_KEYS.text);
const GUIDE_IMG_SET = new Set(GUIDE_KEYS.images);
const GUIDE_BLOCK_SET = new Set(GUIDE_KEYS.blocks);
const GUIDE_LIST_SET = new Set(GUIDE_KEYS.lists);
const guideKeyOwned = (k) => {
  const b = guideBaseKey(k);
  return GUIDE_TEXT_SET.has(b) || GUIDE_IMG_SET.has(b) || GUIDE_BLOCK_SET.has(b);
};
function guideSlice(ov, images) {
  const pick = (bucket) => {
    const out = {};
    for (const [k, v] of Object.entries(bucket || {})) if (guideKeyOwned(k)) out[k] = v;
    return out;
  };
  const imgs = {};
  for (const [k, v] of Object.entries(images || {})) if (GUIDE_IMG_SET.has(guideBaseKey(k))) imgs[k] = v;
  const b = (ov && ov.blocks) || emptyBlocks();
  return {
    text: pick(ov && ov.text), links: pick(ov && ov.links),
    icons: pick(ov && ov.icons), styles: pick(ov && ov.styles),
    images: imgs,
    blocks: {
      hidden: (b.hidden || []).filter((id) => GUIDE_BLOCK_SET.has(guideBaseKey(id))),
      order: Object.fromEntries(Object.entries(b.order || {}).filter(([k]) => GUIDE_LIST_SET.has(k))),
      clones: (b.clones || []).filter((c) => GUIDE_BLOCK_SET.has(guideBaseKey(c.of)) || GUIDE_BLOCK_SET.has(guideBaseKey(c.id))),
      nseq: b.nseq || 0,
    },
  };
}
/* The kv row is the fact once it exists; until the first snapshot is pushed, the floor is
   the standalone guide's own five snapshots, carried over by the merge (GUIDE_SEED). */
async function readGuideHistory() {
  const stored = await kvGet("guide-history", null);
  return Array.isArray(stored) ? stored : GUIDE_SEED;
}
async function pushGuideSnapshot(slice, body) {
  await kvChange("guide-history", (stored) => {
    const base = Array.isArray(stored) ? stored : GUIDE_SEED;
    return [{ at: new Date().toISOString(), ...slice }, ...base].slice(0, 5);
  }, body || {});
}

/* `shared`, 8 December 2026 — the warm hold's note, passed only by the `overrides` read
   route (through heldShared). The document and its pictures are both held, so the whole
   answer is assembled from the note; the save paths that call this for their own reads
   pass nothing and stay live. */
async function readOverrides(shared) {
  const base = (shared ? sharedRow(shared, "overrides") : await kvGet("overrides", null)) || {};
  const images = {};
  if (shared) { const held = sharedImages(shared); for (const k of Object.keys(held)) images[k] = held[k]; }
  else for (const r of await kvPrefix("ovimg:")) images[r.key.slice(6)] = r.value;
  return {
    version: 2,
    text: base.text || {},
    links: base.links || {},
    icons: base.icons || {},
    styles: styleMapsOnly(base.styles),
    theme: base.theme || {},
    blocks: base.blocks || emptyBlocks(),
    images,
  };
}

/* ---------- resources: validation, CSV out, CSV in, and the diff ---------- */

const RES_MAX = 400;
/* THE FULL SHAPE, and widening it was a data-loss fix before it was a feature.
   The eleven columns this list used to hold were the shape of the OLD resources card. The
   library the finder reads carries forty-one fields per row — cost, topic, audience,
   availability, the primary action and its label, the fit line, the next step. Exporting 304
   rows through the old list and importing the file straight back would have returned 304 rows
   with those fields GONE: every topic filter empty, every card without a button, and a green
   "Applied" message on top of it. Nobody had round-tripped it since the finder was built.

   Two rules keep it safe from here:
     · an import starts from the EXISTING row with the same id and overwrites only the columns
       the file actually carries, so a partial spreadsheet is a partial edit and never a
       partial resource;
     · a header the code does not know is REPORTED, never silently ignored.

   `tags` JOINED THE LIST ON 11 AUGUST 2026, and it was the same data-loss fix a second time.
   That morning `terms` stopped being a hand-typed field and became a GENERATED one, derived
   from a record's new `tags` and repo/modules/search-vocabulary.json. This list knew nothing
   about `tags`, so a director who downloaded the file, corrected one phone number and uploaded
   it again would have written every record back WITHOUT its tags and WITH a hand-typed
   `terms` — 304 records losing the vocabulary split in one upload, under a green "Applied".
   `terms` is still exported, because the file is how somebody reads what a row's tags produce,
   and it is IGNORED on the way in: see RES_GENERATED. */
const RES_COLS = [
  "id", "name", "aka", "what", "best", "step", "limits", "long", "eligibility",
  "hours", "afterHours", "where", "phone", "email", "text", "book", "url",
  "actLabel", "actChan", "actUrl", "cost", "costNote", "campus", "cat", "cats",
  "audience", "avail", "modality", "access", "types", "life", "languages",
  "accessibility", "topic", "tags", "terms", "urgent", "hidden", "ours", "dep", "rank", "verified", "added",
  /* EXPLORE-X, 11 November 2026 — the shared-library fields are columns like any other, so
     AUDIT-13's one set (this list, the form's RES_FIELDS, the Mock's RES_COLS_M) holds. */
  "source", "publisher", "officialUrl", "externalId", "reviewedAt", "reviewedByRole", "approvalStatus", "referral",
  /* Kept so a file exported before 1 August 2026 still imports. They are not in the finder's
     shape; nothing writes them and checkResources only looks at them when they are present. */
  "needs", "criteria"
];
/* THE COLUMNS THAT HOLD AN ADDRESS, censused from the shipped library rather than guessed from
   the names — SEC-1, 16 September 2026.

   THE FAULT. `checkResources` normalised ONE of them. `actUrl` is a real, director-writable
   column: `adminImportResources` reads it out of an uploaded CSV verbatim and it is one of the
   eleven fields the Resources edit pop-up writes — and it WINS over `url` at every render
   (repo/assets/js/app.js's dpRrrCard, dpFeatured and the two finder renders), so a director
   could store `javascript:alert(document.cookie)` and it ran in every member's browser. That is
   SEC-007's shape on a second store, and the SEC1 fix of 31 August closed the NAME beside it and
   left the addresses. `book` is on this list for the same reason it is on the build's own URL
   list in ops/build_resources.mjs: it holds an address, nothing renders it today, and a column
   one call site away from an href must not be the one nobody checked.

   WHY THESE THREE AND NOT `email`, `phone` OR `text`. `email` and `phone` are painted behind a
   FIXED `mailto:`/`tel:` prefix the record cannot reach (app.js's findMoreHTML), and `text` is
   not an address at all — the eight records that carry one say "Text HOME to 741741", which
   normalizeWebUrl would rightly refuse and this would then destroy.

   Counted 16 September 2026 over the 304 shipped records: 304 `url`, 304 `actUrl` and 13 `book`
   values, every one of them https://. This rule refuses nothing that exists.

   Its twin is RES_URL_COLS_M in repo/assets/js/app.js's Mock, and ops/p17_storedtext.mjs runs
   both halves over one corpus of hostile addresses. */
const RES_URL_COLS = ["url", "actUrl", "book"];
/* EXPORTED SO IT CAN BE READ, NEVER READ BACK IN. `terms` is the finder's keyword field and
   the build derives it from a record's `tags` and the shared vocabulary. Accepting it from a
   file is precisely how the drift it was built to remove comes back: one upload and 304
   records carry hand-typed phrases again, with nothing on screen to say the visible words and
   the hidden words have parted company.

   IGNORED IS NOT SKIPPED. The column is named back to whoever uploaded the file, through the
   same list an unknown column is named through, so it reads as a decision rather than as
   nothing having happened. */
const RES_GENERATED = new Set(["terms"]);
/* Derived from the data's own shape, not typed twice: these are the fields the generator
   writes as arrays, and they are the fields the CSV joins with a semicolon. */
/* THE SEVEN FIELDS THE GENERATOR ACTUALLY WRITES AS ARRAYS, censused from the built file, not
   guessed from the column names. The first version of this list also carried `languages` and
   `accessibility` because they SOUND like lists; both are plain strings in the data, and
   `(it[c] || []).join` threw on the first row that had one. It reached production and Nicholas
   hit it in the admin panel: "Something went wrong. Try again." on Download.

   Two things went wrong and the second one is the lesson. The list was typed rather than
   derived — and the round-trip suite fed it SIX HAND-PICKED ROWS, none of which happened to
   carry a `languages` value, so 36 assertions passed over a defect the whole library contains.
   A fixture is a claim that these are the shapes that occur. The suite now runs the ENTIRE
   304-row library through the round trip, which costs a second and cannot be wrong about that. */
const RES_LISTS = new Set(["cats", "modality", "access", "audience", "avail", "types", "life",
                           "needs", "criteria", "tags"]);
/* `hidden` IS A FLAG, added 15 August 2026 with the Resources edit pop-up's Hidden switch, so
   it writes as yes/"" and reads back as 1 like every other flag.

   BE PRECISE ABOUT WHAT WAS WRONG BEFORE IT WAS ON RES_COLS, because the first write-up of
   this got it wrong. Nothing was DESTROYED: csvToResources starts each row from the existing
   record and only overwrites columns the header names, so an absent column is preserved. What
   was missing is that the column did not exist in the file at all — a director could neither
   see which records were hidden nor change one from the workbook the library is actually
   maintained in. Hidden was a site-only switch with no representation in the artefact.

   Same order and same spelling as the Mock's RES_FLAGS_M; gates/parity.mjs compares the column
   lists as sets and fails P0 if the two disagree. */
const RES_FLAGS = new Set(["urgent", "hidden", "ours", "dep"]);

/* WHAT COUNTS AS A DEFINED SEARCH TAG, and why it is not read from a file here.
   repo/modules/search-vocabulary.json is a file in the static site; this function runs in a
   Netlify function that cannot read it. So the admin pane sends the ids it loaded — the same
   file the fold and ops/build_public.mjs derive `terms` from — and this reads them.

   AND WHEN THE REQUEST CARRIES NONE, the tags the stored library already uses are the
   vocabulary. That list is a SUBSET of the file: the build refuses to publish a record whose
   tag the vocabulary does not define, so the fallback can refuse a tag that is really defined
   but can never accept one that is not. A narrower answer is a wrong refusal, which the person
   reads and fixes; a wider one is a silent hole, which nobody reads at all. */
function definedTags(vocab, current) {
  const out = new Set();
  /* Either shape, and deliberately: the pane sends the ids, and a caller holding the whole
     vocabulary document should not have its check quietly fall back to something narrower
     because it passed the object it had. */
  const rows = Array.isArray(vocab) ? vocab : ((vocab && vocab.tags) || []);
  for (const t of rows) {
    const id = typeof t === "string" ? t : (t && t.id);
    if (id) out.add(String(id));
  }
  if (out.size) return out;
  for (const it of (current && current.items) || []) {
    for (const t of it.tags || []) if (t) out.add(String(t));
  }
  return out;
}

/* EVERY IMPORTED RECORD'S `terms`, REBUILT FROM ITS TAGS, by the rule repo/scripts/fold_preview.py's derive_terms()
   and ops/build_public.mjs hold the shipped file to: each tag's synonyms, in vocabulary order, once each, joined by
   "|". THE RESOURCE AUDIT OF 19 OCTOBER 2026 found the gap: the import ignores a file's `terms` (RES_GENERATED) and
   wrote none of its own, so its 18 new records would have reached search with no keywords and 193 retagged ones kept
   stale ones. The vocabulary is the pane's — this function cannot read the static site's files. A pane loaded before
   it sent synonyms sends ids only: a record whose tags are unchanged keeps the keywords it has, and a new or retagged
   one is refused, because its keywords cannot be built; reloading the page sends the whole vocabulary. Unknown tags
   never reach here — checkResources() refuses them first, naming the row. Answers a refusal, or "". */
function importTerms(next, current, vocab) {
  const rows = Array.isArray(vocab) ? vocab : ((vocab && vocab.tags) || []);
  const full = rows.length > 0 && rows.every((t) => t && typeof t === "object" && t.id && Array.isArray(t.synonyms));
  const before = new Map(((current && current.items) || []).map((it) => [it.id, it]));
  const key = (tags) => [...(tags || [])].sort().join("|");
  if (!full) {
    for (const it of next.items || []) {
      const old = before.get(it.id);
      if (old ? key(it.tags) !== key(old.tags) : (it.tags || []).length) {
        return fmt("srv:resources:reload-for-tags", "Unable to Import. Reload the page and import the file again: new or changed search tags need the full search vocabulary.");
      }
      if (!old) it.terms = "";
    }
    return "";
  }
  const syn = new Map();
  for (const t of rows) syn.set(String(t.id), t.synonyms);
  for (const it of next.items || []) {
    const out = [];
    for (const [id, words] of syn) {
      if (!(it.tags || []).includes(id)) continue;
      for (const w of words) if (typeof w === "string" && w.trim() && !out.includes(w)) out.push(w);
    }
    it.terms = out.join("|");
  }
  return "";
}

/* `tagIds` is passed by the IMPORT and by nothing else, which is why its message can say that
   nothing was imported. The one-at-a-time editor on the site has no field for a search tag —
   it writes back the tags it was given — so there is no hand edit for this check to catch. */
function checkResources(d, tagIds) {
  if (!d || !d.items || !d.items.length) return "Nothing to save.";
  if (d.items.length > RES_MAX) return `That is ${d.items.length} resources. The cap is ${RES_MAX}.`;
  const needIds = new Set((d.needs || []).map((n) => n.id));
  const critIds = new Set((d.criteria || []).map((c) => c.id));
  const seen = new Set();
  for (let i = 0; i < d.items.length; i++) {
    const it = d.items[i] || {};
    const where = `Row ${i + 1}${it.name ? ` (${it.name})` : ""}`;
    if (!it.id || !/^[a-z0-9-]+$/.test(String(it.id))) return `${where} needs an id made of lowercase letters, numbers and hyphens.`;
    if (!String(it.name || "").trim()) return `${where} needs a name.`;
    /* SEC1, 31 August 2026 — THE SECOND HALF OF THE FIX, and it is here because the renderer
       being safe is not a reason for the store to hold an attack. This action is tier `admin`,
       a name and a description are both painted by `edt()` on Wellness and on three area pages,
       and until today this function refused an EMPTY name and never looked at the characters in
       a full one. Refused rather than quietly cleaned: a director who pastes a tag in should be
       told, not have their text changed behind them and reappear wrong on the page.
       Its twin is `checkRes` in the Mock inside repo/assets/js/app.js, word for word.
       Measured before it was written: of the 304 records and 75 link entries that ship, not one
       carries a `<` or a `>` in any of these fields, so this refuses nothing that exists. */
    if (hasMarkup(it.name)) return `${where} ` + fmt("srv:resources:no-markup-in-the-name", "cannot have < or > in its name.");
    if (hasMarkup(it.what)) return `${where} ` + fmt("srv:resources:no-markup-in-the-description", "cannot have < or > in its description.");
    /* http:// is allowed here and nowhere else in this build — these are third-party
       addresses the organisation does not control, and one of them serves no https.
       NORMALISED IN PLACE, 20 Aug 2026: a bare host gets its https:// added rather than
       failing the whole save, and the row is only refused when the text is not an address
       at all. The row object is written back so the stored value carries the scheme. */
    /* SEC-1, 16 September 2026 — EVERY COLUMN THAT HOLDS AN ADDRESS, not the one. RES_URL_COLS
       above carries which three and why. `url` keeps its own sentence because it is the one a
       director has been reading since 20 August; the others name the column, because "Row 7
       needs a web address" over a row whose `url` is perfect sends somebody looking at the
       wrong field.

       REFUSED, NOT BLANKED — the rule this file already states above `adminSaveArea`. Dropping
       a bad address to "" would save the record with a dead button and tell nobody, and the
       person who typed it would never learn the site did not take it. */
    for (const col of RES_URL_COLS) {
      /* `url` is normalised on every row, present or not, exactly as it was before this loop
         existed; a column the row does not carry is left absent rather than added as "". */
      if (col !== "url" && !Object.prototype.hasOwnProperty.call(it, col)) continue;
      const raw = String(it[col] == null ? "" : it[col]).trim();
      const got = normalizeWebUrl(raw).url;
      if (raw && !got) {
        return col === "url"
          ? `${where} needs a web address or a mailto:, or none at all.`
          : `${where} ` + fmt("srv:resources:needs-an-address-in",
              'needs a web address or a mailto: in "{col}", or none at all.', { col });
      }
      it[col] = got;
    }
    if (seen.has(it.id)) return `${where} repeats the id "${it.id}". One resource, one id.`;
    seen.add(it.id);
    const badNeed = (it.needs || []).find((x) => !needIds.has(x));
    if (badNeed) return `${where} is tagged "${badNeed}", which is not one of the needs.`;
    const badCrit = (it.criteria || []).find((x) => !critIds.has(x));
    if (badCrit) return `${where} is filtered by "${badCrit}", which is not one of the criteria.`;
    /* The finder's own topic field. Checked against the SAME vocabulary as `needs`, because
       they are the same vocabulary — the finder renamed the field, not the list. A topic that
       is not in it produces a chip nobody can press and a resource nobody can browse to. */
    if (needIds.size) {
      const badCat = (it.cats || []).find((x) => !needIds.has(x));
      if (badCat) return `${where} is tagged "${badCat}", which is not one of the topics.`;
      if (it.cat && !needIds.has(it.cat)) return `${where} has the main topic "${it.cat}", which is not one of the topics.`;
    }
    /* THE SEARCH TAGS, checked the way the build checks them and for the same reason it stops
       rather than warns: a tag no entry defines reaches nothing. It generates no keywords, so
       the record answers fewer questions than it did yesterday and the library looks fine.
       Refused here, named with its row, and the whole file is left unapplied — a bad tag is
       never written and the row it came from is never quietly dropped. */
    if (tagIds && tagIds.size) {
      const badTag = (it.tags || []).find((x) => !tagIds.has(x));
      if (badTag) {
        /* ONE LITERAL, not two concatenated: gates/coverage.mjs reads fmt's second argument and
           a `"a" + "b"` template is two strings it cannot see a wrapper on — so half a sentence
           goes to the copy sheet and half of it never does. */
        return `${where} ` + fmt("srv:resources:tag-not-in-the-vocabulary",
          'carries the search tag "{tag}", which the search vocabulary does not define. Nothing was imported. Correct the tag or remove it, and upload the file again.',
          { tag: badTag });
      }
    }
  }
  return "";
}

/* DATA-005, 28 August 2026 — THE SECOND COPY OF THE QUOTER IS GONE. This file carried a
   byte-identical `csvCell` of its own, so when the shared one learnt not to let a cell start a
   spreadsheet formula, the resources export would have kept doing it. It now imports the one in
   netlify/lib/csv.mjs, which is the only quoter on this backend. */

function resourcesToCsv(d) {
  const out = [RES_COLS.join(",")];
  for (const it of d.items || []) {
    out.push(RES_COLS.map((c) => {
      /* Array.isArray, not the column list, because a value's SHAPE is the thing being asked
         about. The column list says what we expect; this says what is there. A generator that
         starts emitting one of these as a string must not take the export down with it. */
      if (Array.isArray(it[c])) return csvCell(it[c].join(";"));
      if (RES_LISTS.has(c)) return csvCell(it[c] == null ? "" : it[c]);
      if (RES_FLAGS.has(c)) return it[c] ? "yes" : "";
      return csvCell(it[c]);
    }).join(","));
  }
  return out.join("\n");
}

/* A CSV parser that handles quoted fields and embedded newlines. Written out rather than
   split(",") because a resource description with a comma in it is the normal case. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  const s = String(text).replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}

function csvToResources(csv, current) {
  const rows = parseCsv(csv);
  if (!rows.length) throw new Error(fmt("srv:csv:no-rows", "That file has no rows under its header."));
  const head = rows[0].map((h) => String(h).trim().toLowerCase().replace(/^\ufeff/, ""));
  const missing = ["id", "name"].filter((c) => !head.includes(c));
  /* The refusal says what the file must contain, not only what it lacks (add-flows audit
     item 14): a director holding the wrong sheet learns the shape from the refusal itself. */
  if (missing.length) throw new Error(`That file has no ${missing.map((c) => `"${c}"`).join(" or ")} column. The file must have an "id" column and a "name" column; every other column is optional.`);
  /* THE HEADER IS LOWERCASED AND THE COLUMN LIST IS NOT, so for five years' worth of
     camelCase columns the two could never match. resourcesToCsv writes `afterHours`,
     `actLabel`, `actChan`, `actUrl` and `costNote`; this read them back as "afterhours",
     "actlabel", … and `RES_COLS.includes()` said no to every one. They were exported on every
     download, reported as "Unused columns excluded" on every upload, and could not be edited
     from the workbook at all. actLabel and actUrl are two of the eleven fields the Resources
     edit pop-up writes, so a correction made on the site could be seen in the file and never
     sent back through it.

     Nothing was DESTROYED — the merge below starts from the existing record, so an unmatched
     column left the stored value alone — but a column the export writes and the import cannot
     read is a column that does not really round trip.

     ONE MAP, BOTH DIRECTIONS: lowercase for matching, canonical for writing. The canonical
     spelling matters as much as the match — writing `it["actlabel"]` would have created a
     second, lowercase field beside the real one and the card would still read the old value.
     Fixed 15 August 2026 alongside `hidden`; ops/sdd asserts that EVERY column the export
     writes is one the import can read, which is the shape of this check that cannot rot. */
  const CANON = new Map(RES_COLS.map((c) => [c.toLowerCase(), c]));
  const canon = (h) => CANON.get(h) || null;
  const known = head.filter((h) => canon(h) && !RES_GENERATED.has(canon(h)));
  /* Named, not counted, and returned rather than logged. A column somebody added in a
     spreadsheet and expected the site to honour is exactly the thing that must not disappear
     into a silent skip with an "Applied" message on top of it — and a GENERATED column the
     file carries is the same thing said the other way round, so it is named through the same
     list rather than through a second one nobody would think to render. */
  const unknown = head.filter((h) => h && (!canon(h) || RES_GENERATED.has(canon(h))));
  const before = new Map((current.items || []).map((i) => [i.id, i]));
  const idx = (c) => head.indexOf(c);
  const items = rows.slice(1).map((r) => {
    /* csvUncell — the resources workbook is handed out, edited and handed back, and a resource
       name beginning `-` or an `@handle` in a contact column is ordinary. See
       netlify/lib/csv.mjs. */
    const get = (c) => (idx(c) === -1 ? "" : readCsvCell(r[idx(c)]));
    const id = get("id");
    /* START FROM THE EXISTING ROW. A file with ten columns is an edit to ten fields, not a
       replacement of forty-one — otherwise every narrow spreadsheet quietly empties the rest
       of the library and the diff cheerfully reports it as 304 changes. */
    const it = { ...(before.get(id) || {}) };
    for (const h of known) {
      /* `h` is the header as the file spells it (lowercased); `c` is the field the record
         actually carries. Read by one, written by the other. */
      const c = canon(h);
      const v = get(h);
      if (RES_LISTS.has(c)) it[c] = v.split(/[;|]/).map((x) => x.trim()).filter(Boolean);
      else if (RES_FLAGS.has(c)) { if (/^(yes|y|true|1|x)$/i.test(v)) it[c] = 1; else delete it[c]; }
      else if (c === "rank") { if (v) it[c] = Number(v) || 0; else delete it[c]; }
      else it[c] = v;
    }
    it.id = id;
    return it;
  });
  return { ...current, items, __unknownColumns: unknown };
}

function diffResources(current, incoming) {
  const before = new Map((current.items || []).map((i) => [i.id, i]));
  const after = new Map((incoming.items || []).map((i) => [i.id, i]));
  const added = [], changed = [], removed = [];
  for (const [id, it] of after) {
    const was = before.get(id);
    if (!was) { added.push(it.name || id); continue; }
    const fields = RES_COLS.filter((c) => {
      /* Tag lists are sorted before comparing, so re-ordering a row's tags is not reported
         as a change — otherwise every export/import round trip looks like an edit. */
      if (RES_LISTS.has(c) && (Array.isArray(was[c]) || Array.isArray(it[c]))) {
        const norm = (v) => (Array.isArray(v) ? v.slice().sort().join("|") : String(v == null ? "" : v));
        return norm(was[c]) !== norm(it[c]);
      }
      return String(was[c] == null ? "" : was[c]) !== String(it[c] == null ? "" : it[c]);
    });
    if (fields.length) changed.push({ name: it.name || id, fields,
      /* BLK-FIND O35, Session 15 — the values, not only the field names: the re-import
         review showed counts and column names, so nobody could see what would actually
         change. `from` is what the library holds, `to` what the file carries; list fields
         read in their stored order, joined the way the CSV writes them. */
      values: fields.map((c) => {
        const show = (v) => (Array.isArray(v) ? v.join(", ") : String(v == null ? "" : v));
        return { field: c, from: show(was[c]), to: show(it[c]) };
      }) });
  }
  for (const [id, it] of before) if (!after.has(id)) removed.push(it.name || id);
  return { added, changed, removed, total: (incoming.items || []).length };
}

/* ---------------------------------------------------------------- RESOURCE VERSION HISTORY
   His instruction, 1 August 2026: "Whenever the CSV import happens there should be a version
   number tracker, an ability to rollback, what was changed, etc."

   Three decisions, and each one is the reason the next is possible.

   1. A VERSION STORES THE WHOLE LIST, not a patch. 304 rows is about 700 KB of JSON, which
      this store holds without noticing, and a stored patch would have to be replayed through
      whatever the code does TODAY to reconstruct anything — so the day the shape changes,
      every old version silently becomes a different list. A snapshot is what it was.

   2. A RESTORE IS A NEW VERSION, NEVER AN ERASURE. Rolling back to v3 writes v9 whose content
      is v3's, and v8 is still there to roll forward to. A rollback that deletes history is the
      one operation nobody can undo, and it is the operation people reach for when they are
      already panicking.

   3. THE FIRST WRITE BACKFILLS A STARTING POINT. Without it the oldest reachable state is the
      one that came out of the first mistake. So the first time anything writes a version, the
      state as it was BEFORE that change is stored as version 1, and the change becomes 2.

   Keys are `resver:0001`, zero-padded, so ascending key order is chronological order without
   parsing a date — the same trick the announcement keys use. The cap is 12 and the number
   pruned is RETURNED, because a silent trim reads as "everything is here". */
const RES_VER_KEEP = VER_KEEP;
const resVerKey = (n) => "resver:" + String(n).padStart(4, "0");

/* DERIVED FROM ONE LIST. A second list of "what the site stores" is the defect class this repo
   has paid for four times; adding an admin action that writes a new key means adding it here in
   the same edit, and `ops/p11_siteroll.mjs` fails if a key an action writes is not covered.
   THAT CHECK DID NOT EXIST UNTIL 16 SEPTEMBER 2026 (SCHEMA-5) and this list had drifted by four
   keys while the sentence above said it could not. It exists now, it reads this list out of
   this file rather than keeping a copy, it is in ops/check.mjs's source pass, and it names any
   key an action writes that is in neither this list nor its own NOT_A_SITE_STORE list. */
/* DATA-002, 3 September 2026 — THE THREE OVERRIDE MAPS ARE IN, AND THE THREE OLD WHOLESALE
   KEYS ARE LISTED BESIDE THEM. Both are live keys: every save writes the map and, beside it,
   the compatibility copy a build published before 3 September reads (writeCompatCopy above), so
   a snapshot has to carry the pair or a restore would put the site back half-converted. A
   snapshot taken before today holds only the old key, and listOverrides() reads it new-then-old
   without writing anything. A key that no longer exists reads as null on both sides of the diff
   and costs a restore nothing. */
const SITE_STORES = [
  "overrides", "linkRegistry", "links_ov", "resources", "quizov",
  "contacts_list", "contacts_ov", "workshops", "workshops_ov",
  "events", "event_types", "event_tags", "area_content",
  "training_plan", "training_custom",
  /* PH-2, 3 September 2026 — joined in the SAME EDIT as adminSetModuleVisibility, which is the
     action that writes this key. A store an action writes and a restore point does not carry is
     a change nobody can undo: rolling the site back would leave whichever training pages were
     shown or hidden at the moment of the restore, silently, against every other store moving.
     Appended after `training_custom`, which is the end of this list since the workbook store
     came out. */
  "module_visibility",
  /* CONNECT-SAFETY-EXIT, 12 November 2026 — joined in the SAME EDIT as adminSaveSafetyExit, which is the
     action that writes this key, by the rule stated above module_visibility: the destination is a setting a
     super admin edits, so a restore point carries it rather than leaving whichever address was in force. */
  "safety_exit_settings",
  /* MAIL-FLATTEN, 12 November 2026 — joined in the SAME EDIT as adminMailHold (netlify/actions/mail.mjs),
     the action that writes this key, by the rule this list's own header states: the hold on all
     sending is a switch a super admin edits, so a restore point carries it rather than leaving
     mail held — or released — against every other store moving. */
  "mail_hold",
  /* SCHEMA-5, 16 September 2026 — THE THREE THAT HAD DRIFTED. Every one of them is content a
     director edits from an admin screen, and every one of them was outside this list, so a
     rollback moved thirteen parts of the site and left these three where they were while the
     preview said the site had gone back.
       spill_desk       adminSaveSpillDesk    the Spill desk's links
       homeEvents       adminSaveHomeEvents   which events the Home page shows, and how
       weekly_meetings  adminSaveWeekly       the weekly meeting times
     `wall_notes` is the fourth key p11_siteroll found and it is deliberately NOT here: it is a
     cache of an external endpoint, refreshed behind asMaintenance() on a read rather than
     changed by anybody, so carrying it would put a line in every restore-point preview saying
     the wall notes moved — they move every ten minutes — and rolling it back would restore
     notes the next Home load overwrites. It is still in the whole-site backup, which takes kv
     by exclusion. The reason is written once, in p11_siteroll's NOT_A_SITE_STORE. */
  "spill_desk", "homeEvents", "weekly_meetings",
  /* 3 October 2026 — joined in the same edit as adminSaveHomeAnns, the action that writes it:
     what the Home card for Announcements & Newsletters shows is content a director edits, so a
     restore point carries it with Coming Up's own row. */
  "homeAnns",
  /* STAFF GOALS, 2 October 2026 — joined in the SAME EDIT as adminSetGoalsSettings, the action
     that writes this key, by the rule this list's own header states and ops/p11_siteroll.mjs
     now enforces. It is one row saying whether members are shown goals at all and how many at
     once: a restore that moved sixteen parts of the site and left a hidden feature shown — or
     a shown one hidden — would be a change nobody could undo, on the one setting with the
     widest reach of any on this list.
     THE GOAL TABLES ARE DELIBERATELY NOT HERE, and that is the same line training progress
     sits on. They are MEMBER RECORDS, not site content: a restore point is for putting the
     site's wording and lists back, and rolling it back must not delete the goals somebody has
     been working towards for a term or resurrect ones a director removed. They are in the
     whole-site backup, which takes the database by exclusion. */
  "goals_settings",
  /* THE SHARED REWARDS, 3 October 2026 — joined in the same edit as adminSetRewardSettings
     (netlify/actions/rewards.mjs), the action that writes it: the reward amounts, caps and
     switches are settings a super admin edits. The `rewards` ledger itself is member records and
     stays out, on the same line as goals and training progress. */
  "reward_settings",
  /* BADGER COMPASS, 4 October 2026 — joined in the edit that integrated it (BC-10). The game's
     settings (adminCompassSave) and the super admins' approvals of questions, location records and
     referral orders (adminCompassReview) are settings and editorial decisions, so a restore point
     carries them; an approval stamped against catalog fields that a rollback changes lapses by
     design. Members' own Compass progress is in tables (migration 022) and stays out, on the line
     goals and training progress sit on. Members' reports on a question are member records and stay out
     too: the `compass_flags` rows written before 7 October 2026, when compassFlag was retired, and the
     issue_reports table that replaced it (migration 025, REPORTS-7OCT). */
  "compass_settings", "compass_review",
  /* CHANGE HISTORY'S ORGANIZATION DEFAULT, 4 October 2026 (CH-4) — joined in the same edit as
     adminSetEditLogDefaults, the action that writes it: what Important shows anybody who has not
     chosen their own view is a setting a super admin edits. A viewer's own view is a preference
     row and stays out. */
  "editlog_defaults",
  /* THE ORG CHART'S STRUCTURE, 5 October 2026 (ORG-2) — joined in the edit that added adminOrgSave, the action that
     writes it: positions that persist, reporting rules, directorate heads, overrides, external entries and the design
     map are structure a super admin edits. People are never in it — they are read from the roster. */
  "org_config",
  /* DEF-16 (addendum 9 Batch 1, 5 Oct 2026) — THE PAGES' PICTURES. A wording override's image lives in its own `ovimg:<key>`
     row, not in `overrides`, so a restore point said "Page wording and images" and carried no image: rolling the site back
     left every picture where it was. `ovimg` is read as ONE map of those rows (readSiteState) and put back as one map
     (adminRollbackSite), the way `events` is a table read as one list — a store that is not a single kv row is a fact
     about that store, named here. The Mock keeps its pictures inside its own `overrides`, so its restore points already
     carried them. Bounded: twelve restore points at most, and each picture capped at IMG_MAX_CHARS. */
  "ovimg",
  /* SAVED ROOMS (EV-14, 7 October 2026) — joined in the same edit as adminSaveEventRooms, the action that writes it, by
     this list's own rule: the rooms a director picks from are a list a director edits, so a restore point carries them
     with the event types and roles. Absent until the first save, when the list is read from the events; a restore to
     a point taken before then puts it back to that. */
  "event_rooms",
  /* THE EVENTS SETTINGS (EV-13, 8 October 2026) — joined in the same edit as adminSaveEventSettings, the action that
     writes it, by this list's own rule: how the event cards, the month and the drawings look is a setting a super
     admin edits. Absent until the first save; a restore point taken after this joined but before that save holds
     it as nothing, and restoring one puts every default back. */
  "event_settings",
  "public_profile_settings",
  /* EVENT SIGN-UPS, 16 November 2026 — the roster emails' site-wide settings (the pair's switch and
     its on-by-default), written by the sign-ups actions in netlify/actions/events.mjs. A super admin
     edits them, so a restore point carries them, by this list's own rule. Declared at the pass-5
     assembly, where ops/p11_siteroll.mjs found the key written and in neither list. */
  "ev_roster_settings",
  /* THE EXIT SURVEY'S WORDS, 29 November 2026 — written by adminExitWords
     (netlify/actions/exitsurvey.mjs), the super-admin save behind the Exit Surveys pane's
     two words editors: the survey page's words and the email's words are content an admin
     edits, so a restore point carries them, by this list's own rule. The exit-survey build
     left the key out of this list; declared at the 29 November 2026 assembly fix pass,
     where ops/p11_siteroll.mjs found the key written and in neither list. */
  "exit_survey_words",
];
async function readOvImages() {
  const out = {};
  for (const r of await kvPrefix("ovimg:")) out[r.key.slice(6)] = r.value;
  return out;
}
/* Put the pictures back as the restore point held them: every row it names written, every row it does not removed —
   only under the `ovimg:` prefix, which nothing a restore point holds can widen */
async function replaceOvImages(map) {
  const want = map && typeof map === "object" ? map : {};
  for (const r of await kvPrefix("ovimg:")) { const k = r.key.slice(6); if (!Object.prototype.hasOwnProperty.call(want, k)) await kvDel(`ovimg:${k}`); }
  for (const [k, v] of Object.entries(want)) if (k && typeof k === "string" && isSafeKey(`ovimg:${k}`)) await kvSet(`ovimg:${k}`, v);
}

/* `events` STOPPED BEING A `kv` ROW ON 11 AUGUST 2026 (migration 011, B1) and is a table now —
   one row per event — so the site snapshot reads it from there and a restore writes it back
   through the same one-statement replace an import uses. It stays in SITE_STORES and stays in
   the snapshot under the same key, so every version already recorded still restores.
   Written as a named exception rather than by teaching kvGet about a table: a store that is not
   a kv row is a fact about that store, and hiding it inside the kv helper would make every
   other caller of kvGet look like it might be reading something else. */
async function readSiteState() {
  const out = {};
  for (const k of SITE_STORES) out[k] = k === "events" ? await readEvents() : k === "ovimg" ? await readOvImages() : await kvGet(k, null);
  return out;
}

/* Per store, so the preview says WHICH parts of the site would move rather than "12 stores".
   A count of records is what a person recognises; a count of keys is not. */
function siteSize(v) {
  if (v == null) return 0;
  if (Array.isArray(v)) return v.length;
  if (typeof v === "object") return Object.keys(v).length;
  return 1;
}
const SITE_LABELS = {
  overrides: "Page wording and images", linkRegistry: "The links list",
  resources: "The resource list", quizov: "Quick check questions",
  contacts_list: "Who to reach out to",
  workshops: fmt("srv:site:the-workshops", "The workshops"),
  events: "Events",
  event_types: "Event types", event_tags: "Event roles",
  area_content: "Directorate pages", training_plan: "The training plan",
  training_custom: "Added training",
  module_visibility: "Training page visibility",
  spill_desk: fmt("srv:site:the-spill-desk", "The Spill desk"),
  homeEvents: fmt("srv:site:home-events", "Events on the Home page"),
  homeAnns: fmt("srv:site:home-anns", "Announcements on the Home page"),
  weekly_meetings: fmt("srv:site:weekly-meetings", "Weekly meeting times"),
  goals_settings: fmt("srv:site:goals-settings", "Goals settings"),
  reward_settings: fmt("srv:site:reward-settings", "Reward settings"),
  compass_settings: fmt("srv:site:compass-settings", "Badger Compass settings"),
  compass_review: fmt("srv:site:compass-review", "Badger Compass approvals"),
  editlog_defaults: fmt("srv:site:editlog-defaults", "Change History defaults"),
  org_config: fmt("srv:site:org-config", "The org chart's structure"),
  ovimg: fmt("srv:site:page-pictures", "Pictures on the pages"),
  event_rooms: fmt("srv:site:event-rooms", "Event rooms"),
  event_settings: fmt("srv:site:event-settings", "Event settings"),
  public_profile_settings: fmt("srv:site:public-profile-settings", "Public profile completion requirements"),
};
/* DATA-002 — AN OVERRIDE MAP IS THE SAME PART OF THE SITE AS THE LIST IT DESCRIBES, so it
   wears that list's label rather than a second copy of the words. Written as aliases and not
   as three more entries above: a restore preview that said "The links list" twice, in two
   spellings, would be one editable sentence pretending to be two. */
SITE_LABELS.links_ov = SITE_LABELS.linkRegistry;
SITE_LABELS.contacts_ov = SITE_LABELS.contacts_list;
SITE_LABELS.workshops_ov = SITE_LABELS.workshops;
function siteDiff(before, after) {
  const changed = [];
  for (const k of SITE_STORES) {
    /* A STORE THE TARGET VERSION DOES NOT CARRY IS NOT A STORE THAT WOULD MOVE — 16 September
       2026, the day after `spill_desk`, `homeEvents` and `weekly_meetings` joined SITE_STORES.
       adminRollbackSite above skips exactly these keys (`hasOwnProperty` on target.data) because
       a version recorded before a store joined the list has nothing to put back. This function
       did not, so every restore point taken before that edit previewed those three as CHANGED
       and the apply then left them alone: a preview line saying a part of the site moved when
       nothing did, which is the F1-5 class SITE_STORES' own comment cites as the reason
       `wall_notes` is kept out of the list. One guard, both sides of the button. Reproduced on a
       rig by deleting the three keys from a stored version: the preview said "The Spill desk",
       the apply wrote nothing, and the value was identical before and after.
       ONLY ON `after`, and that is the direction that matters: a store the CURRENT site has
       nothing under but the version does is a store the rollback really will write, so it still
       belongs in the list. */
    if (!Object.prototype.hasOwnProperty.call(after, k)) continue;
    const a = JSON.stringify(before[k] == null ? null : before[k]);
    const b = JSON.stringify(after[k] == null ? null : after[k]);
    if (a !== b) changed.push({ store: k, label: SITE_LABELS[k] || k, from: siteSize(before[k]), to: siteSize(after[k]) });
  }
  return { changed, stores: SITE_STORES.length };
}
const siteSummary = (prev, next) => {
  if (!prev) return { summary: "The site as it was", counts: { stores: SITE_STORES.length } };
  const d = siteDiff(prev, next);
  return {
    summary: d.changed.length ? d.changed.map((c) => c.label).join(", ") : "Nothing changed",
    counts: { stores: SITE_STORES.length, changed: d.changed.length },
  };
};

/* The batch uses the card editor's {value, base} field contract. Adds and removals compare
   whole records; one conflict refuses the complete save. Twin: resApplyEdits in the Mock. */
function resApplyEdits(current, edits, urlCols) {
  const invalid = () => ({ error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
  if (!edits || !Array.isArray(edits.rows) || !edits.meta || typeof edits.meta !== "object" || Array.isArray(edits.meta) || Object.hasOwn(edits.meta, "items")) return invalid();
  const bad = firstUnsafeKey(edits.meta);
  if (bad) return { error: unsafeKeyMessage(bad) };
  if (Object.values(edits.meta).some(entry => !isChangeEntry(entry))) return invalid();
  const top = mergeBucket(current, edits.meta);
  const conflicts = [];
  if (Object.keys(top.conflicts).length) conflicts.push({ id: "", fields: top.conflicts, current });
  const merged = JSON.parse(JSON.stringify(top.merged));
  merged.items = JSON.parse(JSON.stringify(current.items || []));
  const seen = new Set();
  for (const edit of edits.rows) {
    if (!edit || !edit.id || seen.has(edit.id) || ["add", "remove", "fields"].filter(key => Object.hasOwn(edit, key)).length !== 1) return invalid();
    seen.add(edit.id);
    const id = edit.id, at = merged.items.findIndex(it => it.id === id);
    const stored = at < 0 ? undefined : merged.items[at];
    if (Object.hasOwn(edit, "add")) {
      if (!edit.add || edit.add.id !== id) return invalid();
      if (stored) conflicts.push({ id, fields: null, current: stored });
      else merged.items.push(JSON.parse(JSON.stringify(edit.add)));
      continue;
    }
    if (Object.hasOwn(edit, "remove")) {
      if (!stored) continue;
      if (digest(stored) !== edit.remove && digest(stored) !== edit.canonicalRemove) conflicts.push({ id, fields: null, current: stored });
      else merged.items.splice(at, 1);
      continue;
    }
    if (!edit.fields || typeof edit.fields !== "object" || Array.isArray(edit.fields)) return invalid();
    const unsafe = firstUnsafeKey(edit.fields);
    if (unsafe) return { error: unsafeKeyMessage(unsafe) };
    if (Object.hasOwn(edit.fields, "id") || Object.values(edit.fields).some(entry => !isChangeEntry(entry))) return invalid();
    if (!stored) { conflicts.push({ id, fields: null, current: null }); continue; }
    const fields = JSON.parse(JSON.stringify(edit.fields));
    for (const key of urlCols) {
      const entry = fields[key];
      /* The form may still display a bare URL after the acknowledged save normalised it.
         Canonically identical URLs are the same base, while a different stored URL clashes. */
      if (entry && Object.hasOwn(stored, key) && entry.canonicalBase === digest(stored[key])) entry.base = entry.canonicalBase;
    }
    const result = mergeBucket(stored, fields);
    if (Object.keys(result.conflicts).length) conflicts.push({ id, fields: result.conflicts, current: stored });
    merged.items[at] = result.merged;
  }
  return { merged, conflicts };
}

async function resVersionRows() {
  const rows = await kvPrefix("resver:");
  return rows.map((r) => ({ n: Number(r.key.slice(7)), v: r.value }))
             .filter((r) => r.n > 0).sort((a, b) => a.n - b.n);
}

/* Metadata only. The list itself is the big part and nothing that draws the history needs it. */
function resVerMeta(n, v) {
  return { v: n, at: v.at, by: v.by, source: v.source, total: v.total,
           added: (v.diff && v.diff.added) || [], changed: (v.diff && v.diff.changed) || [],
           removed: (v.diff && v.diff.removed) || [] };
}

/* What a save from the site is called in the version list. One copy: the whole-list save and the
   one-record save from the pop-up (adminSaveResource) both read it, and the Mock's twin carries
   the same words under srv:resver:edited-on-site. */
const RES_SOURCE_EDITED = "Edited on the site";


/* ------------------------------------------------- KNOWLEDGEBASE FRESHNESS AND THE REVIEW QUEUE
   EXPLORE-D-RESOURCE-FRESHNESS, 11 November 2026. The scheduled half of the resource library's
   contract with the UW KnowledgeBase (EXPLORE-X gave KB rows their fields; EXPLORE-C shows them):
   once a day, driven by the mail sender's ordinary beats the way member reminders are
   (remClaimable runs remSweep at its head — there is no second scheduler), the approved KB rows
   are checked against the KB's documented public Articles API v2 (see netlify/lib/kbfresh.mjs,
   whose header records the verification his queue entry required: one fields-limited collection
   call for every tracked article at once, an entity call only for an article the collection does
   not answer for, answers cached in the check's state row).

   FINDINGS, NEVER EDITS. A check raises rows in kb_review_queue (migration 049) and marks the
   resource itself "needs review" (reviewState on the record, which no surface acts on — the
   finder keeps showing the row with its last good link until a person decides). Only
   adminKbDecide writes to the library, only what the row proposed, and a proposal never contains
   the record's referral: an approved upstream change updates source metadata (changed), the
   source's own summary is a separate proposed edit with its own decision (changed-text), a
   removed or unreachable article is retired only on approval, and a discovered article joins the
   library only on approval. Who may decide is the existing permission model, not a new one: these
   actions are tier "admin" and are named in the resources grant (netlify/lib/grants.mjs), so the
   same people who keep the resource list keep this queue — a member without the grant is refused
   by the router before any of this runs, and the Mock's twins refuse the same way.

   DEDUPLICATION is kbDecideOpen's (netlify/lib/kbfresh.mjs): an open row for the same article,
   kind and fingerprint stays the one row; a declined one is not raised again until the article
   changes (the fingerprint carries the article's updated stamp, so any upstream edit is a new
   fingerprint); raising a newer finding supersedes the older open one of its kind.

   ALERTS. Off by default (CONNECT-NOTIFICATION-SETTINGS' pattern): a switch and two addresses in
   the kb_freshness settings row, saved from the queue's own card on Admin > Resources. While on,
   a run that raises findings queues ONE kb_alert email per address per Madison day saying how
   many findings of each kind wait and naming the screen — never an article's text and never a
   person's name beyond the reviewer the queue itself records. The rows are ordinary outbox rows,
   filed under the person who saved the settings while that account is still active, handed to the
   sender only while the switch is still on (kbClaimable looks again, as remClaimable does).

   Twin: the Mock's adminKbQueue, adminKbDecide, adminKbSaveSettings and adminKbRunCheck in
   repo/assets/js/app.js. ops/suite_kbfresh.mjs compares the two and proves the fixtures. */
const KBQ_KEY = "kb_freshness";
const KBQ_STATE_KEY = "kb_fresh_state";
const KBQ_EVERY_MS = 24 * 60 * 60 * 1000;
export const KB_ALERT_KIND = "kb_alert";
let kbSweepRunning = false;

function kbSettingsView(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    alertsOn: r.alertsOn === true,
    alertRecipient: String(r.alertRecipient || ""),
    alertDirector: String(r.alertDirector || ""),
    updatedBy: String(r.updatedBy || ""),
    lastRunAt: r.lastRunAt || null,
    nextDueAt: r.nextDueAt || null,
    lastError: String(r.lastError || ""),
    lastRaised: Number(r.lastRaised) || 0,
  };
}
async function kbReadSettings() { return kbSettingsView(await kvGet(KBQ_KEY, null)); }
async function kbWriteSettings(view, by) {
  await kvSet(KBQ_KEY, { ...view, updatedBy: by || view.updatedBy || "" });
}
async function kbLibraryDoc() {
  const stored = await kvGet("resources", null);
  if (stored && Array.isArray(stored.items)) return stored;
  return { items: (BUILTIN_RESOURCES.items || []).slice() };
}
function kbRowOut(r) {
  return {
    id: r.id, resId: r.res_id || "", externalId: r.external_id, source: r.source || KB_SOURCE,
    kind: r.kind, detectedAt: r.detected_at ? new Date(r.detected_at).toISOString() : null,
    prev: r.prev_state || {}, proposed: r.proposed || {}, status: r.status,
    reviewerRole: r.reviewer_role || "", decidedBy: r.decided_by || "",
    decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : null,
  };
}
async function kbQueueFor(externalId) {
  return sql`SELECT * FROM kb_review_queue WHERE external_id = ${externalId} ORDER BY detected_at`;
}
/* Raise one finding, or stand on the deduplication rule. Answers 1 when a row was added. */
async function kbRaise(resId, externalId, kind, fingerprint, prev, proposed) {
  const existing = await kbQueueFor(externalId);
  if (kbDecideOpen(existing, { kind, fingerprint }) === "skip") return 0;
  await sql`UPDATE kb_review_queue SET status = 'superseded'
             WHERE external_id = ${externalId} AND kind = ${kind} AND status = 'open' AND fingerprint <> ${fingerprint}`;
  const rows = await sql`
    INSERT INTO kb_review_queue (id, res_id, external_id, source, kind, prev_state, proposed, fingerprint, dedupe_key)
    VALUES (${"kbq-" + shortId(12)}, ${resId || ""}, ${externalId}, ${KB_SOURCE}, ${kind},
            ${JSON.stringify(prev || {})}::jsonb, ${JSON.stringify(proposed || {})}::jsonb, ${fingerprint},
            ${kind + ":" + externalId + ":" + fingerprint})
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
  return rows.length;
}
function kbChicagoDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(ms));
}
/* What one alert says, drawn from the day's counts. kbQueueAlerts below queues it and kbAlertSample
   previews it for Admin › Mail › Email Templates — one drawing, so the preview is the email. The
   wording is server text (netlify/lib/srvtext.mjs), editable in the Templates screen. */
function kbAlertDraw(counts) {
  const parts = Object.keys(counts.byKind).sort().map((k) => counts.byKind[k] + " " + k).join(", ");
  const subject = fmtSrv("srv:kb:alert-subject", "KnowledgeBase review: {n} findings waiting", { n: counts.total });
  const body = fmtSrv("srv:kb:alert-body",
    "{n} KnowledgeBase findings are waiting for review ({parts}). Open Admin > Resources in Connect to approve or decline them. Nothing in the library changes until a person decides.",
    { n: counts.total, parts });
  /* WF265-59: the review link under the paragraph, on the report-alert pattern. */
  const link = MAIL_SITE + "/#/admin/resources";
  const linkWords = fmtSrv("srv:kb:alert-link", "Review KnowledgeBase findings");
  const text = body + "\n\n" + linkWords + ": " + link;
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs) — this alert used to go out as a single unstyled paragraph. The
     wording is the same srv:kb: text, and the plain-text half is that text, unchanged. */
  const html = mailShell(subject,
    '<p style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';">' +
    mailEsc(body) + "</p>" +
    '<p style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';">' +
    '<a href="' + mailEsc(link) + '" style="color:' + MAIL_COLOR.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(linkWords) + "</a></p>", "", false);
  return { subject, text, html };
}
/* The alert as the Templates screen previews it: the real drawing, fictional counts. */
export function kbAlertSample() { return kbAlertDraw({ total: 3, byKind: { changed: 2, new: 1 } }); }

/* One alert per address per Madison day, redrawn from the day's counts while still approved —
   reportalerts' daily arrangement, in this queue's own dedupe namespace. */
async function kbQueueAlerts(settings, counts, nowMs) {
  if (!settings.alertsOn || !counts.total) return 0;
  /* WF265-61: whichever addresses are set get the alert (deduped); only the
     both-missing case queues nothing. One configured address used to silence it. */
  const to = [...new Set([settings.alertRecipient, settings.alertDirector].filter((x) => x && /.+@.+\..+/.test(x)))];
  if (!to.length) return 0;
  const owner = settings.updatedBy;
  const active = owner ? await sql`SELECT username FROM people WHERE username = ${owner} AND active = TRUE` : [];
  if (!active.length) { console.error("kb alert not queued: the settings' owner is not an active account"); return 0; }
  const { subject, text, html } = kbAlertDraw(counts);
  let queued = 0;
  for (const addr of to) {
    const key = "kb:day:" + kbChicagoDay(nowMs) + ":" + addr;
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body)
      VALUES (${"m-" + shortId(12)}, ${KB_ALERT_KIND}, ${owner}, ${addr}, 'approved', ${owner}, ${owner},
              NOW(), NOW(), ${JSON.stringify({ day: kbChicagoDay(nowMs), counts: counts.byKind })}::jsonb, ${key},
              ${VOL_SENDER}, ${VOL_FROM_NAME}, ${subject}, ${html}, ${text})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    queued += rows.length;
    if (!rows.length) {
      const upd = await sql`UPDATE mail_outbox SET subject = ${subject}, html = ${html}, body = ${text},
                  meta = jsonb_set(meta, '{counts}', ${JSON.stringify(counts.byKind)}::jsonb)
                 WHERE dedupe_key = ${key} AND kind = ${KB_ALERT_KIND} AND state = 'approved'
                 RETURNING id`;
      /* WF265-62: the day row was already taken by the sender, so the update landed
         nowhere; queue the new counts under a second key for the day instead of
         letting later findings wait silently for tomorrow. */
      if (!upd.length) {
        const key2 = key + ":late";
        const rows2 = await sql`
          INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                                   meta, dedupe_key, reply_to, from_name, subject, html, body)
          VALUES (${"m-" + shortId(12)}, ${KB_ALERT_KIND}, ${owner}, ${addr}, 'approved', ${owner}, ${owner},
                  NOW(), NOW(), ${JSON.stringify({ day: kbChicagoDay(nowMs), counts: counts.byKind, late: true })}::jsonb, ${key2},
                  ${VOL_SENDER}, ${VOL_FROM_NAME}, ${subject}, ${html}, ${text})
          ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
        queued += rows2.length;
        if (!rows2.length) {
          await sql`UPDATE mail_outbox SET subject = ${subject}, html = ${html}, body = ${text},
                      meta = jsonb_set(meta, '{counts}', ${JSON.stringify(counts.byKind)}::jsonb)
                     WHERE dedupe_key = ${key2} AND kind = ${KB_ALERT_KIND} AND state = 'approved'`;
        }
      }
    }
  }
  return queued;
}

/* THE CHECK ITSELF. Answers { checked, raised } and stamps the settings row either way; a failed
   collection call records its error and raises nothing, so a KB outage never fills the queue with
   three hundred unreachable articles. */
async function kbSweepNow() {
  const nowMs = Date.now();
  const settings = await kbReadSettings();
  const doc = await kbLibraryDoc();
  const tracked = (doc.items || []).filter((it) => it && it.source === KB_SOURCE && it.externalId &&
    (!it.approvalStatus || it.approvalStatus === "approved"));
  const state = (await kvGet(KBQ_STATE_KEY, null)) || { byId: {} };
  if (!state.byId || typeof state.byId !== "object") state.byId = {};
  let raised = 0;
  const byKind = {};
  const markRes = new Set();
  const note = (kind) => { byKind[kind] = (byKind[kind] || 0) + 1; };
  const raise = async (resId, ext, kind, fp, prev, proposed, mark) => {
    const n = await kbRaise(resId, ext, kind, fp, prev, proposed);
    if (n) { raised += n; note(kind); if (mark && resId) markRes.add(resId); }
    return n;
  };

  if (tracked.length) {
    const ids = tracked.map((it) => String(it.externalId));
    const answer = await kbFetchJson(kbCollectionUrl(ids));
    if (answer.error) {
      await kbWriteSettings({ ...settings, lastRunAt: new Date(nowMs).toISOString(),
        nextDueAt: new Date(nowMs + KBQ_EVERY_MS).toISOString(),
        lastError: "The KnowledgeBase did not answer (status " + (answer.status || 0) + ")." }, settings.updatedBy);
      return { checked: 0, raised: 0, error: true };
    }
    const found = new Map(kbCollection(answer.json).map((a) => [a.externalId, a]));
    const today = kbChicagoDay(nowMs);
    for (const rec of tracked) {
      const ext = String(rec.externalId);
      let article = found.get(ext) || null;
      if (!article) {
        const one = await kbFetchJson(kbEntityUrl(ext));
        if (one.error && one.status === 404) {
          await raise(rec.id, ext, "removed", "removed|gone",
            { name: rec.name || "", officialUrl: rec.officialUrl || rec.url || "" },
            { retire: true, reason: "not-found" }, true);
          continue;
        }
        if (one.error) {
          await raise(rec.id, ext, "inaccessible", "inaccessible",
            { name: rec.name || "", officialUrl: rec.officialUrl || rec.url || "" },
            { note: "The article did not answer (status " + (one.status || 0) + ")." }, false);
          continue;
        }
        article = kbNormalize(one.json);
        if (!article) continue;
      }
      if (kbExpired(article, today)) {
        await raise(rec.id, ext, "removed", "removed|" + (article.updated || "expired"),
          { name: rec.name || "", officialUrl: rec.officialUrl || rec.url || "" },
          { retire: true, reason: "expired", expiration: article.expiration }, true);
        state.byId[ext] = { fingerprint: kbFingerprint(article), updated: article.updated, checkedAt: new Date(nowMs).toISOString() };
        continue;
      }
      const fp = kbFingerprint(article) + "|" + (article.updated || "");
      const meta = kbMetaOf(article);
      const prevMeta = { name: rec.name || "", publisher: rec.publisher || "",
        officialUrl: rec.officialUrl || rec.url || "", reviewedAt: rec.reviewedAt || "" };
      const metaDiff = meta.name !== prevMeta.name || meta.publisher !== prevMeta.publisher ||
        meta.officialUrl !== prevMeta.officialUrl || meta.reviewedAt !== prevMeta.reviewedAt;
      const textDiff = article.summary !== String(rec.what || "");
      const was = state.byId[ext] || {};
      const stampMoved = !!was.updated && !!article.updated && article.updated > was.updated;
      if (metaDiff || stampMoved) await raise(rec.id, ext, "changed", fp, prevMeta, meta, true);
      if (textDiff) await raise(rec.id, ext, "changed-text", fp, { what: String(rec.what || "") }, { what: article.summary }, true);
      state.byId[ext] = { fingerprint: kbFingerprint(article), updated: article.updated, checkedAt: new Date(nowMs).toISOString() };
    }
    /* DISCOVERY. Only once the library actually uses KB articles: the terms are the finder's own
       needs in plain words, and a candidate is an article the library does not already carry. */
    const carried = new Set((doc.items || []).map((it) => String((it && it.externalId) || "")).filter(Boolean));
    for (const term of KB_DISCOVERY_TERMS) {
      const ans = await kbFetchJson(kbSearchUrl(term));
      if (ans.error) continue;
      for (const a of kbCollection(ans.json)) {
        if (carried.has(a.externalId) || kbExpired(a, today)) continue;
        const n = await kbRaise("", a.externalId, "new", kbFingerprint(a) + "|" + (a.updated || ""), {},
          { name: a.title, what: a.summary, publisher: a.ownerGroup, officialUrl: a.pageUrl,
            reviewedAt: String(a.reviewed || "").slice(0, 10) });
        if (n) { raised += n; note("new"); carried.add(a.externalId); }
      }
    }
  }

  if (markRes.size) {
    await resSaveVersioned((prevDoc) => {
      const items = (prevDoc.items || []).map((it) =>
        it && markRes.has(it.id) && it.reviewState !== "needs-review" ? { ...it, reviewState: "needs-review" } : it);
      return { next: { ...prevDoc, items } };
    }, doc, "kb-freshness", "KnowledgeBase check");
  }
  await kvSet(KBQ_STATE_KEY, state);
  const next = { ...settings, lastRunAt: new Date(nowMs).toISOString(),
    nextDueAt: new Date(nowMs + KBQ_EVERY_MS).toISOString(), lastError: "", lastRaised: raised };
  await kbWriteSettings(next, settings.updatedBy);
  if (raised) await kbQueueAlerts(next, { total: raised, byKind }, nowMs);
  return { checked: tracked.length, raised };
}
/* The beat: run the check when its day has come, and never let it fail the caller. The mail
   sender's checks call kbClaimable, which calls this first — reminders' arrangement. */
async function kbBeat() {
  if (kbSweepRunning) return;
  const settings = await kbReadSettings();
  if (settings.nextDueAt && Date.parse(settings.nextDueAt) > Date.now()) return;
  kbSweepRunning = true;
  try {
    /* A check-in, not a change (11 December 2026, the timer-door audit — the
       policy freshness beat's arrangement, netlify/actions/policies.mjs ›
       polBeat): the sweep's state and settings stamps must not spoil the
       quiet note the mail check that carried this beat is about to leave, or
       the next five-minute check reads the database again for nothing. The
       one mail-relevant thing a sweep can do is raise findings the alert
       mail is queued from; when it raises any, activity is marked by name,
       so the next check sees whatever was queued as due. */
    const swept = await asCheckIn(() => kbSweepNow());
    if (swept && swept.raised > 0) await markActivity("kb_alert");
  }
  catch (e) { console.error("kb freshness check failed:", e && e.message); }
  finally { kbSweepRunning = false; }
}
export async function kbNextDue() {
  const settings = await kbReadSettings();
  return settings.nextDueAt || null;
}
/* The alert emails that may go: approved kb_alert rows, handed out only while the switch is
   still on — and the beat that drives the check runs at this one's head. */
/* The beat and the switch, settled before any counting: the beat runs whether or not
   alerts are on (it is what queues them), and the switch then says whether any may go.
   Shared by kbClaimable and the mail check's aggregate count (NC-6,
   netlify/actions/mail.mjs), so the two can never disagree. */
async function kbGate() {
  await kbBeat();
  const settings = await kbReadSettings();
  return !!settings.alertsOn;
}
/* For the mail check's aggregate count: the gate above, and nothing else. */
export async function kbCheckGate() { return kbGate(); }
export async function kbClaimable(max) {
  if (!(await kbGate())) return [];
  const rows = await sql`SELECT id FROM mail_outbox WHERE kind = ${KB_ALERT_KIND} AND state = 'approved'
                          AND held_at IS NULL AND send_after <= NOW() ORDER BY send_after, id LIMIT ${Math.max(0, Math.trunc(Number(max) || 0))}`;
  return rows.map((r) => r.id);
}
/* Clear a record's needs-review mark when no open finding for it remains. */
async function kbMaybeClearMark(resId, by) {
  if (!resId) return;
  const open = await sql`SELECT id FROM kb_review_queue WHERE res_id = ${resId} AND status = 'open' LIMIT 1`;
  if (open.length) return;
  const doc = await kbLibraryDoc();
  await resSaveVersioned((prevDoc) => {
    const items = (prevDoc.items || []).map((it) => {
      if (!it || it.id !== resId || !it.reviewState) return it;
      const copy = { ...it }; delete copy.reviewState; return copy;
    });
    return { next: { ...prevDoc, items } };
  }, doc, by || "", "KnowledgeBase review");
}

/* Commit the library and its existing-shaped versions together. A row-generation check
   refuses a stale read even if the document changed back to identical bytes. Retrying must
   rebuild the merge from the new stored copy; no version or pruning survives a failed CAS.
   Imports, rollback and legacy list callers still deliberately replace the whole library. */
async function resSaveVersioned(make, fallback, by, source) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const stored = await sql`SELECT value, xmin::text AS token FROM kv WHERE key = 'resources'`;
    const token = stored.length ? stored[0].token : null;
    const prev = (stored.length && stored[0].value) || fallback || { items: [] };
    const plan = make(prev);
    if (plan.reply) return plan.reply;
    const next = plan.next;
    const rows = await resVersionRows();
    let seq = rows.length ? rows[rows.length - 1].n : 0;
    const versions = [];
    const add = (data, actor, label, diff) => versions.push({ key: resVerKey(++seq), value: {
      at: new Date().toISOString(), by: actor, source: label,
      total: (data.items || []).length, diff, data,
    } });
    if (!rows.length && (prev.items || []).length) {
      add(prev, "", "Before the first change", { added: [], changed: [], removed: [] });
    }
    add(next, by || "", source || "", diffResources(prev, next));
    const prune = rows.slice(0, Math.max(0, rows.length + versions.length - RES_VER_KEEP)).map(r => resVerKey(r.n));
    let saved;
    try {
      saved = await sql`
        WITH inserted AS (
          INSERT INTO kv (key, value, updated_at)
          SELECT 'resources', ${JSON.stringify(next)}::jsonb, NOW() WHERE ${token}::text IS NULL
          ON CONFLICT (key) DO NOTHING RETURNING key
        ), updated AS (
          UPDATE kv SET value = ${JSON.stringify(next)}::jsonb, updated_at = NOW()
          WHERE key = 'resources' AND xmin::text = ${token}::text RETURNING key
        ), saved AS (
          SELECT key FROM inserted UNION ALL SELECT key FROM updated
        ), versioned AS (
          INSERT INTO kv (key, value, updated_at)
          SELECT v.key, v.value, NOW()
          FROM jsonb_to_recordset(${JSON.stringify(versions)}::jsonb) AS v(key text, value jsonb)
          WHERE EXISTS (SELECT 1 FROM saved) RETURNING key
        ), pruned AS (
          DELETE FROM kv WHERE key IN (SELECT jsonb_array_elements_text(${JSON.stringify(prune)}::jsonb))
          AND EXISTS (SELECT 1 FROM versioned) RETURNING key
        ) SELECT ${seq}::integer AS version, (SELECT COUNT(*)::integer FROM pruned) AS pruned FROM saved`;
    } catch (e) {
      /* A concurrent whole-library writer may have claimed the next version key. The SQL
         statement rolled back its resource write too; reread rather than erase that version. */
      if (e && e.code === "23505") continue;
      throw e;
    }
    if (saved.length) {
      /* This save writes the resources row inside its own statement rather than through
         kvSet, so the warm hold is emptied by name (8 December 2026): the next read
         refreshes the note instead of serving the library as it stood before the save. */
      await spoilShared("resources");
      return ok({ resources: next, ...plan.extra, version: saved[0].version, pruned: saved[0].pruned });
    }
  }
  return no(fmt("srv:resources:conflict", "Somebody else changed this resource while you had it open. Your copy has not been saved. Look at theirs first."));
}
