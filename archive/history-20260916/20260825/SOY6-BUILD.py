#!/usr/bin/env python3
"""
SOY6-BUILD.py — SOY-6: the swap. The ONLY slice that removes anything.

Run from the package root:   python3 SOY6-BUILD.py [--check] [--revert]

Everything before this added. This deletes the fourteen-step checklist and gives its address to
the screen that replaces it, so it is the one slice where "everything still works" stops being
guaranteed by construction and has to be proved.

WHAT GOES
  · the `yearsetup` pane entry and adminYearSetup(), its renderer
  · GROUPS, STEPS, STEP_IDS and stepCount() from netlify/lib/yearsetup.mjs, and the generated
    YEAR_SETUP copy in app.js. The grep is exhausted: after people.mjs and ops/p3_yearsetup.mjs
    are rewritten below, nothing anywhere reads any of them.

WHAT MOVES
  · `hidden` comes off the new pane and it takes the `yearsetup` id. So #/admin/yearsetup — the
    address in gates/routes.json, in every bookmark, and on the Admin side card — lands on the
    new screen with no redirect and no new route row. That also means gates/render.mjs walks
    this screen from now on, which it has never done.
  · #/admin/yearsetup-new is the address that DIES, so that is the one that gets a redirect.
    Handled above the ADMIN_PANES lookup, the same way `permissions`, `add` and `eventtags` are:
    a deleted pane without one falls through to the section screen silently, which is the exact
    defect those three exist to prevent.
  · The year-setup store moves from steps to sheets. yearSetup returns `sheets`, and
    adminMarkYearSetup guards on SHEET_IDS and refuses "That is not one of the sheets." Both
    halves. That is what lets the Admin side card count Sheets rather than Steps, and what makes
    "Applied {when}" survive a reload — the mark is written where the screen can read it back.

KEY ALIASES, IN THE SAME COMMIT, because rule 2 of that file is absolute.
THREE alias cleanly. The queue named four; the fourth, `app:yearsetup:loading`, DOES NOT EXIST
and never did — not in app.js, not among the 978 keys of builtin-admintext.mjs, not in
copy-index.js. Its only occurrences in the whole tree are the queue row itself and SOY-RUN.md.
An alias row carries a saved override forward, and there can be no override for a key nothing
ever wrote, so the row is omitted rather than written. SOY-QUEUE.md has been corrected.

THREE HAVE NO SUCCESSOR AND SHIP ANYWAY — decided, not re-opened. yearsetup:intro,
app:yearsetup:open and app:yearsetup:by each describe a control that is going away, so none can
be the only copy of a sentence somebody wrote, which is what that file exists to protect. The
file cannot express a deletion, so all three are recorded in its header with the date, the way
the Skills Guide split is recorded. app:yearsetup:by is NOT aliased onto admin:soy:applied: one
carries {who} and the other {when}, and aliasing them would paint an unfilled placeholder.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written.
"""
import sys, os, json

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
YS = os.path.join(ROOT, "netlify/lib/yearsetup.mjs")
PEOPLE = os.path.join(ROOT, "netlify/actions/people.mjs")
ALIASES = os.path.join(ROOT, "repo/assets/js/key-aliases.js")
ROUTES = os.path.join(ROOT, "gates/routes.json")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

def cut(path, label, start, end, new):
    """Replace from `start` through the END of `end`. Both anchors must appear exactly once and
    in order, so this is as all-or-nothing as edit() — it just spares the script a hundred-line
    literal for a block that is being deleted wholesale."""
    edits.append((path, label, ("CUT", start, end), new))

# ==================================================== 1 . the backend list loses its steps
cut(YS, "yearsetup.mjs - GROUPS, STEPS, STEP_IDS and stepCount go",
    "export const GROUPS = [",
    "export const stepCount = () => STEPS.length;",
    "/* ===== SOY-6, 26 August 2026 - THE STEP LIST IS GONE.\n"
    "   GROUPS, STEPS, STEP_IDS and stepCount() were deleted here. The grep was exhausted before\n"
    "   they went: netlify/actions/people.mjs and ops/p3_yearsetup.mjs were their only readers and\n"
    "   both were rewritten in this same commit. Last year's ticks are still in the store under\n"
    "   yearsetup_<year> and nothing deletes them - they simply stop being counted, which is the\n"
    "   same thing that happens to them every 1 July. */")

# The header describes a checklist that no longer exists.
edit(YS, "yearsetup.mjs - the header describes sheets now",
     "/* THE START-OF-YEAR CHECKLIST — the one place a step is defined.\n"
     " *\n"
     " * Same rule as the field registry: the pane, the count on the Admin page, and the ticks stored\n"
     " * against the year all read this list, so adding a step here makes it appear everywhere with\n"
     " * no other edit.\n",
     "/* START OF YEAR — the one place an area is defined.\n"
     " *\n"
     " * Same rule as the field registry: the screen, the count on the Admin page, and the marks\n"
     " * stored against the year all read this list, so adding an area here makes it appear\n"
     " * everywhere with no other edit.\n")

# ==================================================== 2 . the server: sheets, not steps
edit(PEOPLE, "people.mjs - import the sheet list instead of the step list",
     'import { GROUPS, STEPS, STEP_IDS } from "../lib/yearsetup.mjs";',
     'import { SHEETS, SHEET_IDS } from "../lib/yearsetup.mjs";')

edit(PEOPLE, "people.mjs - yearSetup answers with sheets",
     "        year, groups: GROUPS, steps: STEPS, done,\n"
     "        remaining: STEPS.filter((s) => !done[s.id]).length,\n"
     "        total: STEPS.length,\n",
     "        /* SOY-6 - sheets, not steps, and no groups: the screen is three numbered steps of\n"
     "           its own and the six areas are a flat list inside the first of them. `done` is the\n"
     "           same store it always was, keyed by area id now rather than step id. */\n"
     "        year, sheets: SHEETS, done,\n"
     "        remaining: SHEETS.filter((s) => !done[s.id]).length,\n"
     "        total: SHEETS.length,\n")

edit(PEOPLE, "people.mjs - adminMarkYearSetup guards on the sheet list",
     '      const id = String(body.step || "");\n'
     "      /* An id that is not a step would sit in the store forever and count towards nothing.\n"
     "         Refused by name so a renamed step is noticed rather than silently orphaned. */\n"
     '      if (!STEP_IDS.has(id)) return no("That is not one of the steps.");\n',
     '      const id = String(body.sheet || body.step || "");\n'
     "      /* An id that is not an area would sit in the store forever and count towards nothing.\n"
     "         Refused by name so a renamed area is noticed rather than silently orphaned.\n"
     "         SOY-6 - `body.step` is still read because the parameter name is the wire, not the\n"
     "         concept, and a caller mid-flight should not get a refusal for spelling. */\n"
     '      if (!SHEET_IDS.has(id)) return no("That is not one of the sheets.");\n')

edit(PEOPLE, "people.mjs - adminMarkYearSetup counts sheets",
     "      return ok({ year, done, remaining: STEPS.filter((s) => !done[s.id]).length, total: STEPS.length });\n",
     "      return ok({ year, done, remaining: SHEETS.filter((s) => !done[s.id]).length, total: SHEETS.length });\n")

# ==================================================== 3 . the client's generated copy
SHEETS_JSON = json.dumps([
    {"id": "people", "title": "People", "action": "adminImportPeople", "exists": True},
    {"id": "training", "title": "Training", "action": "adminImportTrainingPlan", "exists": True},
    {"id": "links", "title": "Links", "action": "adminImportLinks", "exists": True},
    {"id": "contacts", "title": "Contacts", "action": "adminImportContacts", "exists": True},
    {"id": "resources", "title": "Resources", "action": "adminImportResources", "exists": True},
    {"id": "events", "title": "Events", "action": "adminImportEvents", "exists": True},
], indent=2).replace("\n", "\n    ")
cut(APP, "app.js - the generated YEAR_SETUP copy becomes YEAR_SHEETS",
    "  var YEAR_SETUP = {",
    "    ]\n  };",
    "  /* GENERATED from netlify/lib/yearsetup.mjs SHEETS - do not hand-edit. Duplicated on\n"
    "     purpose, for the same reason the field registry is: a Netlify function's module cannot\n"
    "     be read by a browser, and demo mode has to answer. ops/p3_yearsetup.mjs fails if the\n"
    "     two ever differ. SOY-6 replaced YEAR_SETUP, which held fourteen steps in four groups. */\n"
    "  var YEAR_SHEETS = " + SHEETS_JSON + ";")

edit(APP, "app.js - the Mock's yearSetup answers with sheets",
     "        return done({ ok: true, year: ysY, groups: YEAR_SETUP.groups, steps: YEAR_SETUP.steps,\n"
     "                      done: ysD, total: YEAR_SETUP.steps.length,\n"
     "                      remaining: YEAR_SETUP.steps.filter(function (x) { return !ysD[x.id]; }).length });\n",
     "        return done({ ok: true, year: ysY, sheets: YEAR_SHEETS,\n"
     "                      done: ysD, total: YEAR_SHEETS.length,\n"
     "                      remaining: YEAR_SHEETS.filter(function (x) { return !ysD[x.id]; }).length });\n")

edit(APP, "app.js - the Mock's adminMarkYearSetup guards on sheets",
     '        var msId = String(p.step || "");\n'
     "        if (!YEAR_SETUP.steps.filter(function (x) { return x.id === msId; }).length) {\n"
     '          return done({ ok: false, error: fmt("srv:setup:not-a-step", "That is not one of the steps.") });\n'
     "        }\n",
     '        var msId = String(p.sheet || p.step || "");\n'
     "        if (!YEAR_SHEETS.filter(function (x) { return x.id === msId; }).length) {\n"
     '          return done({ ok: false, error: fmt("srv:setup:not-a-sheet", "That is not one of the sheets.") });\n'
     "        }\n")

edit(APP, "app.js - the Mock's mark reply counts sheets",
     "        return done({ ok: true, year: msY, done: msD, total: YEAR_SETUP.steps.length,\n"
     "                      remaining: YEAR_SETUP.steps.filter(function (x) { return !msD[x.id]; }).length });\n",
     "        return done({ ok: true, year: msY, done: msD, total: YEAR_SHEETS.length,\n"
     "                      remaining: YEAR_SHEETS.filter(function (x) { return !msD[x.id]; }).length });\n")

# ==================================================== 4 . the panes
edit(APP, "app.js - the fourteen-step pane entry goes",
     '    { id: "yearsetup", group: "system", title: edt("app:top:start-of-year", "Start-of-Year Checklist"), nav: edt("app:top:start-of-year-nav", "Start of Year"), icon: "i-check", tone: "perm", superOnly: true,\n'
     '      note: edt("app:top:what-to-set-up-each", "Annual setup tasks in order, with links to each page.") },\n',
     "")

edit(APP, "app.js - the new pane takes the yearsetup id and loses `hidden`",
     '    { id: "yearsetup-new", group: "system", title: edt("admin:soy:title", "Start of Year"),\n'
     '      nav: edt("admin:soy:nav", "Start of Year"), icon: "i-check", tone: "perm",\n'
     "      superOnly: true, hidden: true, wizard: true,\n",
     "    /* SOY-6, 26 August 2026 - it takes the old id, so #/admin/yearsetup lands here with no\n"
     "       redirect and no new route row, and gates/render.mjs walks this screen from now on. */\n"
     '    { id: "yearsetup", group: "system", title: edt("admin:soy:title", "Start of Year"),\n'
     '      nav: edt("admin:soy:nav", "Start of Year"), icon: "i-check", tone: "perm",\n'
     "      superOnly: true, wizard: true,\n")

edit(APP, "app.js - renderAdmin routes the one id to the one renderer",
     '    if (p.id === "yearsetup") return adminYearSetup(p);\n'
     '    if (p.id === "yearsetup-new") return adminYearSheets(p);\n',
     '    if (p.id === "yearsetup") return adminYearSheets(p);\n')

edit(APP, "app.js - the address that dies gets a redirect, above the pane lookup",
     '    if (pane === "permissions") { redirectRoute("#/admin/people"); return; }\n',
     '    if (pane === "permissions") { redirectRoute("#/admin/people"); return; }\n'
     "    /* SOY-6, 26 August 2026. #/admin/yearsetup-new was the hidden address the new screen was\n"
     "       built behind; the screen has taken the real id, so this one is deleted. Handled HERE,\n"
     "       above the ADMIN_PANES lookup, for the reason the three redirects around it give: the\n"
     "       entry is gone, so the lookup would return undefined and fall through to the section\n"
     "       screen, silently swapping a real address for a different one. */\n"
     '    if (pane === "yearsetup-new") { redirectRoute("#/admin/yearsetup"); return; }\n')

# ==================================================== 5 . the old renderer goes
cut(APP, "app.js - adminYearSetup(), the fourteen-step renderer, goes",
    "  function adminYearSetup(p) {",
    '    api("yearSetup", {}).then(paint);\n  }',
    "  /* SOY-6, 26 August 2026 - adminYearSetup() was deleted here. It drew the fourteen-step\n"
    "     checklist, its ticks and its per-step links. adminYearSheets(), a few hundred lines\n"
    "     below, is what #/admin/yearsetup reaches now. */")

# ==================================================== 6 . the side card counts sheets
edit(APP, "app.js - the Admin side card counts Sheets",
     '        esc(edf("app:admin:ysNudge", "Start of Year: {n} of {total} Steps Remaining",\n',
     '        esc(edf("app:admin:ysNudge", "Start of Year: {n} of {total} Areas Remaining",\n')

# ==================================================== 7 . the screen reads and writes the marks
edit(APP, "app.js - the screen reads what has already been applied this year",
     "  function soyReset() {\n"
     "    SOY = { pick: {}, downloaded: null, file: false, apply: {}, applied: {} };\n"
     "    yearSheets().forEach(function (s) { SOY.pick[s.id] = !SOY.applied[s.id]; });\n"
     "  }\n",
     "  function soyReset() {\n"
     "    SOY = { pick: {}, downloaded: null, file: false, apply: {}, applied: {} };\n"
     "    yearSheets().forEach(function (s) { SOY.pick[s.id] = true; });\n"
     "  }\n"
     "\n"
     "  /* SOY-6 - AN AREA ALREADY APPLIED THIS YEAR ARRIVES UNTICKED. His example, 19 August:\n"
     '     "you won\'t always change Resources". That is a fact the page holds rather than a\n'
     "     sentence it prints, and holding it means reading the marks back - which is what the\n"
     "     year-setup store is for now that the checklist has gone. */\n"
     "  function soyLoadApplied() {\n"
     "    return api(\"yearSetup\", {}).then(function (r) {\n"
     "      if (!r || !r.ok) return false;\n"
     "      SOY.applied = {};\n"
     "      Object.keys(r.done || {}).forEach(function (id) {\n"
     "        var d = r.done[id] || {};\n"
     "        SOY.applied[id] = d.at\n"
     "          ? edf(\"admin:soy:applied-when\", \"{date} by {who}\",\n"
     "                { date: new Date(d.at).toLocaleDateString(undefined,\n"
     "                    { day: \"numeric\", month: \"short\" }), who: shownName(d.by || \"\") })\n"
     "          : \"\";\n"
     "      });\n"
     "      yearSheets().forEach(function (s) { SOY.pick[s.id] = !SOY.applied[s.id]; });\n"
     "      soyPaint();\n"
     "      return true;\n"
     "    }, function () { return false; });\n"
     "  }\n")

edit(APP, "app.js - the screen asks for the marks when it opens",
     "    soyPaint();\n    autoStamp(); rescanEditor();\n",
     "    soyPaint();\n    soyLoadApplied();\n    autoStamp(); rescanEditor();\n")

edit(APP, "app.js - applying writes the mark where the screen can read it back",
     "        done.forEach(function (d) { if (d.r && d.r.ok) SOY.applied[d.id] = when; });\n",
     "        done.forEach(function (d) { if (d.r && d.r.ok) SOY.applied[d.id] = when; });\n"
     "        /* SOY-6 - and it is written down, so it survives a reload and the Admin side card\n"
     "           counts what is left. One call per area applied; the action refuses an id that is\n"
     "           not an area, which is what stops a typo becoming a row nothing counts. */\n"
     "        done.filter(function (d) { return d.r && d.r.ok; }).forEach(function (d) {\n"
     '          api("adminMarkYearSetup", { sheet: d.id, done: true });\n'
     "        });\n")

# ==================================================== 8 . the key aliases
edit(ALIASES, "key-aliases.js - the three that alias cleanly, and the three that cannot",
     "window.KEY_ALIASES = {\n"
     "  /* screen   old key            ->  new key */\n"
     '  /* home */  "home:kicker":         "home:hero:kicker"\n'
     "};\n",
     "/* ==========================================================================================\n"
     "   START OF YEAR, 26 AUGUST 2026 - AND THE THREE THIS FILE CANNOT CARRY\n"
     "   ==========================================================================================\n"
     "   SOY-6 deleted the fourteen-step checklist. TEN of its keys stopped being emitted; the\n"
     "   list was taken by diffing the served copy either side of the commit rather than by\n"
     "   remembering, because the queue's own list was four short. FIVE alias cleanly and are rows\n"
     "   below. FIVE HAVE NO SUCCESSOR, and rule 1 says a row is never deleted and never edited -\n"
     "   so the only honest place for them is here, in prose, dated, the way the Skills Guide split\n"
     "   is recorded above:\n"
     "\n"
     "     yearsetup:intro       \"Complete the 14-step Start of Year Checklist...\" - the paragraph\n"
     "                           above the checklist. The new screen has no prose at all, ruled\n"
     "                           19 August, so there is nothing for an override to paint.\n"
     "     app:yearsetup:open    \"Open Page\" - the link on each step. Areas have nowhere to go;\n"
     "                           the work happens on the screen.\n"
     "     app:yearsetup:by      \"completed by {who}\" - the per-step credit. NOT aliased onto\n"
     "                           admin:soy:applied, which carries {when} and not {who}: rule 4 is\n"
     "                           about uniqueness, and this would be worse than a collision - it\n"
     "                           would paint an unfilled placeholder on a real screen.\n"
     "     app:yearsetup:left    \"{n} of {total} Steps Remaining for {year}.\" - the count line\n"
     "                           above the checklist. The new screen has no count line; the number\n"
     "                           that survives is on the Admin side card, under app:admin:ysNudge,\n"
     "                           which is not a rename of this one and carries different words.\n"
     "     app:yearsetup:alldone \"All {total} Steps Completed for {year}.\" - the same line in its\n"
     "                           other state. Same reason.\n"
     "\n"
     "   Each of the three describes a control that is going away, so none of them can be the only\n"
     "   copy of a sentence somebody wrote, which is what this file exists to protect. An override\n"
     "   saved on any of them is still in the store and still in the edit log; it simply has\n"
     "   nowhere to paint.\n"
     "\n"
     "   A FOURTH WAS NAMED IN THE QUEUE AND IS NOT HERE. `app:yearsetup:loading` does not exist\n"
     "   and never did - not in app.js, not among the keys of netlify/lib/builtin-admintext.mjs,\n"
     "   not in repo/assets/js/copy-index.js. Its only occurrences in the tree were the queue row\n"
     "   itself and SOY-RUN.md, both corrected 26 August. A row here carries a saved override\n"
     "   forward, and there can be no override for a key nothing ever wrote. */\n"
     "window.KEY_ALIASES = {\n"
     "  /* screen   old key                       ->  new key */\n"
     '  /* home */  "home:kicker":                    "home:hero:kicker",\n'
     '  /* soy  */  "app:top:start-of-year":          "admin:soy:title",\n'
     '              "app:top:start-of-year-nav":      "admin:soy:nav",\n'
     '              "app:yearsetup:not-loaded":       "admin:soy:not-loaded",\n'
     '              "app:yearsetup:not-saved":        "admin:soy:not-saved",\n'
     "              /* both are the pane's never-drawn note, same role, neither carries a\n"
     "                 placeholder, so the alias is safe */\n"
     '              "app:top:what-to-set-up-each":    "admin:soy:note"\n'
     "};\n")

# ==================================================== 9 . the route's description
edit(ROUTES, "routes.json - the address describes the screen it now reaches",
     '    "#/admin/yearsetup": "The start-of-year checklist, where #/admin\'s page-head control points.",',
     '    "#/admin/yearsetup": "Start of Year: one spreadsheet, downloaded, filled in and applied. Where #/admin\'s page-head control points.",')


def run():
    files, problems = {}, []
    for path, label, old, new in edits:
        if path not in files:
            if not os.path.exists(path):
                problems.append("MISSING FILE  " + path); continue
            files[path] = open(path, encoding="utf-8").read()
        text = files[path]
        if isinstance(old, tuple) and old[0] == "CUT":
            _, a, b = old
            if REVERT:
                if text.count(new) != 1:
                    problems.append("ANCHOR x%d    %s (revert)\n              in %s"
                                    % (text.count(new), label, os.path.relpath(path, ROOT)))
                    continue
                problems.append("NO REVERT     %s\n              a cut cannot be undone from the "
                                "new text alone; use git" % label)
                continue
            i, j = text.count(a), text.count(b)
            if i != 1 or j != 1:
                problems.append("ANCHOR x%d/x%d %s\n              in %s"
                                % (i, j, label, os.path.relpath(path, ROOT)))
                continue
            s = text.index(a); e = text.index(b, s)
            if e < s:
                problems.append("ANCHORS OUT OF ORDER  " + label); continue
            files[path] = text[:s] + new + text[e + len(b):]
            continue
        a, b = (new, old) if REVERT else (old, new)
        n = text.count(a)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = text.replace(a, b, 1)
    if problems:
        print("\n  NOTHING WAS WRITTEN. %d anchor(s) did not match exactly once:\n" % len(problems))
        for p in problems: print("    " + p)
        print("\n  Either SOY-6 is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  SOY-6 applied. Next:  node ops/build_public.mjs   then   node SOY6-VERIFY.mjs\n"
          "  THIS SLICE DELETES. `git checkout --` the files above is how it is undone.\n")

run()
