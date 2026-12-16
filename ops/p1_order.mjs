/* The password order, proven for every combination, with no database and no network.
 *
 * The live run can only prove "an own password beats a starting one", because creating an
 * admin reset code needs an admin action that a later phase builds. This covers the other
 * five combinations, and it is calibrated: it is run once against a deliberately broken
 * order first, so a pass means something.
 */

import { pickCredential, KIND_ORDER, RESET_CODE_TTL_HOURS } from "../netlify/lib/auth.mjs";

/* AUTH-001, 28 August 2026 — a reset code now carries an expiry, so the fixture has to as well,
   or every case below would be testing an undated code. Dated in the future by default: what
   these seven cases are about is the ORDER, and an expired code is not in the order at all.
   The expiry's own behaviour is the four cases underneath them. */
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();
const row = (kind, expires_at = kind === "reset" ? hoursFromNow(1) : null) =>
  ({ kind, hash: `h-${kind}`, salt: "s", iterations: 210000, expires_at });
const ALL = ["own", "reset", "starter"];

/* Every non-empty subset, and what must win. */
const CASES = [
  [["own"], "own"],
  [["reset"], "reset"],
  [["starter"], "starter"],
  [["own", "reset"], "own"],
  [["own", "starter"], "own"],
  [["reset", "starter"], "reset"],
  [["own", "reset", "starter"], "own"],
];

function run(pick, label) {
  let pass = 0, fail = 0;
  for (const [present, expect] of CASES) {
    /* Shuffled deliberately: the database returns rows in no guaranteed order, so a
       resolver that quietly depends on row order must fail here. */
    for (const rows of permutations(present.map((k) => row(k)))) {
      const got = pick(rows)?.kind;
      if (got === expect) pass++;
      else { fail++; console.log(`  FAIL ${label}: ${present.join("+")} -> ${got}, expected ${expect}`); }
    }
  }
  const none = pick([]);
  if (none === null) pass++; else { fail++; console.log(`  FAIL ${label}: no credential -> ${JSON.stringify(none)}`); }
  return { pass, fail };
}

function permutations(xs) {
  if (xs.length <= 1) return [xs];
  const out = [];
  for (let i = 0; i < xs.length; i++) {
    const rest = xs.slice(0, i).concat(xs.slice(i + 1));
    for (const p of permutations(rest)) out.push([xs[i], ...p]);
  }
  return out;
}

console.log("\nPassword order — own beats reset beats starting\n" + "=".repeat(52));
console.log(`  order under test: ${KIND_ORDER.join(" > ")}`);

const real = run(pickCredential, "live");

/* ---- AUTH-001 · AND WHEN A RESET CODE STOPS BEING ONE ----
   The order is only half the rule now. A reset code lives RESET_CODE_TTL_HOURS and then is not
   a credential at all — dropped BEFORE the order is read, so the order falls through to whatever
   is left rather than jamming on a code nobody can use. `own` and `starter` are never dated and
   must never be dropped: a guard written as "keep only what is in date" would sign nobody in at
   all, and would pass every assertion about an expired code while doing it.
   ops/p15_resetexpiry.mjs drives the same rule through verifyPassword against a real schema. */
console.log(`\n  a reset code lives ${RESET_CODE_TTL_HOURS} hours:`);
const EXPIRY_CASES = [
  ["a reset code in date is picked", [row("reset", hoursFromNow(1))], "reset"],
  ["a reset code past its expiry is not", [row("reset", hoursFromNow(-1))], undefined],
  ["a reset code one second past its expiry is not either",
    [row("reset", new Date(Date.now() - 1000).toISOString())], undefined],
  ["a reset code with no expiry at all is treated as expired", [row("reset", null)], undefined],
  ["an expired code does not shadow a starting password that still works",
    [row("reset", hoursFromNow(-1)), row("starter")], "starter"],
  ["an expired code does not shadow an own password either",
    [row("reset", hoursFromNow(-1)), row("own")], "own"],
  ["an own password has no expiry and is still picked", [row("own")], "own"],
  ["a starting password has no expiry and is still picked", [row("starter")], "starter"],
];
for (const [name, rows, expect] of EXPIRY_CASES) {
  const got = pickCredential(rows)?.kind;
  if (got === expect) real.pass++;
  else { real.fail++; console.log(`  FAIL live: ${name} -> ${got}, expected ${expect}`); }
}

console.log(`\n  ${real.pass} passed, ${real.fail} failed`);

/* Calibration: the same battery against a resolver with the order reversed. If this does not
   fail, the battery is not testing anything. Recorded with its date, because two calibrations
   in this project were silently wrong for weeks. */
const broken = (rows) => {
  const byKind = new Map((rows || []).map((r) => [r.kind, r]));
  const k = [...ALL].reverse().find((x) => byKind.has(x));
  return k ? byKind.get(k) : null;
};
console.log("\n  calibration — the same battery against a reversed order:");
let brokenFails = 0;
for (const [present, expect] of CASES) {
  const got = broken(present.map((k) => row(k)))?.kind;
  if (got !== expect) brokenFails++;
}
console.log(`  reversed order fails ${brokenFails} of ${CASES.length} cases` +
  (brokenFails >= 4 ? " — the battery discriminates" : " — THE BATTERY IS NOT DISCRIMINATING"));
console.log(`  calibrated 30 July 2026\n`);
