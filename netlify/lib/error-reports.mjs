/* ERROR REPORTS — the owner, 6 December 2026: "when there is a something went wrong, there
 * should be an automatic report that is sent (be sure to prevent spam and abuse) so I can review
 * regularly." When a server error (the E9xx class: an unhandled failure, or a registered 9xx
 * type) is answered, the router's error record (lib/router.mjs › noteError) leaves one here too;
 * once a morning, what has gathered since the last summary goes to Operations as ONE email
 * (errorDigest, on the worker's runs), grouped by kind.
 *
 * WHAT A REPORT HOLDS — the error's registry number and code, the action it happened in, the
 * class of person who met it (staff, a platform admin, a submitter, an applicant, or nobody
 * signed in), how many times it has happened, when it was first and last seen, and the incident
 * codes of the most recent few occurrences. NEVER anything else: no person, no address, no case,
 * and never anything anyone typed — an error's own message can carry a submitted value verbatim
 * (lib/errors.mjs › errTag), so no message or stack is kept either. The Confidential Concern
 * pathway is sealed here as it is in the audit log: a concern error is recorded under its number
 * alone — no code, no action, no role class — so even the shape of a concern error names nothing
 * about the pathway. Client-side failures that never reached the server make no report: there is
 * no client reporting path, by design.
 *
 * THE SPAM AND ABUSE GUARDS (the owner's words):
 *   · Identical errors fold into ONE waiting row with a count (migration 096's partial unique
 *     index), however often they happen; the count stops at OCCURRENCE_CAP and the row says so.
 *   · A day can open at most DAY_GROUP_CAP new kinds; further kinds fold into one overflow row,
 *     so a flood of distinct faults — an attacker poking the API included — cannot grow the
 *     table row by row. The most recent INCIDENTS_KEPT incident codes are kept per kind.
 *   · The summary is at most one email per person per day (the mail queue's dedupe key holds
 *     the day), and no email at all on a quiet day.
 *   · Recording never changes the answer the person gets: it runs after the reply, like the
 *     audit row, and a failed write is swallowed (the database may be the very thing that
 *     failed). Reported rows are kept KEEP_DAYS as the record of what was reported, then swept.
 *
 * TEST ACTIVITY IS MARKED, NEVER MIXED (the owner, 6 December 2026: "you need to be careful not
 * to confuse people"). An error met in test activity is its own kind: it never folds into the
 * real kind's row, and its line in the summary is marked "Test". The origin is read at record
 * time from the record's own marks (resolveTestOrigin below): Development Mode on; a testing
 * or practice action (both work only on fictional material, by construction); a fictional
 * (fixture) or test account; a test applicant; or a recipient session on a test SPILL
 * (cases.is_test). Anything else is real. */

import { isValidIncidentCode } from "./refcode.mjs";
import { morning, programTime } from "./morning.mjs";
import { enqueue } from "./mail/queue.mjs";
import { loadPrincipal } from "./people.mjs";
import { operationsAudience } from "./domain/alerts.mjs";
import { siteOrigin, testingOn } from "./testing-flag.mjs";
import { PROGRAM_TZ, formatLocalShort } from "../../site/shared/time.mjs";

export const ERROR_REPORT_MIN_NUMBER = 900;   // the E9xx class: server errors only
export const OCCURRENCE_CAP = 200;             // one kind's count stops here (the row says "200+")
export const INCIDENTS_KEPT = 5;               // the most recent incident codes kept per kind
export const DAY_GROUP_CAP = 50;               // new kinds a day can open before the overflow row
export const KEEP_DAYS = 30;                   // a reported row is kept this long, then swept
export const ROLE_CLASSES = ["staff", "platform", "recipient", "applicant", "public"];

/* The overflow row's signature: number 0 can never be a real error (the registry starts at 101).
 * Test overflow and real overflow are separate rows, like every other kind. */
const OVERFLOW = { number: 0, code: "", action: "", roleClass: "" };

export const isServerErrorNumber = (n) => Number.isInteger(n) && n >= ERROR_REPORT_MIN_NUMBER;

/* What may be stored, in the shapes the registry and the action table use. Anything else is
 * dropped to empty rather than stored: a report field is generated data, never free text. */
const cleanCode = (v) => (/^[a-z0-9_.]{1,80}$/.test(String(v ?? "")) ? String(v) : "");
const cleanAction = (v) => (/^[a-z0-9_.]{1,80}$/.test(String(v ?? "")) ? String(v) : "");
const cleanRoleClass = (v) => (ROLE_CLASSES.includes(v) ? v : "public");
const cleanIncident = (v) => (isValidIncidentCode(v) ? String(v).toUpperCase().replace(/[\s-]/g, "").replace(/(.{4})(.{4})/, "$1-$2") : "");

/* Was this error met in test activity? Read from the record's own marks, at record time:
 * a fact the caller already holds (a test applicant's session row carries is_test), the
 * action's own family (testing.* and practice.* work only on fictional material), Development
 * Mode being on, a fictional (fixture) or test account, or a test SPILL behind a recipient
 * session (cases.is_test). Anything else is real. The router passes the identifiers it already
 * holds; the two lookups run only on the error path, after the answer. */
export async function resolveTestOrigin(db, { action = "", personId = null, caseId = null, direct = false } = {}) {
  if (direct) return true;
  if (action.startsWith("testing.") || action.startsWith("practice.")) return true;
  if (await testingOn(db)) return true;
  if (personId) {
    const kind = (await db.query(`SELECT account_kind FROM people WHERE id = $1`, [personId])).rows[0];
    if (kind && (kind.account_kind === "fixture" || kind.account_kind === "test")) return true;
  }
  if (caseId) {
    const c = (await db.query(`SELECT is_test FROM cases WHERE id = $1`, [caseId])).rows[0];
    if (c && c.is_test) return true;
  }
  return false;
}

/* Fold one occurrence into its waiting row, or open the row. The caller swallows failures:
 * recording is best effort, after the answer, exactly like the audit row in noteError. */
export async function recordErrorReport(db, { number, code = "", action = "", roleClass = "public", incident = "", test = false } = {}) {
  const n = Number(number);
  if (!isServerErrorNumber(n)) return null;
  let c = cleanCode(code), a = cleanAction(action), r = cleanRoleClass(roleClass);
  /* Sealed, as in the audit log: a concern error keeps only its number. */
  if (c.startsWith("concern") || a.startsWith("concern.")) { c = ""; a = ""; r = ""; }
  const inc = cleanIncident(incident);
  return fold(db, { number: n, code: c, action: a, roleClass: r, test: !!test }, inc, true);
}

async function fold(db, sig, incident, mayOverflow) {
  /* An occurrence of a kind already waiting: count it, keep the newest incident codes. */
  const bumped = await db.query(
    `UPDATE error_reports SET
       occurrences = LEAST(occurrences + 1, $5),
       capped = capped OR (occurrences + 1 > $5),
       last_seen = NOW(),
       incidents = CASE WHEN $6 = '' THEN incidents ELSE COALESCE((
         SELECT jsonb_agg(v ORDER BY n) FROM (
           SELECT v, n FROM jsonb_array_elements(incidents || jsonb_build_array($6::text)) WITH ORDINALITY AS t(v, n)
           ORDER BY n DESC LIMIT $7
         ) recent
       ), '[]'::jsonb) END
     WHERE reported_at IS NULL AND number = $1 AND code = $2 AND action = $3 AND role_class = $4 AND is_test = $8
     RETURNING id`,
    [sig.number, sig.code, sig.action, sig.roleClass, OCCURRENCE_CAP, incident, INCIDENTS_KEPT, sig.test]);
  if (bumped.rows.length) return { id: Number(bumped.rows[0].id), created: false };

  /* A new kind: a day opens at most DAY_GROUP_CAP of them; past that, kinds fold into the
   * overflow row, so the table's growth is bounded whatever arrives. */
  if (mayOverflow && sig.number !== OVERFLOW.number) {
    const day = programTime().day;
    const opened = (await db.query(
      `SELECT COUNT(*)::int AS n FROM error_reports
        WHERE number <> 0 AND first_seen >= (($1::date)::timestamp AT TIME ZONE $2)`, [day, PROGRAM_TZ])).rows[0].n;
    if (opened >= DAY_GROUP_CAP) return fold(db, { ...OVERFLOW, test: sig.test }, incident, false);
  }
  const openedRow = await db.query(
    `INSERT INTO error_reports (number, code, action, role_class, is_test, occurrences, incidents)
     VALUES ($1, $2, $3, $4, $6, 1, CASE WHEN $5 = '' THEN '[]'::jsonb ELSE jsonb_build_array($5::text) END)
     ON CONFLICT (number, code, action, role_class, is_test) WHERE reported_at IS NULL DO NOTHING
     RETURNING id`,
    [sig.number, sig.code, sig.action, sig.roleClass, incident, sig.test]);
  if (openedRow.rows.length) return { id: Number(openedRow.rows[0].id), created: true };
  /* A concurrent occurrence opened the row first: count this one on it. */
  return fold(db, sig, incident, false);
}

/* The kinds still waiting to be reported: real kinds first, then test kinds, busiest first
 * inside each — the summary reads in that order, and every test line is marked. */
export async function pendingErrorGroups(db) {
  return (await db.query(
    `SELECT id, number, code, action, role_class, is_test, occurrences, capped, first_seen, last_seen, incidents
       FROM error_reports WHERE reported_at IS NULL
      ORDER BY is_test ASC, occurrences DESC, last_seen DESC`)).rows
    .map((r) => ({ ...r, id: Number(r.id), incidents: Array.isArray(r.incidents) ? r.incidents : [] }));
}

const ROLE_WORDS = {
  staff: "signed in as staff", platform: "signed in as a platform admin",
  recipient: "signed in as a submitter", applicant: "signed in as an applicant", public: "not signed in",
};

/* One kind in words, for the summary's list (the claim reminder's list shape: one line per
 * item). Plain words only: a template value is filled inertly by the renderer — a value is
 * never markup — so no bold markers are written here. Only generated data stands here —
 * numbers, registry names, times, references. */
export function digestLine(g) {
  const times = `${g.occurrences}${g.capped ? "+" : ""} time${g.occurrences === 1 && !g.capped ? "" : "s"}`;
  const seen = `first seen ${formatLocalShort(g.first_seen)}, last seen ${formatLocalShort(g.last_seen)}`;
  const refs = g.incidents.length ? ` References: ${g.incidents.join(", ")}.` : "";
  const mark = g.is_test ? "Test — " : "";
  if (g.number === OVERFLOW.number) {
    return `- ${mark}Other server errors — ${times}, ${seen}. More kinds arrived in one day than the summary holds apart, so they are counted together.${refs}`;
  }
  const name = `E${g.number}${g.code ? ` · ${g.code}` : ""}`;
  const where = [g.action ? `action ${g.action}` : "", ROLE_WORDS[g.role_class] || ""].filter(Boolean).join(", ");
  return `- ${mark}${name} — ${where ? `${where}: ` : ""}${times}, ${seen}.${refs}`;
}

export const digestLines = (groups) => groups.map(digestLine).join("\n");

/* Reported rows past their keeping: swept on the digest's own runs, like the bug reports'. */
export async function sweepErrorReports(db) {
  await db.query(`DELETE FROM error_reports WHERE reported_at IS NOT NULL AND reported_at < NOW() - ($1 * INTERVAL '1 day')`, [KEEP_DAYS]);
}

/* THE MORNING SUMMARY (a worker task, domain/worker.mjs › errorReports): at the morning hour,
 * one email to each person who runs Operations (the alerts' audience: ops.health), carrying
 * every kind that has happened since the last summary — and no email on a quiet day. The kinds
 * are stamped reported only once the emails are queued; if nobody holds Operations, the kinds
 * wait rather than being marked told to no one. The whole pass is the task's one transaction
 * (runAll), so the queueing and the stamping stand or fall together; the dedupe key also holds
 * the day, so a second run the same day can never send a second copy. */
export async function errorDigest(db, now = new Date()) {
  const { day, due } = await morning(db, now);
  if (!due) return { skipped: "before the morning hour" };
  await sweepErrorReports(db);
  const groups = await pendingErrorGroups(db);
  if (!groups.length) return { sent: 0 };
  const audience = await operationsAudience(db);
  if (!audience.length) return { sent: 0, waiting: groups.length };
  const origin = await siteOrigin(db);
  const total = groups.reduce((s, g) => s + g.occurrences, 0);
  const anyCapped = groups.some((g) => g.capped);
  const lines = digestLines(groups);
  let sent = 0;
  for (const id of audience) {
    const principal = await loadPrincipal(db, id);
    if (!principal || !principal.has("portal.access")) continue;
    const r = await enqueue(db, {
      kind: "error_digest", dedupeKey: `error_digest:${id}:${day}`, recipient: { kind: "person", ref: id },
      vars: { first_name: String(principal.name || "").split(/\s+/)[0], error_count: `${total}${anyCapped ? "+" : ""}`,
        error_lines: lines, portal_link: `${origin}/portal/#/ops` },
      data: { kinds: groups.map((g) => g.number) },
    });
    if (r.created) sent++;
  }
  /* The kinds are stamped reported only when a summary actually went out in this run. The
   * dedupe key holds one email per person per day, so kinds that arrive after the day's
   * summary has gone are NOT stamped: they wait, and the next day's summary carries them. */
  if (!sent) return { sent: 0, waiting: groups.length };
  await db.query(`UPDATE error_reports SET reported_at = NOW() WHERE reported_at IS NULL AND id = ANY($1)`,
    [groups.map((g) => g.id)]);
  return { sent, kinds: groups.length };
}
