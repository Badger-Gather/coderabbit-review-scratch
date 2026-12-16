/* Where a check is pointed, and the one thing it must never do to the members' site.
 *
 * Every suite in ops/ reads its target out of SITE and builds its own `api()` around it. Until
 * 16 September 2026 seventeen of them fell back to the deployed address when SITE was unset, so
 * `node ops/p9_grants.mjs` typed by hand signed in to production. That fallback is gone — all
 * twenty-four declarations now default to the local rig at http://127.0.0.1:8888, which is the
 * address ops/dev.mjs prints when it starts — and a forgotten SITE is now a connection refused.
 *
 * This file closes the other half: SITE set on purpose to something that is not this machine.
 * `ops/audit.mjs:194` records 25 August 2026, when an audit pass signed in to the live site six
 * times a run against a lockout of five, and the night of 15/16 September 2026 repeated it —
 * two passes ran ops/p1_lockout.mjs and ops/p9_grants.mjs plainly and wrote sixteen failed
 * sign-in rows, each carrying this container's IP, into the live `signins` table.
 *
 * There are no deploy previews and no branch deploys on this project, so a target that is not
 * loopback is the members' site. A suite that is about to do something it cannot take back says
 * what it would do and stops, unless the person running it has said I_KNOW_THIS_IS_LIVE=1 in so
 * many words.
 *
 * ONE COPY OF THE PREDICATE. Importing this is two lines; writing `/127\.0\.0\.1/.test(SITE)`
 * into each suite is seventeen copies of a rule that has already drifted once.
 */

/* Loopback is 127.0.0.0/8, ::1 and the name `localhost`. A hostname that will not parse is not
   loopback — the safe direction for a guard is to refuse what it cannot read. */
export function isLoopback(site) {
  let host;
  try { host = new URL(String(site)).hostname; } catch { return false; }
  host = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "::1" || host === "0:0:0:0:0:0:0:1") return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

export function hostOf(site) {
  try { return new URL(String(site)).host; } catch { return String(site); }
}

/* Refuse, out loud, naming what would have happened. `what` is the irreversible thing this
   suite is about to do, written by the suite itself — a refusal that does not say what it
   refused teaches people to set the variable and move on. */
export function refuseNonLocal(site, what) {
  if (isLoopback(site)) return;
  if (process.env.I_KNOW_THIS_IS_LIVE === "1") {
    console.log(`\n  I_KNOW_THIS_IS_LIVE=1 — running against ${hostOf(site)}, which is not this machine.`);
    console.log(`  It will: ${what}\n`);
    return;
  }
  console.log(`\nREFUSED — ${hostOf(site)} is not this machine, and there are no deploy previews on`);
  console.log(`  this project, so it is the members' site.`);
  console.log(`  This run would: ${what}`);
  console.log(`  Point it at a local rig instead:`);
  console.log(`      node ops/dev.mjs --seed`);
  console.log(`      SITE=http://127.0.0.1:8888 node ops/${(process.argv[1] || "<suite>.mjs").split("/").pop()}`);
  console.log(`  If you mean production, say so: I_KNOW_THIS_IS_LIVE=1\n`);
  process.exit(1);
}
