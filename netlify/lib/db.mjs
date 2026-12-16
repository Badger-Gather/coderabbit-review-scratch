/* The only file that knows which database this is.
 *
 * Two modes, one interface:
 *
 *   DEPLOYED — Netlify's Postgres, reached through @netlify/database.
 *   LOCAL    — Postgres compiled to WebAssembly, running inside this process. No server to
 *              install, no container, no connection string. Set BSI_LOCAL_DB=1.
 *
 * The local mode exists because a production deploy costs 15 credits and building this by
 * deploying after every edit spent a month's allowance in a day. Everything can now be built
 * and proven on a laptop for nothing, and Netlify sees a deploy when there is something worth
 * deploying.
 *
 * Every handler talks SQL through `sql` and nothing else, so the difference stops here.
 */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import url from "node:url";

const LOCAL = process.env.BSI_LOCAL_DB === "1";
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const MIGRATIONS = path.resolve(HERE, "..", "database", "migrations");

/* ---------- deployed ---------- */

/* SHORT POOL IDLE TIMEOUT, PINNED (11 December 2026, Nicholas: "Adopt pool timeouts").
   getDatabase() takes no pool options -- only a connection string and debug -- and hands
   back a pg.Pool (server driver) or a Neon serverless Pool whose idle defaults (10s /
   30s) happen to sit inside the database's five-minute suspend window today, but only
   by the libraries' choice, not ours. A pooled connection held open across that window
   works against the database suspending between calls, so the pin is stated here
   instead of rested on a default a library upgrade could move. Writing the pool's own
   options after construction is effective because pg-pool -- and the Neon pool, same
   lineage -- reads options.idleTimeoutMillis and options.allowExitOnIdle when a client
   is released, not once at construction; and netlifyDb() pins before the first
   statement runs, so no client is ever released under the unpinned defaults. Ten
   seconds is well inside the suspend window and long enough that back-to-back
   statements in one request reuse the connection; allowExitOnIdle lets an idle pool
   stop holding the process open. Live requests are unchanged: a busy client is never
   timed out, only an idle one is closed sooner. */
export function pinPoolIdleTimeout(pool) {
  if (!pool) return pool;
  pool.options = pool.options || {};
  pool.options.idleTimeoutMillis = 10000;
  pool.options.allowExitOnIdle = true;
  return pool;
}

let _db = null;
async function netlifyDb() {
  if (!_db) {
    const { getDatabase } = await import("@netlify/database");
    /* A FALLBACK HOST HAS NO NETLIFY RUNTIME (28 November 2026, fallback rehearsal F3).
       The no-argument call finds its configuration only inside the Netlify runtime and
       throws MissingDatabaseConnectionError anywhere else, even with a connection string
       sitting in the environment -- so as shipped, Connect could not run against a
       fallback database at all. When NETLIFY_DATABASE_URL is set, hand the string over
       explicitly: the documented form, proven against a restored fallback database in the
       rehearsal. The variable is not a project variable on Netlify (docs/DECISIONS.md),
       so there the deployed call stays the no-argument one, unchanged. */
    const connectionString = process.env.NETLIFY_DATABASE_URL;
    _db = connectionString ? getDatabase({ connectionString }) : getDatabase();
    pinPoolIdleTimeout(_db.pool);
  }
  return _db;
}

/* ---------- local ---------- */

let _localReady = null;
async function localDb() {
  if (_localReady) return _localReady;
  _localReady = (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    /* In memory unless a path is given. A path makes the roster survive a restart, which is
       what you want while building a screen and rerunning it twenty times. */
    const db = process.env.BSI_LOCAL_DB_PATH ? new PGlite(process.env.BSI_LOCAL_DB_PATH) : new PGlite();
    /* The same migration files the platform applies on deploy, in the same order, so local
       and deployed cannot drift into different schemas.
       A KEPT DATABASE (`ops/dev.mjs --keep`) RUNS EACH FILE ONCE, as the platform does, and remembers which in
       _local_migrations. Replaying every file on every start broke it from 034 on (INVITE-21OCT, 21 October 2026):
       031 puts back its own list of eight email kinds, and an invitation email already stored is not on it. A
       database in memory starts empty every time, so it still runs every file. */
    if (existsSync(MIGRATIONS)) {
      const kept = !!process.env.BSI_LOCAL_DB_PATH;
      if (kept) await db.exec("CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
      const done = kept ? new Set((await db.query("SELECT name FROM _local_migrations")).rows.map((r) => r.name)) : new Set();
      for (const dir of readdirSync(MIGRATIONS).sort()) {
        const file = path.join(MIGRATIONS, dir, "migration.sql");
        if (!existsSync(file) || done.has(dir)) continue;
        await db.exec(readFileSync(file, "utf8"));
        if (kept) await db.query("INSERT INTO _local_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING", [dir]);
      }
    }
    return db;
  })();
  return _localReady;
}

/* A tagged template over PGlite, matching the shape @netlify/database returns: an array of
   row objects. Values are parameterised as $1, $2 … and never interpolated. */
async function localQuery(strings, values) {
  const db = await localDb();
  let text = "";
  strings.forEach((part, i) => { text += part + (i < values.length ? `$${i + 1}` : ""); });
  const res = await db.query(text, values);
  return res.rows || [];
}

/* ---------- did this request change anything? ----------
 *
 * The edit log needs to know whether an action wrote, and there is exactly one honest place
 * to learn that: here, where every statement passes.
 *
 * The alternative was a `writes: true` flag on each of the 33 admin routes, and it was
 * rejected for the reason this repo keeps paying for — a list that has to be kept in step
 * with another list. A flag somebody forgets produces a write that is never logged, and it is
 * invisible: the log looks healthy, it is simply missing the row that mattered. Counting real
 * statements means a NEW ACTION IS LOGGED BECAUSE IT WRITES, not because anybody remembered.
 *
 * It also gives the privacy rule its teeth. A read-only action executes no INSERT, UPDATE or
 * DELETE, so it can never produce a row — which is what stops the edit log from quietly
 * becoming a record of which panes an admin opened.
 *
 * AsyncLocalStorage rather than a module counter: one function instance can be handling
 * several requests at once, and a shared counter would attribute one director's write to
 * another director's request.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const WRITES = new AsyncLocalStorage();
/* Anchored at the start of the STATEMENT — but the statement is every literal fragment of the
 * template, not just the first one.
 *
 * LOG-001, 7 September 2026. This used to read strings[0] alone, on the stated ground that
 * "`sql` is called as sql`INSERT INTO …`, never with the verb in an interpolated value". True
 * of 62 of the 63 write statements in netlify/ and false of the one that matters most:
 * restoreWritePeople() (netlify/actions/content.mjs) is
 *
 *     WITH src AS (SELECT * FROM jsonb_to_recordset(${…}) AS t(…)), gone AS (…),
 *          up AS (INSERT INTO people …) DELETE FROM sessions WHERE …
 *
 * so its first fragment ends inside the CTE and carries no verb at all. The whole roster half
 * of a site restore — every person's tier and active flag rewritten, and the sessions of
 * everyone whose permission changed deleted — counted as ZERO writes, which means
 * writesSeen() was false and editlog.record() returned 0 without a row. The most consequential
 * write this site performs was the one it could fail to log.
 *
 * Joining the fragments is safe because the verb still has to be at the START of the statement:
 * exactly two statements in netlify/ begin with WITH and both are writes, and a plain
 * SELECT … ${x} still fails the anchor on its first character. An interpolated VALUE cannot
 * reach this text — the fragments are the literal halves of the template, and the values are
 * the other argument. */
const WRITE_VERB = /^\s*(?:WITH\b[\s\S]*?\b)?(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE)\b/i;

/** Run `fn` with a fresh write counter. Returns whatever `fn` returns. `span`, when given, is the
 *  object the counter lives in, so the caller can read it after `fn` has finished — api.mjs reads
 *  `span.all` to learn whether anything at all was written (netlify/lib/quiet.mjs says why). */
export function trackWrites(fn, span) {
  const s = Object.assign(span || {}, { n: 0, quiet: 0, checkin: 0, all: 0, verbs: [], tables: [] });
  return WRITES.run(s, fn);
}
/** How many modifying statements have run inside the current trackWrites() span. */
export function writesSeen() {
  const s = WRITES.getStore();
  return s ? s.n : 0;
}
/** Which verbs, for a suite that wants to prove the counter counts the right things. */
export function writeVerbs() {
  const s = WRITES.getStore();
  return s ? s.verbs.slice() : [];
}
/** Which tables were written. The edit log uses this to withhold the payload of anything
 *  that set a credential — see the note in editlog.mjs. */
export function writeTables() {
  const s = WRITES.getStore();
  return s ? s.tables.slice() : [];
}
const WRITE_TABLE = /\b(?:INTO|UPDATE|DELETE\s+FROM)\s+([a-z_][a-z0-9_]*)/i;

/* HOUSEKEEPING IS NOT AN EDIT.
 *
 * Some reads tidy up on their way past — reading the events list sweeps images whose event is
 * long gone. Those are real INSERTs and DELETEs, and counting them made the edit log record a
 * row every time any member opened the Events page. That is worse than noise: a row per page
 * view is a record of who opened what, which is precisely what iron rule 9 forbids, arriving
 * through the back door of a feature built to respect it.
 *
 * So maintenance says so, at the one place it happens. Anything else that starts writing on a
 * read has to make the same declaration, which is a decision somebody takes deliberately
 * rather than a default that quietly turns the log into a tracker.
 *
 * Found by looking at the pane, not by a test: the log's first three rows were "Events",
 * "Login" and a save.
 */
export async function asMaintenance(fn) {
  const s = WRITES.getStore();
  if (!s) return fn();
  s.quiet++;
  try { return await fn(); } finally { s.quiet--; }
}

/* A CHECK-IN IS NOT EVEN HOUSEKEEPING. An Apps Script timer that calls to say "I ran" writes the
 * time it ran, and nothing it wrote changes what the next call will find. Housekeeping still
 * counts as a change for the quiet layer (`all`), because a swept row IS a changed row; a
 * check-in does not, or every timer call would spoil the note that lets the next one skip the
 * database. Declared at the one place each check-in is written, like asMaintenance. */
export async function asCheckIn(fn) {
  const s = WRITES.getStore();
  if (!s) return fn();
  s.quiet++;
  s.checkin++;
  try { return await fn(); } finally { s.quiet--; s.checkin--; }
}

function noteStatement(strings) {
  const s = WRITES.getStore();
  if (!s) return;
  /* Every literal fragment, joined by the space an interpolated value would have occupied —
     see the note on WRITE_VERB. A one-fragment template joins to itself, so the 62 statements
     that were already counted are counted identically. */
  const text = Array.isArray(strings) ? Array.from(strings).join(" ") : String(strings || "");
  const m = WRITE_VERB.exec(text);
  if (!m) return;
  /* VIEW AS — THE GUARD (23 November 2026). While an admin is viewing Connect as a member,
   * the router marks the span (viewGuard), and a statement that would write is refused
   * HERE, before it runs — not after, when the counting happens, because by then the
   * change would already be made. This is the one place every statement passes, which
   * is what makes the rule structural rather than a list of actions somebody remembered
   * to declare read-only: a new action written next year is read-only inside a view
   * because it writes through this function, not because anybody flagged it.
   * QUIET WRITES ARE REFUSED TOO (24 November 2026). The first build exempted statements
   * inside asMaintenance()/asCheckIn(), as housekeeping that is not the member's act.
   * The exemption emptied the guarantee: the wrappers are a declaration about the change
   * LOG, not about whose data changes, and member acts are written inside them on
   * purpose to keep them out of that log — compassFamiliar, compassForget and
   * compassSubmit (netlify/actions/compass.mjs), sendResourceSuggestion
   * (netlify/actions/suggestions.mjs) and the People Quiz submit all carry their real
   * writes inside asMaintenance(), so a view could state a member's familiarity, clear
   * it, answer in their name and spend their points, and file a suggestion as them, each
   * write committed before any later statement in the same request could be refused.
   * So the guard reads nothing but the mark: while a view is live, no statement in the
   * span writes, whatever wrapper it carries. Housekeeping a read would have done inside
   * a view (the events-image sweep, a cache refresh) is refused with the rest and simply
   * happens on the next request nobody is viewing through; nothing the view itself needs
   * is written inside the span — its own bookkeeping (the record, the session's
   * last_seen, the Change History rows for its start and end) all happens outside it, in
   * the router, and the end action is exempt from the mark for the same reason. The error
   * is flagged, not worded — the router holds the viewed member's name and composes the
   * sentence (netlify/functions/api.mjs). */
  if (s.viewGuard) {
    const e = new Error("a view is read-only");
    e.viewAsRefusal = true;
    throw e;
  }
  if (!s.checkin) s.all++;
  if (s.quiet) return;
  s.n++;
  s.verbs.push(m[1].toUpperCase());
  const t = WRITE_TABLE.exec(text);
  if (t && s.tables.indexOf(t[1].toLowerCase()) === -1) s.tables.push(t[1].toLowerCase());
}

/* ---------- the interface every handler uses ---------- */

/* ---------- counting statements, for Q21 only ----------
 *
 * Q21 asks for the bill "measured before and after", and the only honest place to count
 * statements is here, where every one of them passes. It is OFF unless BSI_COUNT_SQL=1, so
 * production does not even test the flag per statement — the boolean is read once at module
 * load.
 *
 * A module-level integer rather than AsyncLocalStorage on purpose: the session read and the
 * rate limiter both run BEFORE trackWrites() opens its span, so a per-span counter would
 * miss exactly the statements this phase is trying to remove. The probe drives one request
 * at a time, which is what makes a shared counter safe to read as a per-request delta.
 * THAT LIMIT USED TO BE "stated in ops/_probe_bill.mjs rather than assumed" and that file is
 * not in this tree (SCHEMA-5, 16 September 2026), so the limit is stated HERE instead: read
 * this counter as a per-request delta only while one request is in flight. A concurrent
 * caller makes the number meaningless and nothing detects that.
 */
const COUNTING = process.env.BSI_COUNT_SQL === "1";
let _stmts = 0;
export function statementCount() { return _stmts; }
export function resetStatementCount() { _stmts = 0; }

/* WHETHER THE DATABASE IS ANSWERING, for the public Status page (netlify/lib/quiet.mjs). Two counts for this function
   instance, always on: statements asked for and statements answered. A statement refused for its content, such as a
   duplicate key, is the database answering, so it is counted too; only a failure with no SQLSTATE is not. A count read
   across a request can include a concurrent request's statement in the same instance, which is still the database
   answering. */
let _asked = 0, _answered = 0;
export const statementsAsked = () => _asked;
export const statementsAnswered = () => _answered;
const SQLSTATE = /^[0-9A-Z]{5}$/;

/* Suites only: a function in place of the local database's answer, which may throw or never settle. The live path
   never reads it. */
let localFault = null;
export function useLocalDatabaseFault(fn) { localFault = fn || null; }

export function sql(strings, ...values) {
  if (COUNTING) _stmts++;
  noteStatement(strings);
  _asked++;
  const answer = !LOCAL ? netlifyDb().then((db) => db.sql(strings, ...values))
    : localFault ? Promise.resolve().then(() => localFault(strings.join(" "))).then(() => localQuery(strings, values))
    : localQuery(strings, values);
  answer.then(() => { _answered++; }, (e) => { if (e && SQLSTATE.test(String(e.code || ""))) _answered++; });
  return answer;
}

export function pool() {
  if (LOCAL) throw new Error("pool() has no local equivalent — use sql`` instead");
  return netlifyDb().then((db) => db.pool);
}

export const isLocal = () => LOCAL;
