#!/usr/bin/env node
/* ops/audit.mjs — the one audit pass.
   =============================================================================
   Rewritten 14 August 2026 on Nicholas's ruling: the seven checks that run on every change are
   tier 1 and live in ops/check.mjs; "the other 44 gates should be wired into one giant audit
   pass, I will also be adding to that shortly through some security analysis and other
   fail-safe measures."

   This is that pass. One command, one report, one place to add to.

     node ops/audit.mjs                    every tier-2 check, grouped by dimension
     node ops/audit.mjs --dimension=safety only that dimension
     node ops/audit.mjs --id=parity        one check, by name, whatever tier it is registered at
     node ops/audit.mjs --list             what is registered and what would run
     node ops/audit.mjs --json             the same run, machine-readable

   WHAT IT READS. gates/registry.mjs, and nothing else. gates/checks.json is stale and is
   superseded by the registry; it is deliberately left on disk and deliberately not read. To
   add a check — including the security and fail-safe work — write the file and add one row to
   the registry. Nothing here needs editing.

   THREE RULES IT ENFORCES, each paid for by a real incident in this build:

   1. A CHECK THAT DID NOT RUN IS NOT A CHECK THAT FOUND NOTHING. Every gate here prints its
      findings and exits 0, so the exit code says only that the file ran. A check whose stdout
      carries no findings line is reported as DID NOT RUN under its own name. ops/check.mjs
      once resolved its gate directory one level too high; every gate file was missing, the
      catch folded the spawn error into an empty string, and five gates printed "ok — clean"
      without executing.

   2. A BROKEN CHECK IS SKIPPED OUT LOUD. Two files in the registry crash on import. They are
      registered, skipped, and printed under their own names with the reason. A test file that
      cannot run must not read as coverage, and the way that happens is by quietly vanishing
      from a list.

   3. ONE CHILD PROCESS PER CHECK. `node a.mjs b.mjs c.mjs` runs a.mjs and hands the rest to it
      as arguments. Five gates were documented as exactly that one line and four of them never
      ran for an unknown number of sessions.

   4. A CRASH IS A FAILURE, AND IT IS ITS OWN ANSWER. Contract rule 9, added 4 September 2026
      after the preflight review's finding 4. gates/rules.mjs was wrapped in try/catch so a
      throw would stop reading as DID NOT RUN; the catch files the throw as one P1 and the
      tally still prints, so this runner read `1 findings (1 P1, 0 P2)`, found no P0 and no
      FAIL line, and printed `ok  rules` for a gate that had walked nothing. There are THREE
      states and they are three different things to do next — the site is broken, the check is
      broken, or the check could not start — so there are three reports: ok, CRASHED and DID
      NOT RUN. The evidence is in gates/_crash.mjs; gates/cal_crash.mjs runs EVERY row in the
      registry through this runner in each of those states and fails if any two agree.

   HOW IT SCHEDULES. Source checks run in parallel — MOST of them read files and nothing else,
   so they are limited by disk, not by each other. Browser checks run SERIALLY and one at a
   time, because they share one mutable root: the calibration suites rewrite the folded preview
   mid-run, and nothing may refold while something else is reading it. That is the real
   constraint. "One suite at a time" as a blanket rule was never measured and is wrong.

   AND A SOURCE CHECK THAT WRITES A TRACKED FILE IS SERIALISED AGAINST EVERY OTHER CHECK THAT
   WRITES THE SAME ONE. 16 September 2026, GATES-0. Six source calibrations rewrite
   repo/assets/js/app.js and this runner ran six at a time, so two of them held the same file at
   once: `cal_levelparity` returned OPPOSITE VERDICTS from one tree depending on the timing, and
   a complete, un-killed pass left app.js and the folded preview permanently broken with no
   `.calbak` marker to warn the next run. The registry's `writes` field names the files; nothing
   here is inferred, and a check with no `writes` keeps the old parallel behaviour exactly.
   THE SAME FIELD IS ALSO THE SAFETY NET: every declared file is snapshotted before the pass and
   anything left changed at the end is put back and REPORTED, so the next accident of this shape
   costs a printed line rather than a published break.
   Every child gets BSI_ROOT pointed at the package root it was launched from.

   NOTHING WAS DELETED TO WRITE THIS. The previous runner's tier model (T0–T3), its budget
   enforcement and its --calibrate mode are gone from this file; the calibration files
   themselves are all registered below under `honesty` and run as part of the pass.
*/
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { spawn, execFileSync } from 'child_process';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, '..');

/* Resolve the root once and assert the package really is here. The bug that made this
   necessary: a runner walked UP looking for a directory named `gates` and silently succeeded
   one level too high, so every check was "missing" and the run read as clean. */
for (const must of ['gates/registry.mjs', 'repo', 'netlify']) {
  if (!existsSync(join(PKG, must))) {
    console.error('\nops/audit.mjs cannot find ' + must + ' under ' + PKG + '.');
    console.error('This is not a passing run with nothing to report — it is a run that never started.');
    console.error('Set BSI_ROOT to the package root, or run this from inside the package.\n');
    process.exit(2);
  }
}

const { CHECKS, DIMENSIONS } = await import('file://' + join(PKG, 'gates/registry.mjs'));
const { fingerprint } = await import('file://' + join(PKG, 'gates/_calfp.mjs'));
const { markers, refusal } = await import('file://' + join(PKG, 'gates/_calbak.mjs'));
/* CONTRACT RULE 9 — a crash is a failure. One predicate, in one file, read by this runner and
   by ops/check.mjs, because two runners that disagree about what a crash looks like is how a
   check reports green in one and red in the other. gates/_crash.mjs says what the evidence is
   and why the exit code is not part of it. */
const { crashOf } = await import('file://' + join(PKG, 'gates/_crash.mjs'));

/* TEST-003 · IT REFUSES TO START WHILE A CALIBRATION MARKER IS ON DISK. 3 September 2026.
   A `.calbak` beside a source file means that file is currently a deliberate break — either a
   calibration is running right now, or one was killed and left one behind. This runner did the
   second thing to itself: it SIGKILLed four calibrations at their timeout and left app.js,
   compliance.json, registry.json and gates/editable.mjs broken, and the next run would have
   measured that tree and reported the findings as the site's.
   Above every plan and every flag, because there is no useful subset of this pass to run on a
   tree nobody meant to measure. */
{
  const found = markers(PKG);
  if (found.length) { console.error(refusal(found)); process.exit(2); }
}

const argv = process.argv.slice(2);
const arg = name => {
  const hit = argv.find(a => a === '--' + name || a.startsWith('--' + name + '='));
  if (!hit) return null;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};

/* THE FORK BOMB, and the two things that made it one. Fixed 2026-08-14.

   gates/cal_honest.mjs called this runner as `audit.mjs T0` — a bare positional argument left
   over from the retired T0-T3 tier model. Nothing above parses a positional, so the argument
   was DISCARDED IN SILENCE and the runner did what it does with no flags at all: run the whole
   tier-2 registry. cal_honest is in that registry. Each child re-ran it, each of those spawned
   another, and the thing survived a kill and left cal_honest's deliberate breaks live in the
   working tree.

   Two separate defects, so two separate guards — a bare argument that is ignored, and a runner
   with no idea it is already running. Either one alone still leaves the other class open.

   1. AN ARGUMENT THIS RUNNER DOES NOT UNDERSTAND IS A HARD ERROR. Silently ignoring an
      argument means the caller asked for one thing and got everything, which is the same
      failure shape as a check that did not run reading like a check that found nothing.
   2. RE-ENTRANCY. A check spawned by this runner may not spawn this runner. The guard is an
      environment variable because that is what crosses a process boundary; the depth is
      reported so the message names the real cause rather than the symptom. */
const STRAY = argv.filter(a => !a.startsWith('--'));
if (STRAY.length) {
  console.error(`\nops/audit.mjs takes flags, not positional arguments — got ${STRAY.map(a => JSON.stringify(a)).join(', ')}.\n` +
    `The tier names T0-T3 went with the previous runner. Use --dimension=<name>, --id=<check>, --list or --json.\n` +
    `This is a hard error on purpose: an argument that is quietly discarded runs the ENTIRE registry instead of the one thing you asked for.\n`);
  process.exit(2);
}
if (process.env.BSI_AUDIT_RUNNING) {
  console.error(`\nops/audit.mjs is already running (depth ${process.env.BSI_AUDIT_RUNNING}) and a check it spawned has tried to spawn it again.\n` +
    `Refusing, because that recursion is unbounded and survives a kill. A calibration that needs the runner must invoke the ONE check it is calibrating with --id=<check>.\n`);
  process.exit(2);
}
process.env.BSI_AUDIT_RUNNING = String(Number(process.env.BSI_AUDIT_RUNNING || 0) + 1);
const JSONOUT = !!arg('json');
const LIST = !!arg('list');
const ONLY_DIM = typeof arg('dimension') === 'string' ? arg('dimension') : null;
const ONLY_ID = typeof arg('id') === 'string' ? arg('id') : null;
const LANES = Number(process.env.BSI_AUDIT_LANES || 6);
/* Browser checks are minutes, source checks are seconds. A flat ceiling either kills
   verify_v8 or lets a hung source check sit there for a third of an hour.
   AND A ROW MAY NAME ITS OWN, 3 September 2026 (TEST-003). Two calibrations run a whole browser
   gate once per case: gates/cal_rules.mjs drives gates/rules.mjs eight times (a baseline, six
   breaks and a final read) at about a minute and a half each, and gates/cal_roundtrip.mjs drives
   the round-trip suite once per case (thirty-four cases since 14 September 2026), refolding the
   10 MB preview between each. Both
   were being killed at the SOURCE ceiling of six minutes, on every pass, and reported as DID NOT
   RUN — which is honest and is also a calibration nobody has run since. Correcting `browser`
   below gives them twenty; `timeoutMs` in gates/registry.mjs is what says a particular check
   needs more than that, in the file that already holds everything else about it. */
const TIMEOUT = c => Number(process.env.BSI_AUDIT_TIMEOUT_MS || c.timeoutMs
  || (c.browser ? 20 * 60 * 1000 : 6 * 60 * 1000));

/* ------------------------------------------------------------------------------ the plan
   Tier 2 is the pass. --id is an EXPLICIT selection and overrides the tier filter, so
   `--id=parity` runs a tier-1 check on demand rather than reporting an empty run — an empty
   run and a run of one check that found nothing look identical, which is the failure this
   whole file is written against. */
let planned = CHECKS.filter(c => c.tier === 2);
if (ONLY_ID) planned = CHECKS.filter(c => c.id === ONLY_ID);
if (ONLY_DIM) planned = planned.filter(c => c.dimension === ONLY_DIM);

if (ONLY_ID && !planned.length) {
  console.error(`\nNo check is registered under the id "${ONLY_ID}". Registered ids are in gates/registry.mjs; run --list to see them.\n`);
  process.exit(2);
}
if (ONLY_DIM && !planned.length) {
  console.error(`\nNo tier-2 check is registered under the dimension "${ONLY_DIM}". Known dimensions: ${Object.keys(DIMENSIONS).join(' ')}.\n`);
  process.exit(2);
}

if (LIST) {
  console.log('\nRegistered checks — ' + CHECKS.length + ' total, ' + CHECKS.filter(c => c.tier === 1).length +
    ' at tier 1 (ops/check.mjs) and ' + CHECKS.filter(c => c.tier === 2).length + ' at tier 2 (here)');
  console.log('='.repeat(78));
  for (const d of Object.keys(DIMENSIONS)) {
    const rs = CHECKS.filter(c => c.dimension === d);
    console.log('\n' + d + '  · ' + rs.length + ' check' + (rs.length === 1 ? '' : 's') + '  — ' + DIMENSIONS[d]);
    for (const c of rs) {
      console.log('   ' + c.id.padEnd(28) + ('T' + c.tier).padEnd(4) + (c.browser ? 'browser  ' : 'source   ') +
        (c.calibration ? c.calibration.padEnd(24) : 'UNCALIBRATED'.padEnd(24)) + (c.broken ? 'BROKEN — ' + c.broken : ''));
    }
  }
  console.log('');
  process.exit(0);
}

/* ------------------------------------------------------------------- the local rig, if needed
   A CHECK THAT TALKS TO A SERVER MUST NEVER REACH PRODUCTION FROM A LOCAL PASS. Added
   25 August 2026. ops/p9_importtidy.mjs:27 reads `SITE = process.env.SITE || "<the live site>"`.
   ops/check.mjs has always overridden SITE to its own local rig; this runner did not, and passed
   `{...process.env, BSI_ROOT}` with no SITE at all. So every audit pass signed in to the live
   members' site as the seeded director with a password this machine does not hold, and failed —
   six failures per run, against a lockout of five wrong attempts in fifteen minutes. One audit
   run was enough to lock that account out of production.

   The rig is the SAME one ops/check.mjs starts (ops/dev.mjs --seed), started once if any planned
   check declares `server: true` in gates/registry.mjs, and killed when the pass ends. A check
   that declares it and finds no rig is told so in its own output rather than silently falling
   back to a default. */
const RIG_PORT = Number(process.env.BSI_AUDIT_PORT || 8901);
const RIG_KEY = 'local-audit-key';
const RIG_PW = 'local-demo-1';
let rigChild = null;
let rigEnv = null;

async function startRig() {
  const child = spawn(process.execPath, [join(PKG, 'ops/dev.mjs'), '--seed'], {
    env: { ...process.env, PORT: String(RIG_PORT), BOOTSTRAP_SECRET: RIG_KEY },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 400));
    if (/the site is at/.test(log)) break;
    if (child.exitCode !== null) break;
  }
  if (!/the site is at/.test(log)) {
    try { child.kill(); } catch {}
    return null;
  }
  rigChild = child;
  return { SITE: 'http://127.0.0.1:' + RIG_PORT, BOOTSTRAP_SECRET: RIG_KEY, DEMO_PASSWORD: RIG_PW };
}
function stopRig() { if (rigChild) { try { rigChild.kill(); } catch {} rigChild = null; } }

/* ----------------------------------------------------------------------------- running one */
function runOne(c) {
  return new Promise(res => {
    const file = join(PKG, c.file);
    const started = Date.now();
    if (!existsSync(file)) {
      return res({ ...c, state: 'MISSING', ms: 0, why: 'the file this check is registered as does not exist at ' + c.file, out: '' });
    }
    if (c.server && !rigEnv) {
      return res({ ...c, state: 'DID NOT RUN', ms: 0, out: '',
        why: 'it needs a running server and the local rig would not start — it was NOT allowed to fall back to its built-in address, which is the live site' });
    }
    const child = spawn(process.execPath, [file], {
      cwd: PKG, env: { ...process.env, BSI_ROOT: PKG, ...(c.server ? rigEnv : {}) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let killed = false;
    const timer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, TIMEOUT(c));
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('error', e => { clearTimeout(timer); res(classify(c, out + '\n' + e.message, Date.now() - started, null, false)); });
    child.on('close', code => { clearTimeout(timer); res(classify(c, out, Date.now() - started, code, killed)); });
  });
}

/* THE ONE PATTERN THAT DECIDES WHETHER A RUN COUNTS. Every gate in this package prints a
   findings tally; a stdout without one is a file that did not finish, never a file that found
   nothing. Kept in step with the requirement ops/check.mjs already enforces on tier 1. */
const RAN = /\d+ findings|\d+ P0|no findings|uncovered|\d+\/\d+ cases (?:confirmed|fired)|\d+ passed, \d+ failed|^\s*cal_\w+ \d+\/\d+/m;

/* TEST-003 · WHAT A KILL LEAVES BEHIND, PUT BACK BY THE RUNNER THAT DID THE KILLING.
   3 September 2026. A calibration breaks a tracked source file on purpose and restores it on the
   way out; SIGKILL means there is no way out. Four of them were killed here on 28 August and
   again on the batch-3 tip, and four tracked files stayed broken until somebody ran `git status`.
   The runner knows which file it killed, so it is the thing that should ask for the repair —
   every calibration takes `--repair`, and one that does not simply prints nothing and costs a
   second. What was restored is reported UNDER THE KILLED CHECK'S OWN NAME, because "it did not
   run" and "it did not run and left the tree broken" are different facts. */
function repairAfterKill(c) {
  try {
    const out = execFileSync(process.execPath, [join(PKG, c.file), '--repair'], {
      cwd: PKG, env: { ...process.env, BSI_ROOT: PKG }, encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000,
    });
    const m = /repaired (\d+) file\(s\)([^\n]*)/.exec(out);
    if (!m) return '';
    return Number(m[1]) ? ', and its --repair put back ' + m[1] + ' file(s)' + m[2]
                        : ', and its --repair found nothing left broken';
  } catch (e) {
    return ', and its --repair could not run (' + String((e && e.message) || e).split('\n')[0].slice(0, 80) + ')';
  }
}

/* The tally line, lifted out of classify() on 4 September 2026 so a CRASHED check can print the
   same thing an `ok` one does. Anywhere on the line, not only at its start: gates/route_manifest
   .mjs ends with "route_manifest: 3 findings (0 P0, 3 P1, 0 P2)" — the count is not the first
   thing on the line, so until 25 August 2026 its three findings printed as `ok` with a blank
   tally. */
const tallyOf = (out) =>
  (out.match(/^.*?(\d+ findings[^\n]*)/m) || out.match(/^.*?(no findings[^\n]*)/m) ||
   out.match(/^.*?(\d+ P0[^\n]*)/m) || out.match(/^.*?(\d+ uncovered[^\n]*)/m) ||
   out.match(/^.*?(\d+ passed, \d+ failed[^\n]*)/m) ||
   out.match(/^.*?(\d+\/\d+ cases (?:confirmed|fired)[^\n]*)/m) || [, ''])[1] || '';

/* GATES-3 · A CALIBRATION'S OWN SCORE, READ.
   16 September 2026. Until today classify() tested `p0`, `N failed`, a leading FAIL line and
   crashOf() — and NOTHING ELSE — so `gates/cal_parity.mjs` printing "2/4 cases confirmed" with
   two dead anchors was reported `ok`, folded into "24 calibrations clean", and counted inside
   "Every registered check in this pass ran and found nothing." So was `cal_inplace` at 5/6 with
   a recorded gate MISS, and `cal_placeholders` at 4/5 having printed "not clean, calibration is
   meaningless" about its own baseline. Twenty-four calibrations reported through that path and
   the report contained no number for any of them.

   A calibration's verdict IS its score. Observation 304: a SKIP whose anchor has vanished is a
   MISS — the case did not run, and a case that did not run is not a case that passed. The
   arithmetic already says so, because every calibration here counts only the cases it caught
   and divides by the cases it declared; what was missing was anyone reading it.

   The shapes below are the ones the twenty-five calibrations actually print. A calibration whose
   tally this cannot parse gets `null` and is reported as SCORE NOT READ rather than as clean —
   an unparsed score is the same silence as an unread one. */
const SCORE_SHAPES = [
  /(\d+)\s*\/\s*(\d+)\s+(?:cases?|deliberate breaks|passed|caught|held)\b/,
  /\bcal_\w+[: ]\s*(\d+)\s*\/\s*(\d+)/,
  /(\d+)\s*\/\s*(\d+)\s*$/,
];
function scoreOf(out) {
  const lines = out.split('\n');
  /* cal_levelparity counts findings rather than cases, in its own words. */
  for (let i = lines.length - 1; i >= 0; i--) {
    let m = /^no findings\s*[—-]\s*(\d+) calibrations passed/.exec(lines[i].trim());
    if (m) return { num: Number(m[1]), den: Number(m[1]), line: lines[i].trim() };
    m = /^(\d+) findings, (\d+) ok\b/.exec(lines[i].trim());
    if (m) return { num: Number(m[2]), den: Number(m[1]) + Number(m[2]), line: lines[i].trim() };
    m = /^(\d+) passed, (\d+) failed\b/.exec(lines[i].trim());
    if (m) return { num: Number(m[1]), den: Number(m[1]) + Number(m[2]), line: lines[i].trim() };
    for (const re of SCORE_SHAPES) {
      m = re.exec(lines[i]);
      if (m) return { num: Number(m[1]), den: Number(m[2]), line: lines[i].trim() };
    }
  }
  return null;
}
/* A case that proved nothing, in the calibration's own vocabulary. The score above already
   counts a MISS and an anchor-moved SKIP against the denominator; these name WHICH, so the red
   line says what to open rather than only that something is wrong. VOID is cal_quiz's word for
   a break whose marker is in the clean output too — it shrinks that calibration's denominator,
   so it is the one case the arithmetic cannot see. */
function dudCases(out) {
  const dud = [];
  for (const l of out.split('\n')) {
    const t = l.trim();
    if (/^(MISS|MISSED)\b/.test(t)) dud.push('MISS: ' + t.replace(/^(MISS|MISSED)\s*/, '').slice(0, 70));
    else if (/^SKIP\b/.test(t)) dud.push('SKIP: ' + t.replace(/^SKIP\s*/, '').slice(0, 70));
    else if (/\bVOID\b/.test(t)) dud.push('VOID: ' + t.slice(0, 70));
    else if (/\bSKIPPED\s*[—-]\s*read them, a skip is not a pass/.test(t)) dud.push(t.slice(0, 70));
  }
  return dud;
}

function classify(c, out, ms, code, killed) {
  if (killed) return { ...c, state: 'DID NOT RUN', ms, out,
    why: 'killed at ' + Math.round(TIMEOUT(c) / 60000) + ' minutes without printing a verdict' + repairAfterKill(c) };
  const p0 = Number((out.match(/(\d+)\s+P0/) || [0, 0])[1]);
  const p1 = Number((out.match(/(\d+)\s+P1/) || [0, 0])[1]);
  const failedN = Number((out.match(/(\d+)\s+failed/) || [0, 0])[1]);
  const sawFail = /^\s*FAIL\b/m.test(out);
  /* CONTRACT RULE 9, AND IT IS FIRST FOR A REASON. 4 September 2026, the preflight review's
     finding 4. gates/rules.mjs catches its own throw, files it as one P1 and prints its tally
     anyway; every test below then passed — no P0, no `N failed`, no FAIL line, and a findings
     line that satisfies RAN — so this function returned `ok` for a gate that had walked nothing.
     Reproduced end to end before the fix: `ok  rules  1 findings (1 P1, 0 P2)`, exit 0.
     A crash is its OWN state, not a FAIL and not a DID NOT RUN. All three exist because they
     are three different things to do next: fix the site, fix the check, or find out why the
     check could not start. Collapsing any two loses that, and gates/cal_crash.mjs fails if any
     two of them ever come back the same. */
  const crash = crashOf(out, code);
  if (crash) return { ...c, state: 'CRASHED', ms, out, p0, p1, why: crash.why, tally: tallyOf(out) };
  if (!out.trim()) return { ...c, state: 'DID NOT RUN', ms, out,
    why: 'it printed nothing at all, which is what a check that never started looks like' + (code ? ' and it exited ' + code : '') };
  /* ORDER MATTERS, and it was wrong until 25 August 2026. The RAN test used to come first, so
     ops/p9_importtidy.mjs printed "10 passed, 6 failed" and was filed under "DID NOT RUN and
     prove nothing" instead of under failures. A check that printed a failure demonstrably ran;
     hiding it behind the did-not-run test is the same class of silence this file exists to stop,
     pointed the other way. */
  if (p0 > 0 || failedN > 0 || sawFail) { /* fall through to the FAIL branches below */ }
  else if (!RAN.test(out)) return { ...c, state: 'DID NOT RUN', ms, out, why: 'its output carries no findings line' + (code ? ' and it exited ' + code : '') };
  const tally = tallyOf(out);
  if (p0 > 0) return { ...c, state: 'FAIL', ms, out, p0, p1, why: p0 + ' P0', tally };
  if (failedN > 0) return { ...c, state: 'FAIL', ms, out, p0, p1, why: failedN + ' assertion' + (failedN > 1 ? 's' : '') + ' failed', tally };
  if (sawFail) return { ...c, state: 'FAIL', ms, out, p0, p1, why: 'it printed a FAIL line', tally };
  /* GATES-3. A CALIBRATION IS ITS SCORE, and the score is read here or the report has no number
     in it at all. Only calibration rows: a gate's own tally is already judged above. */
  if (/^cal_/.test(c.id)) {
    const sc = scoreOf(out);
    const dud = dudCases(out);
    if (!sc) return { ...c, state: 'FAIL', ms, out, p0, p1, tally, score: null,
      why: 'SCORE NOT READ — this calibration printed no N/M line this runner can parse, so ' +
           'nothing here knows how many of its cases proved anything. Add its tally shape to ' +
           'SCORE_SHAPES in ops/audit.mjs, or make the calibration print one.' };
    /* NOUGHT OUT OF NOUGHT IS THE SILENCE THIS SECTION EXISTS TO END, WEARING A NUMBER.
       Found by review 16 September 2026 with a probe calibration driven through this runner:
       `0/0 cases confirmed` parses, so it reached the comparison below as `0 < 0`, which is
       false, and the row printed `ok  cal_zprobeZ  0/0 cases proved` under the headline "Every
       registered check in this pass ran and found nothing". A calibration prints 0/0 when its
       CASES list is empty, when CAL_FROM/CAL_TO slice it to nothing, and when it threw before
       its first case — which is exactly how gates/cal_portready.mjs read as proven for a day
       while nothing had exercised the gate, recorded in that file's own header. The commit that
       added SCORE_SHAPES said an unparsed score is the same silence as an unread one; a
       denominator of nought is the same silence again, and it is parsed.
       A numerator above the denominator is a tally this runner cannot read as anything, and
       reading it as clean is the same mistake in the other direction. */
    if (!(sc.den > 0) || sc.num > sc.den) return { ...c, state: 'FAIL', ms, out, p0, p1, tally, score: sc,
      why: 'NO CASE PROVED ANYTHING — it printed "' + String(sc.line).slice(0, 60) + '". ' +
        (sc.den > 0
          ? 'A score above its own denominator is not a tally, so nothing here knows what ran.'
          : 'A calibration that declared no cases has not passed; it has not run. Read its CASES ' +
            'list, CAL_FROM/CAL_TO, and whether it threw before the first case.') };
    const scoreText = sc.num + '/' + sc.den;
    if (sc.num < sc.den) return { ...c, state: 'FAIL', ms, out, p0, p1, tally, score: sc,
      why: scoreText + ' — ' + (sc.den - sc.num) + ' case(s) proved nothing' +
           (dud.length ? ': ' + dud.slice(0, 3).join(' · ') : '') +
           '. A SKIP whose anchor has vanished is a MISS (Observation 304).' };
    if (dud.length) return { ...c, state: 'FAIL', ms, out, p0, p1, tally, score: sc,
      why: scoreText + ' but ' + dud.length + ' case(s) proved nothing: ' + dud.slice(0, 3).join(' · ') };
    return { ...c, state: 'ok', ms, out, p0, p1, why: '', tally, score: sc };
  }
  return { ...c, state: 'ok', ms, out, p0, p1, why: '', tally };
}

/* ------------------------------------------------------------------------------- the run */
const skipped = planned.filter(c => c.broken);
const live = planned.filter(c => !c.broken);
const sourceChecks = live.filter(c => !c.browser);
const browserChecks = live.filter(c => c.browser);

if (!JSONOUT) {
  console.log('\nThe audit pass — ' + planned.length + ' registered check' + (planned.length === 1 ? '' : 's') +
    (ONLY_ID ? ' (--id=' + ONLY_ID + ')' : ONLY_DIM ? ' (--dimension=' + ONLY_DIM + ')' : '') + '\n' +
    '  ' + sourceChecks.length + ' source, ' + LANES + ' at a time (' +
    sourceChecks.filter(c => (c.writes || []).length).length + ' of them rewrite a tracked file and run alone, after the rest) · ' +
    browserChecks.length + ' browser, one at a time · ' +
    skipped.length + ' skipped as broken');
  console.log('='.repeat(78));
}

const t0 = Date.now();
const results = [];

/* GATES-0 · THE SNAPSHOT, AND WHY A MARKER SWEEP IS NOT ENOUGH.
   `gates/_calbak.mjs` already refuses to start while a `.calbak` is on disk, and this runner
   already runs `--repair` for a check it kills. Neither would have caught what happened on
   15 September 2026: a COMPLETE pass, nothing killed, every calibration's own restore ran and
   removed its own marker — and app.js came back with a second copy of cal_coverage's break in
   it, because one calibration had read the file while another held it broken and wrote that
   reading back as the restore. No marker was left, so the refusal above had nothing to fire on.
   The serialisation below makes that race impossible. This puts a floor under it: every file
   any planned check declares in `writes` is read now and compared at the end, so a break that
   survives the pass is a printed line rather than a published one. It is a handful of files. */
const GUARDED = [...new Set(planned.flatMap(c => c.writes || []))].sort();
const preimage = new Map();
for (const relf of GUARDED) {
  try { preimage.set(relf, readFileSync(join(PKG, relf), 'utf8')); }
  catch (e) { preimage.set(relf, null); }
}

/* Up before the lanes, down in the finally below. Started only when something actually needs
   it, so a pass with no server checks costs nothing. */
if (live.some(c => c.server)) {
  rigEnv = await startRig();
  if (!JSONOUT) console.log(rigEnv
    ? '\n  a local copy of the site is running at ' + rigEnv.SITE + ' for the check(s) that need one'
    : '\n  the local copy would not start — the check(s) that need one are reported as DID NOT RUN rather than pointed at the live site');
}

for (const c of skipped) {
  results.push({ ...c, state: 'SKIPPED', ms: 0, out: '', why: c.broken });
}

/* Source checks in parallel — a small pool rather than all at once, so a hundred-check
   dimension does not fork a hundred node processes — EXCEPT around a check that rewrites a
   tracked file.
   AM12-15, 6 October 2026 (observation 429, his approval of the same day): A CHECK THAT REWRITES
   A TRACKED FILE RUNS ALONE. The pool used to keep two writers of the same file apart and let
   everything else run beside them, so a plain check read a file while a calibration held it
   broken: the full pass of a6637e2 reported `motion_tokens` 624 P0 beside cal_motion_tokens'
   break of components.css, where the same check alone found 5, and cal_security called its own
   untouched copy dirty. A reader does not declare what it reads, so the only safe rule is the
   blunt one — a writer waits until nothing is running, and nothing starts while it runs. The
   readers go first, all together, as parallel as before; the writers follow one at a time.
   AND THE RUNNER IS EVERY WRITER'S `finally`: the moment one ends — passed, failed, crashed or
   killed — each file it declared is compared with the copy read before the pass and put back if
   it differs, so its break cannot outlive it into the next check. The end-of-pass sweep below
   stays as the floor. */
const midPass = [];                     /* files a writer left changed, put back as it ended */
{
  const writes = c => (c.writes || []).length > 0;
  const queue = sourceChecks.slice().sort((a, b) => Number(writes(a)) - Number(writes(b)));
  let running = 0, writing = false;
  const startable = c => (writes(c) ? running === 0 : !writing);
  let waiters = [];
  const release = () => { const w = waiters; waiters = []; w.forEach(r => r()); };
  const putBack = c => {
    for (const relf of (c.writes || [])) {
      const before = preimage.get(relf);
      if (before == null) continue;
      let now = null;
      try { now = readFileSync(join(PKG, relf), 'utf8'); } catch { now = null; }
      if (now === before) continue;
      try { writeFileSync(join(PKG, relf), before); midPass.push(c.id + ' → ' + relf); }
      catch (e) { midPass.push(c.id + ' → ' + relf + ' (COULD NOT RESTORE: ' + String((e && e.message) || e).split('\n')[0].slice(0, 60) + ')'); }
    }
  };
  const lane = async () => {
    for (;;) {
      const i = queue.findIndex(startable);
      if (i === -1) {
        if (!queue.length) return;
        await new Promise(r => waiters.push(r));   /* everything left is blocked; wait for a release */
        continue;
      }
      const c = queue.splice(i, 1)[0];
      running++;
      if (writes(c)) writing = true;
      try { results.push(await runOne(c)); }
      finally {
        if (writes(c)) { putBack(c); writing = false; }
        running--;
        release();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(LANES, queue.length)) }, lane));
}

/* Browser checks serially. They share one mutable root and the calibration suites rewrite the
   folded preview mid-run; nothing may refold while something else is reading it. */
for (const c of browserChecks) results.push(await runOne(c));

stopRig();

/* ------------------------------------------- GATES-0 · what the pass left behind, put back */
const restored = [];
const unreadable = [];
for (const relf of GUARDED) {
  const before = preimage.get(relf);
  if (before === null) { unreadable.push(relf); continue; }
  let after = null;
  try { after = readFileSync(join(PKG, relf), 'utf8'); } catch { after = null; }
  if (after === null) { unreadable.push(relf); continue; }
  if (after === before) continue;
  try { writeFileSync(join(PKG, relf), before); restored.push(relf); }
  catch (e) { unreadable.push(relf + ' (' + String((e && e.message) || e).split('\n')[0].slice(0, 60) + ')'); }
}
if (!JSONOUT && GUARDED.length) {
  /* PRINTED CLEAN OR NOT, for the reason every other assertion added on 16 September prints its
     count: a guard that says nothing when it finds nothing cannot be told from a guard that did
     not run, and this one was silent on every clean pass. It also states its own edge, because
     the edge is real and was measured — a probe calibration that rewrote repo/assets/js/editor.js
     without declaring it in `writes` finished the pass unnoticed, the file stayed broken, and the
     report said `ok`. Only DECLARED files are watched. */
  console.log('\nguarded: ' + GUARDED.length + ' tracked file(s) declared in `writes`, read before the pass and compared after — ' +
    (restored.length ? restored.length + ' HAD TO BE PUT BACK' : 'all unchanged') +
    (unreadable.length ? ', ' + unreadable.length + ' unreadable' : '') +
    '.  A check that rewrites a file it did not declare is not covered by this.');
  /* AM12-15 — what a writer left changed as it ended, and was put back before the next check ran */
  console.log('put back as each writer ended: ' + (midPass.length ? midPass.length + ' — ' + midPass.join('; ') : 'none'));
  if (restored.length) {
    console.log('\nTHE PASS LEFT ' + restored.length + ' TRACKED FILE(S) BROKEN AND THEY HAVE BEEN PUT BACK');
    restored.forEach(f => console.log('  restored  ' + f));
    console.log('  A calibration rewrote one of these and did not restore it. That is GATES-0 —\n' +
                '  read the `writes` note in gates/registry.mjs. The verdicts in this report were\n' +
                '  taken against a tree that was changing; re-run before believing them.');
  }
  if (unreadable.length) {
    console.log('\n  ' + unreadable.length + ' declared file(s) could not be read before or after the pass: ' +
                unreadable.join(', ') + ' — they are NOT guarded on this run.');
  }
}

/* ------------------------------------------------- what a second run would not have to do
   REPORT ONLY. Nothing is skipped, nothing is faster, and no result changes. It records what
   each calibration depends on and prints how many of those fingerprints match the last run's,
   so the hit rate is a measured number before anybody trusts it. Turning it into an actual
   skip is a separate decision that should be taken on this evidence, not on my arithmetic. */
{
  const CACHE = join(PKG, 'gates/_calcache.json');
  let prev = {};
  try { prev = JSON.parse(readFileSync(CACHE, 'utf8')); } catch {}
  const now = {};
  let same = 0, changed = 0, uncacheable = 0, savedMs = 0;
  const reasons = new Map();
  const anchorsGone = [];
  for (const r of results) {
    if (!/^cal_/.test(r.id)) continue;
    const gate = results.find(x => x.id === r.id.replace(/^cal_/, ''));
    const fp = fingerprint(PKG, r.id, gate ? (gate.tally || gate.state) : null);
    now[r.id] = fp;
    /* GATES-5: a calibration whose anchors have ALL vanished is not a caching datum.
       It measures a tree that no longer exists, so its verdict proves nothing until it
       is re-anchored or retired — that is named below, on its own lines, and never
       folded into the aggregate count under this section's heading. */
    if (!fp.cacheable && /anchors was found/.test(fp.why || '')) anchorsGone.push(r.id);
    if (!fp.cacheable) { uncacheable++; reasons.set(fp.why, (reasons.get(fp.why) || 0) + 1); continue; }
    if (prev[r.id] && prev[r.id].key === fp.key) { same++; savedMs += r.ms || 0; }
    else changed++;
  }
  try { writeFileSync(CACHE, JSON.stringify(now, null, 1) + '\n'); } catch {}
  if (!JSONOUT && (same + changed + uncacheable)) {
    const elapsed = Date.now() - t0;
    console.log('\ncalibration fingerprints - recorded, not acted on');
    /* CHECK TIME, NOT WALL-CLOCK, AND THE DIFFERENCE IS THE WHOLE POINT. The first version of
       this line divided the summed duration of the unchanged calibrations by the pass's elapsed
       time and reported 61%. That is wrong and it is wrong in the flattering direction: the
       source checks run six at a time, so their durations SUM to more than the lane takes, and
       the lane itself is only the first half of the pass - the browser checks run serially after
       it. Skipping every one of these would shorten the source lane, not the pass, and the pass
       is dominated by whichever browser check is longest. Report the number that is true. */
    console.log('  ' + same + ' unchanged since the last pass' +
      (savedMs ? ' (' + (savedMs / 1000).toFixed(0) + ' s of check time - they run ' + LANES +
        ' at a time, so this is NOT ' + (savedMs / 1000).toFixed(0) + ' s off the ' +
        (elapsed / 1000).toFixed(0) + ' s pass)' : '') +
      ' - ' + changed + ' moved - ' + uncacheable + ' can never be cached');
    for (const [why, n] of reasons) console.log('    ' + n + ' x ' + why);
    for (const id of anchorsGone) console.log('  ANCHORS GONE  ' + id + ' — every anchor it breaks on has vanished from the tree, so it proves nothing until it is re-anchored or retired (GATES-5)');
    if (!Object.keys(prev).length) console.log('    first run - there was nothing to compare against, so nothing is reported as unchanged');
  }
}

const totalMs = Date.now() - t0;

/* --------------------------------------------------------------------------- the reporting */
/* THE CHECKS-OF-CHECKS REPORT AS ONE BLOCK. They are the cal_* rows among the registered checks (MAP.md prints the count; prose refers there rather than carrying a number that rots — GATES-22),
   so before this the report was 27 lines of which most were about the machinery rather than
   the site. Every one still runs, still under its own name, and anything that is not plainly
   ok still prints its own full row - that visibility is how this runner was caught misreporting
   eleven checks on 25 August, and it is not being traded away. NOTHING COLLAPSES ANY MORE:
   the clean calibrations used to become one line that named them and printed no score, which
   is GATES-3, so every row is its own row and a calibration's row carries its score. */
const CAL = r => /^cal_/.test(r.id);
/* CRASHED above FAIL: a check that threw is the one thing on the report whose OTHER lines cannot
   be trusted either, so it is the first thing to read. */
const order = { CRASHED: 0, FAIL: 1, 'DID NOT RUN': 2, MISSING: 3, SKIPPED: 4, ok: 5 };
results.sort((a, b) => (order[a.state] - order[b.state]) || a.id.localeCompare(b.id));

if (JSONOUT) {
  console.log(JSON.stringify({
    totalMs, planned: planned.length,
    checks: results.map(({ out, ...r }) => r),
  }, null, 2));
} else {
  const byDim = {};
  for (const r of results) (byDim[r.dimension] = byDim[r.dimension] || []).push(r);
  for (const d of Object.keys(DIMENSIONS)) {
    const rs = byDim[d];
    console.log('\n' + d.toUpperCase() + '  — ' + DIMENSIONS[d]);
    /* GATES-7, 16 September 2026. This was `if (!rs) continue;`, which DELETED the heading of a
       dimension nothing ran under — and an empty group is the whole point of grouping by
       dimension. gates/honest.mjs:156 says so ("The reporter groups by dimension, so an empty
       group is how a coverage gap becomes visible") and ops/check.mjs:299 says it again ("a
       heading with nothing beneath it is a dimension nothing covers, which is worth seeing").
       On a full tier-2 pass `safety` is that dimension: its two checks are both tier 1, so the
       audit pass covers none of it and, until today, did not say so. */
    if (!rs) { console.log('       — no checks —  nothing in this pass is registered under this dimension'); continue; }
    /* GATES-3, 16 September 2026: THERE IS NO `quiet` SET ANY MORE. Twenty-four calibrations
       used to collapse into `ok  24 calibrations clean` with no number anywhere in the report,
       and four of them were carrying dead anchors, a recorded gate MISS and a self-declared
       meaningless baseline while they did it. Every calibration now prints its own row with its
       own score. Twenty-four extra lines is the price of the report containing the numbers. */
    for (const r of rs) {
      const mark = r.state === 'ok' ? '  ok  ' : r.state === 'SKIPPED' ? ' SKIP '
        : r.state === 'CRASHED' ? 'CRASH ' : ' FAIL ';
      const note = r.state === 'ok'
        ? (CAL(r) && r.score ? r.score.num + '/' + r.score.den + ' cases proved  ' : '') + (r.tally || '').slice(0, 46)
        : r.state === 'SKIPPED' ? 'SKIPPED — ' + r.why
        : r.state === 'DID NOT RUN' ? 'DID NOT RUN — ' + r.why
        /* The tally is printed BESIDE the crash, never instead of it. A crashed check has
           usually collected real findings before it threw and they are worth keeping — what is
           not true is that the run finished, and the word in front says so. */
        : r.state === 'CRASHED' ? 'CRASHED — ' + r.why + (r.tally ? '  [it had printed: ' + r.tally.trim() + ']' : '')
        : r.state === 'MISSING' ? 'MISSING — ' + r.why
        : r.why;
      console.log(mark + ' ' + r.id.padEnd(30) + String(r.ms).padStart(7) + ' ms  ' + note);
      if (r.state === 'FAIL') {
        /* A calibration that failed on its SCORE has no P0 and no FAIL line — its evidence is
           the MISS and SKIP rows. Print those instead, or the red names no cause (GATES-3). */
        const lines = (CAL(r) ? r.out.split('\n').filter(l => /^\s*(P0|FAIL|MISS|MISSED|SKIP|VOID)\b/.test(l))
                              : r.out.split('\n').filter(l => /^\s*(P0|FAIL)\b/.test(l))).slice(0, 5);
        for (const l of lines) console.log('           ' + l.trim().slice(0, 150));
      }
      /* For a crash, the P0 lines are not the story — the throw is. A caught one names itself in
         its own finding; an escaped one puts its cause at the TOP of the stack and the file to
         open at the BOTTOM, so the last few lines are the half worth printing. */
      if (r.state === 'CRASHED') {
        const filed = r.out.split('\n').filter(l => /^[ \t]{0,2}P\d+ \[(?:crashed|crash|threw)\]/.test(l)).slice(0, 2);
        const lines = filed.length ? filed : r.out.split('\n').filter(l => l.trim()).slice(-5);
        for (const l of lines) console.log('           ' + l.trim().slice(0, 150));
      }
    }
  }
  /* An unregistered dimension would otherwise fall out of the report entirely. */
  for (const d of Object.keys(byDim)) if (!DIMENSIONS[d]) {
    console.log('\n' + d.toUpperCase() + '  — NOT A REGISTERED DIMENSION, and these checks are only in the report by accident');
    for (const r of byDim[d]) console.log('  ??   ' + r.id);
  }
}

const failures = results.filter(r => r.state === 'FAIL');
const crashes = results.filter(r => r.state === 'CRASHED');
const didnt = results.filter(r => r.state === 'DID NOT RUN' || r.state === 'MISSING');
const skips = results.filter(r => r.state === 'SKIPPED');
const clean = results.filter(r => r.state === 'ok');

if (!JSONOUT) {
  console.log('\n' + '='.repeat(78));
  console.log('  ' + (totalMs / 1000).toFixed(1) + ' s · ' + clean.length + ' clean · ' + failures.length +
    ' with findings · ' + crashes.length + ' crashed · ' + didnt.length + ' did not run · ' + skips.length + ' skipped as broken');

  /* "Clean" and "no P0" are different sentences, and saying the second while printing the
     first is how a report starts lying. A gate that prints "2 findings (0 P0, 0 P1, 2 P2)"
     did NOT find nothing — it found two things nobody has to fix today. Name them. */
  const noisy = clean.filter(r => /^\s*[1-9]\d*\s+(findings|P0|uncovered)/.test(r.tally || ''));
  const parts = [];
  /* FIRST, above the findings. A check that threw covers nothing, so every OTHER line about the
     thing it covers is unproven too — reading past it to the findings is reading the wrong half
     of the report. Contract rule 9. */
  if (crashes.length) parts.push(crashes.length + ' check' + (crashes.length > 1 ? 's' : '') +
    ' CRASHED — whatever ' + (crashes.length > 1 ? 'they cover is' : 'it covers is') +
    ' UNTESTED, never passing: ' + crashes.map(f => f.id + ' (' + f.why + ')').join('; '));
  if (failures.length) parts.push(failures.length + ' check' + (failures.length > 1 ? 's' : '') + ' found something blocking: ' + failures.map(f => f.id + ' (' + f.why + ')').join('; '));
  if (noisy.length) parts.push(noisy.length + ' check' + (noisy.length > 1 ? 's' : '') + ' ran clean of P0 but printed findings — read the table, not this line: ' + noisy.map(f => f.id + ' (' + f.tally.trim() + ')').join('; '));
  if (didnt.length) parts.push(didnt.length + ' check' + (didnt.length > 1 ? 's' : '') + ' DID NOT RUN and prove nothing: ' + didnt.map(f => f.id).join(' '));
  if (skips.length) parts.push(skips.length + ' registered check' + (skips.length > 1 ? 's are' : ' is') + ' broken and was skipped — report anything they cover as UNTESTED, never as passing: ' + skips.map(f => f.id).join(' '));
  console.log('\n' + (parts.length
    ? parts.join('\n')
    : 'Every registered check in this pass ran and found nothing, in ' + (totalMs / 1000).toFixed(1) + ' s.') + '\n');
}

/* The stdout is the result — but the exit code must not disagree with it. */
process.exit(failures.length || crashes.length || didnt.length ? 1 : 0);
