/* The lockout, checked against our own Netlify project.
 *
 * RESTORED, 13 November 2026 (proposal C-40, audit item C4). This file was archived on
 * 20 October 2026 (archive/tests-20261020/p1_lockout.mjs, where that copy stays), and with it
 * went the only proof that a locked account opens again on its own — docs/CHECKS.md named
 * the behaviour unproven by tier 1 from that date. It runs again as a stage of the scheduled
 * verification run (ops/scheduled.mjs): the run trips the lock against a seeded local rig at
 * its start and proves the expiry against the same rig at its end, once the fifteen minutes
 * have passed. The two halves were always a pair, and the scheduled run is the first home
 * that spans the window. It is deliberately NOT a tier-1 suite: a suite cannot wait fifteen
 * minutes, and a copy shrunk to fit one would stop proving the window.
 *
 * Separate from the functional run because this takes an address out of service for fifteen
 * minutes, and anything run after it would be testing the lockout instead of itself.
 *
 * Two things have to be true and the second is the one that gets skipped:
 *   - five wrong guesses at one address lock it;
 *   - the lock lets go on its own, without anyone unlocking anything.
 *
 * The probe address is fictional and belongs to nobody, so the per-address lock lands on a
 * name that does not exist. The per-network limit is fifty, so this run does not lock the
 * network it runs from.
 *
 * Usage:
 *   node ops/p1_lockout.mjs trip     -> trips the lock, records when
 *   node ops/p1_lockout.mjs expiry   -> run after the window; proves it let go
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. This suite's whole method is failing sign-in on purpose; run against
   production it writes a failed-sign-in row carrying this machine's IP for each attempt and
   takes the address out of service for fifteen minutes. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "fail sign-in seven times on purpose, which writes seven rows carrying this "
  + "machine's IP and locks the address out for fifteen minutes");
const STATE = path.join(path.dirname(url.fileURLToPath(import.meta.url)), "fixtures", "lockout-run.json");
const PROBE = "lockout-probe@wisc.edu";
const WINDOW_MIN = 15;

async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  });
  return res.json();
}

const isLocked = (b) => /Too many sign-in attempts/.test(b?.error || "");
const mode = process.argv[2] || "trip";

if (mode === "trip") {
  console.log(`\nLockout — tripping it on ${PROBE}\n${"=".repeat(52)}`);
  let lockedOn = 0;
  for (let i = 1; i <= 7; i++) {
    const b = await api("login", { username: PROBE, password: `attempt-${i}-is-wrong` });
    const locked = isLocked(b);
    if (locked && !lockedOn) lockedOn = i;
    console.log(`  attempt ${i}: ${locked ? "LOCKED" : b.error}`);
  }
  console.log("");
  console.log(lockedOn === 6
    ? `  ok   the sixth attempt is refused — five failures in ${WINDOW_MIN} minutes locks the address`
    : ` FAIL  locked on attempt ${lockedOn || "never"}, expected the sixth`);

  const other = await api("login", { username: "someone-else-entirely@wisc.edu", password: "wrong" });
  console.log(isLocked(other)
    ? ` FAIL  a different address is locked too — the lock is not per-address`
    : `  ok   a different address still gets the ordinary message — the lock is per-address`);

  fs.writeFileSync(STATE, JSON.stringify({ trippedAt: new Date().toISOString(), probe: PROBE }, null, 2));
  console.log(`\n  Run again with "expiry" after ${WINDOW_MIN} minutes to prove it lets go.\n`);
} else {
  const st = JSON.parse(fs.readFileSync(STATE, "utf8"));
  const minutes = (Date.now() - new Date(st.trippedAt).getTime()) / 60000;
  console.log(`\nLockout — expiry\n${"=".repeat(52)}`);
  console.log(`  tripped ${minutes.toFixed(1)} minutes ago`);
  if (minutes < WINDOW_MIN + 0.5) {
    console.log(`\n  Too early. Wait until ${WINDOW_MIN} minutes have passed, or the result proves nothing.\n`);
    process.exit(0);
  }
  const b = await api("login", { username: st.probe, password: "still-wrong" });
  console.log(isLocked(b)
    ? `\n FAIL  still locked after ${minutes.toFixed(1)} minutes — the window is not sliding\n`
    : `\n  ok   the lock let go on its own after ${WINDOW_MIN} minutes — nobody unlocked anything`);
  console.log(`         the address now gets: ${b.error}\n`);
}
