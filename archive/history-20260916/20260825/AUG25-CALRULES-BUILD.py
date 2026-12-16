#!/usr/bin/env python3
"""
AUG25-CALRULES-BUILD.py — gates/cal_rules.mjs stops reporting a standing finding as a catch.

THREE DEFECTS, FOUND BY THE GATE CORRUPTING THE REPO IT CALIBRATES.

1. A CASE PASSED ON A FINDING IT DID NOT CAUSE. `want.test(out)` asked whether the
   gate's whole output contains the pattern, not whether the BREAK produced it.
   gates/rules.mjs reports findings on an untouched tree, so `/\\[deck\\]/` and
   `/\\[audit\\]/` matched whether or not the break applied. Three of six cases read
   CAUGHT while proving nothing. The fix subtracts the untouched tree's own findings
   and requires the pattern to match something NEW.

2. IT LEFT THE REPO BROKEN WHEN INTERRUPTED. The loop restores before each break and
   once at the end; a run killed part-way — the Bash timeout does this, and did —
   leaves the break on disk. `repo/modules/report.json` was left with its members'
   welcome sentence replaced by "Compliance training, slide 37".

3. THE NEXT RUN THEN BASELINED THE BREAK. Backups are copied unconditionally at
   startup, so a run started on a dirty tree captures the break AS the pristine copy
   and every restore reinstates it. That is what made defect 1 visible: the leaked
   [deck] finding stood in every run.

  python3 AUG25-CALRULES-BUILD.py --apply
  python3 AUG25-CALRULES-BUILD.py --revert --apply
"""
import sys, os, io

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY  = "--apply"  in sys.argv
REVERT = "--revert" in sys.argv
EDITS = []
def edit(p, b, a, l): EDITS.append((p, b, a, l))
def read(p):
    with io.open(os.path.join(ROOT, p), encoding="utf-8") as f: return f.read()
def write(p, t):
    with io.open(os.path.join(ROOT, p), "w", encoding="utf-8") as f: f.write(t)

CAL = "gates/cal_rules.mjs"

# ---- 1. restore on the way out, however the run ends, and refuse a dirty start -------------
edit(CAL,
 "const restore = () => { copyFileSync('/tmp/r_c.bak', JSON_C); copyFileSync('/tmp/r_r.bak', JSON_R); copyFileSync('/tmp/r_t.bak', JSON_T); copyFileSync('/tmp/r_js.bak', JS); };\n",
 "const restore = () => { copyFileSync('/tmp/r_c.bak', JSON_C); copyFileSync('/tmp/r_r.bak', JSON_R); copyFileSync('/tmp/r_t.bak', JSON_T); copyFileSync('/tmp/r_js.bak', JS); };\n"
 "\n"
 "/* RESTORE ON THE WAY OUT, HOWEVER THIS ENDS. Without these three lines a run killed\n"
 "   part-way leaves the break on disk — and it is killed routinely, because the whole pass\n"
 "   takes longer than a Bash tool call is allowed to. It happened: report.json shipped its\n"
 "   members' welcome sentence replaced by \"Compliance training, slide 37\" into the working\n"
 "   tree, and only a checksum against a copy taken before the run found it. */\n"
 "for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { restore(); process.exit(130); });\n"
 "process.on('uncaughtException', (e) => { restore(); console.error(String(e && e.message || e)); process.exit(1); });\n"
 "\n"
 "/* AND REFUSE A DIRTY START. The backups above are taken from whatever is on disk, so a run\n"
 "   begun on a tree a killed run left broken captures the BREAK as the pristine copy, and\n"
 "   every restore then reinstates it. Each case's own break string is searched for before\n"
 "   anything is written, because a calibration that silently baselines a break is worse than\n"
 "   one that does not run: it reports CAUGHT for a finding nobody caused. */\n"
 "const DIRTY = [\n"
 "  [JSON_R, 'Compliance training, slide 37'],\n"
 "  [JSON_C, 'Slide 6 puts University requirements above internal rules.'],\n"
 "  [JSON_C, 'Under review F16 risk-high'],\n"
 "  [JS, 'The exact wording'],\n"
 "  [JS, 'var selfTick = false; /* CAL */'],\n"
 "  [JS, 'quiet-note'],\n"
 "];\n"
 "for (const [f, marker] of DIRTY) {\n"
 "  if (readFileSync(f, 'utf8').includes(marker)) {\n"
 "    console.error('REFUSING TO RUN — a previous run left its break on disk:\\n  ' + f +\n"
 "                  '\\n  contains: ' + JSON.stringify(marker) +\n"
 "                  '\\nRestore that file from git before calibrating, or this run will baseline the break.');\n"
 "    process.exit(1);\n"
 "  }\n"
 "}\n",
 "cal_rules — restore on interrupt, and refuse a tree a killed run left broken")

# ---- 2. a case must produce a finding the untouched tree does not already have -------------
edit(CAL,
 "let pass = 0;\n"
 "for (const [name, brk, want] of cases) {\n"
 "  restore(); brk();\n"
 "  const out = run();\n"
 "  const caught = want.test(out);\n"
 "  console.log((caught ? 'CAUGHT  ' : 'MISSED  ') + name);\n"
 "  if (!caught) console.log('   got: ' + out.trim().split('\\n').slice(0, 3).join(' / '));\n"
 "  if (caught) pass++;\n"
 "}\n"
 "restore();\n"
 "console.log('\\nreverted, gate reads: ' + run().trim().split('\\n').pop());\n"
 "console.log(pass + '/' + cases.length + ' caught');\n",
 "/* THE BASELINE, AND WHY EVERY CASE IS MEASURED AGAINST IT.\n"
 "   `want.test(out)` asked whether the gate SAID the thing, never whether this break MADE it\n"
 "   say it. rules.mjs reports findings on an untouched tree — today two — so a case wanting\n"
 "   /\\[deck\\]/ matched a [deck] finding that was already there and read CAUGHT with its break\n"
 "   doing nothing at all. Three of six did exactly that.\n"
 "   So the untouched tree is run FIRST, its findings are held, and a case is caught only when\n"
 "   the pattern matches a line the baseline does not contain. A gate that already reports the\n"
 "   thing you are testing for cannot be calibrated by looking for it. */\n"
 "const lines = (s) => s.trim().split('\\n').map((l) => l.trim()).filter(Boolean);\n"
 "restore();\n"
 "const baseline = lines(run());\n"
 "const baseSet = new Set(baseline);\n"
 "console.log('the untouched tree already reports ' + baseline.length + ' line(s); each case must add one\\n');\n"
 "\n"
 "let pass = 0;\n"
 "for (const [name, brk, want] of cases) {\n"
 "  restore(); brk();\n"
 "  const fresh = lines(run()).filter((l) => !baseSet.has(l));\n"
 "  const caught = fresh.some((l) => want.test(l));\n"
 "  console.log((caught ? 'CAUGHT  ' : 'MISSED  ') + name);\n"
 "  if (!caught) {\n"
 "    console.log('   the break added ' + fresh.length + ' line(s), none matching ' + want);\n"
 "    fresh.slice(0, 3).forEach((l) => console.log('     + ' + l));\n"
 "  }\n"
 "  if (caught) pass++;\n"
 "}\n"
 "restore();\n"
 "/* The tree has to come back to where it started, and saying so is the only way a leak like\n"
 "   the one this fixes is visible from the output rather than from a checksum days later. */\n"
 "const after = lines(run());\n"
 "const sameAsStart = after.length === baseline.length && after.every((l, i) => l === baseline[i]);\n"
 "console.log('\\nreverted, gate reads: ' + (after.length ? after[after.length - 1] : '(nothing)'));\n"
 "console.log('tree restored to where it started: ' + (sameAsStart ? 'yes' : 'NO — SOMETHING WAS LEFT BROKEN'));\n"
 "console.log(pass + '/' + cases.length + ' caught');\n",
 "cal_rules — a case is caught only when the break ADDS the finding")

def run():
    order = list(reversed(EDITS)) if REVERT else EDITS
    plans = []
    for path, before, after, label in order:
        src, dst = (after, before) if REVERT else (before, after)
        if not src or not dst:
            print("BAD EDIT (an empty side cannot be found or undone): %s" % label); sys.exit(1)
        txt = read(path)
        n, m = txt.count(src), txt.count(dst)
        if src in dst: done = m >= 1
        elif dst in src: done = n == 0 and m >= 1
        else: done = n == 0 and m >= 1
        if done: plans.append((path, None, None, label, "already")); continue
        if n != 1:
            print("ANCHOR FAILED (%d source, %d result): %s\n  in %s" % (n, m, label, path)); sys.exit(1)
        plans.append((path, src, dst, label, "ok"))
    for path, src, dst, label, state in plans:
        if state == "already": print("  = %s" % label); continue
        if not APPLY: print("  · %s" % label); continue
        write(path, read(path).replace(src, dst, 1))
        print("  %s %s" % ("<" if REVERT else ">", label))
    print("\n%s %d edit(s)" % (("reverted" if REVERT else "applied") if APPLY else "dry run —", len(plans)))

run()
