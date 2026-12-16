/* A reset code stops working — proved against the real credential reader and the real schema.
 *
 * WHY THIS EXISTS. AUTH-001, 28 August 2026: `adminResetPassword` retires every password on an
 * account and issues a six-digit code, returned in clear for a director to hand over. The code
 * had no expiry — no column for one, and neither `pickCredential` nor `verifyPassword` looked
 * at a clock — so a code read over somebody's shoulder in August still opened that account in
 * March. The audit could only document it: "expiry can only be documented, not reproduced
 * without time travel."
 *
 * IT DOES NOT NEED TIME TRAVEL. It needs a row whose expiry is in the past, which is one INSERT.
 * This file makes a throwaway in-memory database, applies EVERY migration the platform applies
 * (that is what importing db.mjs with BSI_LOCAL_DB=1 does — so migration 012 is under test here,
 * not assumed), writes the three kinds of credential with expiries either side of now, and asks
 * the real `verifyPassword` whether each one opens the account.
 *
 * NO SERVER AND NO NETWORK — the database is compiled into this process and is gone when it
 * exits, so it belongs in the source pass that runs on every change.
 */

/* BEFORE the import, not after: db.mjs reads this at module load to decide which database it
   is, and getting it wrong here would point a test at production. */
process.env.BSI_LOCAL_DB = "1";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const { sql } = await import("../netlify/lib/db.mjs");
const { verifyPassword, makeCredential, pickCredential, resetCodeExpiry,
        RESET_CODE_TTL_HOURS, SESSION_HOURS } = await import("../netlify/lib/auth.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nA reset code stops working\n${"=".repeat(64)}`);

check("the window is stated once, as a named number of hours",
      typeof RESET_CODE_TTL_HOURS === "number" && RESET_CODE_TTL_HOURS > 0,
      `RESET_CODE_TTL_HOURS = ${String(RESET_CODE_TTL_HOURS)}`);

/* ---- 0 · HOW LONG THE WINDOW ACTUALLY IS ----
   RIG-DEAD-3, 31 August 2026. Everything below this block used to write its own rows at
   `hoursFromNow(±1)` and ask verifyPassword about those, so it proved that AN expiry is
   enforced and nothing at all about how long it is. Wave 0.1 measured that:
   RESET_CODE_TTL_HOURS widened from twelve hours to TEN YEARS and this file stayed 10 passed,
   0 failed (wave0/REPORT-W01.md §3(c)). Meanwhile auth.mjs:117 and 012_reset_expiry's own
   header both say, in as many words, "ops/p15_resetexpiry.mjs is what fails if the two stop
   agreeing" — a guarantee written down twice and implemented nowhere, which is worse than no
   guarantee, because the next person to change the number reads it and believes it.

   Four assertions, and they close four different doors:
     · the constant against the migration's INTERVAL — the number is written twice because SQL
       cannot read JavaScript, and this is the thing both comments promise;
     · the constant against SESSION_HOURS — the actual reasoning recorded in auth.mjs is that a
       reset code "may not outlive a session", so widening BOTH copies still has to answer to a
       number this build decided for another reason;
     · resetCodeExpiry() against the constant — that function is what the action calls, and a
       constant nothing reads is decoration;
     · and the ACTION against resetCodeExpiry() — a source read, because the alternative is an
       inline date at the one call site, which would leave every assertion above green. */
const migration = fs.readFileSync(
  path.join(ROOT, "netlify/database/migrations/012_reset_expiry/migration.sql"), "utf8");
const iv = /INTERVAL\s+'(\d+)\s+hours?'/i.exec(migration);
check("the migration states the window as a number of hours", !!iv,
      "no `INTERVAL '<n> hours'` in 012_reset_expiry/migration.sql");
check("the migration's INTERVAL and RESET_CODE_TTL_HOURS are the same number",
      !!iv && Number(iv[1]) === RESET_CODE_TTL_HOURS,
      `migration says ${iv ? iv[1] : "?"} hours, auth.mjs says ${RESET_CODE_TTL_HOURS}`);

/* Not a fourth copy of "12": the RULE, as auth.mjs states it. A code is strictly more dangerous
   than a session — it is a credential rather than a proof of one, and it travels through a reply
   and then through a conversation — so it may not last longer than one. */
check("a reset code cannot outlive a session",
      RESET_CODE_TTL_HOURS <= SESSION_HOURS,
      `RESET_CODE_TTL_HOURS ${RESET_CODE_TTL_HOURS} > SESSION_HOURS ${SESSION_HOURS}`);

const T0 = Date.UTC(2026, 7, 31, 12, 0, 0);
check("resetCodeExpiry() dates a code exactly that many hours ahead",
      Date.parse(resetCodeExpiry(T0)) - T0 === RESET_CODE_TTL_HOURS * 3600 * 1000,
      `${resetCodeExpiry(T0)} is ${(Date.parse(resetCodeExpiry(T0)) - T0) / 3600000} hours after the moment it was minted`);

/* THE CALL SITE THAT MINTS A CODE. If it stopped calling resetCodeExpiry() the constant would
   still be right, the migration would still agree, and codes issued down that path would carry
   whatever date somebody typed instead. 012_reset_expiry's own header names a pair — "`adminResetPassword`
   and `adminMergePeople` both write one now" — which was true when it was written. MERGE-KEEP-PASSWORD,
   10 October 2026: a merge no longer makes a code (his ruling, "when merge accounts happen, the password
   should not reset"), so adminResetPassword is the one writer. Counted, not merely found: a writer added
   later fails this line until it is counted here and dated like the first. */
const people = fs.readFileSync(path.join(ROOT, "netlify/actions/people.mjs"), "utf8");
const resetInserts = [...people.matchAll(/INSERT INTO credentials[\s\S]{0,400}?'reset'[\s\S]{0,400}?`/g)]
  .map((m) => m[0]);
check("the one writer still inserts a reset credential", resetInserts.length === 1,
      `found ${resetInserts.length} reset INSERTs in netlify/actions/people.mjs`);
const dated = resetInserts.filter((s) => /resetCodeExpiry\(\)/.test(s));
check("…and dates it from resetCodeExpiry() rather than by hand",
      dated.length === resetInserts.length && resetInserts.length > 0,
      `${dated.length} of ${resetInserts.length} call it`);

/* The column has to exist before anything below can mean anything. Asked of the schema rather
   than of the migration file, so a migration that is written and never applied is visible. */
const cols = await sql`
  SELECT column_name FROM information_schema.columns
   WHERE table_name = 'credentials'`;
check("the credentials table carries an expiry",
      cols.some((c) => c.column_name === "expires_at"),
      cols.map((c) => c.column_name).join(", "));

const WHO = "expiry@wisc.edu";
await sql`INSERT INTO people (username, name, tier, active) VALUES (${WHO}, 'Expiry Test', 'member', TRUE)
          ON CONFLICT (username) DO NOTHING`;

const CODE = "123456";
async function putReset(expiresAt) {
  const c = await makeCredential(CODE);
  await sql`DELETE FROM credentials WHERE username = ${WHO}`;
  await sql`
    INSERT INTO credentials (username, kind, algo, hash, salt, iterations, expires_at)
    VALUES (${WHO}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${expiresAt})`;
}
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();

/* ---- 1 · in the window, it opens the account. The negative case first, because a check that
        only ever asserts a refusal is satisfied by a reader that refuses everything. ---- */
await putReset(hoursFromNow(1));
const fresh = await verifyPassword(WHO, CODE);
check("a code inside its window signs the person in",
      fresh && fresh.ok === true && fresh.how === "reset", JSON.stringify(fresh));

/* ---- 2 · past its expiry, it does not ---- */
await putReset(hoursFromNow(-1));
const stale = await verifyPassword(WHO, CODE);
check("a code past its expiry does not", stale && stale.ok === false, JSON.stringify(stale));

/* One second past, not one hour: an expiry that is only enforced generously is a window with a
   soft edge, and nobody can say where the edge is. */
await putReset(new Date(Date.now() - 1000).toISOString());
const justStale = await verifyPassword(WHO, CODE);
check("a code one second past its expiry does not either",
      justStale && justStale.ok === false, JSON.stringify(justStale));

/* ---- 2b · AND THE EDGE IS WHERE THE CONSTANT PUTS IT ----
   RIG-DEAD-3. The two cases above hand the database a date this file made up, so they pass
   against any window at all. These two mint the row the way `adminResetPassword` mints it —
   through resetCodeExpiry() — from a moment just inside and just outside the stated window, and
   ask the real reader. Widen RESET_CODE_TTL_HOURS on its own and the assertions above still see
   the number they were given; these two are what bind the enforced edge to the number the code
   claims, at the only place the two can be told apart: the boundary itself. */
const MINUTE = 60 * 1000;
const windowMs = RESET_CODE_TTL_HOURS * 3600 * 1000;
await putReset(resetCodeExpiry(Date.now() - windowMs + MINUTE));
const nearlyOut = await verifyPassword(WHO, CODE);
check(`a code minted ${RESET_CODE_TTL_HOURS}h ago, one minute short of the window, still signs the person in`,
      nearlyOut && nearlyOut.ok === true && nearlyOut.how === "reset", JSON.stringify(nearlyOut));

await putReset(resetCodeExpiry(Date.now() - windowMs - MINUTE));
const justOut = await verifyPassword(WHO, CODE);
check(`a code minted one minute more than ${RESET_CODE_TTL_HOURS}h ago does not`,
      justOut && justOut.ok === false, JSON.stringify(justOut));

/* ---- 3 · and a reset row with NO expiry is treated as expired ----
   Fail closed. Every row migration 012 found was given one, and `adminResetPassword` writes one
   now (so did `adminMergePeople`, until 10 October 2026) — so a reset credential with no expiry is a row this
   build did not make, and the safe reading of a credential nobody can date is that it is old. */
const c = await makeCredential(CODE);
await sql`DELETE FROM credentials WHERE username = ${WHO}`;
await sql`
  INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
  VALUES (${WHO}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations})`;
const undated = await verifyPassword(WHO, CODE);
check("a reset code with no expiry at all is treated as expired",
      undated && undated.ok === false, JSON.stringify(undated));

/* ---- 4 · AND THE OTHER TWO KINDS ARE UNTOUCHED ----
   `own` and `starter` have no expiry and must not grow one by accident. A guard written as
   "drop any credential whose expires_at is not in the future" would lock every member out of
   the site on the day it shipped, and would pass every assertion above while doing it. */
for (const kind of ["own", "starter"]) {
  const k = await makeCredential(CODE);
  await sql`DELETE FROM credentials WHERE username = ${WHO}`;
  await sql`
    INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
    VALUES (${WHO}, ${kind}, ${k.algo}, ${k.hash}, ${k.salt}, ${k.iterations})`;
  const out = await verifyPassword(WHO, CODE);
  check(`a ${kind} password still signs the person in, with no expiry on it`,
        out && out.ok === true && out.how === kind, JSON.stringify(out));
}

/* ---- 5 · the order still falls through rather than jamming ----
   An expired reset must not shadow a starter that is still good. Asked of `pickCredential`
   directly, because this is a property of the ORDER and ops/p1_order.mjs owns the rest of it. */
const row = (kind, expires_at) => ({ kind, algo: "pbkdf2-sha256", hash: "h", salt: "s",
                                     iterations: 210000, expires_at });
check("an expired reset code does not shadow a starting password that is still good",
      (pickCredential([row("reset", hoursFromNow(-1)), row("starter", null)]) || {}).kind === "starter",
      JSON.stringify(pickCredential([row("reset", hoursFromNow(-1)), row("starter", null)])));
check("…and an own password still beats a reset code that is in date",
      (pickCredential([row("own", null), row("reset", hoursFromNow(1))]) || {}).kind === "own");

console.log(`\n${pass} passed, ${fail} failed\n`);
