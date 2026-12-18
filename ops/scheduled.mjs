#!/usr/bin/env node
/* The scheduled verification run — SPILL's half of the verification rhythm
 * (proposal C-40 of the 12 November 2026 audit, approved 13 November 2026;
 * docs/VERIFICATION-RHYTHM.md carries the schedule an owner follows).
 *
 *   node ops/scheduled.mjs              # the whole run, in order, logged
 *   node ops/scheduled.mjs --list       # name the stages and run nothing
 *   node ops/scheduled.mjs --print-plist  # a launchd entry that runs this weekly
 *
 * The stages: the static check (npm run check), the full test gate (npm test — both lanes
 * in full), then the sweeps that were, until this run existed, started by hand or not
 * at all (audit item S4): the accessibility sweep, the second-engine accessibility
 * cross-check beside it (report-only — pa11y reads the same pages axe reads, and its
 * findings are triaged from its report; it never gates), the editability sweep, the
 * click-through and the walkthrough, each against a fresh development copy this run
 * starts and stops.
 * The sweeps are where a screen's real behaviour is judged; a rhythm that runs the tests
 * and skips them proves the smaller half.
 *
 * The dev copy is disposable and fictional: --fresh starts it over, its mail goes to the
 * local sink, and the walkthrough's captions name the fictional SPILL-0001 it expects a
 * fresh copy to hold. A stage's failure stops nothing: the run's job is evidence, the
 * summary names every stage's verdict, and a stage that could not run says so. Every
 * stage's full output goes to one log in .local/scheduled-runs/ (this machine's scratch);
 * the browser lane's FLAKY lines are in the test stage's part of it, and a rising flaky
 * count is read across runs with: grep FLAKY .local/scheduled-runs/*.log
 * Nothing here deploys, pushes, or touches a real case: every datum is synthetic. */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import net from "node:net";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const NODE = process.execPath;

const STAGES = [
  "the static check — node ops/check.mjs",
  "the full test gate — node ops/test.mjs (both lanes in full, flaky files classified)",
  "the accessibility sweep — node ops/a11y.mjs, against a fresh dev copy",
  "the accessibility cross-check — node ops/a11y-crosscheck.mjs (pa11y, report-only), against the same copy",
  "the editability sweep — node ops/editable.mjs, against the same copy",
  "the click-through — node ops/click-through.mjs",
  "the walkthrough — node ops/walkthrough.mjs (four journeys, fictional SPILL-0001)",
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
  <string>org.badgersupports.spill.scheduled-checks</string>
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
    <integer>10</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>${path.join(ROOT, ".local", "scheduled-runs", "launchd.out")}</string>
  <key>StandardErrorPath</key>
  <string>${path.join(ROOT, ".local", "scheduled-runs", "launchd.out")}</string>
</dict>
</plist>`);
  process.exit(0);
}

const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};
const LOG_DIR = path.join(ROOT, ".local", "scheduled-runs");
fs.mkdirSync(LOG_DIR, { recursive: true });
const LOG = path.join(LOG_DIR, `${stamp()}.log`);
const say = (s) => { fs.appendFileSync(LOG, s + "\n"); console.log(s); };

const freePort = () => new Promise((ok) => {
  const s = net.createServer();
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); });
});

/* One stage as a child process, its output written straight into the run's log. */
const runStage = (name, args, env = {}) => new Promise((resolve) => {
  const t0 = Date.now();
  say(`\n===== ${name} =====`);
  const fd = fs.openSync(LOG, "a");
  const child = spawn(NODE, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", fd, fd] });
  child.on("error", (e) => { fs.closeSync(fd); resolve({ name, ok: false, ran: false, seconds: 0, why: `did not start: ${e.message}` }); });
  child.on("close", (code) => {
    fs.closeSync(fd);
    const seconds = Math.round((Date.now() - t0) / 1000);
    say(`----- ${name}: ${code === 0 ? "passed" : `FAILED (exit ${code})`} in ${seconds}s -----`);
    resolve({ name, ok: code === 0, ran: true, seconds });
  });
});

/* The fresh dev copy the sweeps walk. --fresh starts its disposable database over, as the
   walkthrough's captions require; readiness is the port answering, not a log line. */
async function startRig(port, fakePort) {
  const child = spawn(NODE, [path.join(HERE, "dev-server.mjs"), "--fresh"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), FAKE_INTRANET_PORT: String(fakePort) },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let err = "";
  child.stderr.on("data", (d) => { err += d; });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`the dev copy stopped: ${err.slice(-400)}`);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      if (r.status) return child;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error("the dev copy did not answer within 90 seconds");
}

const results = [];
say(`the scheduled verification run — ${new Date().toString()}`);
say(`log: ${path.relative(ROOT, LOG)}`);

results.push(await runStage(STAGES[0], [path.join(HERE, "check.mjs")]));
results.push(await runStage(STAGES[1], [path.join(HERE, "test.mjs")]));

const port = await freePort();
const fakePort = await freePort();
let rig = null;
try {
  rig = await startRig(port, fakePort);
} catch (e) {
  say(`\n----- the sweeps: DID NOT RUN — ${e.message} -----`);
  for (const s of STAGES.slice(2)) results.push({ name: s, ok: false, ran: false, seconds: 0, why: e.message });
}
if (rig) {
  /* localhost, not 127.0.0.1: the dev copy's configured origin is localhost (dev-server.mjs),
   * and its cross-site check refuses form posts from the numeral address — the sweeps that
   * submit forms (the editability crawl's home screen) died on that refusal (3 December 2026). */
  const base = { SPILL_BASE: `http://localhost:${port}`, FAKE_INTRANET_PORT: String(fakePort) };
  results.push(await runStage(STAGES[2], [path.join(HERE, "a11y.mjs")], base));
  results.push(await runStage(STAGES[3], [path.join(HERE, "a11y-crosscheck.mjs")], base));
  results.push(await runStage(STAGES[4], [path.join(HERE, "editable.mjs")], base));
  results.push(await runStage(STAGES[5], [path.join(HERE, "click-through.mjs")], base));
  results.push(await runStage(STAGES[5], [path.join(HERE, "walkthrough.mjs")], { ...base, WALKTHROUGH_OUT: path.join(LOG_DIR, `walkthrough-${stamp()}`) }));
  rig.kill();
}

say(`\n===== the scheduled verification run: summary =====`);
for (const r of results) say(`${r.ok ? "  ok  " : " FAIL "} ${r.name}${r.ran ? ` (${r.seconds}s)` : ` — DID NOT RUN${r.why ? `: ${r.why}` : ""}`}`);
const failed = results.filter((r) => !r.ok);
say(failed.length
  ? `verdict: ${failed.length} of ${results.length} stages failed or did not run — read the log at ${path.relative(ROOT, LOG)}.`
  : `verdict: every stage passed. The full log is at ${path.relative(ROOT, LOG)}.`);
process.exitCode = failed.length ? 1 : 0;
