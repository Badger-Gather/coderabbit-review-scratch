#!/usr/bin/env python3
"""
AUG25-DEMOAREA-BUILD.py — the demo director is actually in Engagement.

WHY. gates/cal_rules.mjs cases 5 and 6 break the self-report path — the tick and the
"Self-reported" note on a requirement the site cannot watch you finish. Measured on the walked
page before this change: #train-box holds 2 rows, 0 [data-reqkey], 0 [data-confirm], 0
.self-note. Both of the demo director's requirements are walkable, so `selfTick` is already
false on every row and breaking it to false changes nothing. The two cases had nothing to test.

WHY THE FIX IS HERE AND NOT IN training.json. Requirement assignment is policy — who owes what
training — and `brand` is assigned {"areas": ["engagement"]} deliberately. Nothing about that
should move to make a test pass. What is wrong is the DEMO ACCOUNT: it is named "Demo
Director", titled "Engagement Director", carries directorate "Engagement" — and has no `area`
field at all. reqApplies() reads `profile.area` (myAreaOf), which is the field the server's
appliesTo() reads and the roster cell deliberately is not. So the account that calls itself the
Engagement Director owed no Engagement training, which is a defect in the demo data in its own
right, independent of any gate.

WHAT IT CHANGES. The demo director gains `brand` (Brand and Style Basics → the public style
guide, type "external", NOT walkable → the self-report path renders) and `skills-guide`. The
training page goes from 2 rows to 4.

DEMO-ONLY. This sits inside BUILD:DEMO-ONLY-START/END, which ops/build_public.mjs cuts out of
the published bundle. No member's training changes; the live site never sees this line.

  python3 AUG25-DEMOAREA-BUILD.py --apply
  python3 AUG25-DEMOAREA-BUILD.py --revert --apply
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

edit("repo/assets/js/app.js",
 '        profile: { memberType: "Staff", status: "Active", internalTitle: "Engagement Director", gssfTitle: "Communication Director",\n'
 '                   roleLevel: "Director", directorate: "Engagement", minHrs: "8", maxHrs: "10", pronouns: "they/them", expectedGrad: "Spring 2027" } };\n',
 '        /* `area`, ADDED 25 August 2026, and it is not the same field as `directorate`.\n'
 '           reqApplies() resolves an area-assigned requirement through myAreaOf(), which\n'
 '           reads `profile.area` — the field the server\'s appliesTo() reads, and NOT the\n'
 '           roster cell, deliberately (see the R5 note above reqApplies). This account was\n'
 '           named Demo Director, titled Engagement Director and filed under directorate\n'
 '           Engagement while carrying no area at all, so the site owed it no Engagement\n'
 '           training and the two requirements it did owe were both ones the site watches you\n'
 '           finish. It now owes Brand and Style Basics, which points at the public style\n'
 '           guide and cannot be watched — so the tick and the "Self-reported" note render,\n'
 '           and gates/cal_rules.mjs cases 5 and 6 have the row they were written for. */\n'
 '        profile: { memberType: "Staff", status: "Active", internalTitle: "Engagement Director", gssfTitle: "Communication Director",\n'
 '                     roleLevel: "Director", directorate: "Engagement", area: "engagement", minHrs: "8", maxHrs: "10", pronouns: "they/them", expectedGrad: "Spring 2027" } };\n',
 "app.js — the demo director is in Engagement, so an unwatchable requirement reaches them")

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
