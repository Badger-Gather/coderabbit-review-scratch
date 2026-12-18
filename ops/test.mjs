#!/usr/bin/env node
/* npm test — starts a throwaway PostgreSQL (embedded-postgres) in the system temp directory, migrates one template
 * database, runs every test file against it, four files at a time (each file's database is a copy of the template:
 * test/helpers.mjs › freshDatabase), then stops and removes it. `npm test -- test/x.test.mjs` runs one file.
 * Set SPILL_TEST_DB=pglite to run the same suites on in-process PGlite instead (no concurrency).
 * Every run also notes, for each test file, the repo files whose code it ran or which it read (ops/test-trace.mjs and V8
 * coverage), in node_modules/.cache/spill-tests/map.json, which `npm run test:changed` (ops/test-changed.mjs) picks
 * tests by.
 *
 * THE TWO LANES (13 November 2026, proposal C-40; audit item S1). The files are in two lanes, and the gate is
 * BOTH lanes in full — `npm test` runs the core lane, then the browser lane, and says so:
 *   npm run test:core      the files that never launch a browser
 *   npm run test:browser   the files that do (a real Chromium, the shared rig in test/browser-site.mjs)
 * Which lane a file is in is read from the file, never kept as a list: it launches a browser when it names
 * playwright or chromium, drives test/browser-site.mjs, or carries the -browser suffix those files are named
 * with. A lane run on its own prints that it is one lane of the gate, the way test:changed prints that it is
 * partial; a skipped lane is never silent.
 *
 * FLAKY, CLASSIFIED, NEVER SILENT (the same date; audit item S2). A browser-lane file that fails is run once
 * more, on its own. If it passes, the run reports it on its own line — "passed on re-run — flaky" — and counts
 * it as passed; if it fails again, the line says "failed twice" and the run fails. A retry is never hidden:
 * a rising flaky count is a finding with a log to read, and the map records the flake beside the verdict.
 *
 * THE MAP KEEPS THE LAST VERDICT (the same date; audit item S3). Each run records, per file it ran, whether
 * that file passed or failed (a flaky pass is a pass, with the flake noted), and test:changed always picks a
 * file whose last recorded verdict is a failure, whatever changed — a selector that can drop a test that was
 * failing yesterday is worse than no selector.
 *
 * EVERY RUN IS BOUNDED (28 November 2026, testing strategy, round-2 proposal 7). Until today a child ran
 * with no timeout at all — Node's default — and this runner put no watchdog on it either, so on
 * 24 November 2026 test/central-disable.test.mjs sat at 0% CPU for ~51 minutes producing no output, and
 * the core lane's result that night was whatever somebody's patience said it was; the hang reproduced
 * identically on a pristine checkout of the base, so it was never this build's fault or any build's — it
 * was the missing bound. Two bounds now apply. Inside each child, --test-timeout gives one test case five
 * minutes. Around each child, this runner kills a file still running at twenty minutes and reports it on
 * its own line as TIMED OUT, failed — a hang now fails in minutes, with the file named, instead of parking
 * the gate. The bounds are sized from the suites' own measurements (test cases here run in seconds; whole
 * files in minutes at the outside), so a file at either bound is hung, not slow. The regression case is
 * central-disable itself: if it ever parks again, the lane fails at twenty minutes and says so.
 *
 * PER-FILE TIME BUDGETS (6 December 2026, publish-streamlining fix 2). The two bounds above are
 * sized for the slowest honest file in the tree, so a known hang still burns them in full: in the
 * combined set 5+6 gate, four files (central-disable, leadership-foundation, rights-automation,
 * rights-requests) were each killed at the twenty-minute bound — eighty minutes of lane time
 * for no information — and each had already passed, in seconds, in other gates on the same code. The
 * register test/time-budgets.json gives a named file tighter bounds, measured from its own
 * history: its entry records the measurement the budget rests on, and the budget sits far above
 * it, so a file at its budget is hung, not slow. The bounds apply in runOne, so every way of
 * running a file — the full gate, a lane, the quarantine lane, a file named on the command line
 * (which is how pristine comparisons run) — enforces the same budget. An unreadable register
 * budgets nothing and says so, the way the quarantine register does. A budget is not a verdict:
 * a budgeted file that times out at its budget is reported TIMED OUT at that bound, exactly as
 * any other file is at the default.
 *
 * THE QUARANTINE LANE (28 November 2026, testing strategy, round-2 proposal 7). The register is
 * test/quarantine.json. A file enters it the day its nondeterminism is evidenced — the same code
 * passing and failing across runs — with the failure record it rests on named in its entry; a file
 * that fails every time never enters, because a standing failure is information and stays red in
 * the gate (the register names the current standing failures as not-quarantine, so the distinction
 * is written down, not remembered). In a lane or full run, a quarantined file runs after the
 * gating lanes, under its own heading: reported, never gating. It leaves after ten consecutive
 * clean full-gate passes recorded in its entry, or by a fix to the flake's mechanism citing the
 * failure record — leaving is an edit to the register in its own commit, never a side effect of a
 * run and never during a publish. A file named on the command line runs as named, quarantine or
 * not: asking for a file by name is asking for its verdict.
 *
 * SHARDS (6 December 2026, publish-speed research R2). `--shard=<i>/<n>` partitions each list a run
 * would execute — a lane's gating files, or the full gate's two lanes and the quarantine lane —
 * by the files' recorded durations (ops/gate-shards.mjs, ops/gate-timings.json) and executes part
 * i, so the publish gate can run as parallel CI jobs (.github/workflows/publish-gate.yml) while
 * assembly and review proceed. The partition is exact: every file lands in exactly one shard, so
 * the shards together are the same run, and no file is selected in or out. A shard run is partial
 * and says so, like a lane run; a sharded lane run leaves the quarantine lane to its own run
 * (--lane=quarantine) rather than repeating it in every shard. Every run also records each file's
 * duration in the map (`ms`), which is what keeps the split balanced as suites grow.
 *
 * WHAT A VERDICT MUST NOT HIDE (4 December 2026, audit item S06). Three recordings above were quieter
 * than the runs they described, and are corrected here. A quarantined file's result now stands in the
 * map like any other file's (marked quarantined) and in the full run's own summary line — reported,
 * never gating, but never absent. A file that passes only on the classification re-run is recorded
 * in the map with the verdict "flaky", not "pass", and test:changed re-picks it the way it re-picks
 * a failure: a retry may classify a failure, it may not convert it into a pass. And a file whose
 * browser is not installed (test/browser-site.mjs › skipUnless) did not run: it is named on a NOT RUN
 * line, kept out of the passed count, recorded in the map as "not-run", and re-picked by
 * test:changed until it has run. A run named on the command line that did not run exits 1 — asking
 * for a file by name is asking for its verdict, and "not run" is not a verdict it can pass with. */

import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import net from "node:net";
import { pathToFileURL, fileURLToPath } from "node:url";
import { allTestFiles, laneOf, readQuarantine, loadTimings, weightFnFor, planShards } from "./gate-shards.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const laneArg = args.find((a) => a.startsWith("--lane="));
const LANE = laneArg ? laneArg.split("=")[1] : null;
if (LANE && LANE !== "core" && LANE !== "browser" && LANE !== "quarantine") { console.error(`unknown lane "${LANE}" — core, browser or quarantine`); process.exit(2); }
const shardArg = args.find((a) => a.startsWith("--shard="));
let SHARD = null;
if (shardArg) {
  const m = /^(\d+)\/(\d+)$/.exec(shardArg.slice("--shard=".length));
  if (!m || Number(m[2]) < 1 || Number(m[1]) < 1 || Number(m[1]) > Number(m[2])) { console.error(`bad --shard "${shardArg.slice("--shard=".length)}" — the form is --shard=<i>/<n>, with 1 ≤ i ≤ n`); process.exit(2); }
  SHARD = { i: Number(m[1]), n: Number(m[2]) };
}
const named = args.filter((a) => a !== laneArg && a !== shardArg);
if (SHARD && named.length) { console.error("--shard splits a lane or the full gate; it cannot be combined with files named on the command line — a named list is already the exact set to run"); process.exit(2); }
const PARTIAL = Boolean(named.length || LANE || SHARD);

/* The enumeration, the lane rule and the quarantine register live in
   ops/gate-shards.mjs (moved there 6 December 2026), shared with the shard
   planner so the planner splits exactly the lists this runner builds. */
const every = allTestFiles(ROOT);
const files = named.length ? named : LANE && LANE !== "quarantine" ? every.filter((f) => laneOf(ROOT, f) === LANE) : every;
/* The quarantine register (see the header): the files whose entries stand as quarantined. An
   unreadable register quarantines nothing and says so — silence about the lane is the failure
   this runner's other rules exist to prevent. */
const { set: QUARANTINED, error: quarantineError } = readQuarantine(ROOT);
if (quarantineError) console.log(`quarantine register unreadable (${quarantineError.message}) — no files quarantined this run`);
/* The per-file time budgets (see the header): file → { caseMs, fileMs }, read from
   test/time-budgets.json the way the quarantine register is read. An entry whose numbers are
   not positive budgets nothing — a register that quietly tightened a bound it could not parse
   would be worse than none. */
const BUDGETS = (() => {
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "time-budgets.json"), "utf8"));
    const out = new Map();
    for (const e of reg.entries || []) {
      if (!e || !e.file) continue;
      const caseMs = Number(e.caseSeconds) * 1000, fileMs = Number(e.fileSeconds) * 1000;
      if (caseMs > 0 && fileMs > 0) out.set(e.file, { caseMs, fileMs });
    }
    return out;
  } catch (e) { console.log(`time-budget register unreadable (${e.message}) — no per-file budgets this run`); return new Map(); }
})();
const budgetedHere = files.filter((f) => BUDGETS.has(f));
if (budgetedHere.length) console.log(`time budgets: ${budgetedHere.length} file(s) in this run carry per-file budgets (test/time-budgets.json): ${budgetedHere.join(", ")}`);
/* The shard split (see the header): with --shard=<i>/<n>, each list this run would
   execute is partitioned by recorded duration and this run executes part i. The
   partition is exact — every file in exactly one shard — so the shards together
   are the run, never a selection from it. */
const TIMINGS = loadTimings(ROOT);
function shardPick(list) {
  if (!SHARD) return list;
  return planShards(list, weightFnFor(list, TIMINGS), SHARD.n)[SHARD.i - 1].files;
}
function shardBanner(scope) {
  if (SHARD) console.log(`\nshard ${SHARD.i} of ${SHARD.n} (${scope}): this run is one shard of the gate — the full gate is all ${SHARD.n} shards together.`);
}

async function freePort() {
  return new Promise((resolve) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
}

let pgs = null;
const env = { ...process.env };
if (process.env.SPILL_TEST_DB !== "pglite") {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spill-test-pg-"));
  pgs = new EmbeddedPostgres({ databaseDir: dir, user: "spill", password: "spill", port, persistent: false, onLog: () => {}, onError: () => {} });
  await pgs.initialise();
  await pgs.start();
  env.SPILL_TEST_PG = `postgres://spill:spill@127.0.0.1:${port}/postgres`;
  process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } });
  // Migrated once here; copying it (CREATE DATABASE … TEMPLATE) is quicker than migrating for every file. The pool
  // closes before any copy: Postgres won't copy a database someone is connected to.
  const { default: pg } = await import("pg");
  const { migrate, makePgAdapter } = await import("../netlify/lib/db.mjs");
  const admin = new pg.Client({ connectionString: env.SPILL_TEST_PG });
  await admin.connect();
  await admin.query("CREATE DATABASE spill_template");
  await admin.end();
  const pool = new pg.Pool({ connectionString: env.SPILL_TEST_PG.replace(/\/postgres$/, "/spill_template"), max: 1 });
  await migrate(makePgAdapter(pool));
  await pool.end();
  env.SPILL_TEST_TEMPLATE = "spill_template";
}

const trace = fs.mkdtempSync(path.join(os.tmpdir(), "spill-test-trace-"));
env.SPILL_TEST_TRACE = trace;
env.NODE_V8_COVERAGE = path.join(trace, "coverage");
env.NODE_OPTIONS = `${env.NODE_OPTIONS ? env.NODE_OPTIONS + " " : ""}--import=${pathToFileURL(path.resolve(import.meta.dirname, "test-trace.mjs")).href}`;

/* Each file runs in its own process with its own database, so four at once share nothing but the Postgres
 * server. The outcomes are collected per file — that is what the lanes, the flaky classification and the
 * map's verdicts are all read from. */
const CONCURRENCY = pgs ? 4 : 1;
const outcomes = new Map();   // test file → { ok, flaky, quarantined, notRun, ms }
/* The two bounds of the header note: five minutes for one test case inside the child,
   twenty for the whole file, watched from here. A file with a per-file budget
   (test/time-budgets.json) runs under its own tighter pair instead — see runOne. */
const CASE_TIMEOUT_MS = 5 * 60 * 1000;
const FILE_TIMEOUT_MS = 20 * 60 * 1000;
const timedOutFiles = new Set();
/* The browsers a test file reported missing (test/browser-site.mjs leaves a note in the trace dir,
   naming its file): the cases needing one did not run, whatever the child's exit code says. The
   notes are matched by file, not by pid — node --test runs the file in a subprocess of the process
   spawned here, so the pid on the note is the grandchild's. A re-run leaves a second note; the
   missing sets merge. */
function notRunBrowsers(rel) {
  const out = new Set();
  try {
    for (const f of fs.readdirSync(path.join(trace, "notrun"))) {
      try {
        const note = JSON.parse(fs.readFileSync(path.join(trace, "notrun", f), "utf8"));
        if (note.test === rel && Array.isArray(note.missing)) for (const b of note.missing) out.add(b);
      } catch { /* a note still being written */ }
    }
  } catch { /* no notes this run */ }
  return [...out];
}
function runOne(rel) {
  return new Promise((resolve) => {
    const budget = BUDGETS.get(rel);
    const caseMs = budget ? budget.caseMs : CASE_TIMEOUT_MS;
    const fileMs = budget ? budget.fileMs : FILE_TIMEOUT_MS;
    const startedAt = Date.now();
    const child = spawn(process.execPath, ["--test", `--test-timeout=${caseMs}`, rel], { stdio: "inherit", env });    let settled = false;
    const settle = (ok) => { if (!settled) { settled = true; clearTimeout(watchdog); clearTimeout(hardKill); resolve({ ok, notRun: notRunBrowsers(rel), ms: Date.now() - startedAt }); } };
    const watchdog = setTimeout(() => {
      timedOutFiles.add(rel);
      const mins = fileMs / 60000, secs = fileMs / 1000;
      const bound = Number.isInteger(mins) ? `${mins} minute${mins === 1 ? "" : "s"}` : `${secs} second${secs === 1 ? "" : "s"}`;
      console.log(`\nTIMED OUT  ${rel} — killed at ${bound}${budget ? " (per-file budget, test/time-budgets.json)" : ""} (a file still running at the bound is hung, not slow)`);
      try { child.kill("SIGTERM"); } catch { /* already gone */ }
    }, fileMs);
    const hardKill = setTimeout(() => { try { child.kill("SIGKILL"); } catch { /* already gone */ } }, fileMs + 15000);
    child.on("error", () => settle(false));
    child.on("exit", (code) => settle(code === 0 && !timedOutFiles.has(rel)));
  });
}
async function runPool(list, quarantined = false) {
  const queue = [...list];
  const workers = Array.from({ length: Math.max(1, Math.min(CONCURRENCY, queue.length)) }, async () => {
    while (queue.length) {
      const rel = queue.shift();
      const r = await runOne(rel);
      outcomes.set(rel, { ok: r.ok, flaky: false, quarantined, notRun: r.notRun, ms: r.ms });
    }
  });
  await Promise.all(workers);
}

async function runLane(lane, list) {
  if (!list.length) { console.log(`\n${lane} lane: no files.`); return; }
  console.log(`\n${lane} lane: ${list.length} file(s)${lane === "browser" ? " — a failed file is re-run once and classified (see the header)" : ""}`);
  await runPool(list);
  if (lane === "browser") {
    for (const rel of list.filter((f) => !outcomes.get(f).ok)) {
      console.log(`\nre-running ${rel} once — flaky classification`);
      const prev = outcomes.get(rel);
      const r = await runOne(rel);
      outcomes.set(rel, { ok: r.ok, flaky: r.ok, quarantined: prev.quarantined, notRun: [...new Set([...prev.notRun, ...r.notRun])], ms: prev.ms + r.ms });
      console.log(r.ok
        ? `FLAKY  ${rel} — passed on re-run — flaky (recorded as flaky, not as a pass: it failed first)`
        : `FAILED TWICE  ${rel} — failed the re-run too`);
    }
  }
  const bad = list.filter((f) => !outcomes.get(f).ok);
  const flaky = list.filter((f) => outcomes.get(f).flaky);
  const notRun = list.filter((f) => outcomes.get(f).ok && outcomes.get(f).notRun.length);
  for (const rel of notRun) console.log(`NOT RUN  ${rel} — ${outcomes.get(rel).notRun.join(", ")} not installed: the cases needing it did not run and are not counted as passed`);
  console.log(`${lane} lane: ${list.filter((f) => outcomes.get(f).ok && !outcomes.get(f).notRun.length).length} of ${list.length} files passed` +
    (flaky.length ? `, ${flaky.length} of them flaky` : "") +
    (notRun.length ? `, ${notRun.length} not run` : "") +
    (bad.length ? ` — FAILED: ${bad.join(", ")}` : ""));
}

/* The quarantine lane: quarantined files run on their own, after the gating lanes. Their results
   do not fail the gate — that is the register's rule, and it stands — but they are recorded like
   every other file's: in `outcomes`, in the map (marked quarantined), and in the full run's
   summary line. Reported, never gating, never absent (S06, 4 December 2026). A browser-lane file
   gets the browser lane's one re-run, classified the same way. */
async function runQuarantine(list) {
  if (!list.length) return;
  console.log(`\nquarantine lane: ${list.length} file(s) — registered in test/quarantine.json; reported here and in the map, and their results do not fail the gate`);
  let passed = 0;
  for (const rel of list) {
    let r = await runOne(rel);
    let flaky = false;
    let note = r.ok ? "passed" : "FAILED — quarantined, not gating";
    if (!r.ok && laneOf(ROOT, rel) === "browser") {
      const again = await runOne(rel);
      r = { ok: again.ok, notRun: [...new Set([...r.notRun, ...again.notRun])], ms: r.ms + again.ms };
      if (r.ok) { flaky = true; note = "passed on re-run — flaky (quarantined, not gating; recorded as flaky, not as a pass)"; }
    }
    outcomes.set(rel, { ok: r.ok, flaky, quarantined: true, notRun: r.notRun, ms: r.ms });
    if (r.ok && !r.notRun.length) passed++;
    if (r.notRun.length) note += `; NOT RUN in part — ${r.notRun.join(", ")} not installed: the cases needing it did not run`;
    console.log(`QUARANTINE  ${rel} — ${note}`);
  }
  console.log(`quarantine lane: ${passed} of ${list.length} passed — each pass counts toward the register's exit rule (ten consecutive clean full-gate passes, recorded in test/quarantine.json by hand, in its own commit)`);
}

let gatingTotal = files.length;
if (named.length) {
  await runPool(files);
} else if (LANE === "quarantine") {
  /* The quarantine lane on its own — the publish gate runs it as its own job.
     Every registered file, reported, never gating: the register's rule,
     unchanged. A shard count partitions it like any other list. */
  gatingTotal = 0;
  shardBanner("quarantine lane");
  await runQuarantine(shardPick(files.filter((f) => QUARANTINED.has(f))));
  console.log(`\ntest --lane=quarantine ran the quarantine lane only: reported, never gating; the full gate is \`npm test\` (both lanes in full) before the commit.`);
} else if (LANE) {
  const gating = shardPick(files.filter((f) => !QUARANTINED.has(f)));
  gatingTotal = gating.length;
  shardBanner(`${LANE} lane`);
  await runLane(LANE, gating);
  /* A sharded lane run leaves the quarantine lane to its own run
     (--lane=quarantine): running it inside every shard would run each
     registered file once per shard. An unsharded lane run still runs it
     here, exactly as before. */
  if (SHARD) console.log(`\nquarantine lane: not run in a shard — it runs whole in its own run (node ops/test.mjs --lane=quarantine).`);
  else await runQuarantine(files.filter((f) => QUARANTINED.has(f)));
  console.log(`\ntest:${LANE} ran one lane of the gate: the full gate is \`npm test\` (both lanes in full) before the commit.`);
} else {
  const gatingAll = files.filter((f) => !QUARANTINED.has(f));
  const coreList = shardPick(gatingAll.filter((f) => laneOf(ROOT, f) === "core"));
  const browserList = shardPick(gatingAll.filter((f) => laneOf(ROOT, f) === "browser"));
  const gating = [...coreList, ...browserList];
  gatingTotal = gating.length;
  const q = shardPick(files.filter((f) => QUARANTINED.has(f)));
  shardBanner("full gate");
  await runLane("core", coreList);
  await runLane("browser", browserList);
  await runQuarantine(q);
  const bad = gating.filter((f) => !outcomes.get(f).ok);
  const flaky = gating.filter((f) => outcomes.get(f).flaky);
  const notRun = gating.filter((f) => outcomes.get(f).ok && outcomes.get(f).notRun.length);
  const qBad = q.filter((f) => !outcomes.get(f).ok);
  const qPassed = q.filter((f) => outcomes.get(f).ok && !outcomes.get(f).notRun.length).length;
  console.log(`\n${SHARD ? `full gate, shard ${SHARD.i} of ${SHARD.n}` : "full gate: both lanes in full"} — ${gating.filter((f) => outcomes.get(f).ok && !outcomes.get(f).notRun.length).length} of ${gating.length} gating files passed` +
    (flaky.length ? `, ${flaky.length} flaky` : "") + (notRun.length ? `, ${notRun.length} not run` : "") +
    (q.length ? `; quarantine: ${qPassed} of ${q.length} passed (reported, not gating)` + (qBad.length ? ` — FAILED (quarantined): ${qBad.join(", ")}` : "") : "") +
    (bad.length ? `; FAILED: ${bad.join(", ")}` : ""));
}
if (pgs) await pgs.stop();
saveMap();
/* The exit rests on the gating files (quarantined results are reported, never gating — the
   register's rule), except that a file named on the command line which did not run has given no
   verdict at all, and that is a failure of the run, not a pass (S06). */
const gatingOutcomes = [...outcomes.values()].filter((o) => !o.quarantined);
const namedNotRun = named.length > 0 && gatingOutcomes.some((o) => o.notRun.length);
process.exit(gatingOutcomes.every((o) => o.ok) && gatingOutcomes.length === gatingTotal && !namedNotRun ? 0 : 1);

/* One entry per test file: the repo files it (or a script it ran) read, or whose code ran. A module counts when any of
 * its functions ran, when it has none, or when it is in site/shared/ (words, templates and rules shared with the
 * browser: looked up more than run); one the test only loaded is kept apart, for test:changed --wide. A run of every
 * file replaces the map, so a deleted test leaves it; a run of some replaces only theirs.
 * Each entry also carries the run's verdict for that file (verdict: "pass" | "fail" | "flaky" | "not-run",
 * and flaky: true when it passed only on the classification re-run), which test:changed reads to always
 * re-pick a failing, flaky or not-run file (S3; S06 for the two verdicts a plain pass/fail hid). */
function saveMap() {
  const MAP = path.join(ROOT, "node_modules", ".cache", "spill-tests", "map.json");
  const ran = (pid) => {
    const out = new Set();
    let found = false;
    for (const f of fs.readdirSync(env.NODE_V8_COVERAGE, { withFileTypes: true })) {
      if (!f.name.startsWith(`coverage-${pid}-`)) continue;
      found = true;
      for (const { url, functions } of JSON.parse(fs.readFileSync(path.join(env.NODE_V8_COVERAGE, f.name), "utf8")).result) {
        if (!url.startsWith("file:")) continue;
        const rel = path.relative(ROOT, fileURLToPath(url)).split(path.sep).join("/");
        if (rel.startsWith("..") || rel.split("/").includes("node_modules")) continue;
        const inner = functions.filter((fn) => !(fn.functionName === "" && fn.ranges[0].startOffset === 0));
        if (!inner.length || rel.startsWith("site/shared/") || inner.some((fn) => fn.ranges[0].count > 0)) out.add(rel);
      }
    }
    return found ? out : null;
  };
  const fresh = {};
  try {
    for (const f of fs.readdirSync(trace)) {
      if (!f.endsWith(".json")) continue;
      try {
        const { test, loaded, read } = JSON.parse(fs.readFileSync(path.join(trace, f), "utf8"));
        const code = ran(f.slice(0, -5));
        const e = (fresh[test] ||= { files: new Set(), loaded: new Set() });
        for (const m of loaded) { e.loaded.add(m); if (!code || code.has(m)) e.files.add(m); }   // no coverage: every module loaded
        for (const r of read) e.files.add(r);
      } catch { /* a process that died mid-write */ }
    }
  } finally { fs.rmSync(trace, { recursive: true, force: true }); }
  let map = { tests: {} };
  try { if (PARTIAL) map = JSON.parse(fs.readFileSync(MAP, "utf8")); } catch { /* none yet */ }
  const at = new Date().toISOString();
  for (const [test, e] of Object.entries(fresh)) {
    const prior = map.tests[test] || {};
    map.tests[test] = { ...prior, at, files: [...e.files].sort(), loaded: [...e.loaded].filter((m) => !e.files.has(m)).sort() };
  }
  /* The verdicts come from this run's own outcomes, whether or not the trace wrote an entry. The
     verdict says what the run actually established (S06): a failure is a failure; a file whose
     browser was missing did not run; a file that passed only on the re-run is flaky, not passed;
     a quarantined file's verdict stands here marked as quarantined, not dropped. */
  for (const [test, o] of outcomes) {
    if (!map.tests[test]) map.tests[test] = { at, files: [], loaded: [] };
    map.tests[test].verdict = !o.ok ? "fail" : o.notRun.length ? "not-run" : o.flaky ? "flaky" : "pass";
    if (o.flaky) map.tests[test].flaky = true; else delete map.tests[test].flaky;
    if (o.quarantined) map.tests[test].quarantined = true; else delete map.tests[test].quarantined;
    if (o.notRun.length) map.tests[test].notRun = o.notRun; else delete map.tests[test].notRun;
    /* The file's duration in this run, re-runs included: ops/gate-shards.mjs
       --write-timings copies it into ops/gate-timings.json, the weights the
       shard split balances by. */
    if (typeof o.ms === "number") map.tests[test].ms = Math.round(o.ms); else delete map.tests[test].ms;
  }
  if (!Object.keys(fresh).length && !outcomes.size) return;
  if (!PARTIAL) map.fullRun = at;
  fs.mkdirSync(path.dirname(MAP), { recursive: true });
  fs.writeFileSync(MAP, JSON.stringify(map, null, 1));
}
