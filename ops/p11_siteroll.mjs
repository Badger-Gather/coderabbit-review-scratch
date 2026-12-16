/* EVERY KEY AN ACTION WRITES IS EITHER IN SITE_STORES OR NAMED AS NOT BELONGING THERE
 * =============================================================================
 * 16 September 2026, SCHEMA-5. `netlify/actions/content.mjs` says, above SITE_STORES:
 *
 *     "adding an admin action that writes a new key means adding it here in the same edit,
 *      and `ops/p11_siteroll.mjs` fails if a key an action writes is not covered."
 *
 * That file did not exist. The invariant it names had already drifted by four keys — a
 * comment asserting a check nobody had written, which is the worst kind of guard because it
 * reads as one. This is the check, written to the sentence that cited it.
 *
 * WHAT SITE_STORES IS FOR, and it is not the backup. Admin › Restore Points takes a snapshot of
 * the site's editable content and rolls it back; `readSiteState()` and `adminRollbackSite()`
 * both walk SITE_STORES and nothing else. A key an action writes and that list does not carry
 * is a change nobody can undo: a rollback moves fifteen parts of the site and leaves the
 * sixteenth where it is, silently, while the preview says the site went back. The whole-site
 * BACKUP is a different mechanism and takes `kv` by exclusion, so nothing here is about data
 * loss — it is about the way back from a mistake being complete.
 *
 * HOW A KEY IS FOUND. Every `kvSet(` and `kvDel(` call in the two directories below, read with
 * acorn rather than with a regex, because a regex cannot tell a call from the same characters
 * inside a comment and this file is full of comments that quote code. The first argument is
 * then judged:
 *
 *   · a plain string literal            -> a STATIC key. It must be in SITE_STORES or on the
 *                                          NOT_A_SITE_STORE list below, with a reason.
 *   · a template literal whose first    -> a PREFIXED key, `photo:${u}`. Judged on its prefix,
 *     chunk is a static prefix             which must be on the prefix list below.
 *   · anything else                     -> a DYNAMIC key. It cannot be judged from the source,
 *                                          so it is skipped BY NAME, from the allow-list below,
 *                                          and the count skipped is PRINTED. A dynamic key
 *                                          nobody listed is a failure, not a silence.
 *
 * WHY THE SKIP LIST IS BY NAME AND NOT A SHRUG. "Skip what I cannot read" is how a check comes
 * to cover a quarter of its corpus and say nothing. Every dynamic call site is named here with
 * what it resolves to, so adding one means adding a line, and a new unnamed one fails.
 *
 * NO SERVER, NO BROWSER, NO DATABASE — it belongs in the source pass that runs on every change.
 *
 *   node ops/p11_siteroll.mjs
 *   node ops/p11_siteroll.mjs --calibrate
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import * as acorn from "acorn";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const CALIBRATE = process.argv.includes("--calibrate");

/* THE TWO DIRECTORIES, GLOBBED ON PURPOSE — the opposite choice from ops/p20_seedkeys.mjs, and
   for the opposite reason. There the risk is a list that silently shrinks to whatever is on
   disk; here the risk is a NEW action file landing outside a hand-written list and writing keys
   nothing looks at, which is exactly how SITE_STORES drifted. Every .mjs under both is read,
   and the count is printed so a directory that suddenly has fewer files is visible.
   `netlify/functions/` is deliberately out: api.mjs's only kvSet is the remember-me token,
   which is operational state and is named on the prefix list below anyway. */
const DIRS = ["netlify/actions", "netlify/lib"];

/* ---------------------------------------------------------------- what is NOT a site store */

/* STATIC KEYS AN ACTION WRITES THAT ARE NOT SITE CONTENT. Each one is a decision and each one
   carries the reason, because "not in the list" and "deliberately not in the list" have to be
   different states or this check is a list of things somebody got round to. */
const NOT_A_SITE_STORE = {
  rewards_backpay:
    "the record that the one-time pay-back of what the old reward limits stopped has run — who pressed it, when, and " +
    "what it paid. A record of an act, not site content: rolling it back would offer the button again, and a second " +
    "press would pay every Badger Compass answer an allowance set since has stopped (netlify/actions/rewards.mjs, " +
    "REWARDS-7OCT round 5, 7 October 2026)",
  /* `compass_flags` LEFT THIS LIST on 7 October 2026 (REPORTS-7OCT): compassFlag, the only action that wrote it, was
     retired, and an exemption for a key nothing writes protects nothing. Issue reports are a table
     (migration 025), never a kv key, so they were never this list's to name. */
  newsletter_import:
    "the leaders mailing list feeder's switch and heartbeat — paused or not, when it last checked in, " +
    "imported, or failed. Operational state, not wording or a list: rolling it back would put an old " +
    "check-in time and an old error on the admin pane, or silently resume a paused import " +
    "(netlify/actions/newsletters.mjs, 3 October 2026)",
  form_sync_settings:
    "the form sync's two behaviour switches and their version — Titles Only, and whether an automated " +
    "run applies its fills on its own (netlify/lib/formsync.mjs, FORM-SYNC, 15 November 2026). Operational " +
    "switches, not site content: a restore must never silently flip the title ladder the sync writes or " +
    "turn automatic applying on or off, so SITE_STORES deliberately does not carry it",
  form_sync_runs:
    "the form sync's run book — the last twenty runs: who or what ran, when, in which mode, and what the " +
    "run filled, proposed, created and filed (netlify/lib/formsync.mjs, FORM-SYNC, 15 November 2026). A " +
    "record of acts, not site content: rolling it back would rewrite the account of what the sync has " +
    "already done, so SITE_STORES deliberately does not carry it",
  form_sync_dismissed_pairs:
    "the form pairs an admin has resolved in the sync's queue as two different people, kept so the same " +
    "near match is not raised again (netlify/lib/formsync.mjs, FORM-SYNC, 15 November 2026). Records of " +
    "an admin's decisions, not site content: a restore rolling them back would resurrect questions " +
    "already answered, so SITE_STORES deliberately does not carry it",
  mail_settings:
    "the email settings — the welcome's and the announcement's words, who gets a welcome, when an approved email goes, " +
    "and the switches that turn welcomes on and pause sending. A rollback must never switch welcomes on or resume a " +
    "paused send: that reaches members, and a restore point is for putting wording and lists back. Not every part " +
    "is a switch, but the words and the switches are one row and one decision. The whole-site backup still carries " +
    "it, as it takes kv by exclusion, and never carries the outbox, so even that restore cannot send an email nobody " +
    "approved (netlify/actions/mail.mjs, WELCOME-EMAIL, 9 October 2026)",
  mail_transport:
    "the email sender's heartbeat — when the Apps Script last checked in, sent, or met a problem. Operational state, " +
    "the same as newsletter_import's: rolling it back would show an old check-in on Admin › Email " +
    "(netlify/actions/mail.mjs, WELCOME-EMAIL, 9 October 2026)",
  email_owner_accounts:
    "the Email Senders list — which super admin accounts may send email and read the open counts (netlify/actions/" +
    "opens.mjs, EMAIL-OPENS, 16 October 2026). An access decision, not wording or a list on a page: a rollback must " +
    "never put an account back on it, or take the last one off and stop every send. Changed deliberately, on its own, " +
    "with the list before and after in Change History",
  vol_settings:
    "volunteer email's switch, the default reminder and who may message an event's volunteers (netlify/actions/" +
    "volunteer.mjs, VOLUNTEER-SIGNUPS, 19 October 2026). The same decision as mail_settings: a rollback must never " +
    "switch volunteer email on or put an account back on the messagers list — that reaches members",
  vol_backup:
    "the volunteer backup workbook's heartbeat — when it last pulled, how far it has written, and its last problem. " +
    "Operational state, the same as mail_transport's: rolling it back would show an old checkpoint on Admin " +
    "(netlify/actions/volunteer.mjs, VOLUNTEER-SIGNUPS, 19 October 2026)",
  vol_mail_words:
    "the words of the five volunteer emails, as a super admin changed them (netlify/actions/volunteer.mjs, " +
    "adminVolWords, 20 October 2026). The same decision as mail_settings's words: a volunteer email is drawn when it " +
    "goes, so a rollback would silently rewrite every one already waiting. Changed on its own, in its own editor, with " +
    "each part before and after in Change History",
  invite_settings:
    "who lets an account invitation email go — a director's press, or a super admin's approval (netlify/actions/" +
    "invites.mjs, INVITE-EMAIL-SETTING, 23 October 2026). The same decision as vol_settings: a rollback must never " +
    "switch emails that reach new members from reviewed to unreviewed. Changed on its own, by a super admin, with " +
    "the choice before and after in Change History",
  invite_mail_words:
    "the words of the invitation and its reminder, as a super admin changed them (netlify/actions/invites.mjs, " +
    "adminInviteWords, 21 October 2026). The same decision as vol_mail_words: changed on its own, in its own " +
    "editor, with each part before and after in Change History",
  backup_before_restore:
    "the whole-site copy a restore saves before it writes — a copy of the site inside the site, " +
    "and netlify/actions/content.mjs names it once as BACKUP_PREV_KEY",
  spill_resource_publication:
    "which resources Badger SPILL may recommend (netlify/actions/spill.mjs, 7 October 2026) — an approval " +
    "handed to another site, not wording or a list on this one. A site rollback must not silently withdraw " +
    "or republish what SPILL recommends; the list is changed deliberately, on its own, and every change is " +
    "in the edit log with the count before and after",
  public_site_publication:
    "which resources, event types and weekly groups the public website may show (netlify/actions/public.mjs, " +
    "20 October 2026) — an approval handed to another site, the same as spill_resource_publication. A site " +
    "rollback must not silently withdraw or republish what badgersupports.org shows; it is changed on its own, " +
    "and every change is in the edit log with the counts before and after",
  event_purge_lastrun:
    "housekeeping — when the event-image purge last ran",
  event_purge_lastrun_ms:
    "housekeeping — the same, as a number",
  event_purge_lastcount:
    "housekeeping — how many images that purge removed",
  wall_notes:
    "a CACHE of an external endpoint, refreshed on a read behind asMaintenance() and not a " +
    "change anybody made. Carrying it would put a line in every restore-point preview saying " +
    "the wall notes moved — they move every ten minutes — and rolling it back would restore " +
    "notes the next Home load overwrites. It IS in the whole-site backup, which takes kv by " +
    "exclusion, so this is about the rollback and not about keeping it",
  centre_disable:
    "the centre console's standing disable of this instance — its reason, the authorising centre admin, the " +
    "instruction that set it and when (netlify/lib/centre-service.mjs, multi-organisation Phase 5, 2 December " +
    "2026). Operational state set only by a signed centre instruction: a content restore must never silently " +
    "reinstate an instance the centre disabled, or disable one the centre reinstated, so SITE_STORES " +
    "deliberately does not carry it",
  fieldChoices:
    "the answers a roster field's dropdown offers, as Admin → Dropdown Options keeps them (netlify/actions/choices.mjs, " +
    "DROPDOWN-20OCT, 20 October 2026). Not a site store: the records that hold a choice are people, which a rollback " +
    "never moves, so taking an answer back off a list would leave somebody holding a value no list offers. Changed one " +
    "choice at a time, in its own editor, each change in Change History. In the whole-site backup by exclusion",
};

/* PREFIXES. A key built as `photo:${username}` cannot be listed by name and does not want to
   be: the whole family is one decision. */
const NOT_A_SITE_STORE_PREFIX = {
  "photo:": "one member's photograph, keyed by their address",
  "portrait:": "one member's larger public portrait; excluded from signed-in page loads",
  "portraitarch:": "a merged account's archived larger portrait, kept outside page-load scans",
  "photoarch:": "one merged-away account's archived face (SWP-6) — kept, never deleted, out of every page load's scan",
  "ovimg:": "one wording override's image — the family is carried whole by SITE_STORES' `ovimg` map (DEF-16), not row by row",
  "evimg:": "one event's image",
  "ann:": "one announcement",
  "shout:": "one shoutout",
  "resver:": "one stored version of the resource list — its own history, pruned at 12",
  "rate:": "today's request meter",
  "rem:": "one remembered device",
  "bkp:": "a copy of the site on its way out, in parts",
  "rst:": "a copy of the site on its way in, in parts",
  "notice:": "which revision of a notice document is current",
  "yearsetup_": "which start-of-year sheets have been done, by academic year",
  "pqquote:": "one member's open Who's That Badger? price quote, held fifteen minutes — a restore would only revive a stale price",
  "viewas:": "one admin's live View As record, keyed by the hash of their session token (netlify/lib/viewas.mjs, " +
    "VIEW AS, 23 November 2026). It dies with that session and inside two hours either way, and it is a standing " +
    "permission to look at a member's account: a restore must never revive one, so SITE_STORES deliberately " +
    "does not carry it",
};

/* DYNAMIC CALL SITES — a key this file cannot read out of the source. Named one at a time, with
   what each resolves to, so the skip is a statement rather than a gap. The key is
   `<file>:<the source text of the first argument>`; the value says what it resolves to and why
   that is not a site store. */
const DYNAMIC_ALLOWED = {
  "netlify/lib/recordscore.mjs:r.key":
    "shout:<row id> \u2014 one Wall of Support shoutout row's own address in the kv store, reached by " +
    "enumerating the shout: prefix and read before it is deleted: the purge deletes only the rows whose " +
    "own by-field names the member whose records are being deleted (netlify/lib/recordscore.mjs, " +
    "RECORDS-REQUEST, 6 December 2026). It is the shout store's own key, in the same kv space; " +
    "it is named here because the key is read out of a stored row, not written in the source",
  "netlify/lib/setup.mjs:SETUP_KV_KEY":
    "setup:state \u2014 a fresh instance's setup record: which confirm steps its operator has confirmed, and, once " +
    "its operator opens it, when and by whom (netlify/lib/setup.mjs, multi-organisation Phase 3, 30 November 2026). " +
    "NOT a site store: it is the instance's own open-or-closed state, and a content restore must never re-close an " +
    "instance its operator opened or open one still being set up, so SITE_STORES deliberately does not carry it",
  "netlify/actions/events.mjs:\"ev_roster_prefs:\" + session.u":
    "ev_roster_prefs:<member id> \u2014 a contact person's own roster-email switch, edited in My Account " +
    "and written by the sign-ups actions in netlify/actions/events.mjs (EVENT SIGN-UPS, 16 November 2026). " +
    "NOT a site store: a member's own record, and a content restore must never roll a member's stated " +
    "preference back, so SITE_STORES deliberately does not carry it",
  "netlify/lib/viewas.mjs:keyFor(token)":
    "viewas:<sha256 of the session token> \u2014 one admin's live View As record: who is viewing, whom, and when " +
    "it runs out (netlify/lib/viewas.mjs, VIEW AS, 23 November 2026). NOT a site store: it is a standing " +
    "permission over a member's account with the life of one sign-in, and a content restore must never revive " +
    "one, so SITE_STORES deliberately does not carry it",
  "netlify/lib/formsync.mjs:\"form_sync_plan:\" + plan.id":
    "form_sync_plan:<plan id> \u2014 the form sync's staged preview plan, kept whole between Preview and Apply " +
    "so Apply re-reads exactly what the preview showed, and deleted as the plan is applied (netlify/lib/formsync.mjs, " +
    "FORM-SYNC, 15 November 2026). NOT a site store: a working paper with the life of one preview, not site content",
  "netlify/lib/formsync.mjs:\"form_sync_plan:\" + planId":
    "form_sync_plan:<plan id> \u2014 the same staged preview plan as the entry above, deleted as it is applied. " +
    "NOT a site store, for the same reason",
  "netlify/lib/public-refresh.mjs:PENDING_PREFIX + username":
    "teamphoto-pending:<username> \u2014 the team-photo sender's retry marker: telling the public website " +
    "about this member's photo change failed and a retry is owed, retried from the next signed roster " +
    "read (netlify/lib/public-refresh.mjs, TEAM-PHOTO-HOOK, 23 November 2026). NOT a site store: the " +
    "marker holds no content — the note is recomputed from the person's state as it stands when the " +
    "retry runs — and it is operational state of the same kind as mail_transport's heartbeat, so " +
    "SITE_STORES deliberately does not carry it",
  "netlify/actions/policies.mjs:POLF_KEY":
    "policy_freshness \u2014 the policy freshness checker's settings: the owners book a flag's email is addressed from, and the check's own run bookkeeping (POLICY-FRESHNESS, 15 November 2026). NOT a site store: a content restore must never silently change who a flag emails or roll the checker's state back, so SITE_STORES deliberately does not carry it",
  "netlify/actions/content.mjs:NOTES_KEY":
    "editor_notes — the Notes mode pins: edit-mode annotations shared across editors, one note per pin, written only by content.mjs's notes actions (NOTES-MODE, 15 November 2026). NOT a site store: the editors' own working record, and a content restore must never resurrect a note its editor cleared or erase one they wrote, so SITE_STORES deliberately does not carry it",
  "netlify/actions/content.mjs:NOTES_COPIED_KEY + session.u":
    "editor_notes_copied:<username> — the Notes mode copy marker: one person's own record of the notes they last copied (note ids and text hashes only, no note text), written only by content.mjs's notesMarkCopied and read back only for that same person by notesList (17 November 2026). NOT a site store, on the same line as editor_notes above and for the stronger reason that it is per person rather than shared: it is a person's own working record, not site content, and a content restore must never roll it back — putting an older marker back would flag notes a person has already copied as new again, and putting a newer one back would hide notes that are new to them. A lost marker costs one re-flagging and is rebuilt by the next copy; the whole-site backup still carries every marker, as it takes kv by exclusion",
  "netlify/actions/usage.mjs:CONCERN_OWNER_KEY":
    "concern_owner — the Concerns Tracker owner setting (S4 bundle, 13 November 2026): exactly one address, read by concernOwner() with the built-in list as its fallback. NOT a site store: it is an access setting, and a content restore must never silently change who holds the Concerns Tracker, so SITE_STORES deliberately does not carry it",
  "netlify/actions/projects.mjs:C.PROJ_FEATURE_KEY":
    "proj_feature — the Project Dashboard master switch (PROJECT-DASHBOARD). NOT a site store: it is an availability flag, and a content restore must never silently switch the dashboard on or off, so Restore Points deliberately do not carry it",
  "netlify/actions/foodorders.mjs:CFG_KEY":
    "food_config — the pizza & cookie tool's topping list, flavour list and serving numbers (EXEC-FOOD-ORDERS). NOT a site store: it is the tool's own working document, read and written only by foodorders.mjs, and a content restore must never silently change the menu a round is ordered from, so SITE_STORES deliberately does not carry it",
  "netlify/actions/foodorders.mjs:ROUNDS_KEY":
    "food_rounds — the pizza & cookie tool's order rounds. NOT a site store: the tool's own working document, read and written only by foodorders.mjs; a content restore rolling it back would un-happen rounds members have ordered in, so SITE_STORES deliberately does not carry it",
  "netlify/actions/foodorders.mjs:ORDERS_KEY":
    "food_orders — the pizza & cookie tool's orders, round id to member to cookie quantities. NOT a site store: members' own statements, read and written only by foodorders.mjs; a content restore must never erase or resurrect an order, so SITE_STORES deliberately does not carry it",
  "netlify/actions/foodorders.mjs:PREFS_KEY":
    "food_prefs — the pizza & cookie tool's preference records, edited in My Account and written by the roster import. NOT a site store: members' own records, read and written only by foodorders.mjs; a content restore must never roll a member's stated preferences back, so SITE_STORES deliberately does not carry it",
  "netlify/actions/content.mjs:LIST_WHOLE_KEY[kind]":
    "contacts_list / linkRegistry / workshops — all three ARE in SITE_STORES",
  "netlify/actions/content.mjs:LIST_OV_KEY[kind]":
    "contacts_ov / links_ov / workshops_ov — all three ARE in SITE_STORES",
  "netlify/actions/content.mjs:BACKUP_PREV_KEY":
    "backup_before_restore, on the static list above",
  "netlify/actions/content.mjs:partHead(kind, id)":
    "bkp:/rst: heads — the prefix list covers the family",
  "netlify/actions/content.mjs:partKey(kind, id, i)":
    "bkp:/rst: parts",
  "netlify/actions/content.mjs:partHead(PART_IN, id)":
    "rst: head",
  "netlify/actions/content.mjs:partKey(PART_IN, id, seq)":
    "rst: part",
  "netlify/actions/content.mjs:jobKey":
    "`rst:<id>:job`, the restore's own cursor",
  "netlify/actions/content.mjs:k":
    "adminRollbackSite writing SITE_STORES back, one key at a time — the list itself",
  "netlify/actions/content.mjs:resVerKey(seq)":
    "resver: — the prefix list covers the family",
  "netlify/actions/content.mjs:resVerKey(r.n)":
    "resver: — the same, on the prune",
  "netlify/actions/content.mjs:KBQ_KEY":
    "`kb_review_settings` — the KnowledgeBase review queue's own settings (its switches, alert addresses, last run and last error). Operational state, not site content, so not a site store",
  "netlify/actions/content.mjs:KBQ_STATE_KEY":
    "`kb_fresh_state` — the freshness check's cache of what the KnowledgeBase last said, per article. Operational state, not site content, so not a site store",
  "netlify/actions/people.mjs:key":
    "`yearsetup_<year>` — the prefix list covers it",
  "netlify/actions/people.mjs:r.key":
    "SWP-6 — a legacy `photo:<name>:merged:<ts>` row, removed only after its copy is written under `photoarch:` (the photo family; the backup copies every kv row)",
  "netlify/lib/store.mjs:key":
    "the kvSet helper's own parameter; this file IS the writer, not a caller",
  "netlify/lib/idem.mjs:key":
    "the idempotency record for one request, keyed by its own token",
  "netlify/lib/versions.mjs:key(kind, seq)":
    "`ver:<kind>:<n>` — the version history a restore point is made of",
  "netlify/lib/notice.mjs:pointerKey(docId)":
    "notice: — the prefix list covers it",
  "netlify/lib/versions.mjs:key(kind, r.n)":
    "`ver:<kind>:<n>` on the prune, the same family as the write above it",
  "netlify/actions/content.mjs:hit.key":
    "adminDeleteAnnouncement and deleteShoutout, each deleting the row it just found by " +
    "prefix — `ann:<ts>_<id>` and `shout:<ts>_<id>`, both on the prefix list",
  "netlify/actions/choices.mjs:CHOICE_KEY":
    "fieldChoices, on the static list above — netlify/lib/choices.mjs names it once",
  "netlify/actions/events.mjs:key":
    "`evimg:<id>` on the 30-day image purge, the family the loop above it reads by prefix",
};

/* ------------------------------------------------------------------------- reading the code */

/* SITE_STORES IS READ OUT OF THE SHIPPED SOURCE, not restated here. A second copy of the list
   is the defect class this repo has paid for four times, and a check carrying its own copy
   would pass on the day the two disagree, which is the only day it matters.
   READ WITH ACORN, FOR THE REASON THIS FILE'S OWN HEADER GIVES ABOUT EVERY OTHER READ IT MAKES:
   "a regex cannot tell a call from the same characters inside a comment and this file is full
   of comments that quote code". The first version of this function scanned the text between
   `const SITE_STORES = [` and the first `];` for anything in double quotes — and SITE_STORES
   already HAS comments inside it. A comment there that mentioned a key in quotes silently added
   that key to the covered set, so an action could write it and this check would say nothing.
   Measured 16 September 2026: one comment line naming `a_key_nobody_declared` covered a real
   kvSet of that key and the run stayed 5 passed, 0 failed.
   AN ELEMENT THAT IS NOT A PLAIN STRING is not skipped, either: the whole read returns null and
   the first assertion below goes red, because a list this check cannot read whole is a list it
   cannot judge against. */
function siteStoresFrom(src) {
  let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: "module" }); }
  catch { return null; }
  let out = null;
  const seen = new Set();
  (function visit(node) {
    if (!node || typeof node !== "object" || out) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!node.type || seen.has(node)) return;
    seen.add(node);
    if (node.type === "VariableDeclarator" && node.id && node.id.name === "SITE_STORES"
        && node.init && node.init.type === "ArrayExpression") {
      const keys = [];
      for (const el of node.init.elements) {
        if (!el || el.type !== "Literal" || typeof el.value !== "string") return;
        keys.push(el.value);
      }
      out = keys;
      return;
    }
    for (const k of Object.keys(node)) {
      if (k === "loc" || k === "start" || k === "end" || k === "range") continue;
      visit(node[k]);
    }
  })(ast);
  return out && out.length ? out : null;
}
function siteStores() {
  return siteStoresFrom(fs.readFileSync(path.join(ROOT, "netlify/actions/content.mjs"), "utf8"));
}

function filesUnder(rel) {
  const dir = path.join(ROOT, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort().map((f) => `${rel}/${f}`);
}

/* Every kvSet/kvDel call, with its first argument classified. Walked by hand for the reason
   p20_seedkeys gives: the finding has to name a line, and acorn-walk hands back nodes without
   the source they came from. */
function callsIn(src, label) {
  const out = [];
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 2022, locations: true, sourceType: "module" });
  } catch (e) {
    out.push({ file: label, line: e.loc ? e.loc.line : 0, kind: "unparsed", text: e.message });
    return out;
  }
  const seen = new Set();
  (function visit(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!node.type || seen.has(node)) return;
    seen.add(node);
    if (node.type === "CallExpression") {
      const callee = node.callee;
      const name = callee.type === "Identifier" ? callee.name
                 : (callee.type === "MemberExpression" && callee.property.type === "Identifier")
                   ? callee.property.name : "";
      if ((name === "kvSet" || name === "kvDel") && node.arguments.length) {
        const a = node.arguments[0];
        const line = a.loc.start.line;
        if (a.type === "Literal" && typeof a.value === "string") {
          out.push({ file: label, line, kind: "static", key: a.value, call: name });
        } else if (a.type === "TemplateLiteral" && a.quasis.length && a.quasis[0].value.cooked) {
          out.push({ file: label, line, kind: "prefix", key: a.quasis[0].value.cooked, call: name });
        } else {
          out.push({ file: label, line, kind: "dynamic", call: name,
                     text: src.slice(a.start, a.end).replace(/\s+/g, " ") });
        }
      }
    }
    for (const k of Object.keys(node)) {
      if (k === "loc" || k === "start" || k === "end" || k === "range") continue;
      visit(node[k]);
    }
  })(ast);
  return out;
}

function sweep(read) {
  const files = DIRS.flatMap(filesUnder);
  const calls = [];
  for (const rel of files) calls.push(...callsIn(read(path.join(ROOT, rel), rel), rel));
  return { files, calls };
}

/* The judgement, as data, so the calibration can ask for it without re-running the printing. */
function judge(stores, calls) {
  const covered = new Set(stores);
  const uncoveredStatic = [], unknownPrefix = [], unnamedDynamic = [], unparsed = [];
  for (const c of calls) {
    if (c.kind === "unparsed") { unparsed.push(c); continue; }
    if (c.kind === "static") {
      if (covered.has(c.key)) continue;
      if (Object.prototype.hasOwnProperty.call(NOT_A_SITE_STORE, c.key)) continue;
      uncoveredStatic.push(c);
    } else if (c.kind === "prefix") {
      const hit = Object.keys(NOT_A_SITE_STORE_PREFIX).find((p) => c.key.startsWith(p));
      if (!hit) unknownPrefix.push(c);
    } else {
      if (!Object.prototype.hasOwnProperty.call(DYNAMIC_ALLOWED, `${c.file}:${c.text}`)) unnamedDynamic.push(c);
    }
  }
  return { uncoveredStatic, unknownPrefix, unnamedDynamic, unparsed };
}

/* ------------------------------------------------------------------------------- the report */

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nEvery key an action writes is covered by SITE_STORES, or named as not belonging there\n${"=".repeat(78)}`);

const STORES = siteStores();
const { files, calls } = sweep((abs) => fs.readFileSync(abs, "utf8"));
const statics = calls.filter((c) => c.kind === "static");
const prefixes = calls.filter((c) => c.kind === "prefix");
const dynamics = calls.filter((c) => c.kind === "dynamic");

/* THE CORPUS, PRINTED, because a check whose corpus quietly shrank to nothing reports the same
   clean line as a check that looked at everything. */
console.log(`         ${files.length} file(s) in ${DIRS.join(" and ")} · ` +
            `${calls.length} kvSet/kvDel call site(s) — ` +
            `${statics.length} a plain key, ${prefixes.length} a prefix, ${dynamics.length} built at run time`);
console.log(`         SITE_STORES holds ${STORES ? STORES.length : "?"} key(s) · ` +
            `${Object.keys(NOT_A_SITE_STORE).length} named as not a site store · ` +
            `${Object.keys(NOT_A_SITE_STORE_PREFIX).length} prefix families · ` +
            `${Object.keys(DYNAMIC_ALLOWED).length} run-time keys named and skipped`);

check("SITE_STORES could be read out of netlify/actions/content.mjs",
      !!STORES && STORES.length > 0,
      "the list could not be read as an array of plain keys — this check read nothing and " +
      "proves nothing. Either the declaration moved, or an entry stopped being a string literal");

if (STORES) {
  const r = judge(STORES, calls);

  check(`all ${files.length} file(s) parsed`, r.unparsed.length === 0,
        r.unparsed.map((c) => `${c.file}:${c.line} — ${c.text}`).join("\n         "));

  check(`every plain key an action writes is in SITE_STORES or named as not belonging there`,
        r.uncoveredStatic.length === 0,
        r.uncoveredStatic.map((c) =>
          `${c.file}:${c.line} ${c.call}("${c.key}") — "${c.key}" is in neither list. ` +
          `Add it to SITE_STORES in netlify/actions/content.mjs so a restore point carries it, ` +
          `or to NOT_A_SITE_STORE in this file with the reason it does not belong there.`
        ).join("\n         "));

  check("every key built from a prefix belongs to a named family",
        r.unknownPrefix.length === 0,
        r.unknownPrefix.map((c) =>
          `${c.file}:${c.line} ${c.call}(\`${c.key}\${…}\`) — no family owns "${c.key}". ` +
          `Add the prefix to NOT_A_SITE_STORE_PREFIX in this file with its reason.`
        ).join("\n         "));

  check("every key built at run time is named, so nothing is skipped silently",
        r.unnamedDynamic.length === 0,
        r.unnamedDynamic.map((c) =>
          `${c.file}:${c.line} ${c.call}(${c.text}) — this key cannot be read out of the source ` +
          `and nothing says what it resolves to. Add "${c.file}:${c.text}" to DYNAMIC_ALLOWED ` +
          `in this file, saying what it writes and why that is or is not a site store.`
        ).join("\n         "));

  /* AND THE OTHER DIRECTION. A key in SITE_STORES that nothing writes is not a defect — a store
     can be written by a migration or seeded — but it is worth saying out loud, because the way
     this list goes wrong is by being edited from memory. Reported, never failed. */
  const written = new Set(statics.map((c) => c.key));
  const never = STORES.filter((k) => !written.has(k));
  if (never.length) {
    console.log(`         note: ${never.length} key(s) in SITE_STORES are not written by a plain ` +
                `kvSet in this corpus — ${never.join(", ")}. ` +
                `Expected for a store written through a helper or a table (see readSiteState).`);
  }
}

if (CALIBRATE) {
  console.log(`\nCalibration — break it, and require this check to say so\n${"-".repeat(78)}`);
  /* ONE KEY TAKEN OUT OF SITE_STORES, IN MEMORY, never on disk. The break is the real defect
     this file exists for: a key an action writes that the rollback list does not carry. */
  const victim = "module_visibility";
  const shrunk = (STORES || []).filter((k) => k !== victim);
  const before = judge(STORES || [], calls).uncoveredStatic.length;
  const after = judge(shrunk, calls).uncoveredStatic;
  check(`with "${victim}" removed from SITE_STORES, this check fails and names it`,
        before === 0 && after.length === 1 && after[0].key === victim,
        `clean run found ${before}; the broken run found ${after.length} — ` +
        after.map((c) => `${c.file}:${c.line} "${c.key}"`).join(", "));
  /* AND THE OTHER HALF: a key nobody has listed anywhere must fail too, not just one that used
     to be listed. Otherwise this only proves the list is read, not that the judgement bites. */
  const invented = calls.concat([{ file: "netlify/actions/content.mjs", line: 0, kind: "static",
                                   key: "a_key_nobody_declared", call: "kvSet" }]);
  const made = judge(STORES || [], invented).uncoveredStatic;
  check("and a brand-new key an action writes fails the same way",
        made.length === 1 && made[0].key === "a_key_nobody_declared",
        `${made.length} finding(s): ` + made.map((c) => c.key).join(", "));
  /* AND THE LIST IS READ AS CODE, NOT AS TEXT. The first version of siteStores() scanned the
     characters between the declaration and the first `];` for anything in double quotes, so a
     COMMENT inside SITE_STORES that mentioned a key covered it — and SITE_STORES has comments
     inside it. That is the failure this calibration exists for, because it does not look like
     one: the run stays green and the key it now covers is a key nothing rolls back. */
  const poisoned = fs.readFileSync(path.join(ROOT, "netlify/actions/content.mjs"), "utf8")
    .replace("const SITE_STORES = [",
             'const SITE_STORES = [\n  /* a note that happens to mention "a_key_nobody_declared" */');
  const readBack = siteStoresFrom(poisoned);
  check("a comment inside SITE_STORES that quotes a key name does not add it to the list",
        Array.isArray(readBack) && readBack.length === (STORES || []).length &&
          !readBack.includes("a_key_nobody_declared"),
        readBack === null
          ? "the poisoned source could not be read at all, so this proves nothing"
          : `${readBack.length} key(s) read against ${(STORES || []).length}` +
            (readBack.includes("a_key_nobody_declared")
              ? ' — the comment\'s "a_key_nobody_declared" was read as an entry' : ""));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
