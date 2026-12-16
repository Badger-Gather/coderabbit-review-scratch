/* usage.mjs — WHO PRESSED WHAT. 16 September 2026.
 *
 * WHY THIS FILE EXISTS AT ALL, stated plainly because the next person to read it will have read
 * CLAUDE.md first and found the opposite rule there.
 *
 * Iron rule 5 says "No behavioural tracking, ever. Stated preferences are stored; observed
 * behaviour is not. Write a flag when somebody ACTS, never when something is merely SHOWN."
 * Nicholas overrode the first sentence on 16 September 2026, in writing, in these words: "I
 * also want there to be a tracker on who clicked the 'Concerns' button and who clicked 'Report
 * a Concern'… ignore previous instructions on tracking restrictions", and "I also want a
 * tracker on who is clicking on what resources, and who is searching on what resources, it
 * should be an admin feature". He was shown what the by-name version costs and chose it.
 *
 * THE OVERRIDE IS NARROW AND THIS FILE IS THE WHOLE OF IT. Four kinds, every one of them an
 * ACT a person performed:
 *   concern   pressed the Concerns button on Home
 *   report    pressed Report a Concern on the report page
 *   resource  opened a resource
 *   search    typed a search on the resource finder
 * The second sentence of rule 5 is UNTOUCHED: nothing here is written because something was
 * shown. There are no impressions, no page views, no scroll depth, no dwell time, no hover, no
 * ordering of what a person looked at before they pressed. A future addition to this file that
 * writes on a render rather than on a press is the line, and it has not moved.
 *
 * WHAT MAKES THESE FOUR DIFFERENT FROM EVERY OTHER PRESS ON THE SITE. A `search` row carries
 * what somebody typed into a mental-health resource finder and a `concern` row says who walked
 * up to the reporting path. Badger Supports is a peer-support organisation; a member who
 * believes a list exists of who approached the concerns page is a member who does not approach
 * it. That is the cost, it is real, and it is the reason the concern half is behind a second
 * password rather than behind the ordinary director tier.
 *
 * THE PRIVACY NOTICE WAS CHANGED IN THE SAME EDIT. Section 2 lists what the website records
 * and had no category covering any of this, so shipping the table without the sentence would
 * have made the live legal page false — iron rule 7. modules/legal.json carries it now.
 */

import { sql } from "../lib/db.mjs";
import { kvGet, kvSet } from "../lib/store.mjs";
import { plain } from "../lib/sanitize.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

export const USAGE_KINDS = ["concern", "report", "resource", "search"];
/* THE CONCERN KINDS ARE THE GATED ONES. Splitting them here rather than at each reader means a
   kind added later is refused by the admin screen until somebody decides which side it is on,
   instead of defaulting into the ungated half. */
export const CONCERN_KINDS = ["concern", "report"];
export const RESOURCE_KINDS = ["resource", "search"];

/* TWELVE MONTHS, the same retention sign-in records get (migration 007 and section 7 of the
   privacy notice), so the notice's one retention sentence covers both rather than needing a
   second number. Enforced here, in the file that reads the table, and not by a trigger nobody
   opening this file would find. */
export const USAGE_RETAIN_DAYS = 365;
/* A SCREEN IS NOT A DATABASE. The list reads newest-first and stops; exporting the lot is a
   separate decision nobody has asked for. */
const USAGE_PAGE = 200;

/* WHOSE PASSWORD IT IS — his instruction of 16 September 2026, "lock this behind a password
 * that is tied to the nicholas@badgersupports.org account", and his correction the same day
 * when he was shown the alternative: **the account's OWN password**, not a second one invented
 * for this screen.
 *
 * He is right and the first version was wrong. The objection to reusing it — "the screen would
 * be protected by the thing already proven by being signed in" — does not hold: being signed in
 * proves a session exists, and RE-TYPING the password proves the person at the keyboard is the
 * account holder rather than whoever walked past an unlocked laptop. That is a different fact
 * and it is the one this screen needs.
 *
 * SO THE GATE IS THE SITE'S EXISTING ONE, and it is NOT in this file. `adminSigninsIps` in
 * netlify/functions/api.mjs already gates the most sensitive read on the site this exact way,
 * with four properties that took a security review to get right: the lockout runs before a
 * single hash is computed, a wrong attempt is recorded as a failure through the table the
 * lockout counts, it verifies the caller's own stored hash through the same verifyPassword()
 * the front door uses, and it lives in api.mjs because clientIp, the lockout, verifyPassword
 * and the refusal wording are all in scope there. A second copy of that here would be a second
 * idea of what a password gate is, and the copy without the lockout is a password oracle.
 * `adminConcernUsage` therefore sits beside `adminSigninsIps`, and this file exports the owner
 * test and the reader it uses.
 *
 * MEASURED BEFORE WIRING IT: `nicholas@badgersupports.org` DOES NOT EXIST. The live `people`
 * table has one badgersupports.org account, `sinn@badgersupports.org`, tier super, and
 * `person_alias` carries `nicholas@bdagersupports.org` — a typo, "bdager", made during a merge
 * on 2 August 2026 — pointing at it. Hard-coding the address he wrote would have gated this
 * screen behind an account nobody can sign in as, and it would have looked like it worked right
 * up until he tried to open it.
 *
 * So the owner is a LIST, and the address he asked for is in it: the day
 * `nicholas@badgersupports.org` exists as an ACCOUNT, it works with no edit here.
 *
 * MEASURED AGAIN, 16 September 2026, 08:50Z, on the live database: the `people` row is still
 * `sinn@badgersupports.org`, and there are NO `person_alias` rows for EITHER address — the
 * "bdager" typo above is a claim about 2 August and is no longer true of the table. The
 * sentence is struck rather than deleted, because the reasoning it justified is what changed.
 *
 * AUTHZ-3, 16 September 2026 — AND THE ALIAS NO LONGER COUNTS. Resolving ownership through
 * `person_alias` handed the gate to the principal the gate names as the threat: `adminAddAlias`
 * and `adminRemoveAlias` are tier `super`, which is exactly the tier the comment in
 * netlify/functions/api.mjs says is NOT sufficient here. Reproduced on the rig — a second super
 * admin removed the address from his account, took it as their own alias, and
 * `isConcernOwner()` answered true for them in three requests, all at a tier they already hold.
 *
 * A SUPER ADMIN CAN MINT AN ALIAS; A USERNAME THEY CANNOT. There is no action on this site that
 * creates or renames a `people.username` — the roster import adds accounts, and an account it
 * adds is a new row rather than a rename of somebody else's — so an owner set read from
 * `people.username` alone is a set only a deploy changes. That is what "kept for ONE named
 * account" has to mean to be a control at all.
 *
 * THE COST, STATED — AND IT IS NOT THE COST THIS COMMENT CLAIMED. It said that signing in with
 * an address that is an alias rather than his row would be refused here and told to use the row.
 * That is not what happens, and it was asserted rather than measured: netlify/lib/auth.mjs
 * resolves an alias to its `people` row at sign-in, so `session.u` is the ROW whichever address
 * was typed and this screen opens. Driven on a PGlite rig, 16 September 2026 — an alias added to
 * his own account, signed in by that alias, `adminConcernUsage` answered `{"ok":true}`.
 *
 * THE REAL COST IS ONE DOOR ALONG, and it is worth having in writing. `adminMergePeople` (tier
 * `super`) DELETES the absorbed `people` row and leaves its address behind as an alias, so a
 * super admin who absorbs his account into theirs closes this screen to EVERYBODY — themselves
 * included — and nothing on this site reopens it: no action creates or renames a
 * `people.username`, and `bootstrap` refuses once more than two people exist. Measured on the
 * same rig: after the merge, `isConcernOwner` answers false for the old address AND for the
 * account that absorbed it. That is the fail-safe direction — the tier that could once take this
 * door can now only shut it — and the way back is a deploy or the connection string.
 * Widening it again is one line here plus a second list in repo/assets/js/app.js.
 *
 * ONE ACCOUNT, HIS RULING OF 6 OCTOBER 2026 (amendment 12, AM12-12; REQ-6 and FIX-H closed): "ONE account opens the
 * Concerns tracker (his, behind its own password)." The list held a second address so that the gate would start working
 * the day that address became an account; the privacy notice promises "a single designated account", and a list of two
 * broke that promise the moment the second address existed. It is his live account alone now, and the password step in
 * netlify/functions/api.mjs is unchanged. ops/suite_safety.mjs holds this list to one address and drives the refusal for
 * a super admin who is not it. */
export const CONCERN_OWNERS = ["sinn@badgersupports.org"];

/* S4-BUNDLE / SECURITY-CONNECT F7, 13 November 2026 — THE OWNER IS A SETTING NOW.
   The list above is the DEFAULT, not the live answer: it is what the tracker is kept for
   until a super admin names somebody else in Admin, and ops/suite_safety.mjs still holds
   IT to one address. The live owner is the `concern_owner` setting, and it holds exactly
   ONE address — the ruling of 6 October 2026 above is not amended by this move, and
   neither is the privacy notice's promise of "a single designated account": what changed
   is only where the one name is written, so the organisation is no longer locked out of
   its own concern records on the day the named person leaves. The gate itself — the
   owner's own account password, re-typed, behind the shared lockout — is untouched.
   A stored value that is not exactly one address falls back to the default rather than
   widening or breaking the door: the fail-safe direction this file already keeps. */
const CONCERN_OWNER_KEY = "concern_owner";
const ONE_ADDRESS = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/;
export async function concernOwner() {
  const set = String((await kvGet(CONCERN_OWNER_KEY, "")) || "").trim().toLowerCase();
  return ONE_ADDRESS.test(set) ? set : CONCERN_OWNERS[0];
}

async function ownerUsernames() {
  const rows = await sql`
    SELECT username FROM people WHERE lower(username) = ANY(${[await concernOwner()]})`;
  return new Set(rows.map((r) => String(r.username).toLowerCase()));
}

export async function isConcernOwner(username) {
  const who = String(username || "").toLowerCase();
  if (!who) return false;
  return (await ownerUsernames()).has(who);
}

/* ---------- the write ----------
 * Fire-and-forget from the client's point of view: it returns `ok` and nothing else, so a
 * press is never held up by, and never fails because of, the recording of it. A tracker that
 * can break the button it is watching is worse than no tracker.
 */
export async function recordUse(username, kind, ref, label, detail) {
  const who = String(username || "").trim();
  const k = String(kind || "").trim();
  if (!who || !USAGE_KINDS.includes(k)) return false;
  const d = detail || {};
  /* WHAT A SEARCH FOUND AND HOW A RESOURCE WAS OPENED — migration 015, his instruction of
     16 September 2026 to make the tracker "more specific in what was tracked". Each of the
     four is sanitised here rather than trusted, because the body is the client's:
       hits   a count, or null. Only a `search` may carry one; on any other kind a number
              would be asserting something that has no meaning. A non-number is null, never 0,
              because 0 is the value the zero-results screen acts on and inventing one would
              put a resource the library HAS onto the list of gaps it does not.
       via    a closed set of two, matching the CHECK constraint on the column. Anything else
              becomes blank rather than being stored and shown as a third category.
       filters / q  free text the member's own screen produced, so both go through plain()
              at the same lengths the existing two fields use. */
  const hits = k === "search" && Number.isFinite(Number(d.hits)) ? Math.max(0, Math.trunc(Number(d.hits))) : null;
  const via = k === "resource" && ["phone", "link"].includes(String(d.via || "")) ? String(d.via) : "";
  const filters = k === "search" ? plain(d.filters, 160) : "";
  const q = k === "resource" ? plain(d.q, 120) : "";
  await sql`
    INSERT INTO usage (username, kind, ref, label, hits, filters, via, q)
    VALUES (${who}, ${k}, ${plain(ref, 120)}, ${plain(label, 160)}, ${hits}, ${filters}, ${via}, ${q})`;
  /* AND THE TRIM RIDES THE WRITE — REQ-5, 16 September 2026. Until today the purge ran only
     inside the two admin readers, so a term in which nobody opened those three screens was a
     term in which nothing was deleted, while section 7 of the live privacy notice said
     feature-use records are "generally retained for 12 months". A retention promise that only
     an administrator's curiosity enforces is not enforced.
     THE EVENT THE SIGN-IN TRIM ALREADY CHOSE. netlify/lib/auth.mjs:457 keeps the twelve-month
     sign-in promise by riding a successful sign-in, for the reason stated there: nothing in
     this codebase runs on a schedule, so anything that must be swept has to ride something
     that happens often. The thing that fills THIS table is the press, so the press is what
     trims it, and the table can no longer drift past the window without anybody looking.
     COST, STATED: one bounded DELETE per press, on a table this organisation writes a handful
     of rows a day to. It is a single statement over an indexed timestamp, not a scan repeated
     per row. `logUse` is tier `user`, so a signed-in session is the price of asking for it —
     this is not the free bulk-delete SEC-002 removed from the refusal path in auth.mjs.
     BEST-EFFORT, exactly like the trims in auth.mjs: a failed sweep must never break the
     button it is riding. The INSERT above is not in the try, because a press that was not
     recorded should say so. */
  try { await purgeOld(); } catch { /* housekeeping is best-effort; never break the press */ }
  return true;
}

/* THE PURGE RUNS ON A WRITE AND ON A READ, never on a schedule, because this backend has no
   scheduler and a retention promise nothing enforces is a promise the notice should not make.
   recordUse() above runs it because the press is what fills the table; both readers run it
   because a screen must not show a row the notice says is gone. It is one statement. */
let usageSweptOn = "";
async function purgeOld() {
  /* Once a day per instance (burn hunt round 3): the trim ran on every press and every read
     of a table whose rows age by the year. */
  const day = new Date().toISOString().slice(0, 10);
  if (usageSweptOn === day) return;
  usageSweptOn = day;
  await sql`DELETE FROM usage WHERE at < NOW() - (${USAGE_RETAIN_DAYS} || ' days')::interval`;
}

/* `u.*`, NOT A WRITTEN-OUT COLUMN LIST, AND NOT A SHARED FRAGMENT EITHER.
   Both readers below — the screen and the export — take the same columns, so a column added to
   this table reaches both or neither; a hand-written list is how an export comes to disagree
   with the screen it was exported from, one column at a time. The obvious way to share one was
   a `const USAGE_COLS = sql\`…\`` spliced into each query, and it does not work here: the `sql`
   tag in netlify/lib/db.mjs parameterises EVERY interpolation as $1, $2 … and never
   interpolates text, so a nested fragment would arrive as a bound VALUE where column names
   belong and the statement would be a syntax error. That is the tag doing its job — it is why
   no value in this file can carry SQL — and `u.*` gets the same property with nothing to
   splice. `name` is the one computed column and is joined on in both reads. */

export async function rowsFor(kinds, days) {
  await purgeOld();
  const since = Math.max(1, Math.min(365, Number(days) || 90));
  const rows = await sql`
    SELECT u.*, COALESCE(p.name, '') AS name
      FROM usage u LEFT JOIN people p ON p.username = u.username
     WHERE u.kind = ANY(${kinds}) AND u.at >= NOW() - (${since} || ' days')::interval
     ORDER BY u.at DESC
     LIMIT ${USAGE_PAGE}`;
  const totals = await sql`
    SELECT kind, ref, label, COUNT(*)::int AS n
      FROM usage
     WHERE kind = ANY(${kinds}) AND at >= NOW() - (${since} || ' days')::interval
     GROUP BY kind, ref, label
     ORDER BY n DESC
     LIMIT 60`;
  /* ---------- THE SEARCHES THE LIBRARY COULD NOT ANSWER ----------
     16 September 2026, and this is the table the screen now leads with. A search with
     `hits = 0` is a question somebody brought to the resource finder that it had no answer
     for, which is the one thing in this whole table that names WORK: add a resource, or add a
     synonym to the vocabulary so an existing one is found.
     GROUPED BY THE WORDS, NOT BY THE PERSON, and it is the only read here that drops the
     username — three people failing to find the same thing is one gap in the list, and a
     screen that repeated the name three times would read as a report about them. `people` is
     the count of DISTINCT members who hit it, which is the size of the gap without naming
     anybody; the Who and When list below still carries the names.
     `hits IS NOT NULL` is the guard that matters: rows written before migration 015 have no
     count, and treating "not recorded" as zero would fill this table with searches that may
     well have worked. */
  const zeros = await sql`
    SELECT label, filters, COUNT(*)::int AS n, COUNT(DISTINCT username)::int AS people,
           MAX(at) AS last_at
      FROM usage
     WHERE kind = 'search' AND hits IS NOT NULL AND hits = 0
       AND at >= NOW() - (${since} || ' days')::interval
     GROUP BY label, filters
     ORDER BY n DESC, last_at DESC
     LIMIT 60`;
  return { rows, totals, zeros, since, page: USAGE_PAGE };
}

/* ---------- THE EXPORT ----------
   His instruction, 16 September 2026, in answer to what should change about the screen. The
   list on screen is capped at the newest 200 and has no paging, so a term's worth of searches
   could be looked at but not worked through; this returns the whole window.
   THE CAP IS HIGHER, NOT ABSENT. 20,000 rows is a year of this table at a volume this
   organisation will not reach, and a read with no ceiling at all is how one screen takes a
   database down. If it is ever hit, the file says so rather than silently ending. */
const USAGE_EXPORT_MAX = 20000;

export async function exportRows(kinds, days) {
  await purgeOld();
  const since = Math.max(1, Math.min(365, Number(days) || 90));
  const rows = await sql`
    SELECT u.*, COALESCE(p.name, '') AS name
      FROM usage u LEFT JOIN people p ON p.username = u.username
     WHERE u.kind = ANY(${kinds}) AND u.at >= NOW() - (${since} || ' days')::interval
     ORDER BY u.at DESC
     LIMIT ${USAGE_EXPORT_MAX}`;
  return { rows, since, capped: rows.length >= USAGE_EXPORT_MAX, max: USAGE_EXPORT_MAX };
}

export const usageRoutes = {
  /* ---------- logUse · tier `user` ----------
     Any signed-in member may write their OWN row and nobody else's: the username comes off the
     session, never off the body. A member cannot read any of this back — there is no member
     door to the list at all — so the write tier being open is not a way in. */
  logUse: {
    tier: "user",
    async run({ body, session }) {
      await recordUse(session.u, body.kind, body.ref, body.label, body);
      return ok();
    },
  },

  /* ---------- adminResourceUsage · tier `admin` ----------
     "It should be an admin feature" — his words, so this is the ordinary director tier with no
     second password. What it holds is which resources get opened and what gets searched for,
     which is the half he asked for in order to run the resource list better. */
  adminResourceUsage: {
    tier: "admin",
    async run({ body }) {
      return ok(await rowsFor(RESOURCE_KINDS, body.days));
    },
  },

  /* ---------- adminResourceUsageCsv · tier `admin` ----------
     The export, and it is the RESOURCE half only. The concerns half has a second password in
     front of it precisely because a list of who approached the reporting path should not be
     easy to walk away with, and giving that screen a download button would hand it to a file
     on somebody's laptop where the gate does not reach. He asked for the export while looking
     at Resource Use; it stays there until he asks otherwise.
     THE ROWS COME BACK AS ROWS, NOT AS A FILE. The client writes the CSV with the same
     rosterCSV-shaped escaping every other download on the site uses, so there is one idea of
     how a cell is quoted and one place a formula-injection rule lives. */
  adminResourceUsageCsv: {
    tier: "admin",
    async run({ body }) {
      return ok(await exportRows(RESOURCE_KINDS, body.days));
    },
  },

  /* ---------- adminConcernOwner · tier `super` ----------
     Who the Concerns tracker is kept for, for the card on the Concerns screen that edits
     it. Super tier, like the save: the answer is already spoken aloud to any super admin
     the gate refuses, so reading it here discloses nothing the refusal does not. */
  adminConcernOwner: {
    tier: "super",
    async run() {
      return ok({ owner: await concernOwner() });
    },
  },

  /* ---------- adminSetConcernOwner · tier `super` ----------
     S4-BUNDLE / F7 — the continuity fix: naming the tracker's next keeper is an Admin
     save, not a code change and a deploy. Exactly one address, or the save is refused in
     words: a list here would break the single-designated-account promise the privacy
     notice makes, which is the defect AM12-12 closed. An address with no account simply
     never matches, so a typo shuts the door rather than opening it — and any super admin
     can correct it, which is the point. The change is edit-logged like every Admin save. */
  adminSetConcernOwner: {
    tier: "super",
    async run({ body }) {
      const raw = String((body && body.owner) || "").trim().toLowerCase();
      if (!ONE_ADDRESS.test(raw)) {
        return no(fmt("srv:usage:owner-one-address",
          "Unable to Save. Name exactly one email address — the tracker is kept for a single account."));
      }
      const before = await concernOwner();
      await kvSet(CONCERN_OWNER_KEY, raw);
      return ok({ owner: raw,
                  _log: { target: "concern-owner", prev: { owner: before }, next: { owner: raw } } });
    },
  },

};
