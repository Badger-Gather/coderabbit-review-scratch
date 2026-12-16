/* Every action declares who may call it — and the check is STRUCTURAL, not advisory.
 *
 * This file exists because of a defect that was invisible for as long as the comment
 * describing it claimed to have closed it. `netlify/functions/api.mjs` used to say that an
 * action without a tier "is a syntax error here, not a review miss". It was not. `{ run() {} }`
 * is a valid object literal, and the router treated it as admin-equivalent because it failed
 * every `!==` test in turn — safe against `public` and `user`, and FAIL-OPEN against the two
 * strictest tiers. `tier: "supper"` never met the super check. `tier: "aera"` skipped the
 * directorate scoping entirely.
 *
 * That was proved on a running server on 31 July 2026 rather than argued from source: one
 * letter changed on `adminSaveEventTaxonomies`, and a plain non-super director saved it.
 *
 * WHAT RETIRES BECAUSE THIS EXISTS. `gates/parity.mjs`'s own untiered check, which
 * `parity.mjs:98-102` already admits in writing can never fire, and `ops/cal_parity_tiers.mjs`,
 * which accepted the wrong failure message through an `||` alternative and still reported
 * "4/4 — the check discriminates". A check that cannot fail is worse than no check: it
 * occupies the space where a real one would go. This is not a new layer on top of those two;
 * it is what is left after they come out.
 *
 * WHY A THROW AND NOT A FINDING. Three gates in this project were dead on 31 July 2026 and
 * every one of them read as clean — `integrity.mjs` crashing before its first check,
 * `parity.mjs`'s untiered branch, and five fast gates that `check.mjs` never started. A check
 * that prints can be skipped, unread, or dead. A check that refuses to let the program exist
 * cannot be any of those. `assertTiers()` runs at module load in `api.mjs`, so a misspelt tier
 * stops the function booting, the deploy fails to publish, and the last working version stays
 * up. Fail to start beats fail open, and the cost is one call at import time.
 *
 * This file's job is the other half: prove the throw fires, and prove it NAMES ITS REAL CAUSE.
 * A check that goes red for a reason it does not name sends you to the wrong place with
 * confidence, which is how `cal_editable` reported 5/5 while being 2/5.
 */

import { ROUTES_TIER_REPORT, RATE_EXEMPT_REPORT, BOOT_REPORT, BOOT_COMPOSES, assertBoot,
         assertTiers, TIERS, ROUTES } from "../netlify/functions/api.mjs";
/* MAINT-001 — the limiter's never-refuse list is the second thing api.mjs refuses to start
   without, so it is checked here, in the file that proves those refusals fire and name their
   cause. The list and the predicate are imported rather than retyped: a copy of the names here
   would go on passing after somebody changed them. */
import { ALWAYS, assertRateExemptions } from "../netlify/lib/ratelimit.mjs";

let pass = 0, fail = 0;
const t = (name, ok, detail) => {
  if (ok) { pass++; console.log("  ok    " + name); }
  else { fail++; console.log("  FAIL  " + name + (detail ? " — " + detail : "")); }
};

/* --- the real table --- */
t("the backend's own action table starts, so every live action declares a real tier",
  typeof ROUTES_TIER_REPORT === "object" && ROUTES_TIER_REPORT.total > 0,
  "importing api.mjs did not throw, but the report is missing");

t("all five tiers are known to the check, `area` included",
  TIERS.length === 5 && ["public", "user", "admin", "area", "super"].every((x) => TIERS.includes(x)),
  "TIERS = " + JSON.stringify(TIERS));

/* --- CALIBRATION: break it five ways, and require each failure to name its own cause ---
   Break each CAUSE separately, not each symptom. All five of these produce the same
   observable outcome — an over-permissive action — so a single "it threw" assertion could
   not tell them apart, and would stay green if four of the five branches were deleted. */
const breaks = [
  ["an action that declares no tier at all", { a: { run() {} } }, "declares no tier"],
  ["an action whose tier is an empty string", { a: { tier: "", run() {} } }, "declares no tier"],
  ["`super` misspelt as `supper` — the one proved exploitable on a live server",
    { a: { tier: "supper", run() {} } }, 'tier "supper" is not one of'],
  ["`area` misspelt as `aera`, which silently drops the directorate scoping",
    { a: { tier: "aera", run() {} } }, 'tier "aera" is not one of'],
  ["a tier that is not a string at all", { a: { tier: 3, run() {} } }, "tier is number, not a string"],
];
for (const [name, table, mustSay] of breaks) {
  let msg = null;
  try { assertTiers(table); } catch (e) { msg = e.message; }
  t(name, msg !== null && msg.includes(mustSay),
    msg === null ? "IT DID NOT THROW" : "it threw, but the message never says «" + mustSay + "»");
}

/* A clean table must NOT throw — without this, an assertTiers() that threw unconditionally
   would score full marks above. The negative case is the one that keeps the others honest. */
let cleanErr = null;
try { assertTiers({ a: { tier: "public", run() {} }, b: { tier: "area", run() {} }, c: { tier: "super", run() {} } }); }
catch (e) { cleanErr = e.message; }
t("a table where every tier is spelt correctly is left alone", cleanErr === null, cleanErr);

/* --- MAINT-001 · the rate limiter's never-refuse list names real actions ---
   The list said `logout` and the action is `forget`. Nothing was unprotected — `forget` was on
   the list beside it — but a name that matches no action protects nothing while reading as
   though it does, and there was no way to tell the two apart. */
t("the backend starts, so every name on the limiter's never-refuse list is an action",
  typeof RATE_EXEMPT_REPORT === "object" && RATE_EXEMPT_REPORT.total > 0,
  "importing api.mjs did not throw, but the report is missing");

const deadExemptions = [...ALWAYS].filter((n) => !Object.prototype.hasOwnProperty.call(ROUTES, n));
t("and none of them is a name the router has never heard of",
  deadExemptions.length === 0, "not actions: " + deadExemptions.join(", "));

t("signing out is exempt under the name it actually has",
  ALWAYS.has("forget") && !ALWAYS.has("logout"),
  "ALWAYS = " + JSON.stringify([...ALWAYS]));

/* CALIBRATION — a dead name must stop the backend, and the refusal must say which name. */
let exemptErr = null;
try { assertRateExemptions({ login: { tier: "public", run() {} } }); } catch (e) { exemptErr = e.message; }
t("a name on the list that is not an action refuses to load, and says which name",
  exemptErr !== null && exemptErr.includes("forget"),
  exemptErr === null ? "IT DID NOT THROW" : "it threw, but the message never names the dead entry");

let exemptClean = null;
try {
  const table = {};
  for (const n of ALWAYS) table[n] = { tier: "public", run() {} };
  assertRateExemptions(table);
} catch (e) { exemptClean = e.message; }
t("a table that holds every exempt action is left alone", exemptClean === null, exemptClean);

/* --- AUTHZ-8 · `boot` may only ever compose `user` ---
   The third thing api.mjs refuses to start without, added 16 September 2026, and it belongs in
   this file for the reason the header gives: this file's job is to prove the throw fires and
   to prove it names its real cause.
   `boot` calls each composed handler directly, so a composed action never passes the router's
   tier gate. The rule that makes that safe was a COMMENT for six weeks while the three rules
   beside it all threw — it held, but nothing was holding it, and `boot` is tier `user`, so the
   day an `admin` read is added there every signed-in member gets it and no tier check fires. */
t("the backend starts, so every action `boot` composes is tier user",
  typeof BOOT_REPORT === "object" && BOOT_REPORT.total > 0,
  "importing api.mjs did not throw, but the report is missing");

const notUser = BOOT_COMPOSES.filter((n) => !ROUTES[n] || ROUTES[n].tier !== "user");
t("and the live table agrees, name by name, rather than only at load",
  notUser.length === 0,
  "not user: " + notUser.map((n) => n + "=" + ((ROUTES[n] || {}).tier || "no such action")).join(", "));

/* CALIBRATION — two causes, because they produce the same symptom (a composed action that
   should not be reachable through boot) and one "it threw" assertion could not tell them apart.
   The table is built from BOOT_COMPOSES rather than typed out, so adding a composed action
   cannot leave this calibration testing a list that no longer matches the one it guards. */
const bootTable = (over) => {
  const table = {};
  for (const n of BOOT_COMPOSES) table[n] = { tier: "user", run() {} };
  return Object.assign(table, over || {});
};

let bootSuper = null;
try { assertBoot(bootTable({ [BOOT_COMPOSES[0]]: { tier: "super", run() {} } })); }
catch (e) { bootSuper = e.message; }
t("a composed action at a stricter tier refuses to load, and says which one and which tier",
  bootSuper !== null && bootSuper.includes(BOOT_COMPOSES[0]) && bootSuper.includes('tier "super"'),
  bootSuper === null ? "IT DID NOT THROW" : "it threw, but the message never names the action and its tier");

let bootMissing = null;
try {
  const table = bootTable();
  delete table[BOOT_COMPOSES[BOOT_COMPOSES.length - 1]];
  assertBoot(table);
} catch (e) { bootMissing = e.message; }
t("a name boot composes that is not an action at all refuses to load, and says which name",
  bootMissing !== null && bootMissing.includes("is not an action") &&
    bootMissing.includes(BOOT_COMPOSES[BOOT_COMPOSES.length - 1]),
  bootMissing === null ? "IT DID NOT THROW" : "it threw, but the message never names the dead entry");

let bootClean = null;
try { assertBoot(bootTable()); } catch (e) { bootClean = e.message; }
t("a table where every composed action is tier user is left alone", bootClean === null, bootClean);

console.log("\n  " + pass + " passed, " + fail + " failed"
  + (fail ? "" : " — " + ROUTES_TIER_REPORT.total + " live actions, every one declaring a real tier"
             + ", and " + BOOT_REPORT.total + " composed by boot, every one tier user"));
