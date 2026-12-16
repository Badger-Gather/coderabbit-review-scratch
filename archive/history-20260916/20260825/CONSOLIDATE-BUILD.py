#!/usr/bin/env python3
"""
Three consolidation changes, none of which can slow a run down or hide a finding.

    python3 CONSOLIDATE-BUILD.py            check the anchors, change nothing
    python3 CONSOLIDATE-BUILD.py --apply    make the changes

1. A fingerprint for every calibration, RECORDED AND REPORTED, never acted on yet.
2. The three time limits nothing reads are deleted.
3. The sixteen calibration rows report as one block instead of sixteen lines.

Idempotent. Every edit asserts its anchor matches exactly once before anything is written.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY = "--apply" in sys.argv
edits, problems, pending = [], [], {}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def sub(rel, label, old, new, done_probe, deletion=False):
    src = pending.get(rel, read(rel))
    if deletion:
        if old not in src:
            edits.append((rel, label, "already done"))
            return
    elif done_probe in src:
        edits.append((rel, label, "already done"))
        return
    n = src.count(old)
    if n != 1:
        problems.append(f"{rel} - {label} - anchor matched {n} times, expected exactly 1")
        return
    pending[rel] = src.replace(old, new, 1)
    edits.append((rel, label, "will change" if not APPLY else "changed"))


# ============================================================ 1 - the fingerprint module
CALFP = r'''/* gates/_calfp.mjs - what a calibration's answer actually depends on.
   =============================================================================
   MEASURED 25 August 2026: the calibrations are 1,306 s of a 2,784 s audit pass - 47% - and
   every one of them is recomputed in full on every run. But a calibration answers one question
   about a CHECK'S SOURCE: break this, does the check notice, under the right name? That answer
   cannot move while the check, the calibration and the break all sit still, and none of them
   moves on a session that does not edit the harness.

   The precedent is not speculative. Google made mutation testing affordable across their
   codebase by narrowing WHEN it runs rather than making it faster - one mutant per line, only
   on covered lines, suppressed where a mutant cannot be productive - and measured 70% of
   high-priority bugs coupled to a live mutant. The general name is test impact analysis.

   THE FINGERPRINT IS FOUR THINGS, and the fourth is what makes it safe:

     1. the calibration's own source
     2. the source of the check it calibrates
     3. for every literal break the calibration makes, the TARGET FILE, the ANCHOR TEXT, and
        HOW MANY TIMES that anchor appears - not the target file's whole hash. A change
        elsewhere in a 1.8 MB app.js does not move the answer; a change to the anchor does,
        and so does an anchor appearing twice where it appeared once.
     4. THE CHECK'S OWN CLEAN-TREE TALLY FROM THE SAME PASS. This closes the hole this
        project found on 25 August: cal_honest's H6 case reported "THE CLEAN TREE ALREADY
        SAYS THIS, so the case proves nothing" - the gate was not silent about its subject,
        so the delta was unprovable. Nothing in 1-3 can see that. The gate's tally can, it
        costs nothing because the gate runs in the same pass anyway, and it is exactly the
        signal that says "what this calibration measures has moved".

   IT FAILS CLOSED. A calibration whose breaks are not literal string substitutions - it builds
   them programmatically - returns `cacheable: false` and is never skipped, whatever else
   matches. Five of the sixteen are in that class today. Being unable to describe a
   calibration's inputs is a reason to run it, never a reason to assume it is unchanged.

   Run nothing here - it is a reader. */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, relative } from 'node:path';

const sha = s => createHash('sha256').update(s).digest('hex').slice(0, 16);

/* The literal breaks a calibration makes. Two shapes cover eleven of the sixteen:
     editText(TARGET, 'anchor', ...)        and        src.replace('anchor', ...)
   Anything else leaves the set empty, which makes the calibration uncacheable - see above. */
function anchorsOf(src) {
  const out = new Set();
  for (const m of src.matchAll(/editText\(\s*[A-Z_]+\s*,\s*(['"`])([\s\S]{3,200}?)\1/g)) out.add(m[2]);
  for (const m of src.matchAll(/\.replace\(\s*(['"])([\s\S]{3,200}?)\1\s*,/g)) out.add(m[2]);
  return [...out];
}

/* The files a calibration names that actually exist. Conservative on purpose: a path we cannot
   resolve is simply not watched, and a calibration with no resolvable target is uncacheable. */
function targetsOf(root, src) {
  const out = new Set();
  for (const m of src.matchAll(/['"`]([A-Za-z0-9_./@-]+\.(?:mjs|js|json|html|css|py|md))['"`]/g)) {
    for (const cand of [m[1], 'gates/' + m[1], 'ops/' + m[1], 'repo/' + m[1], 'netlify/' + m[1]]) {
      const abs = resolve(root, cand);
      if (existsSync(abs) && statSync(abs).isFile()) { out.add(relative(root, abs)); break; }
    }
  }
  return [...out];
}

export function fingerprint(root, calId, gateTally) {
  const calFile = join(root, 'gates', calId + '.mjs');
  const gateId = calId.replace(/^cal_/, '');
  const gateFile = join(root, 'gates', gateId + '.mjs');
  if (!existsSync(calFile)) return { id: calId, cacheable: false, why: 'the calibration file is not there' };

  const calSrc = readFileSync(calFile, 'utf8');
  const anchors = anchorsOf(calSrc);
  if (!anchors.length)
    return { id: calId, cacheable: false, why: 'its breaks are not literal substitutions, so nothing here can describe what it depends on' };

  const targets = targetsOf(root, calSrc);
  /* anchor presence, counted, in every file this calibration names */
  const seen = [];
  for (const t of targets) {
    let body;
    try { body = readFileSync(join(root, t), 'utf8'); } catch { continue; }
    for (const a of anchors) {
      const n = body.split(a).length - 1;
      if (n) seen.push(t + ' ' + sha(a) + ' ' + n);
    }
  }
  if (!seen.length)
    return { id: calId, cacheable: false, why: 'none of its anchors was found in any file it names - the tree has moved under it' };

  const gateHash = existsSync(gateFile) ? sha(readFileSync(gateFile, 'utf8')) : 'absent';
  const tally = gateTally == null ? 'not-run' : String(gateTally);
  return {
    id: calId,
    cacheable: true,
    calHash: sha(calSrc),
    gateHash,
    gateTally: tally,
    anchors: seen.length,
    files: targets.length,
    key: sha([sha(calSrc), gateHash, tally, seen.sort().join('')].join('')),
  };
}
'''

fp_path = os.path.join(ROOT, "gates/_calfp.mjs")
if os.path.exists(fp_path) and read("gates/_calfp.mjs") == CALFP:
    edits.append(("gates/_calfp.mjs", "what a calibration depends on", "already done"))
elif os.path.exists(fp_path):
    problems.append("gates/_calfp.mjs exists with different content - left alone, look at it by hand")
else:
    pending["gates/_calfp.mjs"] = CALFP
    edits.append(("gates/_calfp.mjs", "what a calibration depends on", "will create" if not APPLY else "created"))

# ============================================================ 2 - record it, act on nothing
RECORD_NEW = """/* ------------------------------------------------- what a second run would not have to do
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
  for (const r of results) {
    if (!/^cal_/.test(r.id)) continue;
    const gate = results.find(x => x.id === r.id.replace(/^cal_/, ''));
    const fp = fingerprint(PKG, r.id, gate ? (gate.tally || gate.state) : null);
    now[r.id] = fp;
    if (!fp.cacheable) { uncacheable++; reasons.set(fp.why, (reasons.get(fp.why) || 0) + 1); continue; }
    if (prev[r.id] && prev[r.id].key === fp.key) { same++; savedMs += r.ms || 0; }
    else changed++;
  }
  try { writeFileSync(CACHE, JSON.stringify(now, null, 1) + '\\n'); } catch {}
  if (!JSONOUT && (same + changed + uncacheable)) {
    const elapsed = Date.now() - t0;
    console.log('\\ncalibration fingerprints - recorded, not acted on');
    console.log('  ' + same + ' unchanged since the last pass' +
      (savedMs ? ' (' + (savedMs / 1000).toFixed(0) + ' s of this run, ' +
        Math.round(100 * savedMs / Math.max(1, elapsed)) + '% of it)' : '') +
      ' - ' + changed + ' moved - ' + uncacheable + ' can never be cached');
    for (const [why, n] of reasons) console.log('    ' + n + ' x ' + why);
    if (!Object.keys(prev).length) console.log('    first run - there was nothing to compare against, so nothing is reported as unchanged');
  }
}

const totalMs = Date.now() - t0;"""

sub("ops/audit.mjs", "record each calibration's fingerprint and report what it WOULD have skipped",
    "const totalMs = Date.now() - t0;", RECORD_NEW,
    "what a second run would not have to do")

sub("ops/audit.mjs", "read the fingerprint module",
    "const { CHECKS, DIMENSIONS } = await import('file://' + join(PKG, 'gates/registry.mjs'));",
    "const { CHECKS, DIMENSIONS } = await import('file://' + join(PKG, 'gates/registry.mjs'));\n"
    "const { fingerprint } = await import('file://' + join(PKG, 'gates/_calfp.mjs'));",
    "gates/_calfp.mjs'")

sub("ops/audit.mjs", "it needs to read and write one small file",
    "import { existsSync } from 'fs';",
    "import { existsSync, readFileSync, writeFileSync } from 'fs';",
    "existsSync, readFileSync, writeFileSync")

# ============================================================ 3 - the limits nothing reads
BUDGET_OLD = """  "budgets": {
    "T0": 10,
    "T1": 90,
    "T2": 300,
    "T3": null
  },"""
BUDGET_NEW = (
    '  "_budgets_removed_20260825": "T0 10s, T1 90s, T2 300s, T3 null lived here and NO RUNNER '
    "READ THEM. ops/audit.mjs's own header says the previous runner's budget enforcement was "
    "removed; the numbers stayed behind, where they read as a live control. Measured 25 August "
    "2026: ops/check.mjs ~300s against a 90s ceiling, ops/audit.mjs 2,784s against a 300s "
    "ceiling. This is the third time a written limit in this project turned out to have no "
    "enforcer, after tools/docs_budget.py sat uninvoked while its subject reached 212%. A limit "
    "set to whatever you currently do is not a limit, so they are deleted rather than updated. "
    "The one budget here that works is the session-start reading budget, and it works because "
    'ops/check.mjs invokes its checker. Set real ones the same way, or not at all.",'
)
sub("gates/checks.json", "delete the three time limits nothing has read since 14 August",
    BUDGET_OLD, BUDGET_NEW, "_budgets_removed_20260825")

# ============================================================ 4 - sixteen rows, one block
FOLD_NEW = """/* THE SIXTEEN CHECKS-OF-CHECKS REPORT AS ONE BLOCK. They are 16 of the 35 registered checks,
   so before this the report was 27 lines of which most were about the machinery rather than
   the site. Every one still runs, still under its own name, and anything that is not plainly
   ok still prints its own full row - that visibility is how this runner was caught misreporting
   eleven checks on 25 August, and it is not being traded away. What collapses is the clean
   ones: sixteen "ok" lines become one line that names them. */
const CAL = r => /^cal_/.test(r.id);
const order = { FAIL: 0, 'DID NOT RUN': 1, MISSING: 2, SKIPPED: 3, ok: 4 };"""

sub("ops/audit.mjs", "report the sixteen checks-of-checks as one block, not sixteen lines",
    "const order = { FAIL: 0, 'DID NOT RUN': 1, MISSING: 2, SKIPPED: 3, ok: 4 };",
    FOLD_NEW, "THE SIXTEEN CHECKS-OF-CHECKS REPORT AS ONE BLOCK")


sub("ops/audit.mjs", "collapse the clean calibrations into one line per dimension",
    """    for (const r of rs) {
      const mark = r.state === 'ok' ? '  ok  ' : r.state === 'SKIPPED' ? ' SKIP ' : ' FAIL ';""",
    """    const quiet = rs.filter(x => CAL(x) && x.state === 'ok');
    for (const r of rs) {
      if (quiet.includes(r)) continue;
      const mark = r.state === 'ok' ? '  ok  ' : r.state === 'SKIPPED' ? ' SKIP ' : ' FAIL ';""",
    "const quiet = rs.filter(x => CAL(x)")

sub("ops/audit.mjs", "and print that one line",
    """      if (r.state === 'FAIL') {
        const lines = r.out.split('\\n').filter(l => /^\\s*(P0|FAIL)\\b/.test(l)).slice(0, 5);
        for (const l of lines) console.log('           ' + l.trim().slice(0, 150));
      }
    }
  }""",
    """      if (r.state === 'FAIL') {
        const lines = r.out.split('\\n').filter(l => /^\\s*(P0|FAIL)\\b/.test(l)).slice(0, 5);
        for (const l of lines) console.log('           ' + l.trim().slice(0, 150));
      }
    }
    /* One line for every calibration that was plainly ok. Anything else kept its own row above. */
    if (quiet.length) {
      const label = quiet.length + ' calibration' + (quiet.length === 1 ? '' : 's') + ' clean';
      const ms = quiet.reduce((a, x) => a + (x.ms || 0), 0);
      console.log('  ok   ' + label.padEnd(30) + String(ms).padStart(7) + ' ms  ' +
        quiet.map(x => x.id.replace(/^cal_/, '')).join(' '));
    }
  }""",
    "One line for every calibration that was plainly ok")

# ====================================== 4b - the saving line was wrong in the flattering direction
sub("ops/audit.mjs", "report check time, not a percentage of the wall-clock",
    """    console.log('\\ncalibration fingerprints - recorded, not acted on');
    console.log('  ' + same + ' unchanged since the last pass' +
      (savedMs ? ' (' + (savedMs / 1000).toFixed(0) + ' s of this run, ' +
        Math.round(100 * savedMs / Math.max(1, elapsed)) + '% of it)' : '') +
      ' - ' + changed + ' moved - ' + uncacheable + ' can never be cached');""",
    """    console.log('\\ncalibration fingerprints - recorded, not acted on');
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
      ' - ' + changed + ' moved - ' + uncacheable + ' can never be cached');""",
    "CHECK TIME, NOT WALL-CLOCK, AND THE DIFFERENCE IS THE WHOLE POINT")

# ============================================================ 5 - the record is scratch
sub(".gitignore", "the fingerprint record is per-machine scratch, not history",
    "# screenshots from browser runs\nshots/",
    "# screenshots from browser runs\nshots/\n\n"
    "# What each calibration depended on last time this machine ran the audit. Per-machine by\n"
    "# nature - it is a comparison against THIS machine's previous pass - so it is scratch, not\n"
    "# history. Committing it would dirty the tree on every run and mean nothing to anyone else.\n"
    "/gates/_calcache.json",
    "/gates/_calcache.json")

# ---------------------------------------------------------------- report
w = max(len(r) for r, _, _ in edits)
print()
for rel, label, state in edits:
    print(f"  {rel:<{w}}  {state:<14} {label}")
print()
if problems:
    print("PROBLEMS - nothing was written:")
    for p in problems:
        print("   " + p)
    sys.exit(1)
if not APPLY:
    print(f"  {len(pending)} file(s) would change. Re-run with --apply.")
    sys.exit(0)
for rel, text in pending.items():
    with open(os.path.join(ROOT, rel), "w", encoding="utf-8") as f:
        f.write(text)
print(f"  {len(pending)} file(s) written.")
