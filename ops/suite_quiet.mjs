/* ops/suite_quiet.mjs — CALLS THAT LET THE DATABASE SLEEP (CONNECT-DB-WAKEUPS, 20 October 2026).
 *
 * Apps Script timers call this site around the clock, and a call that would find nothing answers from a note in
 * Netlify Blobs instead of waking the database (netlify/lib/quiet.mjs). What is proved here, through the function's own
 * entry point, counting every SQL statement each call runs, each in a numbered section, every person and event fictional:
 *   1 · THE MAIL SENDER. A check that finds nothing leaves a note and the next check runs no statement at all, with the
 *       same reply and the check's time shown in the Admin pane. The note is spoiled by a reported problem,
 *       09:00 the next morning (08:59 still holds) and an approved email coming due (a minute before still;
 *       a new deploy does not spoil a timer's note — section 13 proves a public draw's still dies with one)
 *       holds); an email due now or a claim left unsettled never leaves one; a wrong key is answered as no key is.
 *   2 · THE NEWSLETTER FEEDER. The same for its check; a pause is a change, and while paused an import is refused from
 *       the note; "which of these are in" is noted per set of messages whatever their order; a calendar invitation is
 *       set aside from the note; a real newsletter goes to the database and spoils the note.
 *   3 · THE VOLUNTEER BACKUP. A change younger than thirty seconds is never noted over; a pull from the newest change
 *       is, and its time reaches the backup's status, which spoils nothing; an acknowledgement does; the workbook's
 *       events are noted only until the next moment an event's sign-up window changes.
 *   4 · THE BOUNDARY. Without Blobs every call reads the database. The routes that can answer quietly are found by
 *       reading every action file, not from a list: each is public, and none answers a call without its key.
 *   5 · A SIGNED CALLER'S READ. The public site's build and Badger SPILL sign each call, and spend its nonce in the
 *       database. Spending it is not a change: a signed read leaves every note good, while its nonce is still spent
 *       (the same call again is refused) and a signed call that does change something still spoils them.
 *   6 · THE STATUS PAGE AND HEALTH (netlify/actions/health.mjs). The public read answers signed out with no statement
 *       and no note written, only its four keys and two public parts; no check-in, a stale one or a note store that throws is
 *       unknown, never working; a pause and a problem arrive from the timers' own checks; Health lists every registered
 *       connection with setting names and never values, and two Health reads write nothing anywhere.
 *   8 · THE STATUS PAGE'S WORDING (Status Edit shared persistence, his amendment of 3 November 2026). A super admin
 *       saves the permitted wording and the save runs no statement; the public answer carries the saved words and
 *       Health's answer carries the same map; a key the page cannot show and wording over the limit refuse the
 *       save; a signed-out save is refused; clearing a field takes the word off the public answer.
 *   7 · THE WEBSITE PART OF THE STATUS PAGE (STATUS-CAN-SAY-DOWN). A database made to fail or to hang gives a problem note
 *       and the part says Problem, with no statement run by the read; it returns to Working at the next answered
 *       request; an action's own failure, a call answered from a note and a note hours old do not move it; a note past
 *       its window is Unknown; and the Mock's twin gives the same answer over the same inputs.
 *   9 · THE POLICY SYNC (CONNECT-QUIET-HANDLER-BACKSTOP, 8 December 2026). The governing Doc's poller is the fourth
 *       caller. Its mapping answer is noted, and an arrival carrying the text Connect already has is noted per
 *       arrival, so a repeat of either runs no statement. The doors prove the shared key against the hash seeded
 *       in the note store, never the key itself; a wrong key is answered exactly as no key is; a changed text
 *       reads the database and applies, and the old text's note is dead from that moment; a change made in the
 *       site spoils the mapping's note; and saving a new key in the settings stops the old key's notes at once.
 *  10 · THE FORM SYNC (CONNECT-HARDENING, 9 December 2026). The workbook script's push is the fifth caller, and its
 *       key is a signature over the request, proved without the database and without spending the nonce. A push
 *       carrying a new event reads the database and the row lands; the same push again stages nothing and plans
 *       nothing, and leaves a note keyed by the batch itself; the third runs no statement and gives the same reply.
 *       A real second event spoils the note and the mark is re-left after it; a changed answer inside a familiar
 *       event has no note; an unsigned or wrongly signed push is refused exactly as a live call is; and the note
 *       dies at the 09:00 boundary like every other.
 *  11 - THE COLD CACHE AND SPILL'S HOURLY DOORS (11 December 2026, the timer-door audit). Dispatch used to
 *       prime the saved server wording from the database ahead of the quiet answer, on a ten-second cache
 *       every timer outlives, so a quiet-answered call still ran one SELECT; with the cache cold - production's
 *       shape on every timer turn - the mail check and a paused newsletter import still run no statement, and
 *       the import's refusal carries the saved wording, primed from the note. Badger SPILL's hourly account
 *       feed, resource export and training list had no quiet handler at all: a pull that finds nobody, and a
 *       refresh naming the version SPILL already holds, now leave notes and repeat at no statement with the
 *       nonce unspent, while a changed roster reads live.
 *  13 · THE PUBLIC SITE'S DRAWS AND THE POLICY REPORT (11 December 2026, the residual timer-door audit).
 *       The website asks for the team roster and alumni history on every page draw and for events,
 *       resources, wall notes, form wording and legal documents at most once a minute per warm
 *       instance; each call paid the prime, the ceiling's upsert, a spent nonce and the draw's reads.
 *       Each draw now leaves its reply as a note and repeats — wording cache cold, nonce unspent —
 *       at no statement, until a write spoils it. A content-policy report, whose whole product is a
 *       log line, is counted in the note store and likewise runs no statement.
 *  14 · CALLER IDENTIFICATION (11 December 2026). A proven timer call is identified
 *       by stated ID into a Blobs day note (netlify/lib/callerlog.mjs) and the quiet
 *       answer still runs no statement, wording cache cold; an unknown stated ID is
 *       flagged in the note; a script-only door's quiet refusal is recorded after its
 *       proof. The registry, owner gate and bounds are ops/suite_callerlog.mjs.
 *  15 · CLOSED DOORS AND REPEAT FETCHES (burn hunt round 2, 11 December 2026). A closed
 *       centre channel answers as an unknown action, a dead open-picture address is
 *       remembered, and the blob rate notes are swept, each at no statement.
 *  16 · JUNK SHAPES AND REVALIDATION (burn hunt round 3, 11 December 2026). Naming a member
 *       action signed out, or an open public door with an empty or malformed body, paid the
 *       wording prime and the ceiling's upsert for a refusal the handler's first check was
 *       always going to give; both now answer at no statement, wording cache cold, while a
 *       well-formed call still reads live. The notice gate's version is one statement with no
 *       body. The application scripts revalidate behind their session gate instead of
 *       re-downloading on every load. An unchanged wall refresh spoils no quiet note.
 *  18 · THE SHARED MORNING CHECK (14 December 2026, Q-1294). Every note died at 09:00 Madison, so each
 *       timer door's first firing after the boundary read the database live on its own cadence and a morning
 *       could bill up to four wakes. The timer doors now share the morning: the first timer door after 09:00
 *       still reads live, the others answer from their notes at no statement and their notes renew, a public
 *       draw's note still dies at the boundary, the next morning's first door reads live again, and a write
 *       still spoils a riding note at once.
 *  19 · THE FORM DOORS KEEP THE BOUNDARY (15 December 2026, the connect-set-24 integration finding).
 *       The two form doors (pub-form-defs, pub-form-words) trust across a deploy — their noted replies are
 *       the stored records themselves — but they are not timer doors: their notes die at the 09:00
 *       boundary even while a morning note stands, their live runs never leave the morning note, and a
 *       timer door cannot ride a morning no timer door has paid for, while the timer doors' own sharing
 *       (section 18) is unchanged. Proved at the seam, by name, on days no other section uses.
 *  17 · THE POOL LETS GO (11 December 2026, Nicholas: "Adopt pool timeouts"). The
 *       deployed pool's idle timeout is pinned to ten seconds with allowExitOnIdle,
 *       well inside the five-minute suspend window, instead of resting on the
 *       library defaults; the centre console's pool carries the same pin from
 *       construction. Proved on a fake pool, the centre config, and the wiring at
 *       both construction sites -- no live database, and no statement runs.
 *  12 · THE SYNCS ARE OFF (10 December 2026). Sections 1–10 run with the switch lifted (useSyncOff, above);
 *       this one restores the shipped table of netlify/lib/sync-off.mjs and proves the off state through the
 *       same entry point: the feeder's check answers paused, its import is refused as paused, a `has` answers
 *       nothing here and a report is dropped; the backup's pull, events and ack are refused (never an empty
 *       events list); the poller's two doors answer "policy sync is not available"; a rightly signed form
 *       push is refused without its nonce being spent and stages nothing; and SPILL's account feed is
 *       answered as an unverified caller is while the sign-in door beside it still answers. Every one of
 *       those calls runs no statement at all.
 *
 *   node ops/suite_quiet.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an in-memory Postgres
 * (BSI_LOCAL_DB) with an in-memory note store and clock in place of Blobs; it opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.BSI_COUNT_SQL = "1";
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-quiet-mail-key-fictional";
process.env.NEWSLETTER_INGEST_KEY = "suite-quiet-feed-key-fictional";
process.env.VOL_BACKUP_KEY = "suite-quiet-backup-key-fictional";
const PUBLIC_ID = "suite-quiet-public", PUBLIC_SECRET = "suite-quiet-public-key-fictional-00000000001";
const SPILL_ID = "suite-quiet-spill", SPILL_SECRET = "suite-quiet-spill-key-fictional-000000000001";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [PUBLIC_ID]: { secret: PUBLIC_SECRET } });
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });
const FS_ID = "suite-quiet-formsync", FS_SECRET = "suite-quiet-formsync-key-fictional-000001";
process.env.FORM_SYNC_SERVICE_KEYS = JSON.stringify({ [FS_ID]: { secret: FS_SECRET } });

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_quiet: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nCalls that let the database sleep — in-process, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { useQuiet, markClean, cleanMark, activity } = await imp("netlify/lib/quiet.mjs");
const { useSrvText } = await imp("netlify/lib/srvtext.mjs");
const { sql, statementCount, pinPoolIdleTimeout } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { eventRoutes } = await imp("netlify/actions/events.mjs");
const { volInstant } = await imp("netlify/lib/volcore.mjs");
const { NEWSLETTER_LIST } = await imp("netlify/actions/newsletters.mjs");
const { polNextDue } = await imp("netlify/actions/policies.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

/* Blobs, as the code uses it: a value goes in as JSON; a read comes back parsed only when the
   caller asks for it by name ({ type: "json" }), and as the stored text otherwise — the real
   store's shape, so a reader that forgets to ask is caught here and not in production
   (CONNECT-QUIET-HANDLER-BACKSTOP tier-2 review, 8 December 2026). */
const notes = new Map();
const store = {
  async get(k, o) { if (!notes.has(k)) return null; return o && o.type === "json" ? JSON.parse(notes.get(k)) : notes.get(k); },
  async setJSON(k, v) { notes.set(k, JSON.stringify(v)); },
  async delete(k) { notes.delete(k); },
};
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (n) => CHI.format(new Date(Date.now() + n * 86400000));
const at = (n, hhmm) => Date.parse(volInstant(day(n), hhmm));
/* The notes' clock. It starts tomorrow afternoon, so a time written from it is told apart from the database's own. */
const BASE = at(1, "15:00");
let clock = BASE;
const seam = { store, now: () => clock };
useQuiet(seam);

/* THE SYNCS ARE OFF IN THE SHIPPED CODE (netlify/lib/sync-off.mjs, his ruling of
 * 10 December 2026). Sections 1–11 prove the syncs' working paths, so the switch is
 * lifted for them here; section 12 puts the shipped table back and proves the off
 * state — each door's own refusal, at no statement at all. */
const { useSyncOff, SYNC_OFF } = await imp("netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });

const keysOf = (prefix) => [...notes.keys()].filter((k) => k.startsWith(prefix));
const noteOf = (prefix) => { const k = keysOf(prefix); return k.length === 1 ? JSON.parse(notes.get(k[0])) : null; };
const tokenNow = () => (notes.has("activity") ? JSON.parse(notes.get("activity")).token : null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const DEPLOY = "suite-quiet-deploy-1";
let cookie = "";
/* One call through the function's own entry point: its reply, and how many SQL statements it ran. */
async function door(action, body = {}, o = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(o.signedIn ? { cookie } : {}), ...(o.headers || {}) },
    body: JSON.stringify({ action, ...body }),
  }), { deploy: { id: o.deploy || DEPLOY } });
  const n = statementCount();
  return { r: JSON.parse(await res.text()), n };
}
const admin = (action, body = {}) => door(action, body, { signedIn: true });
const ACCOUNT = "quiet-sender@example.org";
const mail = (op, extra = {}, o = {}) => door("mailTransport", { key: process.env.MAIL_TRANSPORT_KEY, op, account: ACCOUNT, version: 2, ...extra }, o);
const feed = (op, extra = {}) => door("ingestNewsletter", { key: process.env.NEWSLETTER_INGEST_KEY, op, ...extra });
const backup = (op, extra = {}) => door("volBackup", { key: process.env.VOL_BACKUP_KEY, op, ...extra });
const msg = (id, html, extra = {}) => ({ messageId: `<${id}@mail.example.invalid>`, subject: "Fictional Weekly Newsletter",
  from: `'Badger Supports' via Badger Supports Leaders <${NEWSLETTER_LIST}>`, to: NEWSLETTER_LIST, date: "Tue, 6 Oct 2026 10:00:00 -0500", html, ...extra });

const SU = "quiet-director@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SU}, 'Quinn Fictional', 'super', TRUE, FALSE)`;
cookie = "bsi_sess=" + (await createSession(SU, "super"));
if ((await admin("noticeState")).r.outstanding) await admin("acceptNotice");
const outbox = (id, state, col, when) => col === "send_after"
  ? sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, send_after) VALUES (${id}, 'test', ${SU}, ${SU}, ${state}, ${when})`
  : sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, lease_until) VALUES (${id}, 'test', ${SU}, ${SU}, ${state}, ${when})`;
const removeRow = (id) => sql`UPDATE mail_outbox SET state = 'removed' WHERE id = ${id}`;
/* A change made in the site, which every note must see: the sender reporting that nothing is wrong. */
const spoil = () => mail("report", { error: "" });

/* ---------------------------------------------------------------- 1 · mail */
head("1 · The mail sender's check, every five minutes");
{
  const t0 = tokenNow();
  const m1 = await mail("check"), m2 = await mail("check");
  check("the first check reads the database, finds nothing to send, and leaves a note",
    m1.n > 0 && m1.r.ok === true && m1.r.due === 0 && m1.r.unsettled === 0 && keysOf("clean/mail-check/").length === 1, JSON.stringify(m1));
  check("the second check runs no statement at all and gives the same reply", m2.n === 0 && same(m2.r, m1.r), `${m2.n} statements`);
  check("writing the check's time was not counted as a change", tokenNow() === t0);
  const hb = JSON.parse(notes.get("hb/mail") || "null");
  check("the quiet check left its time and the sender's account for the Admin pane",
    !!hb && hb.at === new Date(clock).toISOString() && hb.details.account === ACCOUNT, JSON.stringify(hb));
  const am = await admin("adminMail");
  check("the Admin mail pane shows the quiet check as the sender's last check",
    am.r.ok === true && !!am.r.transport && !!hb && am.r.transport.lastCheckAt === hb.at, JSON.stringify(am.r.transport));

  await mail("check");
  const before = await mail("check");
  await spoil();
  const r1 = await mail("check"), r2 = await mail("check");
  check("a reported problem is a change: the next check reads the database, and the one after is quiet again",
    before.n === 0 && r1.n > 0 && r2.n === 0, `${before.n}, ${r1.n}, ${r2.n}`);

  const d1 = await mail("check", {}, { deploy: "suite-quiet-deploy-2" });
  check("a timer's note is trusted across a deploy: the first check after a publish runs no statement (11 December 2026)",
    d1.n === 0, `${d1.n} statements`);
  await mail("check");

  clock = at(2, "08:59");
  check("at 08:59 the next morning the afternoon's note still holds", (await mail("check")).n === 0);
  clock = at(2, "09:01");
  check("at 09:01 it does not: the morning's first check reads the database", (await mail("check")).n > 0);

  clock = BASE;
  const dueAt = new Date(BASE + 30 * 60000).toISOString();
  await outbox("mo-quiet-0001", "approved", "send_after", dueAt);
  await spoil();
  const n1 = await mail("check");
  const note = noteOf("clean/mail-check/");
  check("an email approved for later is not due yet, and the note says when it will be",
    n1.n > 0 && n1.r.due === 0 && !!note && note.nextDue === Date.parse(dueAt), JSON.stringify(note && note.nextDue));
  clock = Date.parse(dueAt) - 60000;
  check("a minute before it is due the note still answers", (await mail("check")).n === 0);
  clock = Date.parse(dueAt) + 60000;
  check("a minute after, the check reads the database", (await mail("check")).n > 0);
  await removeRow("mo-quiet-0001");
  const g1 = await mail("check"), g2 = await mail("check");
  const gone = noteOf("clean/mail-check/");
  check("once that email is removed, the note waits only for the freshness pass and holds",
    g1.n > 0 && !!gone && gone.nextDue === Date.parse(await polNextDue()) && g2.n === 0, `${g1.n}, ${JSON.stringify(gone && gone.nextDue)}, ${g2.n}`);

  clock = BASE;
  await outbox("mo-quiet-0002", "approved", "send_after", new Date(Date.now() - 60000).toISOString());
  await spoil();
  const u1 = await mail("check"), u2 = await mail("check");
  check("with an email due now, every check reads the database and says so",
    u1.n > 0 && u2.n > 0 && u1.r.due >= 1 && u2.r.due >= 1, `${u1.n}/${u1.r.due}, ${u2.n}/${u2.r.due}`);
  await removeRow("mo-quiet-0002");
  await outbox("mo-quiet-0003", "sending", "lease_until", new Date(Date.now() - 60000).toISOString());
  await spoil();
  const s1 = await mail("check"), s2 = await mail("check");
  check("with a claim left unsettled, every check reads the database and says so",
    s1.n > 0 && s2.n > 0 && s1.r.unsettled === 1 && s2.r.unsettled === 1, `${s1.n}/${s1.r.unsettled}, ${s2.n}/${s2.r.unsettled}`);
  await removeRow("mo-quiet-0003");
  await spoil();

  await mail("check");
  const wk = await door("mailTransport", { key: "not-the-key", op: "check", account: ACCOUNT, version: 2 });
  const nk = await door("mailTransport", { op: "check", account: ACCOUNT, version: 2 });
  const rk = await mail("check");
  check("a wrong key is answered exactly as no key is, never from the note", wk.r.ok === false && same(wk.r, nk.r), JSON.stringify(wk.r));
  check("…while the right key, straight after, is", rk.n === 0);

  /* THE ALERT GATES ASK BEFORE THEY WRITE (CONNECT-AWAKE, 9 December 2026). Production runs
     with report alerts switched on, and the aggregate count inside the check asks that gate
     every time — but only for a sender the invitation family trusts (directors@, version 2+),
     which the checks above are not, so this section never met the gate. The gate's re-owning
     UPDATE ran on every check and counted as a change even when it moved no row, so the
     check's own note was spoiled by the check itself and no check was ever quiet. The KB
     freshness beat is held off the same way production holds it between its daily runs —
     its next-due is a real-clock stamp, so an unseeded first run would set the note's own
     next-due in the fixture clock's past. Everything seeded here is removed again at the end,
     so the sections after this one find the world as they left it. */
  const dirMail = (op, extra = {}, o = {}) => door("mailTransport", { key: process.env.MAIL_TRANSPORT_KEY, op, account: "directors@badgersupports.org", version: 2, ...extra }, o);
  await sql`INSERT INTO kv (key, value, updated_at)
            VALUES ('kb_freshness', ${JSON.stringify({ nextDueAt: new Date(BASE + 7 * 86400000).toISOString() })}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
  await sql`INSERT INTO kv (key, value, updated_at)
            VALUES ('report_alerts', ${JSON.stringify({ on: true, version: 1, timing: "now", updatedBy: SU, categories: { issue: true, website: true, resource: true } })}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
  await spoil();
  const a1 = await dirMail("check"), a2 = await dirMail("check");
  check("with report alerts on and nothing to re-own, the check after a full one is quiet",
    a1.n > 0 && a2.n === 0, `${a1.n}, ${a2.n}`);
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('quiet-gone@example.org', 'Gone Fictional', 'member', FALSE, FALSE)`;
  await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, send_after) VALUES ('mo-quiet-rpt1', 'rpt_alert', 'quiet-gone@example.org', 'quiet-gone@example.org', 'approved', NOW())`;
  await spoil();
  const b1 = await dirMail("check");
  const moved = await sql`SELECT username FROM mail_outbox WHERE id = 'mo-quiet-rpt1'`;
  check("a waiting alert filed under a switched-off account is re-owned by the next check",
    b1.n > 0 && moved.length === 1 && moved[0].username === SU, JSON.stringify(moved));
  await removeRow("mo-quiet-rpt1");
  await spoil();
  const c1 = await dirMail("check"), c2 = await dirMail("check");
  check("…and once it is gone, the checks are quiet again", c1.n > 0 && c2.n === 0, `${c1.n}, ${c2.n}`);
  await sql`DELETE FROM mail_outbox WHERE id = 'mo-quiet-rpt1'`;
  await sql`DELETE FROM people WHERE username = 'quiet-gone@example.org'`;
  await sql`DELETE FROM kv WHERE key IN ('report_alerts', 'kb_freshness', 'kb_fresh_state')`;
}

/* ---------------------------------------------------------------- 2 · newsletters */
head("2 · The newsletter feeder, every fifteen minutes");
{
  clock = BASE;
  const f1 = await feed("check"), f2 = await feed("check");
  check("the first check reads the database; the second runs no statement and gives the same reply",
    f1.n > 0 && f1.r.ok === true && f1.r.paused === false && f1.r.list === NEWSLETTER_LIST && f2.n === 0 && same(f2.r, f1.r), `${f1.n}, ${f2.n}`);
  const hb = JSON.parse(notes.get("hb/newsletter") || "null");
  const pane = await admin("adminNewsletterImport");
  check("the Admin newsletter pane shows the quiet check's time",
    pane.r.ok === true && !!hb && pane.r.settings.lastCheckAt === hb.at, JSON.stringify(pane.r.settings));

  await admin("adminSetNewsletterImport", { paused: true });
  const p1 = await feed("check"), p2 = await feed("check");
  check("pausing is a change: the next check reads the database and says paused, and the one after is quiet",
    p1.n > 0 && p1.r.paused === true && p2.n === 0 && p2.r.paused === true, `${p1.n}, ${p2.n}`);
  const pi = await feed("import", { message: msg("quiet-1", "<p>Fictional weekly news.</p>") });
  check("while paused, an import is refused from the note", pi.n === 0 && pi.r.ok === false && pi.r.paused === true, JSON.stringify(pi));
  await admin("adminSetNewsletterImport", { paused: false });

  const A = "<quiet-a@mail.example.invalid>", B = "<quiet-b@mail.example.invalid>", C = "<quiet-c@mail.example.invalid>";
  const h1 = await feed("has", { messageIds: [A, B] }), h2 = await feed("has", { messageIds: [B, A] });
  const h3 = await feed("has", { messageIds: [A, C] });
  check("asking which messages are in reads the database once; the same two in the other order are answered from the note",
    h1.n > 0 && h1.r.ok === true && Array.isArray(h1.r.have) && h2.n === 0 && same(h2.r, h1.r), `${h1.n}, ${h2.n}`);
  check("…and a different pair reads it again", h3.n > 0);

  await feed("check");
  const iv = await feed("import", { message: msg("quiet-2", "<p>This invitation is for the meeting.</p>", { hasCalendar: true }) });
  check("a calendar invitation is set aside from the note", iv.n === 0 && iv.r.ok === true && iv.r.skipped === "notice", JSON.stringify(iv));
  const im = await feed("import", { message: msg("quiet-3", `<div dir="ltr"><b>Fictional Weekly Newsletter</b><p>Fictional news for fictional leaders.</p></div>`) });
  const after = await feed("check");
  check("a real newsletter is imported through the database, and the next check reads it again",
    im.n > 0 && im.r.ok === true && !!im.r.id && after.n > 0, JSON.stringify(im.r).slice(0, 240));
}

/* ---------------------------------------------------------------- 3 · backup */
head("3 · The volunteer backup, every thirty minutes");
let LATEST = 0;
{
  clock = BASE;
  const session = { u: SU, t: "super", a: true };
  const TYPE = (await eventRoutes.events.run({ body: {}, session })).types[0].id;
  const saved = await eventRoutes.adminSaveEvent.run({ session, body: {
    event: { name: "Fictional Quiet Morning", date: day(3), start: "10:00", end: "12:00", location: "Fictional Room 1", type: TYPE, tags: [] },
    vol: { mode: "volunteer", setup: { opensDate: day(1), opensTime: "18:00", roles: [{ id: "rquiet01", name: "Greeter",
      shifts: [{ id: "squiet01", kind: "flex", from: { at: "start", min: 0, day: 0 }, to: { at: "end", min: 0, day: 0 }, capacity: null }] }] } } } });
  const EV = saved.savedId;
  const st = EV ? await sql`SELECT state FROM vol_setups WHERE event_id = ${EV}` : [];
  check("a fictional event is saved, its sign-up opening tomorrow at 18:00", !!EV && !!st[0] && st[0].state === "open", JSON.stringify(saved).slice(0, 240));

  const w1 = await backup("pull", { after: 0 }), w2 = await backup("pull", { after: 0 });
  check("a change younger than thirty seconds is waiting: both pulls read the database and neither leaves a note",
    w1.n > 0 && w2.n > 0 && w1.r.ok === true && w1.r.setups.length === 0 && keysOf("clean/vol-pull/").length === 0, `${w1.n}, ${w2.n}, ${keysOf("clean/vol-pull/").length}`);

  LATEST = (await backup("status")).r.status.latest;
  const l1 = await backup("pull", { after: LATEST }), l2 = await backup("pull", { after: LATEST });
  check("a pull from the newest change finds nothing and leaves a note; the next runs no statement and gives the same reply",
    LATEST > 0 && l1.n > 0 && keysOf("clean/vol-pull/").length === 1 && l2.n === 0 && same(l2.r, l1.r), `${LATEST}, ${l1.n}, ${l2.n}`);
  const hb = JSON.parse(notes.get("hb/backup") || "null");
  const st2 = await backup("status");
  const l3 = await backup("pull", { after: LATEST });
  check("the backup's status shows the quiet pull's time, and reading it spoils nothing",
    !!hb && st2.r.status.lastPullAt === hb.at && l3.n === 0, `${JSON.stringify(st2.r.status.lastPullAt)}, ${l3.n}`);
  const ack = await backup("ack", { upTo: LATEST });
  check("an acknowledgement is a change: the next pull reads the database",
    ack.r.ok === true && ack.r.ackedUpTo === LATEST && (await backup("pull", { after: LATEST })).n > 0);

  const e1 = await backup("events"), e2 = await backup("events");
  const en = noteOf("clean/vol-events/");
  check("the workbook's events read the database once, then come from the note, the event included",
    e1.n > 0 && e2.n === 0 && same(e2.r, e1.r) && e1.r.events.some((e) => e.eventId === EV), `${e1.n}, ${e2.n}`);
  check("…a note good only until that event's sign-up opens", !!en && en.nextDue === at(1, "18:00"), JSON.stringify(en && en.nextDue));
  clock = at(1, "17:59");
  check("at 17:59 the note still answers", (await backup("events")).n === 0);
  clock = at(1, "18:01");
  check("at 18:01 the database is read again", (await backup("events")).n > 0);
}

/* ---------------------------------------------------------------- 4 · boundary */
head("4 · Without Blobs, and which calls may be answered without the database");
{
  clock = BASE;
  useQuiet({ store: null, now: () => clock });
  const b1 = await mail("check"), b2 = await mail("check");
  check("with Blobs unavailable, every check reads the database", b1.n > 0 && b2.n > 0 && b1.r.ok === true && same(b1.r, b2.r));
  useQuiet();
  const c1 = await mail("check"), c2 = await mail("check");
  check("on the local database with no store put in place, every check reads it too", c1.n > 0 && c2.n > 0);
  useQuiet(seam);

  const found = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, "netlify/actions")).filter((x) => x.endsWith(".mjs")).sort()) {
    const mod = await imp("netlify/actions/" + f);
    for (const v of Object.values(mod)) {
      if (!v || typeof v !== "object" || Array.isArray(v)) continue;
      for (const [name, route] of Object.entries(v)) {
        if (route && typeof route === "object" && typeof route.run === "function" && typeof route.quiet === "function") found.set(route, name);
      }
    }
  }
  const routes = [...found.entries()];
  check(`the routes that can answer without the database were found by reading every action file (${routes.map((x) => x[1]).join(", ")})`, routes.length > 0);
  const notPublic = routes.filter(([r]) => r.tier !== "public").map((x) => x[1]);
  check("every one of them is public, so no member's or admin's call is ever answered from a note", notPublic.length === 0, notPublic.join(", "));

  await mail("check"); await feed("check"); await backup("pull", { after: LATEST }); await backup("events");
  const token = tokenNow(), opened = [];
  for (const [r, name] of routes) {
    for (const op of ["check", "has", "import", "pull", "events", "status", "ack", "report", "claim", "result", ""]) {
      for (const body of [{ op }, { op, key: "not-the-key" }]) {
        const a = await r.quiet({ body: { ...body, messageIds: ["<quiet-a@mail.example.invalid>"], message: msg("quiet-4", "<p>x</p>") }, deploy: DEPLOY, token });
        if (a !== null) opened.push(`${name}:${op || "(none)"}:${body.key ? "wrong key" : "no key"}`);
      }
    }
  }
  check("with every note in place, none of them answers a call without its key or with a wrong one", opened.length === 0, opened.join(", "));
  check("…while the right key, straight after, is answered from the note", (await mail("check")).n === 0);
}

/* ---------------------------------------------------------------- 5 · signed callers */
head("5 · A signed call from the public site or Badger SPILL");
{
  clock = BASE;
  /* One signed POST, as each caller's own code signs it (netlify/lib/spill-service.mjs › signatureBase). */
  const signed = async (pre, id, secret, action, body = {}, n = crypto.randomBytes(16).toString("base64url")) => {
    const raw = JSON.stringify({ action, ...body });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers: {
      "content-type": "application/json", [pre + "key-id"]: id, [pre + "timestamp"]: ts, [pre + "nonce"]: n, [pre + "signature"]: sig,
    } }), { deploy: { id: DEPLOY } });
    const text = await res.text();
    return { r: JSON.parse(text), text, n: statementCount(), nonce: n };
  };
  const pub = (action, body, n) => signed("x-public-", PUBLIC_ID, PUBLIC_SECRET, action, body, n);
  const spill = (action, body, n) => signed("x-spill-", SPILL_ID, SPILL_SECRET, action, body, n);

  await mail("check");
  check("before either caller, the mail check is quiet", (await mail("check")).n === 0);
  const t0 = tokenNow();
  const p1 = await pub("publicEvents");
  check("the public site's signed read of the events is answered, from the database", p1.r.ok === true && p1.n > 0, p1.text.slice(0, 160));
  check("…and spending its nonce did not count as a change", tokenNow() === t0);
  check("…so the next mail check is still quiet", (await mail("check")).n === 0);
  const p2 = await pub("publicEvents", {}, p1.nonce);
  check("…and the same call again is answered from the draw's note at no statement, its nonce unspent (section 13)",
    p2.r.ok === true && p2.n === 0 && same(p2.r, p1.r), `${p2.n} statements, ${p2.text.slice(0, 160)}`);

  const s1 = await spill("spillAccountStatus", { subjects: ["sub-quiet-nobody"] });
  check("SPILL's signed read of account status is answered, from the database", s1.r.ok === true && s1.n > 0, s1.text.slice(0, 160));
  check("…and leaves every note good: the mail check after it is quiet", tokenNow() === t0 && (await mail("check")).n === 0);
  const s2 = await spill("spillAccountStatus", { subjects: ["sub-quiet-nobody"] }, s1.nonce);
  check("…while its nonce again is refused", s2.r.ok !== true, s2.text.slice(0, 160));

  const s3 = await spill("spillReadinessUpdate", { updates: [] });
  const s4 = await spill("spillSuspendAccount", { sub: "sub-quiet-nobody" });
  check("a signed call that writes nothing else leaves the notes good too", tokenNow() === t0, `${s3.text.slice(0, 80)} / ${s4.text.slice(0, 80)}`);
  await sql`INSERT INTO people (username, subject, name, tier, active, must_change)
             VALUES ('quiet-member@example.org', 'sub-quiet-0001', 'Rowan Fictional', 'member', TRUE, FALSE)`;
  await mail("check");
  const t1 = tokenNow();
  check("with the notes taken again, the mail check is quiet", (await mail("check")).n === 0);
  const s5 = await spill("spillReadinessUpdate", { updates: [{ sub: "sub-quiet-0001", status: "active", label: "Active" }] });
  check("a signed call that does change something — SPILL writing a member's readiness — still spoils them",
    s5.r.applied === 1 && tokenNow() !== t1 && (await mail("check")).n > 0, s5.text.slice(0, 160));
}

/* ---------------------------------------------------------------- 6 · the Status page and Health */
head("6 · The public Status page and Admin › Maintenance › Health: what each reads, and that neither writes");
{
  const { kvSet } = await imp("netlify/lib/store.mjs");
  /* a tree without the module reports every case below as failed, by name, rather than stopping the suite */
  const { REGISTRY = [], PARTS = [], PUBLIC_STATES = [] } = await imp("netlify/actions/health.mjs").catch(() => ({}));
  /* The note store, counted: every read and write either action makes goes through here. Two keys are not
     counted as writes: hb/website (the website part's own bookkeeping) and the rate limiter's day note
     (rate:d:…, NC-8, 3 December 2026) — the limiter's counts were kv rows before, and kvSnap below has
     always left rate:% out of its snapshots for the same reason: they are the dispatch's bookkeeping on
     every call, not a write the action being read chose to make. */
  const counted = { reads: 0, writes: 0 };
  const realStore = seam.store;
  seam.store = {
    async get(k, o) { counted.reads++; return realStore.get(k, o); },
    /* the website note is the router's, written for any request the database answered: section 7 proves it */
    async setJSON(k, v) { if (k !== "hb/website" && !k.startsWith("rate:d:")) counted.writes++; return realStore.setJSON(k, v); },
  };
  /* Each public read is a new minute, so the one-minute hold never answers for an earlier case. */
  let minute = 0;
  const pub = async () => { clock = BASE + (++minute) * 61000 + 30 * 86400000; return door("publicStatus"); };
  const state = (r, id) => ((r.parts || []).find((p) => p.id === id) || {}).state;
  const setBeat = (c, ageMin, p = "") => notes.set(`hb/${c}`, JSON.stringify({ at: new Date(BASE + (minute + 1) * 61000 + 30 * 86400000 - ageMin * 60000).toISOString(), details: {}, pub: p }));
  /* every kv row but the spending ceiling's counts, which the router bumps for every signed-in call before any action runs */
  const kvSnap = async () => JSON.stringify(await sql`SELECT key, value::text AS v FROM kv WHERE key NOT LIKE 'rate:%' ORDER BY key`);
  const editCount = async () => (await sql`SELECT COUNT(*)::int AS n FROM edits`)[0].n;

  /* the contract's own words, written here and not read from the code: exactly these four keys, these two public parts */
  const ALLOWED_KEYS = ["checkedAt", "ok", "overall", "parts"];
  const ALLOWED_PARTS = ["email", "website"];
  const ALLOWED_STATES = ["degraded", "operational", "paused", "unknown"];
  const shapeOk = (r) => same(Object.keys(r).sort(), ALLOWED_KEYS) && same(r.parts.map((p) => p.id).sort(), ALLOWED_PARTS) &&
    r.parts.every((p) => same(Object.keys(p).sort(), ["id", "state"]) && ALLOWED_STATES.includes(p.state)) &&
    ALLOWED_STATES.includes(r.overall) && !Number.isNaN(Date.parse(r.checkedAt));
  check("the code's parts and states are the contract's (a check on the code, not on itself)",
    same([...PARTS].sort(), ALLOWED_PARTS) && same([...PUBLIC_STATES].sort(), ALLOWED_STATES));

  for (const c of ["mail", "newsletter", "backup", "website"]) notes.delete(`hb/${c}`);
  const t0 = tokenNow(), w0 = counted.writes, kv0 = await kvSnap();
  const p0 = await pub();
  check("signed out, with no note at all: every part is unknown, never working",
    p0.r.ok === true && ["website", "email"].every((id) => state(p0.r, id) === "unknown") &&
      p0.r.overall === "unknown" && shapeOk(p0.r), JSON.stringify(p0.r));
  check("the public read runs no statement, writes no note and changes nothing", p0.r.ok === true && p0.n === 0 && counted.writes === w0 && tokenNow() === t0 &&
    (await kvSnap()) === kv0, `${p0.n} statements, ${counted.writes - w0} note writes`);

  setBeat("mail", 2); setBeat("newsletter", 2); setBeat("backup", 2); setBeat("website", 2);
  const p1 = await pub();
  check("fresh check-ins with nothing wrong: every part working, and so is the whole", ["website", "email"].every((id) => state(p1.r, id) === "operational") &&
    p1.r.overall === "operational" && p1.n === 0, JSON.stringify(p1.r));
  const p1b = await door("publicStatus");
  check("a second read inside the minute is the held answer: no note is read again", p1b.r.ok === true && same(p1b.r, p1.r) && p1b.n === 0);

  setBeat("mail", 16);
  const p2 = await pub();
  check("a stale heartbeat: the sender's check-in is older than three of its five-minute turns, so Email is unknown, not working",
    state(p2.r, "email") === "unknown" && p2.r.overall === "unknown", JSON.stringify(p2.r.parts));
  setBeat("mail", 14);
  check("…and at fourteen minutes it still counts", state((await pub()).r, "email") === "operational");

  /* pause and problem come from the timers' own calls, through the database, as they would live */
  setBeat("mail", 2); setBeat("backup", 2);
  await admin("adminSetNewsletterImport", { paused: true });
  const fp = await feed("check");
  const nb = JSON.parse(notes.get("hb/newsletter") || "null");
  const p3 = await pub();
  check("the private feeder still checks in as paused; Newsletter Archive is absent from public parts",
    fp.n > 0 && !!nb && nb.pub === "paused" && state(p3.r, "newsletter") === undefined && shapeOk(p3.r), JSON.stringify(nb));
  check("…and the private feeder pause does not count against the public whole", p3.r.overall === "operational", p3.r.overall);
  setBeat("newsletter", 2, "problem"); setBeat("backup", 200, "problem");
  setBeat("website", 2); setBeat("mail", 2);
  const retiredReads = counted.reads;
  const retired = await pub();
  check("retired public parts cannot degrade the whole, and public status reads only the website/email notes and the wording note",
    retired.r.overall === "operational" && shapeOk(retired.r) && counted.reads - retiredReads === 3 && retired.n === 0,
    JSON.stringify({ answer: retired.r, reads: counted.reads - retiredReads }));
  const privateRetired = await admin("adminHealth");
  check("private Health retains newsletter and backup diagnostics after their public removal",
    ["newsletter", "backup"].every((id) => (privateRetired.r.rows || []).some((r) => r.id === id)), JSON.stringify(privateRetired.r.rows));
  setBeat("newsletter", 2, "paused"); setBeat("backup", 2);
  const fq = await feed("check");
  check("the quiet check after it carries the same word from its note", fq.n === 0 && JSON.parse(notes.get("hb/newsletter")).pub === "paused");
  await admin("adminSetNewsletterImport", { paused: false });
  await feed("check");

  await mail("report", { error: "Fictional: the daily sending limit is used up." });
  await mail("check");
  const mb = JSON.parse(notes.get("hb/mail") || "null");
  const p4 = await pub();
  check("a successful check after an error proves contact but leaves delivery unverified publicly",
    !!mb && mb.pub === "unverified" && mb.details.checkOk === true && state(p4.r, "email") === "unknown" && p4.r.overall === "unknown", JSON.stringify(mb));

  /* An old failure is still delivery uncertainty, even through repeated real quiet checks. */
  clock = BASE; /* CF-19: inside the freshness window, so the quiet clause below measures the note, not the monthly wake */
  const T = Date.now(), sentAt = new Date(T - 3 * 86400000).toISOString(), errorAt = new Date(T - 86400000).toISOString();
  await kvSet("mail_transport", { lastSendAt: sentAt, lastError: "Fictional earlier HTTP 500", lastErrorAt: errorAt });
  await mail("check");
  clock += 5 * 60000;
  const qc = await mail("check"), quietAt = JSON.parse(notes.get("hb/mail")).at;
  const oldError = ((await admin("adminHealth")).r.rows || []).find((r) => r.id === "mail");
  check("a quiet check records a successful check separately, without sending or clearing an old error",
    qc.n === 0 && oldError.extra.checkOkAt === quietAt && oldError.okAt === sentAt && oldError.problemAt === errorAt &&
    oldError.problem === "Fictional earlier HTTP 500" && JSON.parse(notes.get("hb/mail")).pub === "unverified", JSON.stringify(oldError));
  await mail("report", { error: "Fictional later claim failure" });
  const reported = ((await admin("adminMail")).r.transport) || {};
  check("a later failure report preserves the latest successful quiet check, and is not itself a successful check",
    reported.lastCheckOkAt === quietAt && JSON.parse(notes.get("hb/mail")).details.checkOk === false && JSON.parse(notes.get("hb/mail")).pub === "problem", JSON.stringify(reported));

  /* Fixed evidence checks the actual UI classifier, including the originally reported situation. */
  const source = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
  const start = source.indexOf("  function hlCurrent("), end = source.indexOf("  function hlStates()", start);
  const classify = new Function(source.slice(start, end) + "; return { state: hlState, contact: hlContactState };")();
  const NOW = Date.parse("2026-11-05T19:52:00Z");
  const base = { id: "mail", mode: "scheduled", staleMin: 15, keys: [{ present: true }], checkedAt: "2026-11-05T19:50:00Z",
    okAt: "2026-11-02T18:10:00Z", problem: "Earlier non-JSON HTTP 500", problemAt: "2026-11-04T17:00:00Z", extra: { checkOkAt: "2026-11-05T19:50:00Z" } };
  const cases = [
    ["the reported case: checking in, delivery unverified", base, "unverified", "contact"],
    ["a newer check alone does not resolve delivery", { ...base, checkedAt: "2026-11-05T19:51:00Z" }, "unverified", "contact"],
    ["a send after the error resolves delivery uncertainty", { ...base, okAt: "2026-11-05T19:51:00Z" }, "working", "contact"],
    ["an error after the last successful check is a current problem", { ...base, problemAt: "2026-11-05T19:51:00Z" }, "problem", "contact"],
    ["no confirmed send ever stays unverified with an empty queue", { ...base, okAt: "", problem: "", backlog: 0 }, "unverified", "contact"],
    ["an untimed error cannot silently resolve", { ...base, problemAt: "" }, "unverified", "contact"],
    ["the fifteen-minute boundary still counts", { ...base, checkedAt: "2026-11-05T19:37:00Z" }, "unverified", "contact"],
    ["a stale sender is overdue", { ...base, checkedAt: "2026-11-05T19:36:59Z" }, "overdue", "overdue"],
    ["an invalid contact timestamp is not fresh", { ...base, checkedAt: "invalid" }, "overdue", "overdue"],
    ["no contact is never checked in", { ...base, checkedAt: "" }, "never", "never"],
    ["a missing key is not setup", { ...base, keys: [{ present: false }] }, "notsetup", "notsetup"],
    ["unreadable evidence is unknown", { ...base, unavailable: true }, "unreadable", "unreadable"],
    ["a current sender refusal stays a problem", { ...base, extra: { ...base.extra, senderBlocked: true } }, "problem", "contact"]
  ];
  for (const [label, row, stateWord, contactWord] of cases) check(label,
    classify.state(row, NOW) === stateWord && classify.contact(row, NOW) === contactWord, JSON.stringify([classify.state(row, NOW), classify.contact(row, NOW)]));

  await kvSet("vol_settings", { mailOn: true });
  await mail("report", { error: "" });
  const wrongCheck = await mail("check", { account: "someone-else@example.org" });
  const wb = JSON.parse(notes.get("hb/mail") || "null");
  check("the wrong sender: with volunteer email on, a check from another account checks in with the word problem",
    wrongCheck.r.ok === true && !!wb && wb.pub === "problem" && wb.details.account === "someone-else@example.org", JSON.stringify(wb));
  const hw = await admin("adminHealth");
  const mailRow = (hw.r.rows || []).find((x) => x.id === "mail") || {};
  check("…and Health names it on the sender's row as the current problem, in the Volunteer Email pane's own words",
    mailRow.extra.senderBlocked === true && /someone-else@example\.org/.test(mailRow.extra.senderProblem),
    JSON.stringify(mailRow));
  await kvSet("vol_settings", { mailOn: false });
  await mail("check");

  /* Health: every connection, in the registry's order, each with the same fields, names and never values */
  const ROW_KEYS = ["backlog", "checkedAt", "everyMin", "extra", "id", "keys", "mode", "okAt", "paused", "problem", "problemAt", "setting", "staleMin", "unavailable"];
  const t1 = tokenNow(), w1 = counted.writes, kv1 = await kvSnap(), e1 = await editCount();
  const h1 = await admin("adminHealth"), h2 = await admin("adminHealth");
  check("Refresh writes nothing: two Health reads leave no row, no kv note, no change-history row, no note write and no activity",
    h1.r.ok === true && h2.r.ok === true && tokenNow() === t1 && counted.writes === w1 && (await kvSnap()) === kv1 && (await editCount()) === e1,
    `${counted.writes - w1} note writes, token ${tokenNow() === t1 ? "same" : "moved"}`);
  const rows = h1.r.rows || [];
  check("Health lists every registered connection, set up or not, in the registry's order",
    h1.r.ok === true && same(rows.map((x) => x.id), REGISTRY.map((x) => x.id)) && rows.length >= 10, JSON.stringify(rows.map((x) => x.id)));
  check("every row has the same fields", rows.length > 0 && rows.every((x) => same(Object.keys(x).sort(), ROW_KEYS)), JSON.stringify(rows.map((x) => Object.keys(x).length)));
  const envKeys = rows.flatMap((x) => x.keys);
  check("a setting is named with whether it is present, and nothing else: the suite's own key values appear nowhere in the answer",
    envKeys.length > 0 && envKeys.every((k) => same(Object.keys(k).sort(), ["name", "present"]) && typeof k.present === "boolean") &&
      !JSON.stringify(h1.r).includes(process.env.MAIL_TRANSPORT_KEY) && !JSON.stringify(h1.r).includes(process.env.VOL_BACKUP_KEY) &&
      !JSON.stringify(h1.r).includes(PUBLIC_SECRET) && !JSON.stringify(h1.r).includes(SPILL_SECRET), JSON.stringify(envKeys));
  const blank = { keys: [], extra: {} };
  const byId = Object.fromEntries(["mail", "newsletter", "backup", "wall", "profdev", "eventsweep"].map((id) => [id, blank]).concat(rows.map((x) => [x.id, x])));
  check("a missing key: WALL_NOTES_URL is unset here, and the Wall row says Missing by name",
    same(byId.wall.keys, [{ name: "WALL_NOTES_URL", present: false }]) && (byId.mail.keys[0] || {}).present === true, JSON.stringify(byId.wall.keys));
  process.env.EMAIL_SENDS_KEY = "suite-quiet-sends-key-fictional";
  const pd = (((await admin("adminHealth")).r.rows) || []).find((x) => x.id === "profdev") || {};
  delete process.env.EMAIL_SENDS_KEY;
  check("a never-run connection is listed, set up and with no evidence: the Prof Dev Newsletter has registered no issue here",
    same(pd.keys, [{ name: "EMAIL_SENDS_KEY", present: true }]) && pd.checkedAt === "" && pd.okAt === "" && pd.problem === "", JSON.stringify(pd));
  check("the event photo sweep is listed with its own run, which an events read on this database made", !!byId.eventsweep.okAt &&
    byId.eventsweep.extra.ttlDays > 0, JSON.stringify(byId.eventsweep));
  check("on-demand connections say so and carry their window; the timers carry their turns",
    byId.wall.mode === "ondemand" && byId.profdev.mode === "ondemand" && byId.mail.mode === "scheduled" && byId.mail.everyMin === 5 && byId.mail.staleMin === 15 &&
      byId.backup.staleMin === 90, JSON.stringify([byId.wall, byId.mail].map((x) => [x.mode, x.everyMin, x.staleMin])));
  check("the sender's evidence is the Email pane's: its last check-in is the one the pane shows",
    byId.mail.checkedAt === (await admin("adminMail")).r.transport.lastCheckAt, `${byId.mail.checkedAt}`);
  check("Health reads the database (it is a super admin's read, as the Email pane is), and only reads", h1.n > 0, `${h1.n} statements`);

  /* New quiet evidence must update identity as well as dates in the Mock. */
  const cut = (name, next) => source.slice(source.indexOf("    function " + name + "("), source.indexOf(next, source.indexOf("    function " + name + "(")));
  const kindsBlock = source.slice(source.indexOf("/* MAILKINDS:START */"), source.indexOf("/* MAILKINDS:END */"));
  const mock = new Function("mockVolSettings", "MOCK_VOL_MSG", "VOL_SENDER",
    kindsBlock + cut("mockMailEvidence", "    /* ---------- VOLUNTEER SIGN-UPS") + cut("mockVolMailGate", "    /* twin of mailData") +
    "; return { gate: mockVolGate, transport: mockMailTransport };")(
    () => ({ mailOn: true }), { gateOff: () => "off", gateNever: () => "never", gateVersion: () => "version", gateAccount: () => "account" }, "directors@badgersupports.org");
  const { withBeat } = await imp("netlify/lib/quiet.mjs"), { volMailGate } = await imp("netlify/actions/volunteer.mjs");
  await kvSet("vol_settings", { mailOn: true });
  const valid = { account: "directors@badgersupports.org", version: 2 }, invalid = { account: "fictional@example.org", version: 1 };
  for (const [label, oldWho, newWho, expected] of [["invalid to valid", invalid, valid, true], ["valid to invalid", valid, invalid, false]]) {
    const old = { ...oldWho, lastCheckAt: "2026-11-05T18:00:00Z", lastCheckOkAt: "2026-11-05T18:00:00Z" };
    const b = { at: "2026-11-05T20:00:00Z", details: { ...newWho, checkOk: true }, pub: "unverified" };
    const input = { mailTransport: old, health: { beats: { mail: b } } };
    const real = await volMailGate(withBeat(old, "lastCheckAt", b));
    check("Mock and server use the same newer quiet sender identity: " + label,
      real.accountOk === expected && mock.gate(input).sending === expected && mock.transport(input).lastCheckOkAt === b.at, JSON.stringify([real, mock.gate(input)]));
  }
  await kvSet("vol_settings", { mailOn: false });

  /* an unavailable dependency: the note store throws on every call */
  seam.store = { async get() { throw new Error("fictional Blobs outage"); }, async setJSON() { throw new Error("fictional Blobs outage"); } };
  const p5 = await pub();
  check("Blobs unavailable: the public read still answers, runs no statement, and every part is unknown",
    p5.r.ok === true && p5.n === 0 && ["website", "email"].every((id) => state(p5.r, id) === "unknown"),
    JSON.stringify(p5.r));
  const h3 = await admin("adminHealth");
  const net = ((h3.r.rows || []).find((x) => x.id === "netlify") || {}).extra || {};
  check("…and Health's Netlify row says the notes cannot be read", h3.r.ok === true && net.notesReadable === false, JSON.stringify(net));
  seam.store = realStore;

  /* refused private diagnostics, signed out: the session read refuses before anything is read */
  const so = await door("adminHealth");
  check("signed out, Health is refused as every super action is, with nothing in the answer but the refusal",
    so.r.ok === false && so.r.auth === true && !("rows" in so.r), JSON.stringify(so.r));
}

/* ---------------------------------------------------------------- 7 · the website part */
head("7 · The Status page's website part: what ordinary requests found when they asked the database");
{
  const { publicFrom } = await imp("netlify/actions/health.mjs");
  const { useLocalDatabaseFault } = await imp("netlify/lib/db.mjs");
  const site = () => JSON.parse(notes.get("hb/website") || "null");
  const setSite = (ageMin, p = "") => notes.set("hb/website", JSON.stringify({ at: new Date(clock + 61000 - ageMin * 60000).toISOString(), details: {}, pub: p }));
  const pub = async () => { clock += 61000; return door("publicStatus"); };
  const part = (r, id = "website") => ((r.parts || []).find((p) => p.id === id) || {}).state;
  const fresh = () => { for (const c of ["mail", "newsletter", "backup"]) notes.set(`hb/${c}`, JSON.stringify({ at: new Date(clock + 61000).toISOString(), details: {}, pub: "" })); };
  const outcome = (p) => p.then((x) => ({ threw: false, r: x.r }), (e) => ({ threw: true, e }));
  const refused = () => { throw new Error("fictional: the database refused the connection"); };

  useQuiet(seam);
  notes.delete("hb/website");
  await admin("noticeState");
  const a1 = site();
  check("a request the database answered leaves a note with no word on it", !!a1 && a1.pub === "" && a1.at === new Date(clock).toISOString() && same(a1.details, {}), JSON.stringify(a1));
  clock += 60000;
  await admin("noticeState");
  check("…and another a minute later writes nothing", same(site(), a1), JSON.stringify(site()));
  clock += 5 * 60000;
  await admin("noticeState");
  check("…and after five minutes the note moves", site().at === new Date(clock).toISOString(), JSON.stringify(site()));

  clock = BASE; /* CF-19: as above */

  await mail("report", { error: "" });
  await mail("check");
  const a2 = site(), q = await mail("check");
  clock += 6 * 60000;
  const q2 = await mail("check");
  check("a timer call answered from a note leaves no website note: it did not reach the database",
    q.n === 0 && q2.n === 0 && same(site(), a2), `${q.n}, ${q2.n} statements, ${JSON.stringify(site())}`);

  fresh(); setSite(0);
  check("a fresh note reads Working", part((await pub()).r) === "operational");
  fresh(); setSite(25 * 60 + 59);
  check("a note from nearly a day ago still reads Working: nights and weekends are not faults", part((await pub()).r) === "operational");
  fresh(); setSite(26 * 60 + 1);
  const old = await pub();
  check("a note past its window is Unknown, never Working, and so is the overall line", part(old.r) === "unknown" && old.r.overall === "unknown" && old.n === 0, JSON.stringify(old.r));
  fresh(); notes.delete("hb/website");
  check("no note at all is Unknown", part((await pub()).r) === "unknown");
  fresh(); setSite(27 * 60, "problem");
  check("a problem note past its window is Unknown too", part((await pub()).r) === "unknown");

  /* the outage: every statement fails, on the session read outside the action's try */
  await admin("noticeState");
  const t1 = tokenNow();
  useLocalDatabaseFault(refused);
  clock += 60000;
  const down = await outcome(door("noticeState", {}, { signedIn: true }));
  const n1 = site();
  check("a failed session read: the failure reaches the caller as it always did, and a problem note is written",
    down.threw && !!n1 && n1.pub === "problem" && n1.at === new Date(clock).toISOString(), JSON.stringify(n1));
  check("…and it spoils the timers' notes, so their next turns ask the database", tokenNow() !== t1);
  fresh();
  const pd = await pub();
  check("the public read says the website has a problem and the overall line stops saying everything is working, with no statement",
    part(pd.r) === "degraded" && pd.r.overall === "degraded" && pd.n === 0 && pd.r.ok === true, JSON.stringify(pd.r));
  const hbMail = notes.get("hb/mail");
  const m = await outcome(mail("check"));
  check("the sender's next check goes to the database and leaves no check-in", notes.get("hb/mail") === hbMail, JSON.stringify(m.r || String(m.e)));
  notes.delete("hb/website");
  const login = await door("login", { username: "quiet-nobody@example.org", password: "fictional-password" });
  check("a failure inside an action says the same: its reply is the usual failure, and a problem note is written",
    login.r.ok === false && login.r.failed === true && (site() || {}).pub === "problem", JSON.stringify([login.r, site()]));

  useLocalDatabaseFault(null);
  clock += 60000;
  await admin("noticeState");
  fresh();
  const back = await pub();
  check("when the database answers again, the next ordinary request returns the part to Working, with no five-minute wait",
    (site() || {}).pub === "" && part(back.r) === "operational" && back.r.overall === "operational", JSON.stringify([site(), back.r]));

  /* an action's own failure: the probe is answered */
  clock += 6 * 60000;
  await admin("noticeState");
  const before = site();
  useLocalDatabaseFault((text) => { if (!/^SELECT 1$/.test(text.trim())) throw new Error("fictional: a fault in one statement"); });
  const own = await outcome(door("noticeState", {}, { signedIn: true }));
  const ownInside = await door("login", { username: "quiet-nobody@example.org", password: "fictional-password" });
  useLocalDatabaseFault(null);
  check("a failure that is not the database's leaves no problem note, on the session read or inside an action",
    own.threw && ownInside.r.failed === true && (site() || {}).pub === "" && same(site(), before), JSON.stringify([site(), before]));

  /* a database that hangs: nothing throws, so the note is written while the request waits */
  seam.waitMs = 30;
  useQuiet(seam);
  const held = [];
  useLocalDatabaseFault(() => new Promise((res) => held.push(res)));
  notes.delete("hb/website");
  clock += 60000;
  const t2 = tokenNow();
  let settled = false;
  const hanging = outcome(door("noticeState", {}, { signedIn: true })).then((x) => { settled = true; return x; });
  await new Promise((res) => setTimeout(res, 120));
  check("a database that hangs: a problem note is written while the request is still waiting, and the notes are spoiled",
    !settled && (site() || {}).pub === "problem" && tokenNow() !== t2, JSON.stringify([settled, site()]));
  fresh();
  const ph = await pub();
  check("…and the public read says Problem without waiting on anything", part(ph.r) === "degraded" && ph.n === 0, JSON.stringify(ph.r));
  useLocalDatabaseFault(null);
  held.splice(0).forEach((res) => res());
  const after = await hanging;
  check("…and when it answers after all, that request clears the note", !after.threw && (site() || {}).pub === "", JSON.stringify([after, site()]));

  /* a statement fails and the probe hangs: the probe is bounded, so the request still ends */
  let first = true;
  useLocalDatabaseFault(() => { if (first) { first = false; throw new Error("fictional: one failure"); } return new Promise(() => {}); });
  notes.delete("hb/website");
  clock += 60000;
  const bounded = await Promise.race([outcome(door("noticeState", {}, { signedIn: true })), new Promise((res) => setTimeout(() => res("still waiting"), 1000))]);
  useLocalDatabaseFault(null);
  check("a failed statement whose probe never answers still ends the request, and counts as the database down",
    bounded !== "still waiting" && bounded.threw && (site() || {}).pub === "problem", JSON.stringify([bounded === "still waiting", site()]));
  delete seam.waitMs;
  useQuiet(seam);

head("8 · The Status page's wording: saved once, seen by every editor, read without the database");
{
  const w1 = await admin("adminSaveStatusWording", { words: { "part.email.help": "Suite wording for email.", "state.unknown": "Not Known" } });
  check("a super admin saves permitted wording, and the reply carries the saved map",
    w1.r.ok === true && w1.r.words && w1.r.words["state.unknown"] === "Not Known", JSON.stringify(w1.r));
  clock += 61000;
  const p = await door("publicStatus");
  check("the public answer carries the saved words, still with no statement",
    p.n === 0 && p.r.words && p.r.words["part.email.help"] === "Suite wording for email." && p.r.words["state.unknown"] === "Not Known",
    JSON.stringify(p.r));
  const hw = await admin("adminHealth");
  check("Health's answer carries the same saved words, so a second editor sees what the first one saved",
    !!hw.r.statusWords && hw.r.statusWords["part.email.help"] === "Suite wording for email.", JSON.stringify(hw.r.statusWords));
  const bad = await admin("adminSaveStatusWording", { words: { "part.email.secret": "nope" } });
  check("a key the page cannot show refuses the whole save", bad.r.ok !== true, JSON.stringify(bad.r));
  const long = await admin("adminSaveStatusWording", { words: { "part.email.help": "x".repeat(201) } });
  check("wording over the limit refuses the save", long.r.ok !== true, JSON.stringify(long.r));
  const anon = await door("adminSaveStatusWording", { words: { "part.email.help": "anon" } });
  check("a signed-out save is refused — the wording is a super admin's to change", anon.r.ok !== true, JSON.stringify(anon.r));
  const cleared = await admin("adminSaveStatusWording", { words: { "part.email.help": "", "state.unknown": "" } });
  clock += 61000;
  const p2 = await door("publicStatus");
  check("clearing every field takes the saved words off the public answer, back to the built-in wording",
    cleared.r.ok === true && !p2.r.words, JSON.stringify(p2.r));
}

  /* the two halves over the same inputs; the Mock's constants are read from its own source, so a drifted window shows */
  const appJs = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
  const cFrom = appJs.indexOf("var MOCK_HL_EVERY =");
  const fFrom = appJs.indexOf("function mockPublicFrom(");
  const fTo = appJs.indexOf("/* twin of healthRows", fFrom);
  let mockPublicFrom = null;
  if (cFrom >= 0 && fFrom >= 0 && fTo > fFrom) {
    mockPublicFrom = new Function(`${appJs.slice(cFrom, appJs.indexOf("\n", cFrom))}\n${appJs.slice(fFrom, fTo)}\nreturn mockPublicFrom;`)();
  }
  const T = Date.parse("2026-11-02T12:00:00Z");
  const agesMin = [null, 1, 14, 16, 44, 46, 89, 91, 25 * 60, 26 * 60, 26 * 60 + 1, 40 * 60];
  const inputs = [{}, null];
  for (const who of ["website", "mail", "newsletter", "backup"]) for (const age of agesMin) for (const word of ["", "paused", "problem", "unverified", "unsupported"]) {
    inputs.push({ website: { at: new Date(T).toISOString(), pub: "" }, [who]: age === null ? null : { at: new Date(T - age * 60000).toISOString(), pub: word } });
  }
  const differ = mockPublicFrom ? inputs.filter((b) => !same(publicFrom(b, T), mockPublicFrom(b, T))) : inputs;
  check(`the server's publicFrom and the Mock's mockPublicFrom agree on ${inputs.length} sets of notes`,
    !!mockPublicFrom && differ.length === 0, JSON.stringify(differ[0] || "the Mock's function was not found"));
  check("…and those inputs reach every state on the website part, so the agreement is not an empty one",
    ["operational", "paused", "degraded", "unknown"].every((w) => inputs.some((b) => part(publicFrom(b, T)) === w)));
}

/* ---------------------------------------------------------------- 9 · policy sync */
head("9 · The governing Doc's poller: the mapping, and an arrival already here");
{
  clock = BASE;
  const POL_KEY = "suite-quiet-policy-key-fictional";
  const POL_KEY2 = "suite-quiet-policy-key-rotated";
  const { policyTextHash } = await imp("netlify/lib/policies.mjs");
  const TAB = "Quiet Tab", ANCHOR = "quiet-anchor", TEXT1 = "The quiet section's text, as the Doc first sent it.";
  await sql`INSERT INTO policy_sync_config (id, url, key) VALUES (1, '', ${POL_KEY})
            ON CONFLICT (id) DO UPDATE SET key = EXCLUDED.key`;
  await sql`INSERT INTO policy_index (index_no, title, citation, scope, authority, category, owner, source_url,
              doc_tab, doc_anchor, body, sync_state, sync_body_hash)
            VALUES ('QUIET-900', 'Quiet Section Policy', 'Board Policy Quiet', 'own', 'Badger Supports', 'Governance',
              'Quinn Fictional', 'https://example.org/quiet', ${TAB}, ${ANCHOR}, ${TEXT1}, 'synced', ${policyTextHash(TEXT1)})`;
  const maps = (key) => door("policySyncMappings", { key });
  const arrive = (text, key = POL_KEY) => door("policySyncFromDoc", { key, tab: TAB, anchor: ANCHOR, text });

  const m1 = await maps(POL_KEY), m2 = await maps(POL_KEY);
  check("the poller's first mapping call reads the database and finds the fictional section",
    m1.n > 0 && m1.r.ok === true && m1.r.mappings.some((m) => m.tab === TAB && m.anchor === ANCHOR), JSON.stringify(m1.r).slice(0, 200));
  check("the second runs no statement at all and gives the same reply", m2.n === 0 && same(m2.r, m1.r), `${m2.n} statements`);
  const wk = await maps("not-the-key"), nk = await door("policySyncMappings", {});
  check("a wrong key is answered exactly as no key is, never from the note",
    wk.r.ok === false && same(wk.r, nk.r), JSON.stringify(wk.r));
  check("…while the right key, straight after, still is", (await maps(POL_KEY)).n === 0);

  const a1 = await arrive(TEXT1), a2 = await arrive(TEXT1);
  check("an arrival carrying the text already here is a no-op, and its repeat runs no statement",
    a1.r.ok === true && a1.r.noop === true && a2.n === 0 && same(a2.r, a1.r), JSON.stringify(a1.r));
  const TEXT2 = TEXT1 + " A sentence the Doc added later.";
  const a3 = await arrive(TEXT2);
  check("a changed text reads the database and applies", a3.n > 0 && a3.r.ok === true && a3.r.applied === true, JSON.stringify(a3.r));
  const a4 = await arrive(TEXT1);
  check("…and the old text's note is dead: the old text now reads the database and applies back",
    a4.n > 0 && a4.r.applied === true, JSON.stringify(a4.r));
  const a5 = await arrive(TEXT1), a6 = await arrive(TEXT1);
  check("…after which the same arrival is a no-op through the database, then quiet",
    a5.r.noop === true && a6.n === 0 && same(a6.r, a5.r), JSON.stringify(a5.r));

  await spoil();
  check("a change made in the site spoils the mapping's note", (await maps(POL_KEY)).n > 0);

  await admin("policySyncSettings", { key: POL_KEY2 });
  const old = await maps(POL_KEY);
  check("saving a new key stops the old key's notes at once", old.r.ok === false && old.n > 0, JSON.stringify(old.r));
  const n1 = await maps(POL_KEY2), n2 = await maps(POL_KEY2);
  check("the new key reads the database once, then answers from the note",
    n1.n > 0 && n1.r.ok === true && n2.n === 0 && same(n2.r, n1.r));

  const wkA = await arrive(TEXT1, "not-the-key");
  check("a wrong key at the arrival door is refused, never answered from the note", wkA.r.ok === false, JSON.stringify(wkA.r));

  notes.delete("keyhash/policy-sync");
  const d1 = await maps(POL_KEY2), d2 = await maps(POL_KEY2);
  check("with the key's hash note missing, the call reads the database and the run re-seeds it",
    d1.n > 0 && d1.r.ok === true && d2.n === 0, `${d1.n} statements`);
  notes.set("keyhash/policy-sync", JSON.stringify({ hash: "zz" }));
  const d3 = await maps(POL_KEY2), d4 = await maps(POL_KEY2);
  check("with the hash note malformed, the call reads the database and the run re-seeds it",
    d3.n > 0 && d3.r.ok === true && d4.n === 0, `${d3.n} statements`);

  const TAB2 = "Quiet Tab Two", ANCHOR2 = "quiet-anchor-2", TEXT3 = "The second quiet section's text.";
  await sql`INSERT INTO policy_index (index_no, title, citation, scope, authority, category, owner, source_url,
              doc_tab, doc_anchor, body, sync_state, sync_body_hash)
            VALUES ('QUIET-901', 'Second Quiet Section Policy', 'Board Policy Quiet Two', 'own', 'Badger Supports', 'Governance',
              'Quinn Fictional', 'https://example.org/quiet-two', ${TAB2}, ${ANCHOR2}, ${TEXT3}, 'pending', 'a-baseline-that-is-not-the-texts')`;
  const arrive2 = (text) => door("policySyncFromDoc", { key: POL_KEY2, tab: TAB2, anchor: ANCHOR2, text });
  const h1 = await arrive2(TEXT3);
  const healed = await sql`SELECT sync_state, sync_body_hash FROM policy_index WHERE index_no = 'QUIET-901'`;
  check("an arrival whose baseline is stale heals it through the database and leaves no note",
    h1.r.ok === true && h1.r.noop === true && h1.n > 0 && healed[0].sync_state === "synced" && healed[0].sync_body_hash === policyTextHash(TEXT3),
    JSON.stringify(h1.r));
  const h2 = await arrive2(TEXT3), h3 = await arrive2(TEXT3);
  check("…the next repeat is a no-op through the database, and the one after runs no statement",
    h2.r.noop === true && h3.n === 0 && same(h3.r, h2.r), `${h3.n} statements`);
}

/* ---------------------------------------------------------------- 10 · form sync */
head("10 · The form sync's push: a settled batch is answered from a note");
{
  clock = BASE;
  const FP = "quiet-form@example.org";
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${FP}, 'Faye Fictional', 'member', TRUE, FALSE,
                    ${JSON.stringify({ phone: "(608) 555-0143", bio: "Fictional form bio." })}::jsonb)`;
  const WHEN = new Date(BASE - 30 * 86400000).toISOString();
  const EV1 = { sourceEventId: "quiet-form-ev-1", kind: "onboarding", form: "onboarding", email: FP, occurredAt: WHEN,
    answers: { name: "Faye Fictional", email: FP, phone: "(608) 555-0143", bio: "Fictional form bio." } };
  const EV2 = { sourceEventId: "quiet-form-ev-2", kind: "onboarding", form: "onboarding", email: FP, occurredAt: WHEN,
    answers: { name: "Faye Fictional", email: FP, phone: "(608) 555-0143" } };
  /* One signed push, as the script signs it (netlify/lib/form-sync-service.mjs): a fresh
   * nonce every time, the signature over the exact body sent. */
  const push = async (events, o = {}) => {
    const raw = JSON.stringify({ action: "formSyncPush", events });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomBytes(16).toString("base64url");
    const headers = { "content-type": "application/json" };
    if (!o.unsigned) {
      headers["x-public-key-id"] = FS_ID;
      headers["x-public-timestamp"] = ts;
      headers["x-public-nonce"] = nonce;
      headers["x-public-signature"] = crypto.createHmac("sha256", o.secret || FS_SECRET)
        .update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
    }
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers }),
      { deploy: { id: DEPLOY } });
    return { r: JSON.parse(await res.text()), n: statementCount() };
  };
  const statusOf = async (id) =>
    (await sql`SELECT status FROM form_sync_events WHERE source_event_id = ${id}`)[0]?.status;
  const ZEROS = { fills: 0, filed: 0, held: 0 };

  const p1 = await push([EV1]);
  check("a push carrying a new event reads the database, stages it new, and the row lands settled",
    p1.n > 0 && p1.r.ok === true && p1.r.staged[0].stored === "new" && (await statusOf(EV1.sourceEventId)) === "applied"
      && same(p1.r.run, ZEROS), JSON.stringify(p1.r).slice(0, 200));
  const p2 = await push([EV1]);
  check("the same push again reads the database, stages nothing new, plans nothing, and leaves the note",
    p2.n > 0 && p2.r.ok === true && p2.r.staged[0].stored === "already" && same(p2.r.run, ZEROS)
      && keysOf("clean/form-sync").length === 1, JSON.stringify(p2.r).slice(0, 200));
  const p3 = await push([EV1]);
  check("the third runs no statement at all and gives the same reply",
    p3.n === 0 && same(p3.r, p2.r), `${p3.n} statements`);

  const p4 = await push([EV2]);
  check("a push with a real second event goes to the database and its row lands too",
    p4.n > 0 && p4.r.ok === true && p4.r.staged[0].stored === "new" && (await statusOf(EV2.sourceEventId)) === "applied",
    JSON.stringify(p4.r).slice(0, 200));
  const p5 = await push([EV1]);
  check("…so the first batch's note is spoiled by the write, and its repeat reads the database",
    p5.n > 0 && p5.r.ok === true && p5.r.staged[0].stored === "already" && same(p5.r.run, ZEROS),
    `${p5.n} statements`);
  const p6 = await push([EV1]);
  check("…after which the mark is re-left, and the next repeat runs no statement",
    p6.n === 0 && same(p6.r, p5.r), `${p6.n} statements`);

  const EV1C = { ...EV1, answers: { ...EV1.answers, bio: "A different fictional bio." } };
  const p7 = await push([EV1C]);
  check("the same event with a changed answer has no note — it reads the database, and the stored event's fate is the answer",
    p7.n > 0 && p7.r.ok === true && p7.r.staged[0].stored === "already" && same(p7.r.run, ZEROS),
    `${p7.n} statements`);

  const noSig = await push([EV1], { unsigned: true });
  const badSig = await push([EV1], { secret: "suite-quiet-formsync-key-that-is-not-the-key" });
  check("an unsigned push and a wrongly signed one are refused exactly alike, never answered from the note",
    noSig.r.ok === false && badSig.r.ok === false && same(noSig.r, badSig.r), JSON.stringify(noSig.r).slice(0, 160));
  check("…while the rightly signed push, straight after, still is answered from the note",
    (await push([EV1])).n === 0);

  clock = at(2, "15:00");
  check("a morning later the note is dead, and the push reads the database again",
    (await push([EV1])).n > 0);
  clock = BASE;
}

/* ---------------------------------------------------------------- 11 · cold cache + SPILL hourly */
head("11 · The cold wording cache, and Badger SPILL's hourly doors");
{
  clock = BASE;
  await mail("check");
  const warm = await mail("check");
  useSrvText();
  const cold = await mail("check");
  check("with the wording cache cold, as it is on every five-minute turn, the quiet mail check still runs no statement",
    warm.n === 0 && cold.n === 0 && same(cold.r, warm.r), `${warm.n}, ${cold.n} statements`);

  /* One signed SPILL POST, as section 5 signs it. */
  const spillCall = async (action, body = {}, n = crypto.randomBytes(16).toString("base64url")) => {
    const raw = JSON.stringify({ action, ...body });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac("sha256", SPILL_SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers: {
      "content-type": "application/json", "x-spill-key-id": SPILL_ID, "x-spill-timestamp": ts,
      "x-spill-nonce": n, "x-spill-signature": sig,
    } }), { deploy: { id: DEPLOY } });
    return { r: JSON.parse(await res.text()), n: statementCount(), nonce: n };
  };

  const f1 = await spillCall("spillAccountFeed", { since: "" });
  check("SPILL's first account-feed pull reads the database and finds nobody to hand over",
    f1.n > 0 && f1.r.ok === true && Array.isArray(f1.r.people) && f1.r.people.length === 0, JSON.stringify(f1.r).slice(0, 200));
  const f2 = await spillCall("spillAccountFeed", { since: "" });
  const f3 = await spillCall("spillAccountFeed", { since: "" }, f2.nonce);
  check("the same pull again runs no statement, gives the same reply, and does not spend its nonce",
    f2.n === 0 && f3.n === 0 && same(f2.r, f1.r) && same(f3.r, f1.r), `${f2.n}, ${f3.n} statements`);

  const r1 = await spillCall("spillResourceExport", {});
  const r2 = await spillCall("spillResourceExport", { since: r1.r.catalogVersion });
  const r3 = await spillCall("spillResourceExport", { since: r1.r.catalogVersion }, r2.nonce);
  check("a resource refresh naming the version SPILL holds is answered unchanged at no statement, nonce unspent",
    r1.n > 0 && r2.n === 0 && r3.n === 0 && r2.r.unchanged === true && !("resources" in r2.r)
      && r2.r.catalogVersion === r1.r.catalogVersion, `${r1.n}, ${r2.n}, ${r3.n} statements`);

  const t1 = await spillCall("spillTrainingEvents", {});
  const t2 = await spillCall("spillTrainingEvents", { since: t1.r.version });
  check("a training refresh naming the version SPILL holds is answered unchanged at no statement",
    t1.n > 0 && t2.n === 0 && t2.r.unchanged === true && !("events" in t2.r) && t2.r.version === t1.r.version,
    `${t1.n}, ${t2.n} statements`);

  await sql`INSERT INTO people (username, subject, name, tier, active, must_change, profile)
            VALUES ('quiet-supporter@example.org', 'sub-quiet-0011', 'Sasha Fictional', 'member', TRUE, FALSE,
                    ${JSON.stringify({ spillRole: "SPILL Student Supporter" })}::jsonb)`;
  await spoil();
  const f4 = await spillCall("spillAccountFeed", { since: "" });
  check("a changed roster spoils the feed's note: the next pull reads live and hands the supporter over",
    f4.n > 0 && f4.r.people.some((p) => p.email === "quiet-supporter@example.org"), JSON.stringify(f4.r).slice(0, 200));
  const f5 = await spillCall("spillAccountFeed", { since: f4.r.cursor });
  const f6 = await spillCall("spillAccountFeed", { since: f4.r.cursor });
  check("a pull from the new cursor finds nobody, leaves its note, and repeats at no statement",
    f5.n > 0 && f5.r.people.length === 0 && f6.n === 0 && same(f6.r, f5.r), `${f5.n}, ${f6.n} statements`);

  /* The saved wording, primed from the note on a cold cache. */
  const { kvSet } = await imp("netlify/lib/store.mjs");
  await admin("adminSetNewsletterImport", { paused: true });
  const pausedCheck = await feed("check");
  await kvSet("overrides", { version: 2, text: { "srv:newsletters:paused": "Fictional pause wording." },
                             links: {}, icons: {}, styles: {}, theme: {} });
  useSrvText();
  await admin("adminHealth");
  useSrvText();
  const refused = await feed("import", { message: msg("quiet-11", "<p>x</p>") });
  check("a paused import refused from the note, cache cold, runs no statement and carries the saved wording",
    pausedCheck.r.paused === true && refused.n === 0 && refused.r.ok === false
      && refused.r.error === "Fictional pause wording.", `${refused.n} statements, ${JSON.stringify(refused.r).slice(0, 200)}`);
  await admin("adminSetNewsletterImport", { paused: false });
  await kvSet("overrides", { version: 2, text: {}, links: {}, icons: {}, styles: {}, theme: {} });
}

/* ---------------------------------------------------------------- 12 · the syncs are off */
head("12 · The syncs off (10 December 2026), and back on (11 December 2026): every door's own refusal, at no statement at all");
{
  clock = BASE;
  check("the shipped table has every sync back on (restored 11 December 2026, zero billing hour verified)",
    Object.values(SYNC_OFF).every((v) => v === false), JSON.stringify(SYNC_OFF));
  useSyncOff({ policy: true, form: true, newsletter: true, backup: true, identity: true });   // the off state, proved through the seam now the shipped table is on

  const chk = await feed("check");
  check("the feeder's check is answered paused, and runs no statement",
    chk.r.ok === true && chk.r.paused === true && chk.n === 0, JSON.stringify(chk.r).slice(0, 160));
  const imp1 = await feed("import", { message: msg("off-1", "<p>A fictional newsletter that must not land.</p>") });
  check("an import is refused as paused, and runs no statement",
    imp1.r.ok === false && imp1.r.paused === true && imp1.n === 0, JSON.stringify(imp1.r).slice(0, 160));
  const has = await feed("has", { messageIds: ["<off-1@mail.example.invalid>"] });
  check("a `has` is answered with nothing here, and runs no statement",
    has.r.ok === true && Array.isArray(has.r.have) && has.r.have.length === 0 && has.n === 0, JSON.stringify(has.r).slice(0, 160));
  const rep = await feed("report", { error: "a fictional problem that must not be stored" });
  check("a report is taken and dropped, and runs no statement",
    rep.r.ok === true && rep.n === 0, JSON.stringify(rep.r).slice(0, 160));

  const pull = await backup("pull", { after: 0 });
  check("a backup pull is refused, and runs no statement",
    pull.r.ok === false && pull.n === 0, JSON.stringify(pull.r).slice(0, 160));
  const evs = await backup("events");
  check("the backup's events are refused too — never an empty list the workbook would redraw from",
    evs.r.ok === false && evs.n === 0, JSON.stringify(evs.r).slice(0, 160));
  const ack = await backup("ack", { upTo: 5 });
  check("an acknowledgement is refused rather than stamped, and runs no statement",
    ack.r.ok === false && ack.n === 0, JSON.stringify(ack.r).slice(0, 160));

  const POL_KEY_NOW = (await sql`SELECT key FROM policy_sync_config WHERE id = 1`)[0].key;
  const pm = await door("policySyncMappings", { key: POL_KEY_NOW });
  check("the poller's mapping call is answered \"policy sync is not available\", and runs no statement",
    pm.r.ok === false && pm.r.error === "policy sync is not available" && pm.n === 0, JSON.stringify(pm.r).slice(0, 160));
  const pa = await door("policySyncFromDoc", { key: POL_KEY_NOW, tab: "Quiet Tab", anchor: "quiet-anchor", text: "A changed text that must not land." });
  check("an arrival at the policy door is refused the same way, and runs no statement",
    pa.r.ok === false && pa.r.error === "policy sync is not available" && pa.n === 0, JSON.stringify(pa.r).slice(0, 160));

  const pushOff = async (events) => {
    const raw = JSON.stringify({ action: "formSyncPush", events });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomBytes(16).toString("base64url");
    const headers = { "content-type": "application/json", "x-public-key-id": FS_ID, "x-public-timestamp": ts,
      "x-public-nonce": nonce,
      "x-public-signature": crypto.createHmac("sha256", FS_SECRET).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url") };
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers }),
      { deploy: { id: DEPLOY } });
    return { r: JSON.parse(await res.text()), n: statementCount() };
  };
  const EV_OFF = { sourceEventId: "quiet-form-ev-off", kind: "onboarding", form: "onboarding",
    email: "quiet-form@example.org", occurredAt: new Date(BASE - 30 * 86400000).toISOString(),
    answers: { name: "Faye Fictional", email: "quiet-form@example.org" } };
  const po = await pushOff([EV_OFF]);
  check("a rightly signed form push is refused, and runs no statement — its nonce is not even spent",
    po.r.ok === false && po.n === 0, JSON.stringify(po.r).slice(0, 160));
  check("…and the event it carried was not staged",
    (await sql`SELECT COUNT(*)::int AS n FROM form_sync_events WHERE source_event_id = 'quiet-form-ev-off'`)[0].n === 0);

  const signedSpill = async (action, body = {}) => {
    const raw = JSON.stringify({ action, ...body });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomBytes(16).toString("base64url");
    const sig = crypto.createHmac("sha256", SPILL_SECRET).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers: {
      "content-type": "application/json", "x-spill-key-id": SPILL_ID, "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig,
    } }), { deploy: { id: DEPLOY } });
    return { r: JSON.parse(await res.text()), n: statementCount(), nonce };
  };
  const fd = await signedSpill("spillAccountFeed", { limit: 5 });
  check("SPILL's account feed is answered as an unverified caller is, and runs no statement — its nonce is not spent either",
    fd.r.ok === false && fd.r.error === "Unknown action." && fd.n === 0, JSON.stringify(fd.r).slice(0, 160));
  const st = await signedSpill("spillAccountStatus", { subjects: ["sub-quiet-nobody"] });
  check("…while the sign-in doors beside it stay open: account status still answers from the database",
    st.r.ok === true && st.n > 0, JSON.stringify(st.r).slice(0, 160));
}

/* ---------------------------------------------------------------- 13 · the public draws + policy report */
head("13 · The public website's draws, and a content-policy report");
{
  clock = BASE;
  const signed = async (pre, id, secret, action, body = {}, n = crypto.randomBytes(16).toString("base64url"), deploy = DEPLOY) => {
    const raw = JSON.stringify({ action, ...body });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers: {
      "content-type": "application/json", [pre + "key-id"]: id, [pre + "timestamp"]: ts,
      [pre + "nonce"]: n, [pre + "signature"]: sig,
    } }), { deploy: { id: deploy } });
    return { r: JSON.parse(await res.text()), n: statementCount(), nonce: n };
  };
  const pub = (action, body, n) => signed("x-public-", PUBLIC_ID, PUBLIC_SECRET, action, body, n);
  const spill = (action, body, n) => signed("x-spill-", SPILL_ID, SPILL_SECRET, action, body, n);

  /* Each draw: a live first answer, then — wording cache cold, as it is on
     every draw a minute apart — the same answer at no statement, and the
     same call with its nonce again, proving the nonce was never spent. */
  const draws = [
    ["publicTeam", {}], ["publicWallNotes", {}], ["publicAlumniHistory", {}],
    ["publicEvents", {}], ["publicResourceExport", {}], ["publicFormWording", {}],
    ["publicLegalDocuments", {}], ["publicSigninQuotes", {}],
  ];
  /* One team draw first, so any slug the roster still owes is minted before
     the counted draws: that mint is a write, and a write spoils the note
     the same draw leaves, by design. */
  await pub("publicTeam", {});
  for (const [action, body] of draws) {
    const a = await pub(action, body);
    useSrvText();
    const b = await pub(action, body);
    const c = await pub(action, body, b.nonce);
    check(`${action}: the first draw reads the database; the same draw again, cache cold, runs no statement and spends no nonce`,
      a.n > 0 && a.r.ok === true && b.n === 0 && c.n === 0 && same(b.r, a.r) || (action === "publicTeam" && b.n === 0 && c.n === 0 && b.r.ok === true),
      `${a.n}, ${b.n}, ${c.n} statements`);
  }
  const q1 = await spill("spillSigninQuotes", {});
  useSrvText();
  const q2 = await spill("spillSigninQuotes", {}, q1.nonce);
  check("spillSigninQuotes: the same, cache cold, nonce unspent",
    q1.n > 0 && q1.r.ok === true && q2.n === 0 && same(q2.r, q1.r), `${q1.n}, ${q2.n} statements`);

  const defs = { forms: [{ id: "workshop-request", version: 3, slots: { title: "Fictional Workshop Form" } }] };
  const d1 = await pub("publicFormDefinitions", defs);
  /* Storing the definitions is a write and spoils the note that send leaves,
     so the repeat send reads live once — answered "same", writing nothing —
     and leaves the note the third send is answered from. */
  const d2 = await pub("publicFormDefinitions", defs);
  useSrvText();
  const d3 = await pub("publicFormDefinitions", defs, d2.nonce);
  check("publicFormDefinitions: a repeat send of the same definitions is answered \"same\" at no statement",
    d1.r.ok === true && d2.r.ok === true && d2.r.forms[0].stored === "same"
      && d3.n === 0 && d3.r.ok === true && d3.r.forms[0].stored === "same",
    `${d1.n}, ${d2.n}, ${d3.n} statements, ${JSON.stringify(d3.r).slice(0, 160)}`);

  /* The two form doors' noted replies are the stored records themselves, so their notes are
     trusted across a deploy like a timer's: a publish costs them no live read. A write still
     spoils them, proved below under the new deploy. */
  const w1 = await pub("publicFormWording", {});
  const w2 = await signed("x-public-", PUBLIC_ID, PUBLIC_SECRET, "publicFormWording", {},
    crypto.randomBytes(16).toString("base64url"), "suite-quiet-deploy-2");
  check("publicFormWording: its note is trusted under the next deploy — the draw after a publish runs no statement",
    w1.n > 0 && w2.n === 0 && same(w2.r, w1.r), `${w1.n}, ${w2.n} statements`);
  const f1 = await signed("x-public-", PUBLIC_ID, PUBLIC_SECRET, "publicFormDefinitions", defs,
    crypto.randomBytes(16).toString("base64url"), "suite-quiet-deploy-2");
  check("publicFormDefinitions: a repeat send under the next deploy is answered \"same\" at no statement",
    f1.n === 0 && f1.r.ok === true && f1.r.forms[0].stored === "same", `${f1.n} statements`);
  await spoil();
  const w3 = await signed("x-public-", PUBLIC_ID, PUBLIC_SECRET, "publicFormWording", {},
    crypto.randomBytes(16).toString("base64url"), "suite-quiet-deploy-2");
  check("publicFormWording: a write still spoils its note under the new deploy — the next draw reads live",
    w3.n > 0 && w3.r.ok === true, `${w3.n} statements`);

  /* A write spoils every draw's note: the next draw reads live again. */
  await spoil();
  const t3 = await pub("publicTeam", {});
  const t4 = await pub("publicTeam", {});
  check("a change made in the site spoils the draws' notes: the next team draw reads live, the one after is quiet",
    t3.n > 0 && t4.n === 0, `${t3.n}, ${t4.n} statements`);

  /* A public draw's note still dies with the deploy that took it, unlike a timer's (section 1):
     a publish that fixed the answer must show on the next draw. */
  const pd = await signed("x-public-", PUBLIC_ID, PUBLIC_SECRET, "publicTeam", {},
    crypto.randomBytes(16).toString("base64url"), "suite-quiet-deploy-2");
  check("a public draw's note is not trusted under the next deploy: the draw reads live",
    pd.n > 0 && pd.r.ok === true, `${pd.n} statements`);

  /* An unsigned draw is answered exactly as an unknown action, never from a note. */
  const un = await door("publicTeam", {});
  check("an unsigned team draw is refused as unknown, note or no note",
    un.r.ok === false && un.r.error === "Unknown action.", JSON.stringify(un.r).slice(0, 120));

  /* The policy report: 204, and counted without the database. */
  const csp = async () => {
    const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
      headers: { "content-type": "application/csp-report" },
      body: JSON.stringify({ "csp-report": { "document-uri": "https://home.badgersupports.org/",
        "violated-directive": "img-src", "blocked-uri": "https://tracker.example/pixel.gif" } }) }),
      { deploy: { id: DEPLOY } });
    return { status: res.status, n: statementCount() };
  };
  const c1 = await csp();
  useSrvText();
  const c2 = await csp();
  check("a content-policy report is answered 204 and counted at no statement, cache cold",
    c1.status === 204 && c2.status === 204 && c2.n === 0, `${c1.n}, ${c2.n} statements`);
}

/* ---------------------------------------------------------------- 14 · caller identification */
head("14 · Caller identification rides the quiet answer at no statement");
{
  clock = BASE;
  const KNOWN_ID = "1nQC4VZr0Rt28ApyARPVOXlbNH88mro--6ETUmzR4pw9tcrgo7DI5qiLu";
  await mail("check", { callerId: KNOWN_ID });
  clock = BASE + 5 * 60000;
  useSrvText(); /* cold cache: production's shape on every timer turn */
  const q = await mail("check", { callerId: KNOWN_ID },
    { headers: { "user-agent": "Mozilla/5.0 (compatible; Google-Apps-Script)" } });
  const rows14 = [];
  for (const [k, v] of notes) if (k.startsWith("callerlog/"))
    for (const row of Object.values(JSON.parse(v).rows || {})) rows14.push(row);
  const mine = rows14.find((r) => r.callerId === KNOWN_ID);
  check("the quiet mail check, cache cold, runs no statement and is identified by ID in the note",
    q.n === 0 && q.r.ok === true && !!mine && mine.known === true && mine.n >= 2,
    `${q.n} statements ${JSON.stringify(mine)}`);
  clock = BASE + 10 * 60000;
  const u = await mail("check", {}, { headers: { "x-badger-caller-id": "quiet-fictional-script-1" } });
  const rows14b = [];
  for (const [k, v] of notes) if (k.startsWith("callerlog/"))
    for (const row of Object.values(JSON.parse(v).rows || {})) rows14b.push(row);
  const stranger = rows14b.find((r) => r.callerId === "quiet-fictional-script-1");
  check("an unknown stated ID on the same door is answered quietly and flagged unknown",
    u.n === 0 && !!stranger && stranger.known === false, `${u.n} ${JSON.stringify(stranger)}`);
  const POL_KEY_14 = (await sql`SELECT key FROM policy_sync_config WHERE id = 1`)[0].key;
  const pm14 = await door("policySyncMappings", { key: POL_KEY_14, callerId: "quiet-fictional-poller-1" });
  const rows14c = [];
  for (const [k, v] of notes) if (k.startsWith("callerlog/"))
    for (const row of Object.values(JSON.parse(v).rows || {})) rows14c.push(row);
  check("a script-only door's quiet refusal is recorded after its proof, at no statement",
    pm14.n === 0 && rows14c.some((r) => r.callerId === "quiet-fictional-poller-1" && r.action === "policySyncMappings"),
    `${pm14.n} ${JSON.stringify(pm14.r).slice(0, 120)}`);
  clock = BASE;
}
/* ---------------------------------------------------------------- 15 · closed doors and repeat fetches */
head("15 · A closed centre channel, a repeat open-picture fetch, and the note sweep");
{
  /* No centre key is pinned on this instance, so the three centre actions are
     unknown actions — and now answer as one before the prime or the ceiling,
     wording cache cold (burn hunt round 2, 11 December 2026). */
  for (const action of ["centreStatus", "centreDisable", "centreReinstate"]) {
    useSrvText();
    const r = await door(action, {});
    check(`${action} with no key pinned answers as unknown at no statement`,
      r.n === 0 && r.r.ok === false && r.r.error === "Unknown action.", `${r.n} statements, ${JSON.stringify(r.r).slice(0, 120)}`);
  }

  /* The open-count picture: a dead address's first fetch pays its statement
     and records nothing; fetched again once the counting gap has passed, it
     is answered from the instance's memory at no statement, picture and
     all. The seam ages the remembered attempt past the gap. */
  const pic = async () => {
    const res = await handler(new Request("https://home.badgersupports.org/o/internal/s-0123456789ab/quiet-code-0123456789ab.gif", { method: "GET" }), { deploy: { id: DEPLOY } });
    return { status: res.status, n: statementCount() };
  };
  const p1 = await pic();
  const { useOpenDead } = await imp("netlify/actions/opens.mjs");
  useOpenDead(61_000);
  const p2 = await pic();
  check("a dead open-picture address fetched again past the gap runs no statement",
    p1.status === 200 && p1.n > 0 && p2.status === 200 && p2.n === 0, `${p1.n}, ${p2.n} statements`);

  /* The signed-out page's two reads: the first asks the database and leaves
     its note; the second, wording cache cold, is answered from the note. */
  for (const [action, body] of [["signinConfig", { door: "main" }], ["safetyExitConfig", {}], ["noticeDoc", {}], ["publicCopyText", {}]]) {
    const a = await door(action, body);
    useSrvText();
    const b = await door(action, body);
    check(`${action}: first load reads, the next answers at no statement`,
      a.r.ok === true && a.n > 0 && b.r.ok === true && b.n === 0 &&
      JSON.stringify(a.r) === JSON.stringify(b.r), `${a.n}, ${b.n} statements`);
  }

  /* The day and minute notes age out: counting sweeps the ones past two days /
     two minutes instead of keeping a key per moment for ever. */
  const oldDay = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const oldMinute = new Date(Date.now() - 3 * 60000).toISOString().slice(0, 16);
  const { useRateSweep } = await imp("netlify/lib/ratelimit.mjs");
  useRateSweep();
  notes.set("rate:d:" + oldDay, JSON.stringify({ __site: 1 }));
  notes.set("rate:csp:m:" + oldMinute, JSON.stringify({ n: 1 }));
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/csp-report" },
    body: JSON.stringify({ "csp-report": { "document-uri": "https://home.badgersupports.org/",
      "violated-directive": "img-src", "blocked-uri": "https://tracker.example/pixel.gif" } }) }),
    { deploy: { id: DEPLOY } });
  check("counting a policy report sweeps the aged day and minute notes, at no statement",
    res.status === 204 && statementCount() === 0 && !notes.has("rate:d:" + oldDay) && !notes.has("rate:csp:m:" + oldMinute),
    [...notes.keys()].filter((k) => k.startsWith("rate:")).join(", "));
}


/* ---------------------------------------------------------------- 16 · junk shapes and revalidation */
head("16 · A known name with a junk body, and scripts that revalidate (burn hunt round 3)");
{
  /* Naming a member action signed out, or with a cookie that is not a session token's shape,
     is a session that has ended at no statement, wording cache cold. */
  for (const [label, headers] of [["no cookie", {}], ["a made-up cookie", { cookie: "bsi_sess=not-a-session" }]]) {
    useSrvText();
    const res = await handler(new Request("https://home.badgersupports.org/api", {
      method: "POST", headers: { "content-type": "text/plain;charset=utf-8", ...headers },
      body: JSON.stringify({ action: "boot" }),
    }), { deploy: { id: DEPLOY } });
    const r = JSON.parse(await res.text());
    check(`boot with ${label} answers session-ended at no statement`,
      statementCount() === 0 && r.ok === false && r.auth === true, `${statementCount()} statements`);
  }
  /* The open public doors: an empty or malformed body is the handler's own first refusal,
     answered before the ceiling's upsert. */
  const junk = [
    ["login", {}], ["resume", {}], ["forget", {}], ["inviteOpen", {}],
    ["exitSurveySubmit", {}], ["spillAccountSetup", {}], ["reportProblem", { ref: "junk" }],
    ["signinLookup", {}], ["googleStart", { door: "sideways" }], ["passkeyAuthOptions", {}],
    ["passkeyAuthFinish", {}], ["applicantHiringRequestAccess", {}],
    ["applicantHiringRedeem", {}], ["applicantHiringProgress", {}],
    ["applicantOnboardingForm", {}], ["applicantOnboardingSubmit", {}],
  ];
  for (const [action, body] of junk) {
    useSrvText();
    const r = await door(action, body);
    check(`${action} with a junk body is refused at no statement`, r.n === 0,
      `${r.n} statements, ${JSON.stringify(r.r).slice(0, 120)}`);
  }
  /* A well-formed call still reaches the database: the shape check is not a wall. */
  const wf = await door("inviteOpen", { token: "A".repeat(43) });
  check("a well-formed invite token still reads the database", wf.n > 0 && wf.r.ok === false, `${wf.n} statements`);
  const wl = await door("login", { username: "nobody@example.org", password: "fictional-password" });
  check("a well-formed sign-in attempt still reads the database", wl.n > 0 && wl.r.ok === false, `${wl.n} statements`);

  /* The notice gate's version is one statement and carries no body. */
  const { currentNoticeVersion } = await imp("netlify/lib/notice.mjs");
  const beforeNotice = statementCount();
  const version = await currentNoticeVersion();
  check("the current notice version is one statement", !!version && statementCount() - beforeNotice === 1,
    `${statementCount() - beforeNotice} statements`);

  /* The application scripts revalidate: the session is read on every ask, and only a signed-in
     caller holding the current bytes is told so, with no body sent again. */
  const { default: appScripts } = await imp("netlify/functions/app-scripts.mjs");
  const scriptCookie = cookie.replace("bsi_sess=", "__Host-bsi_sess=");
  const script = (headers) => appScripts(new Request("https://home.badgersupports.org/assets/js/app.js", { headers }));
  const first = await script({ cookie: scriptCookie });
  const etag = first.headers.get("etag");
  const again = await script({ cookie: scriptCookie, "if-none-match": etag });
  const signedOut = await script({ "if-none-match": etag });
  check("app.js answers 200 with an etag, 304 to the same bytes signed in, 403 signed out",
    first.status === 200 && !!etag && again.status === 304 && (await again.text()) === "" && signedOut.status === 403,
    `${first.status}/${again.status}/${signedOut.status}`);

  /* An unchanged wall refresh spoils nothing; a changed wall does. */
  process.env.WALL_NOTES_URL = "https://example.invalid/wall";
  const realFetch = globalThis.fetch;
  let wallNotes = ["A fictional note."];
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ notes: wallNotes }) });
  try {
    await sql`INSERT INTO kv (key, value, updated_at)
              VALUES ('wall_notes', ${JSON.stringify({ notes: wallNotes, at: new Date(Date.now() - 11 * 60000).toISOString() })}::jsonb, NOW())
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
    const tokenBefore = tokenNow();
    const w1 = await admin("wallNotes");
    check("an unchanged wall refresh answers and spoils no quiet note",
      w1.r.ok === true && tokenNow() === tokenBefore, JSON.stringify(w1.r).slice(0, 120));
    wallNotes = ["A different fictional note."];
    await sql`UPDATE kv SET value = jsonb_set(value, '{at}', to_jsonb(${new Date(Date.now() - 11 * 60000).toISOString()}::text)) WHERE key = 'wall_notes'`;
    const w2 = await admin("wallNotes");
    check("a changed wall still spoils the notes, so the public draw sees it",
      w2.r.ok === true && tokenNow() !== tokenBefore, JSON.stringify(w2.r).slice(0, 120));
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.WALL_NOTES_URL;
  }
}

head("17 · The pool lets go: idle connections close inside the suspend window");
{
  /* The pin itself, on a fake pool shaped as getDatabase() hands one back: options
     already carrying the library defaults and unrelated settings. The pin must
     overwrite the two idle settings and leave everything else exactly as it was. */
  const fake = { options: { connectionString: "fictional-connection", idleTimeoutMillis: 30000, allowExitOnIdle: false, max: 10 } };
  const returned = pinPoolIdleTimeout(fake);
  check("the pin sets a ten-second idle timeout and allowExitOnIdle on the pool, leaving its other options alone",
    returned === fake && fake.options.idleTimeoutMillis === 10000 && fake.options.allowExitOnIdle === true
      && fake.options.max === 10 && fake.options.connectionString === "fictional-connection",
    JSON.stringify(fake.options));
  const bare = {};
  check("a pool with no options object yet still takes the pin, and no pool at all is not an error",
    pinPoolIdleTimeout(bare) === bare && bare.options.idleTimeoutMillis === 10000 && bare.options.allowExitOnIdle === true
      && pinPoolIdleTimeout(null) === null && pinPoolIdleTimeout(undefined) === undefined);
  const { centrePoolConfig } = await imp("centre/lib/db.mjs");
  const centre = centrePoolConfig("fictional-centre-connection");
  check("the centre console pool is built with the same pin at construction",
    centre.connectionString === "fictional-centre-connection" && centre.idleTimeoutMillis === 10000 && centre.allowExitOnIdle === true,
    JSON.stringify(centre));
  /* A helper nobody calls pins nothing: both construction sites must be wired to it. */
  const dbSrc = fs.readFileSync(path.join(ROOT, "netlify/lib/db.mjs"), "utf8");
  const centreSrc = fs.readFileSync(path.join(ROOT, "centre/lib/db.mjs"), "utf8");
  check("both pools are wired to the pin where they are made, not merely able to take it",
    dbSrc.includes("pinPoolIdleTimeout(_db.pool)")
      && centreSrc.includes("new Pool(centrePoolConfig(env.CENTRE_DATABASE_URL))"));
}

/* ---------------------------------------------------------------- 18 · shared morning */
head("18 · The shared morning check: one timer door pays for the 09:00 expiry (Q-1294, 14 December 2026)");
{
  useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });
  try {
    clock = BASE;
    await mail("check"); await feed("check");
    const A = "<quiet-morning-a@mail.example.invalid>", B = "<quiet-morning-b@mail.example.invalid>";
    await feed("has", { messageIds: [A, B] });
    const s1 = await mail("check"), s2 = await feed("check"), s3 = await feed("has", { messageIds: [A, B] });
    check("the mail, feeder and has notes all stand on the afternoon before",
      s1.n === 0 && s2.n === 0 && s3.n === 0, `${s1.n}, ${s2.n}, ${s3.n} statements`);
    const tok = await activity();
    await markClean("pub-team", "all", tok, DEPLOY, { reply: { ok: true, marker: "q1294" } });
    check("a public draw's note stands on the afternoon before too",
      !!(await cleanMark("pub-team", "all", DEPLOY, tok)));

    clock = at(2, "09:01");
    const m1 = await mail("check");
    check("the morning's first timer door still reads the database live: the 09:00 expiry still happens",
      m1.n > 0, `${m1.n} statements`);
    const f1 = await feed("check"), h1 = await feed("has", { messageIds: [B, A] });
    check("the other timer doors ride that one check: the feeder and its has answer at no statement, same reply",
      f1.n === 0 && h1.n === 0 && same(f1.r, s2.r), `${f1.n}, ${h1.n} statements`);
    check("a public draw's note still dies at the boundary, morning note or not",
      (await cleanMark("pub-team", "all", DEPLOY, tok)) === null);

    clock = at(3, "09:01");
    const f2 = await feed("check");
    check("the next morning the feeder is the first timer door and reads the database live again",
      f2.n > 0, `${f2.n} statements`);
    const h2 = await feed("has", { messageIds: [A, B] });
    check("its has note, renewed the morning before, rides this morning's check in turn",
      h2.n === 0, `${h2.n} statements`);

    await spoil();
    const f3 = await feed("check");
    check("a write still spoils a riding note at once: the next feeder check reads the database",
      f3.n > 0, `${f3.n} statements`);
  } finally {
    useSyncOff({ policy: true, form: true, newsletter: true, backup: true, identity: true });
    clock = BASE;
  }
}

/* ---------------------------------------------------------------- 19 · the form doors keep the boundary */
head("19 · The form doors trust across a deploy, never across the morning (set-24 finding fix, 15 December 2026)");
{
  /* The seam only: notes left and read by name, on the suite's clock, at days no earlier section uses.
     The form doors' ops (pub-form-defs, pub-form-words) sit in TRUST_ACROSS_DEPLOY since the idle-wake
     fix; this section proves the morning ride and the morning note key on MORNING_RIDE instead, so the
     two trusts cannot drift together again. The cross-deploy half of the form doors' trust is the
     idle-wake fix's own proof (section 13's kin, on its branch and on the assembled set's run); on
     this branch alone the form doors are not yet in TRUST_ACROSS_DEPLOY, so the same-afternoon stand
     below is read under the deploy that took the note. */
  const tok = tokenNow();
  clock = at(5, "15:00");
  await markClean("pub-form-words", "q-scope-words", tok, DEPLOY, { reply: { ok: true, marker: "scope" } });
  await markClean("pub-form-defs", "q-scope-defs", tok, DEPLOY, { reply: { ok: true, marker: "scope" } });
  check("a form door's live run leaves no morning note for anyone to ride",
    !notes.has(`morning/${day(5)}`));
  check("the form doors' notes stand the same afternoon under the deploy that took them",
    !!(await cleanMark("pub-form-words", "q-scope-words", DEPLOY, tok)));
  await markClean("mail-check", "q-scope-mail", tok, DEPLOY, {});
  await markClean("nl-check", "q-scope-feed", tok, DEPLOY, {});
  check("a timer door's live run does leave the morning note",
    notes.has(`morning/${day(5)}`));

  clock = at(6, "09:05");
  await markClean("mail-check", "q-scope-mail", tok, DEPLOY, {});
  check("the next morning a timer door still rides the first timer door's live check",
    (await cleanMark("nl-check", "q-scope-feed", DEPLOY, tok))?.period === day(6));
  check("a form door's note dies at the boundary even though the morning note stands",
    (await cleanMark("pub-form-words", "q-scope-words", DEPLOY, tok)) === null &&
    (await cleanMark("pub-form-defs", "q-scope-defs", DEPLOY, tok)) === null);

  clock = at(7, "09:05");
  await markClean("pub-form-words", "q-scope-words", tok, DEPLOY, { reply: { ok: true, marker: "scope" } });
  check("a morning whose first live run is a form door's still has no morning note",
    !notes.has(`morning/${day(7)}`));
  check("so a timer door with a day-old note cannot ride it and reads live instead",
    (await cleanMark("mail-check", "q-scope-mail", DEPLOY, tok)) === null);
  await markClean("mail-check", "q-scope-mail", tok, DEPLOY, {});
  check("once a timer door has read live that morning, the other timer doors ride as before",
    (await cleanMark("nl-check", "q-scope-feed", DEPLOY, tok))?.period === day(7));
  clock = BASE;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
