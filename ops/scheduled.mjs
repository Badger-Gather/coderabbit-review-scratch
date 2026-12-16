#!/usr/bin/env node
/* The scheduled verification run — Connect's half of the verification rhythm
 * (proposal C-40 of the 12 November 2026 audit, approved 13 November 2026; docs/CHECKS.md
 * carries the schedule an owner follows).
 *
 *   node ops/scheduled.mjs              # the whole run, in order, logged
 *   node ops/scheduled.mjs --list       # name the stages and run nothing
 *   node ops/scheduled.mjs --print-plist  # a launchd entry that runs this weekly
 *
 * THE STAGES, AND WHY THIS SHAPE. Tier 1 (ops/check.mjs) is the merge gate and runs often.
 * Tier 2 (ops/audit.mjs, the 45 registry checks) and the browser set (ops/check.mjs
 * --browser) were, until this run existed, things a person had to remember to start — the
 * audit's finding was not that they were slow but that they ran only when remembered. They
 * are stages here, in one command, on the rhythm docs/CHECKS.md records: after every merge
 * pass, and weekly whether or not anything merged.
 *
 * The accessibility cross-check (ops/a11y-crosscheck.mjs) runs after the browser set:
 * a second engine (pa11y / HTML_CodeSniffer) reads the same member journeys the axe
 * scan gates on, plus the signed-out pages. It is report-only — its stage's verdict is
 * whether it ran; its findings are triaged from previews/a11y-crosscheck-report.json
 * and never gate. axe stays the gate; the cross-check's job is the differences.
 *
 * The lockout proof (ops/p1_lockout.mjs, restored under the same proposal) opens and closes
 * the run: its two halves are fifteen minutes apart by design — five wrong guesses lock an
 * address, and the lock must let go on its own — so the run trips it against a seeded local
 * rig first, runs the other stages, and proves the expiry against the same rig last, waiting
 * out the window if the other stages finished early. No stage's failure stops a later stage:
 * the run's job is evidence, and the summary names every stage's verdict. A stage that could
 * not run says so; nothing here reports a pass it did not earn.
 *
 * Every stage's full output goes to one log, ops/scheduled-runs/<date>-<time>.log on this
 * machine (gitignored, like the calibration cache); the console carries one line per stage
 * and the closing summary. Nothing here deploys, pushes, or touches the live site: the rig
 * is local, seeded, and fictional, and the probe address belongs to nobody. */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import net from "node:net";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const NODE = process.execPath;

const STAGES = [
  "lockout — trip the lock (ops/p1_lockout.mjs against a seeded local rig)",
  "tier 1 — node ops/check.mjs",
  "tier 2 — node ops/audit.mjs (the registry: 45 checks, 26 of them calibrations)",
  "the browser set — node ops/check.mjs --browser",
  "the accessibility cross-check — node ops/a11y-crosscheck.mjs (pa11y, report-only), against its own seeded rig",
  "lockout — prove the lock let go on its own, fifteen minutes on (same rig)",
];

if (process.argv.includes("--list")) {
  console.log("the scheduled verification run, in order:");
  for (const [i, s] of STAGES.entries()) console.log(`  ${i + 1}. ${s}`);
  process.exit(0);
}

if (process.argv.includes("--print-plist")) {
  console.log(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>org.badgersupports.connect.scheduled-checks</string>
  <key>ProgramArguments</key>
  <array>
    <string>${NODE}</string>
    <string>${path.join(HERE, "scheduled.mjs")}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${ROOT}</string>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Weekday</key>
    <integer>6</integer>
    <key>Hour</key>
    <integer>9</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>${path.join(HERE, "scheduled-runs", "launchd.out")}</string>
  <key>StandardErrorPath</key>
  <string>${path.join(HERE, "scheduled-runs", "launchd.out")}</string>
</dict>
</plist>`);
  process.exit(0);
}

/* A calibration marker on disk means a source file is a deliberate break right now; both
   runners refuse to start over one, and so does this one (TEST-003's rule, same sentence). */
function calbakMarkers(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...calbakMarkers(p));
    else if (e.name.endsWith(".calbak")) out.push(p);
  }
  return out;
}
const markers = calbakMarkers(ROOT);
if (markers.length) {
  console.log(`refusing to start: calibration marker(s) on disk — ${markers.map((m) => path.relative(ROOT, m)).join(", ")}. ` +
    "A calibration is running, or one was killed and left a break behind; see gates/_calbak.mjs.");
  process.exit(1);
}

const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};
const LOG_DIR = path.join(HERE, "scheduled-runs");
fs.mkdirSync(LOG_DIR, { recursive: true });
const LOG = path.join(LOG_DIR, `${stamp()}.log`);
const logStream = fs.createWriteStream(LOG, { flags: "a" });
const log = (s) => { logStream.write(s + "\n"); console.log(s); };

const freePort = () => new Promise((ok) => {
  const s = net.createServer();
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); });
});

/* One stage: run it, stream its output to the log, and return its verdict. The console sees
   the stage's own last lines only in the log; here it gets the verdict and the duration.
   Most stages carry their verdict in their exit code; the lockout probe's is in its words
   (it prints ok/FAIL lines and exits 0 either way), so its stages pass a judge that reads
   the output instead — a stage is never passed on an exit code its own text contradicts. */
function runStage(name, cmd, args, env = {}, judge = null) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    log(`\n===== ${name} =====`);
    const child = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env } });
    let out = "";
    child.stdout.on("data", (d) => { out += d; logStream.write(d); });
    child.stderr.on("data", (d) => { out += d; logStream.write(d); });
    child.on("error", (e) => resolve({ name, ok: false, ran: false, seconds: 0, why: `did not start: ${e.message}` }));
    child.on("close", (code) => {
      const seconds = Math.round((Date.now() - t0) / 1000);
      const ok = judge ? judge(out) : code === 0;
      log(`----- ${name}: ${ok ? "passed" : `FAILED (exit ${code})`} in ${seconds}s -----`);
      resolve({ name, ok, ran: true, seconds });
    });
  });
}
const judgeTrip = (out) => /ok +the sixth attempt is refused/.test(out) && /ok +a different address still gets the ordinary message/.test(out) && !/ FAIL /.test(out);
const judgeExpiry = (out) => /ok +the lock let go on its own/.test(out) && !/ FAIL /.test(out);

function startRig(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(NODE, [path.join(HERE, "dev.mjs"), "--seed"], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port), BOOTSTRAP_SECRET: "local-build-key" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    const deadline = Date.now() + 60000;
    const tick = () => {
      if (/the site is at/.test(out)) resolve(child);
      else if (child.exitCode !== null) reject(new Error(`the local rig stopped: ${out.slice(-400)}`));
      else if (Date.now() > deadline) { child.kill(); reject(new Error(`the local rig did not start: ${out.slice(-400)}`)); }
      else setTimeout(tick, 400);
    };
    tick();
  });
}

const results = [];
log(`the scheduled verification run — ${new Date().toString()}`);
log(`log: ${path.relative(ROOT, LOG)}`);

/* 1. The lockout, tripped first: its window runs while the other stages do. */
const port = await freePort();
let rig = null;
let trippedAt = 0;
try {
  rig = await startRig(port);
  const trip = await runStage(STAGES[0], NODE, [path.join(HERE, "p1_lockout.mjs"), "trip"], { SITE: `http://127.0.0.1:${port}` }, judgeTrip);
  results.push(trip);
  if (trip.ok) trippedAt = Date.now();
} catch (e) {
  log(`\n===== ${STAGES[0]} =====\n----- ${STAGES[0]}: DID NOT RUN — ${e.message} -----`);
  results.push({ name: STAGES[0], ok: false, ran: false, seconds: 0, why: e.message });
}

/* 2–5. The tiers, the browser set and the accessibility cross-check. */
results.push(await runStage(STAGES[1], NODE, [path.join(HERE, "check.mjs")]));
results.push(await runStage(STAGES[2], NODE, [path.join(HERE, "audit.mjs")]));
results.push(await runStage(STAGES[3], NODE, [path.join(HERE, "check.mjs"), "--browser"]));
const crossPort = await freePort();
results.push(await runStage(STAGES[4], NODE, [path.join(HERE, "a11y-crosscheck.mjs")], { SITE: `http://127.0.0.1:${crossPort}` }));

/* 6. The lockout expiry, against the same rig, once the window has passed. */
if (rig && trippedAt) {
  const WINDOW_MS = 15.5 * 60 * 1000;
  const wait = trippedAt + WINDOW_MS - Date.now();
  if (wait > 0) {
    log(`\nwaiting ${Math.ceil(wait / 1000)}s so the lockout's fifteen minutes have passed before the expiry is proved`);
    await new Promise((r) => setTimeout(r, wait));
  }
  results.push(await runStage(STAGES[5], NODE, [path.join(HERE, "p1_lockout.mjs"), "expiry"], { SITE: `http://127.0.0.1:${port}` }, judgeExpiry));
} else {
  log(`\n===== ${STAGES[5]} =====\n----- ${STAGES[5]}: DID NOT RUN — the trip stage did not complete against a live rig -----`);
  results.push({ name: STAGES[5], ok: false, ran: false, seconds: 0, why: "the trip stage did not complete" });
}
if (rig) { rig.kill(); }

log(`\n===== the scheduled verification run: summary =====`);
for (const r of results) log(`${r.ok ? "  ok  " : " FAIL "} ${r.name}${r.ran ? ` (${r.seconds}s)` : ` — DID NOT RUN${r.why ? `: ${r.why}` : ""}`}`);
const failed = results.filter((r) => !r.ok);
log(failed.length
  ? `verdict: ${failed.length} of ${results.length} stages failed or did not run — read the log at ${path.relative(ROOT, LOG)}.`
  : `verdict: every stage passed. The full log is at ${path.relative(ROOT, LOG)}.`);
logStream.end();
process.exitCode = failed.length ? 1 : 0;
