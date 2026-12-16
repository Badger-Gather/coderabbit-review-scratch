#!/usr/bin/env python3
"""
AUG25-PROGRAMS-TILES-BUILD.py — the Programs band holds four tiles, not one.

His answer to the preview: "Make it four tiles." Workshop Guide already ships;
this adds Request a Workshop, View Workshops and View Craft Nights beside it, in
the order he listed them.

He was told the cost and took it: the three addresses are also in the Forms and
Tools list further down the same page, and writing them out here puts each one in
a second file, which gates/drift.mjs reports.

  python3 AUG25-PROGRAMS-TILES-BUILD.py --apply
  python3 AUG25-PROGRAMS-TILES-BUILD.py --revert --apply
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

REG = "repo/modules/registry.json"

TILES = (
'  {\n'
'   "id": "workshop-request",\n'
'   "area": "programs",\n'
'   "title": "Request a Workshop",\n'
'   "desc": "Ask for a workshop for your group, class, or floor.",\n'
'   "type": "external",\n'
'   "status": "live",\n'
'   "url": "https://workshops.badgersupports.org"\n'
'  },\n'
'  {\n'
'   "id": "workshops-view",\n'
'   "area": "programs",\n'
'   "title": "View Workshops",\n'
'   "desc": "Every workshop Badger Supports runs, on the public website.",\n'
'   "type": "external",\n'
'   "status": "live",\n'
'   "url": "https://www.badgersupports.org/request-a-workshop"\n'
'  },\n'
'  {\n'
'   "id": "craft-nights",\n'
'   "area": "programs",\n'
'   "title": "View Craft Nights",\n'
'   "desc": "Craft night dates and what each one makes, on the public website.",\n'
'   "type": "external",\n'
'   "status": "live",\n'
'   "url": "https://crafts.badgersupports.org"\n'
'  },\n')

edit(REG,
 '  {\n   "id": "initiatives",\n',
 TILES + '  {\n   "id": "initiatives",\n',
 "registry.json — three more Programs tiles, in his order")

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
