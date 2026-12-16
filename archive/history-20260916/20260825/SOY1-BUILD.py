#!/usr/bin/env python3
"""
SOY1-BUILD.py — SOY-1: the sheet list, ADDED BESIDE the checklist, never replacing it.

Run from the package root:   python3 SOY1-BUILD.py [--check] [--revert]

RULED 26 AUGUST: "if the port isn't successful everything still works." So this slice adds and
never edits. After it:

  · netlify/lib/yearsetup.mjs exports SHEETS **as well as** STEPS. GROUPS, STEPS, STEP_IDS and
    stepCount() are untouched, so yearSetup, adminMarkYearSetup, the fourteen-step pane and the
    Admin side card answer exactly what they answered before, byte for byte.
  · a SECOND pane, `yearsetup-new`, hidden:true. Hidden keeps its address working while keeping
    it out of the cards, which is what `person` already does — one existing precedent, not a new
    mechanism.
  · nothing is deleted. The swap is its own commit, after the screen is proved.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written. If any anchor has
moved, NOTHING is written and the script names the anchor that failed.
"""
import sys, os, json

ROOT = os.path.dirname(os.path.abspath(__file__))
YS   = os.path.join(ROOT, "netlify/lib/yearsetup.mjs")
APP  = os.path.join(ROOT, "repo/assets/js/app.js")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

# ───────────────────────────────────────────────────────────── the six sheets
# `action` names the importer that applies the sheet. The three that do not exist yet are named
# here so SOY-4 has one place to build against and SOY1-VERIFY can assert the names never drift.
SHEETS = [
    {"id": "people",    "title": "People",    "action": "adminImportPeople",       "exists": True},
    {"id": "training",  "title": "Training",  "action": "adminImportTrainingPlan", "exists": False},
    {"id": "links",     "title": "Links",     "action": "adminImportLinks",        "exists": False},
    {"id": "contacts",  "title": "Contacts",  "action": "adminImportContacts",     "exists": False},
    {"id": "resources", "title": "Resources", "action": "adminImportResources",    "exists": True},
    {"id": "events",    "title": "Events",    "action": "adminImportEvents",       "exists": True},
]

ADD_YS = (
    "\n/* ===== SOY-1, 26 August 2026 — THE SHEET LIST, BESIDE THE STEP LIST =====\n"
    "   Added, never replacing. Everything above this block is exactly what it was, so the\n"
    "   fourteen-step checklist, its ticks, its count and the Admin side card are unaffected by\n"
    "   this commit in every respect including their stored data.\n\n"
    "   A sheet has no `route` — there is nowhere to go, the work happens on the screen — and no\n"
    "   `what`, because that field WAS the helper text the 19 August ruling removed.\n\n"
    "   `exists: false` names an importer SOY-4 still has to build. The screen reads it and shows\n"
    "   that sheet as download-only rather than offering an Apply that would 404. */\n"
    "export const SHEETS = " + json.dumps(SHEETS, indent=2) + ";\n\n"
    "export const SHEET_IDS = new Set(SHEETS.map((s) => s.id));\n"
    "export const sheetCount = () => SHEETS.length;\n"
)

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ─────────────────────────────────────────── 1 · append to the backend list
# Anchored on the two closing exports, which have not moved since 30 July 2026. The new block
# goes AFTER them, so nothing above is even re-indented.
TAIL = ("export const STEP_IDS = new Set(STEPS.map((s) => s.id));\n"
        "export const stepCount = () => STEPS.length;\n")
edit(YS, "yearsetup.mjs — append SHEETS after the existing exports", TAIL, TAIL + ADD_YS)

# ─────────────────────────────────────────── 2 · a second pane, hidden
# `hidden: true` keeps the address working and the card out of the grid. `person` is the
# existing precedent for exactly this and is the only other pane that declares it.
OLD_PANE = ('    { id: "yearsetup", group: "system", title: edt("app:top:start-of-year", '
            '"Start-of-Year Checklist"), nav: edt("app:top:start-of-year-nav", "Start of Year"), '
            'icon: "i-check", tone: "perm", superOnly: true,\n'
            '      note: edt("app:top:what-to-set-up-each", "Annual setup tasks in order, with '
            'links to each page.") },\n')
NEW_PANE = OLD_PANE + (
    '    /* ===== SOY-1, 26 August 2026 — the second pane, hidden until it is proved.\n'
    '       The fourteen-step pane above is untouched. When the screen is signed off, the swap\n'
    '       is its own commit: delete that entry, drop `hidden` here, move the id. Until then a\n'
    '       director sees exactly what they saw yesterday. */\n'
    '    { id: "yearsetup-new", group: "system", title: edt("admin:soy:title", "Start of Year"),\n'
    '      nav: edt("admin:soy:nav", "Start of Year"), icon: "i-check", tone: "perm",\n'
    '      superOnly: true, hidden: true, wizard: true,\n'
    '      note: edt("admin:soy:note", "One spreadsheet. Download the areas you are changing, '
    'fill it in, upload it back.") },\n')
edit(APP, "ADMIN_PANES — add the hidden second pane", OLD_PANE, NEW_PANE)

# ─────────────────────────────────────────── 3 · route it to its own renderer
OLD_BRANCH = '    if (p.id === "yearsetup") return adminYearSetup(p);'
edit(APP, "renderAdmin — branch for the new pane", OLD_BRANCH,
     OLD_BRANCH + '\n    if (p.id === "yearsetup-new") return adminYearSheets(p);')

# NOTE — the renderer body itself is SOY-2 and is transcribed MECHANICALLY from
# SOY-PREVIEW-20260826.html (PREVIEW-STANDARD rule 3). This slice only lands the branch and a
# stub, so the address answers instead of falling through to the section screen.
edit(APP, "the stub renderer", "  function adminYearSetup(p) {",
     "  /* SOY-2 replaces this stub with the transcription from SOY-PREVIEW-20260826.html. */\n"
     "  function adminYearSheets(p) {\n"
     "    $view.innerHTML = adminHead(p) + '<div id=\"soy-body\" aria-live=\"polite\"></div>';\n"
     "  }\n\n"
     "  function adminYearSetup(p) {")

def run():
    files, problems = {}, []
    for path, label, old, new in edits:
        if path not in files:
            if not os.path.exists(path):
                problems.append("MISSING FILE  " + path); continue
            files[path] = open(path, encoding="utf-8").read()
        a, b = (new, old) if REVERT else (old, new)
        n = files[path].count(a)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = files[path].replace(a, b, 1)
    if problems:
        print("\n  NOTHING WAS WRITTEN. %d anchor(s) did not match exactly once:\n" % len(problems))
        for p in problems: print("    " + p)
        print("\n  Either SOY-1 is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  SOY-1 %s. Next:  node SOY1-VERIFY.mjs\n" % ("reverted" if REVERT else "applied"))

run()
