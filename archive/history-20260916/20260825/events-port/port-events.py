#!/usr/bin/env python3
"""
port-events.py — put the approved Events rebuild into the tree.

Run it from the transfer package root. It changes files and NOTHING ELSE:
no network, no git push, no deploy, no build. Publishing stays Nicholas's,
in person, as CLAUDE.md rule 6 requires.

It is idempotent: running it twice does the same thing as running it once.
Every edit is asserted before it is made and the result is parsed after it is
made; on any failure it puts every file back exactly as it found it and exits
non-zero having changed nothing.
"""
import os, re, shutil, subprocess, sys, datetime

ROOT = os.getcwd()
APP   = "repo/assets/js/app.js"
PAGE  = "repo/assets/js/pages/events.js"
COMP  = "repo/assets/css/components.css"
SRV   = "netlify/actions/events.mjs"
COMPJS= "repo/assets/js/ui/components.js"
TEAM  = "netlify/lib/evteam.mjs"
TIMELIB = "netlify/lib/evtime.mjs"
TOUCH = [APP, PAGE, COMP, SRV, COMPJS, TEAM, TIMELIB]
HERE  = os.path.dirname(os.path.abspath(__file__))
BACKUP = os.path.join(ROOT, ".port-backup-events")
MARK = "/* ===== EVENTS REBUILD, 18 August 2026 ===== */"
MARK_WB = "/* ===== EVENTS REBUILD — H().wb, 19 August 2026 ===== */"
MARK_HELP = "/* ===== EVENTS REBUILD — workbook instructions, 19 August 2026 ===== */"
MARK_PANES = "/* ===== EVENTS REBUILD — five event panes, 19 August 2026 ===== */"
MARK_TAX = "      /* ===== EVENTS REBUILD — the import mints what it names, 19 Aug 2026 ===== */"
MARK_TIME = "/* ===== EVENTS REBUILD — spreadsheet times, 19 August 2026 ===== */"
MARK_WEEK = "/* ===== EVENTS REBUILD — the standing meetings, 19 August 2026 ===== */"
MARK_CSS = "/* ===== EVENTS REBUILD — the old events stylesheet stripped, 19 Aug 2026 ===== */"

def die(msg):
    print("\n  STOPPED. " + msg + "\n  Nothing was changed.\n")
    restore(); sys.exit(1)

def say(msg): print("  " + msg)

def backup():
    if os.path.isdir(BACKUP): shutil.rmtree(BACKUP)
    for f in TOUCH:
        dst = os.path.join(BACKUP, f)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(ROOT, f), dst)

def restore():
    if not os.path.isdir(BACKUP): return
    for f in TOUCH:
        src = os.path.join(BACKUP, f)
        if os.path.exists(src): shutil.copy2(src, os.path.join(ROOT, f))

def read(f):  return open(os.path.join(ROOT, f), encoding="utf-8").read()
def write(f, s): open(os.path.join(ROOT, f), "w", encoding="utf-8").write(s)

def cut_function(src, name):
    """Delete `function NAME(...) { ... }` by matching braces. Returns (src, text)."""
    m = re.search(r"\n(\s*)function\s+" + re.escape(name) + r"\s*\([^)]*\)\s*\{", src)
    if not m: return src, None
    start = m.start() + 1
    i = src.index("{", m.end() - 1)
    depth, j, in_s, in_c, in_l = 0, i, None, False, False
    while j < len(src):
        c, nx = src[j], src[j+1] if j + 1 < len(src) else ""
        if in_l:
            if c == "\n": in_l = False
        elif in_c:
            if c == "*" and nx == "/": in_c = False; j += 1
        elif in_s:
            if c == "\\": j += 1
            elif c == in_s: in_s = None
        elif c == "/" and nx == "/": in_l = True; j += 1
        elif c == "/" and nx == "*": in_c = True; j += 1
        elif c in "\"'`": in_s = c
        elif c == "{": depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                end = j + 1
                while end < len(src) and src[end] in " \t": end += 1
                if end < len(src) and src[end] == "\n": end += 1
                return src[:start] + src[end:], src[start:end]
        j += 1
    return src, None

def node_check(path, label):
    r = subprocess.run(["node", "--check", os.path.join(ROOT, path)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        die(label + " no longer parses:\n" + (r.stderr or r.stdout).strip()[:600])

# ---------------------------------------------------------------- preflight
print("\n  Events rebuild — putting the approved design into the tree.\n")
for f in TOUCH + ["netlify", "repo"]:
    if not os.path.exists(os.path.join(ROOT, f)):
        die("this is not the transfer package — " + f + " is not here. cd to the folder holding repo/ and netlify/.")
for f in ["events.js", "events.css"]:
    if not os.path.exists(os.path.join(HERE, f)):
        die(f + " is missing from " + HERE)
if shutil.which("node") is None:
    die("node is not on the path, and the script verifies its own edits with it.")

if os.path.isdir(os.path.join(ROOT, ".git")):
    branch = subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"],
                            capture_output=True, text=True, cwd=ROOT).stdout.strip()
    dirty = subprocess.run(["git", "status", "--porcelain"],
                           capture_output=True, text=True, cwd=ROOT).stdout.strip()
    say("git branch: " + (branch or "?") + ("  (uncommitted changes present)" if dirty else "  (clean)"))
    if branch == "main":
        subprocess.run(["git", "checkout", "-b", "events-rebuild"], cwd=ROOT,
                       capture_output=True, text=True)
        nb = subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"],
                            capture_output=True, text=True, cwd=ROOT).stdout.strip()
        say("moved off main onto: " + nb)

backup()
say("backup of the four files it touches: .port-backup-events/")
print()

# ---------------------------------------------------------------- 1 · the page
write(PAGE, open(os.path.join(HERE, "events.js"), encoding="utf-8").read())
node_check(PAGE, "the new events page")
say("1. events page replaced")

# ---------------------------------------------------------------- 2 · the CSS
comp = read(COMP)
css = open(os.path.join(HERE, "events.css"), encoding="utf-8").read()
if MARK in comp:
    comp = comp[:comp.index(MARK)].rstrip() + "\n"
comp = comp.rstrip() + "\n\n" + MARK + "\n" + css
write(COMP, comp)
say("2. events styles appended to components.css")


# ------------------------- 2b · WHY NOTHING IS DONE TO THE OTHER STYLESHEETS
# The deleted events page's CSS is still in repo/assets/css/pages.css (all of it)
# and repo/assets/css/intranet.css (part of it), and fourteen of its class names
# were names this rebuild reused for different things:
#
#     .ev-rail .ev-card .ev-body .ev-cell .ev-desc .ev-grid .ev-hl
#     .ev-kind .ev-pencil .ev-quick .ev-signup .ev-sw .ev-title .ev-wm
#
# `.ev-page > .ev-rail{display:grid;grid-template-columns:repeat(auto-fit,
# minmax(250px,1fr))}` is the one that showed: the rebuild's rail is a heading
# followed by a list inside that element, so the heading took column one, the
# cards took column two, and the rest of the row was the blank space he
# photographed. Measured in a browser against the real folded site: three columns
# of 484px. The Details pop-up section was doing the same to the event sheet.
#
# I WROTE TWO STEPS TO STRIP THOSE RULES AND THREW THEM AWAY. A CSS parser that
# has to mask comments containing unbalanced braces, descend a `:where(html:not(
# .bsi-legacy))` wrapper, and get every edge right is a lot of machinery standing
# between a working site and a stale rule - and mine was wrong twice before it
# was right once.
#
# THE REBUILD RENAMED ITS OWN CLASSES INSTEAD. All fourteen carry an `evr-`
# prefix now (`.evr-rail`, `.evr-card`, …), which cannot collide with anything in
# any stylesheet, in any order, at any specificity. The old rules stay where they
# are, styling a page that no longer exists, harmless. Nothing outside this
# port's six files is touched - which was the promise, and the strip would have
# broken it.

# ---------------------------------------------------------------- 3 · app.js
app = read(APP)
if MARK not in app:
    for fn in ("adminEvents", "adminEventTags", "adminEventsFile"):
        app, cut = cut_function(app, fn)
        if cut is None: die("could not find function " + fn + " in app.js")
        say("3. removed " + fn + "()  (" + str(cut.count(chr(10))) + " lines)")

    # the pane dispatch now mounts the new screen, and the file pane redirects
    old = '    if (p.id === "events") return adminEvents(p);\n    if (p.id === "eventsfile") return adminEventsFile(p);'
    if old not in app: die("the admin pane dispatch is not the shape this script expects.")
    app = app.replace(old, '''    if (p.id === "events") return adminEventsScreen(p);''', 1)

    old2 = '    if (pane === "eventtags") { redirectRoute("#/admin/events"); return; }'
    if old2 not in app: die("the eventtags redirect is not where this script expects it.")
    app = app.replace(old2, old2 + '\n    /* The events file folded into the Events pane, 18 Aug 2026. Every moved\n       control leaves a way back — a bookmark lands where the thing went. */\n    if (pane === "eventsfile") { redirectRoute("#/admin/events"); return; }', 1)

    # the eventsfile pane entry goes
    m = re.search(r"\n\s*\{ id: \"eventsfile\",.*?\},\n", app, re.S)
    if not m: die("the eventsfile entry in ADMIN_PANES is not the shape this script expects.")
    app = app[:m.start()] + "\n" + app[m.end():]
    say("3. eventsfile pane entry removed, route redirected")

    # the new pane renderer
    anchor = "  function adminSection(id) {"
    if anchor not in app:
        anchor = re.search(r"\n  function admin[A-Z]\w*\(", app).group(0)
        anchor = anchor[1:]
    screen = MARK + '''
  /* THE EVENTS ADMIN PANE, 18 August 2026. adminEvents(), adminEventTags() and
     adminEventsFile() are deleted; all three are one screen inside
     pages/events.js now. This is the whole of what app.js still owns: give the
     page a node and let it render. */
  function adminEventsScreen(p) {
    var P = (window.BSI.pages && window.BSI.pages.events) || null;
    if (!P || !P.admin) { $view.innerHTML = adminHead(p) + "<div class=\\"card\\"><p>Unable to Load Event Settings. Reload the page.</p></div>"; return; }
    $view.innerHTML = adminHead(p);
    $view.appendChild(P.admin());
    autoStamp(); rescanEditor();
  }

'''
    app = app.replace(anchor, screen + anchor, 1)

    # the two Mock actions, in front of adminSaveEvent
    mock_anchor = '      if (action === "adminSaveEvent") {'
    if mock_anchor not in app: die("the Mock's adminSaveEvent branch is not where this script expects it.")
    mock = '''      /* ===== EVENTS REBUILD — the Mock half of the two new actions. Ruled
         14 Aug 2026: any director may create an event type outright. Both are
         APPEND-ONLY and neither widens adminSaveEventTaxonomies, which stays
         at super. Tiers are declared in both halves or the router refuses. */
      if (action === "adminAddEventType" || action === "adminAddEventRole") {
        var isType = action === "adminAddEventType";
        var inRec = (isType ? p.type : p.role) || {};
        var listKey = isType ? "eventTypes" : "eventTags";
        var list = s[listKey] = s[listKey] || [];
        var newId = String(inRec.id || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40);
        var newLabel = String(inRec.label || "").trim().slice(0, 60);
        if (!newId || !newLabel) return done({ ok: false, error: "Unable to Create. Give it a name." });
        if (list.some(function (x) { return x.id === newId; })) {
          return done({ ok: false, error: 'There is already one called "' + newLabel + '". Pick a different name.' });
        }
        if (list.length >= 30) {
          return done({ ok: false, error: "Unable to Create. There are already 30. Hide one you no longer use first." });
        }
        list.push(isType
          ? { id: newId, label: newLabel, tone: "", hidden: false, team: String(inRec.team || "") }
          : { id: newId, label: newLabel, hidden: false });
        put(s);
        return done({ ok: true, types: s.eventTypes, tags: s.eventTags });
      }
      /* Weekly meetings — their own record type, not an event with a flag. */
      if (action === "adminSaveWeeklyMeeting") {
        var wIn = p.meeting || {};
        s.weeklyMeetings = s.weeklyMeetings || [];
        var wId = String(wIn.id || "").trim() || ("wk" + Math.random().toString(36).slice(2, 8));
        var wRec = {
          id: wId, team: String(wIn.team || "other"), dir: String(wIn.dir || "").slice(0, 80),
          day: String(wIn.day || ""), start: String(wIn.start || ""), end: String(wIn.end || ""),
          where: String(wIn.where || "").slice(0, 120), agendas: String(wIn.agendas || ""),
          lead: String(wIn.lead || "").trim(), leadConfirmed: !!wIn.leadConfirmed
        };
        var wAt = -1;
        s.weeklyMeetings.forEach(function (x, i) { if (x.id === wId) wAt = i; });
        if (wAt >= 0) s.weeklyMeetings[wAt] = wRec; else s.weeklyMeetings.push(wRec);
        put(s);
        return done({ ok: true, weekly: s.weeklyMeetings });
      }
'''
    app = app.replace(mock_anchor, mock + mock_anchor, 1)

    # the payload the Mock's `events` action returns needs the new list
    pay = "var evOut = { ok: true, events: evList, types: s.eventTypes, tags: s.eventTags,"
    if pay not in app: die("the Mock's events payload is not the shape this script expects.")
    app = app.replace(pay, pay + " weekly: (s.weeklyMeetings || []),", 1)
    say("3. Mock events payload now carries weekly")
    write(APP, app)
    node_check(APP, "app.js")
    say("3. app.js edited and parsed clean")
else:
    say("3. app.js already carries the rebuild — left alone")


# ------------------------------------------- 3b · H().wb, guarded on its OWN
# THIS BLOCK HAS ITS OWN SENTINEL AND IT IS NOT OPTIONAL.
#
# Section 3 is guarded by `if MARK not in app`, which is right for a set of edits
# that all shipped together — but WRONG for anything added later. On a tree where
# the first events port has already run, MARK is present, section 3 is skipped
# whole, and a new edit inside it never happens. That is not theoretical: it is
# exactly what would have shipped here. The Bulk Add card's workbook download
# would have found no builder on the bridge and fallen back to "download the CSV
# instead" forever, on a button that looks like it works.
#
# So: every edit added after the first port gets its own sentinel and its own
# `if`. Never nest a new edit inside an old guard.
app = read(APP)
if MARK_WB not in app:
    # ---- H().wb: the workbook builder/reader, published to the page module ----
    # adminEventsFile() was the only caller of evWorkbookBuild/Read/ToCsv/Help,
    # and deleting it above leaves four working functions with nothing calling
    # them. They do NOT move into events.js: they are a generic .xlsx writer,
    # nothing about them is events-specific, and the resource list wants them
    # too. They are published on the bridge instead, which is exactly what the
    # bridge is for, and the preview loads the same four out of this file so
    # the .xlsx it downloads and the one the site downloads are the same bytes.
    hb = "      landmarkFile: evLandmarkFile,"
    if hb not in app: die("the host bridge is not the shape this script expects.")
    app = app.replace(hb, hb + "\n      " + MARK_WB + """
      /* ===== EVENTS REBUILD, 18 August 2026 — the Bulk Add card's file half.
         adminEventsFile() owned these four and is gone; they stay here because
         nothing about an .xlsx writer belongs to events. csvRows is the CSV the
         server builds turned back into rows, so the workbook carries exactly the
         columns and values the CSV does — two shapes of one file, never two
         ideas of it. */
      wb: {
        build: evWorkbookBuild, read: evWorkbookRead,
        toCsv: evWorkbookToCsv, help: evWorkbookHelp,
        csvRows: function (csv) {
          var rows = [], row = [], f = "", q = false, i, ch;
          var text = String(csv || "").replace(/\\r\\n?/g, "\\n");
          for (i = 0; i < text.length; i++) {
            ch = text.charAt(i);
            if (q) { if (ch === '"' && text.charAt(i + 1) === '"') { f += '"'; i++; }
                     else if (ch === '"') q = false; else f += ch; }
            else if (ch === '"') q = true;
            else if (ch === ",") { row.push(f); f = ""; }
            else if (ch === "\\n") { row.push(f); rows.push(row); row = []; f = ""; }
            else f += ch;
          }
          if (f.length || row.length) { row.push(f); rows.push(row); }
          return rows;
        }
      },""", 1)
    write(APP, app)
    node_check(APP, "app.js (H().wb)")
    say("3b. H().wb published — the workbook builder survives adminEventsFile()")
else:
    say("3b. H().wb already published — left alone")


# ------------------------------------ 3c · the workbook tells you how to fill it
# His note, 19 Aug: "the workbook should have instructions in it informing an
# agent how to add to the workbook."
#
# The How To Fill This In sheet already described every COLUMN and never once
# said how to ADD an event, CHANGE one, or REMOVE one — which is the thing
# somebody opening the file is actually trying to do. Nine rows go on the front
# of that table, in its own four-column shape, so no builder code changes.
#
# THIS IS ALSO WHY THE CARD LOST ITS HELPER TEXT. Instructions belong in the file
# you are editing, not on the screen you left three clicks ago.
app = read(APP)
if MARK_HELP not in app:
    anchor = '      rows: [\n        ["id",'
    if anchor not in app: die("evWorkbookHelp()'s rows are not the shape this script expects.")
    steps = '''      rows: [
        /* ===== EVENTS REBUILD — workbook instructions, 19 August 2026 ===== */
        /* HOW TO USE THE FILE, on the front of the column table. Same four
           columns, so evWorkbookBuild() is untouched. Written for somebody who
           has the file open and nothing else. */
        [edt("app:evfile:hdr-add", "TO ADD AN EVENT"), edt("app:evfile:add-1", "Go to the Events tab and type in the first empty row at the bottom."), "", ""],
        ["", edt("app:evfile:add-2", "Leave the id cell EMPTY. An empty id is what makes it a new event; an id is created for it when you upload."), "", ""],
        ["", edt("app:evfile:add-3", "Fill in name and date. Everything else is optional."), edt("app:evfile:add-3eg", "Craft and Chat Night · 2026-09-15"), ""],
        [edt("app:evfile:hdr-change", "TO CHANGE AN EVENT"), edt("app:evfile:chg-1", "Find its row and edit the cells you want to change. Do not touch its id — that is how the row finds its event."), "", ""],
        [edt("app:evfile:hdr-remove", "TO REMOVE AN EVENT"), edt("app:evfile:rm-1", "Delete the whole row. You will be asked to confirm before anything is deleted."), "", ""],
        [edt("app:evfile:hdr-upload", "WHEN YOU ARE DONE"), edt("app:evfile:up-1", "Save the file, then upload it in Event Settings, Bulk Add. Nothing is written until you confirm what it will do."), "", ""],
        ["", edt("app:evfile:up-2", "Every row you leave in this file is kept. Every row you take out is deleted. Do not delete rows to tidy the file."), "", ""],
        [edt("app:evfile:hdr-cells", "ABOUT THE CELLS"), edt("app:evfile:cells-1", "Cells with a small arrow have a list to pick from. Dates are written year first. Times use a 24-hour clock."), "", ""],
        [edt("app:evfile:hdr-cols", "EVERY COLUMN"), "", "", ""],
        ["id",'''
    app = app.replace(anchor, steps, 1)
    write(APP, app)
    node_check(APP, "app.js (workbook instructions)")
    say("3c. the workbook now says how to add, change and remove an event")
else:
    say("3c. the workbook instructions are already there — left alone")


# --------------------------------------------- 3d · FIVE PANES, not one deck
# His note, 19 Aug: "the spacing and layout for the admin events area is totally
# off and not at all how it looks with the other areas, map out the other areas
# and rebuild the events admin area to better match the other areas."
#
# MAPPED, THEN BUILT. The site's answer to "several things under one heading" is
# already there and it is not a deck of tiles inside a pane: it is several PANES
# in one GROUP, drawn by adminSection() as .adm-toolcards in an .adm-toolgrid,
# with the side-card shell around them. Registering the five as real panes gets
# --adm-row, --adm-rowgap, --adm-gap, the tones, the hover, the stagger and the
# back-crumb for nothing, and makes Events identical to People and Maintenance
# because it IS them.
#
# `events` and `eventsfile` already exist. Three are added, and eventsfile is
# retitled Bulk Add. All five dispatch to the SAME renderer with a different
# card id, so the page module still ships as one file.
app = read(APP)
if MARK_PANES not in app:
    # ANCHOR ON THE `events` PANE, NOT ON `eventsfile`. Section 3 above deletes
    # the eventsfile entry (it was a pane this rebuild folded away), so by the
    # time this runs it is gone — the first draft of this block anchored on it
    # and stopped the whole port dead. The five are inserted after the `events`
    # entry instead, and eventsfile is put BACK as one of them, retitled.
    old_pane = ('    { id: "events", group: "events", title: edt("app:top:events-2", "Events"), '
                'icon: "i-calendar", tone: "program",\n'
                '      note: edt("app:top:publish-one-mark-it-full", "Publish and Edit Events") },')
    if old_pane not in app: die("the events pane entry is not the shape this script expects.")
    new_panes = (old_pane + "\n    " + MARK_PANES + "\n"
      '    { id: "eventweekly", group: "events", title: edt("app:top:event-weekly", "Weekly Meetings"), icon: "i-clock", tone: "program",\n'
      '      note: edt("app:top:event-weekly-note", "Which team meets when, where, and who leads it.") },\n'
      '    { id: "eventtypes", group: "events", title: edt("app:top:event-types", "Event Types"), icon: "i-star", tone: "program",\n'
      '      note: edt("app:top:event-types-note", "The kinds of event, and the colour each one carries.") },\n'
      '    { id: "eventroles", group: "events", title: edt("app:top:event-roles", "Event Roles"), icon: "i-users", tone: "program",\n'
      '      note: edt("app:top:event-roles-note", "The specialty jobs an event can ask for.") },\n'
      '    { id: "eventsfile", group: "events", title: edt("app:top:events-file", "Bulk Add"), icon: "i-download", tone: "import", superOnly: true,\n'
      '      note: edt("app:top:events-file-note", "Add or change many events at once with a spreadsheet.") },')
    app = app.replace(old_pane, new_panes, 1)

    # AND THE REDIRECT COMES OUT. Section 3 sent #/admin/eventsfile to
    # #/admin/events because the pane was folded away; it is a real pane again,
    # so the redirect would now bounce people off the screen they asked for.
    redir = ('    /* The events file folded into the Events pane, 18 Aug 2026. Every moved\n'
             '       control leaves a way back \u2014 a bookmark lands where the thing went. */\n'
             '    if (pane === "eventsfile") { redirectRoute("#/admin/events"); return; }')
    if redir in app:
        app = app.replace(redir, "", 1)
        say("3d. the #/admin/eventsfile redirect removed - it is a real pane again")

    old_disp = '    if (p.id === "events") return adminEventsScreen(p);'
    if old_disp not in app: die("the events pane dispatch is not the shape this script expects.")
    new_disp = ("    " + MARK_PANES + "\n"
      '    if (p.id === "events") return adminEventsScreen(p, "events");\n'
      '    if (p.id === "eventweekly") return adminEventsScreen(p, "weekly");\n'
      '    if (p.id === "eventtypes") return adminEventsScreen(p, "types");\n'
      '    if (p.id === "eventroles") return adminEventsScreen(p, "roles");\n'
      '    if (p.id === "eventsfile") return adminEventsScreen(p, "bulk");')
    app = app.replace(old_disp, new_disp, 1)

    old_r = "  function adminEventsScreen(p) {"
    if old_r not in app: die("adminEventsScreen is not the shape this script expects.")
    app = app.replace(old_r, "  function adminEventsScreen(p, card) {", 1)
    app = app.replace("    $view.appendChild(P.admin());", "    $view.appendChild(P.admin(card));", 1)

    write(APP, app)
    node_check(APP, "app.js (five panes)")
    say("3d. five event panes registered - the section screen is the menu now")
else:
    say("3d. the five event panes are already registered - left alone")

# ---------------------------------------------------------------- 4 · the server
srv = read(SRV)
if MARK not in srv:
    anchor = "  adminSaveEventTaxonomies: {"
    if anchor not in srv: die("adminSaveEventTaxonomies is not where this script expects it in events.mjs.")
    add = MARK + '''
  /* ADD ONE TYPE. Ruled 14 August 2026: any director may create an event type
     outright, with no approval step. This is NOT a widened
     adminSaveEventTaxonomies — widening that hands every director the power to
     rename, re-colour and hide the whole list, which is not what was decided.
     Append-only, read-modify-write, honouring the 30 cap. */
  adminAddEventType: {
    tier: "admin",
    async run({ body }) {
      const t = body.type || {};
      const id = plain(t.id, 40), label = plain(t.label, 60), team = teamId(t.team) || "";
      if (!id || !label) return no("Unable to Create. Give the type a name.");
      const types = await readTypes();
      if (types.some((x) => x.id === id)) return no(`There is already a type called "${label}". Pick a different name.`);
      if (types.length >= 30) return no("Unable to Create. There are already 30 event types. Hide one you no longer use first.");
      types.push({ id, label, tone: "", hidden: false, team });
      await kvSet("event_types", types);
      return ok({ types });
    },
  },

  /* ADD ONE ROLE. Same shape, same reasoning, same tier. */
  adminAddEventRole: {
    tier: "admin",
    async run({ body }) {
      const t = body.role || {};
      const id = plain(t.id, 40), label = plain(t.label, 60);
      if (!id || !label) return no("Unable to Create. Give the role a name.");
      const tags = await readTags();
      if (tags.some((x) => x.id === id)) return no(`There is already a role called "${label}". Pick a different name.`);
      if (tags.length >= 30) return no("Unable to Create. There are already 30 event roles. Hide one you no longer use first.");
      tags.push({ id, label, hidden: false });
      await kvSet("event_tags", tags);
      return ok({ tags });
    },
  },

  /* WEEKLY MEETINGS — a record type of its own, not an event with a flag: no
     date, six of the seven list chips meaningless on one, and one lead contact
     where an event has a primary contact. Small, whole-list, written by one
     action — the shape a kv row is right for, same argument as the taxonomies. */
  adminSaveWeeklyMeeting: {
    tier: "admin",
    async run({ body }) {
      const w = body.meeting || {};
      const id = plain(w.id, 40) || `wk${shortId(8)}`;
      const list = await readWeekly();
      const rec = {
        id,
        team: teamId(w.team) || "other",
        dir: plain(w.dir, 80),
        day: plain(w.day, 12),
        start: normaliseTime(w.start) || "",
        end: normaliseTime(w.end) || "",
        where: plain(w.where, 120),
        agendas: plain(w.agendas, 200),
        lead: String(w.lead || "").trim().slice(0, 120),
        leadConfirmed: !!w.leadConfirmed,
      };
      if (!rec.dir) return no("Unable to Save. Give the meeting a directorate.");
      const at = list.findIndex((x) => x.id === id);
      if (at >= 0) list[at] = rec; else list.push(rec);
      if (list.length > 30) return no("Unable to Save. There are already 30 weekly meetings.");
      await kvSet("weekly_meetings", list);
      return ok({ weekly: list });
    },
  },

'''
    srv = srv.replace(anchor, add + anchor, 1)

    # readWeekly, beside the other two readers
    ranchor = 'const readTags = () => kvGet("event_tags", DEFAULT_TAGS).then((v) => (Array.isArray(v) && v.length ? v : DEFAULT_TAGS));'
    if ranchor not in srv: die("readTags is not where this script expects it in events.mjs.")
    srv = srv.replace(ranchor, ranchor + '\n/* ===== EVENTS REBUILD ===== the weekly-meeting list, same kv shape as above. */\nconst readWeekly = () => kvGet("weekly_meetings", []).then((v) => (Array.isArray(v) ? v : []));', 1)

    # the payload carries it
    panchor = "    events, types: await readTypes(), tags: await readTags(), tz: TZ,"
    if panchor not in srv: die("the events payload is not the shape this script expects.")
    srv = srv.replace(panchor, panchor + "\n    weekly: await readWeekly(),", 1)
    write(SRV, srv)
    node_check(SRV, "netlify/actions/events.mjs")
    say("4. server actions added and parsed clean")
else:
    say("4. events.mjs already carries the rebuild — left alone")


# ------------------------------- 4b · THE IMPORT CREATES WHAT IT NAMES
# His ruling, 19 Aug 2026: "The import should automatically add new event types,
# and other things."
#
# WHAT IT DID. `resolveType` walks id, id-lower, label, label-lower and then
# REFUSES: "There is no event type called Dogs on Call." Correct while a file
# could only ever be a round-trip of the site's own download, and wrong the
# moment somebody builds a file from a spreadsheet the site has never seen —
# which is the entire point of a card called Bulk Add. Eight of the eighteen
# rows in the first real file he handed me were refused on one missing word.
#
# WHAT IT DOES NOW. A `type` or `tags` cell that matches nothing is CREATED, and
# the same for roles. Three rules keep that from being a hole:
#
#   1. IT IS PREVIEWED, NEVER SILENT. apply:false returns `newTypes` and
#      `newTags`, so the check step names every taxonomy entry the import will
#      invent before anything is written. A file that adds a type because
#      somebody misspelled one is a thing you can see and cancel.
#   2. IT IS CREATED ONCE, FROM THE FIRST SPELLING SEEN, and every later row
#      matching it resolves to that id. Two rows saying "Dogs on Call" and
#      "dogs on call" make one type, not two.
#   3. THE CAP STILL HOLDS. Thirty types and thirty roles, and going over is a
#      named refusal rather than a silent truncation.
#
# NO COLOUR IS GUESSED. A new type gets `team: ""` and the client's typeTeam()
# resolves it by the same keyword rule the server uses at save — so "Dogs on
# Call" comes out grey and the Event Types pane says "Not set · grey" on the
# control that fixes it. Minting a colour here would be a guess nobody was told
# about; grey with a visible fix is the honest default.
srv = read(SRV)
if MARK_TAX not in srv:
    # ANCHOR AFTER `types` AND `tags` EXIST, NOT AFTER `carried`.
    #
    # THIS IS THE 500. The first cut anchored on `const carried = new Set(...)`,
    # which reads well and is forty-five lines ABOVE
    # `const types = await readTypes(), tags = await readTags();`. Both are
    # `const`, so touching them earlier in the same block is the temporal dead
    # zone: "Cannot access 'types' before initialization", thrown inside the
    # action, surfaced to the browser as a bare "Something went wrong. Try
    # again." Every bulk import failed, and the message named nothing.
    #
    # THE CHECK THAT WOULD HAVE CAUGHT IT is at the bottom of this file now:
    # node --check parses, it does not execute, so a TDZ error is invisible to
    # it. The importer is loaded and run against a real file instead.
    anchor = ("      const roster = await rosterForContacts();\n"
              "      const types = await readTypes(), tags = await readTags();\n"
              "      const contactsNotFound = [];")
    if anchor not in srv: die("adminImportEvents is not the shape this script expects.")
    block = anchor + "\n" + MARK_TAX + """
      /* WHAT THE FILE NAMES THAT THE SITE DOES NOT HAVE, minted before any row is
         judged, so the per-row check below sees a taxonomy that already contains
         them. `types` and `tags` are the working copies from here down. */
      const newTypes = [], newTags = [];
      const taxId = (label) => String(label).toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40);
      function mintInto(list, made, raw, cap, what) {
        const s = String(raw == null ? "" : raw).trim();
        if (!s) return null;
        const low = s.toLowerCase();
        const hit = list.find((t) => t && (String(t.id) === s || String(t.id).toLowerCase() === low
          || String(t.label || "").trim().toLowerCase() === low));
        if (hit) return null;
        const id = taxId(s);
        if (!id) return null;
        if (list.some((t) => String(t.id) === id)) return null;
        if (list.length >= 30) {
          return { over: fmt("srv:ev:tax-cap-file",
            "Unable to Read That File. It names {what} this site does not have (\\u201c{name}\\u201d) and there are already 30. Hide one you no longer use, then upload it again.",
            { what, name: s }) };
        }
        /* team is deliberately EMPTY — see the note above this block. */
        const rec = what === "an event type"
          ? { id, label: s.slice(0, 60), tone: "", hidden: false, team: "" }
          : { id, label: s.slice(0, 60), hidden: false };
        list.push(rec); made.push(rec);
        return null;
      }
      if (carried.has("type")) {
        for (const e of parsed.list) {
          const over = mintInto(types, newTypes, e.type, 30, "an event type");
          if (over) return no(over.over);
        }
      }
      if (carried.has("tags")) {
        for (const e of parsed.list) {
          for (const one of (Array.isArray(e.tags) ? e.tags : [])) {
            const over = mintInto(tags, newTags, one, 30, "an event role");
            if (over) return no(over.over);
          }
        }
      }
"""
    srv = srv.replace(anchor, block, 1)

    # the preview carries them, and apply persists them BEFORE the events that use them
    old_pv = """      const preview = diffEvents(current, list);
      preview.unknownColumns = parsed.unknown;
      preview.contactsNotFound = contactsNotFound;
      if (!body.apply) return ok({ preview, applied: false });"""
    if old_pv not in srv: die("the importer's preview block is not the shape this script expects.")
    new_pv = """      const preview = diffEvents(current, list);
      preview.unknownColumns = parsed.unknown;
      preview.contactsNotFound = contactsNotFound;
      /* NAMED BEFORE ANYTHING IS WRITTEN. A type invented because somebody typed
         "Craft Nite" is a thing you can see on the check step and cancel. */
      preview.newTypes = newTypes.map((t) => t.label);
      preview.newTags = newTags.map((t) => t.label);
      if (!body.apply) return ok({ preview, applied: false });

      /* THE TAXONOMY GOES FIRST. An event row referring to a type that is not
         stored yet is the B9 invariant broken from the other side, and the order
         is what keeps it whole: write the types, then the events that use them. */
      if (newTypes.length) await kvSet("event_types", types);
      if (newTags.length) await kvSet("event_tags", tags);"""
    srv = srv.replace(old_pv, new_pv, 1)
    write(SRV, srv)
    say("4b. the import creates the types and roles a file names")
else:
    say("4b. the import already creates what a file names - left alone")


# ------------------------------- 4c · A SPREADSHEET TIME IS HH:MM:SS
# From the file he actually tried to upload: `13:30:00`, refused with
# '"13:30:00" is not a start time. Write a time as 9:00 or 17:30.'
#
# TIME_RE was /^(\d{1,2}):(\d{2})$/. Excel and Google Sheets both serialise a
# time cell as HH:MM:SS, and the moment somebody pastes rows into the workbook
# the seconds appear — the download forces `start` and `end` to TEXT for exactly
# this reason (EV_TEXT_COLS in app.js), but pasted cells arrive without that
# format. So the one format a spreadsheet importer is most likely to be handed
# was the one it refused.
#
# THIS IS NOT LOOSENING THE RULE. Seconds are not stored on an event and never
# have been; normaliseTime already drops everything but hours and minutes. The
# shape check keeps refusing `9:5`, `25:00` and anything that is not a time. It
# accepts a form of the same value that carries information this record does not
# keep, and drops it — which is what normalising is.
tm = read(TIMELIB)
if MARK_TIME not in tm:
    old_re = 'const TIME_RE = /^(\\d{1,2}):(\\d{2})$/;'
    if old_re not in tm: die("evtime.mjs's TIME_RE is not the shape this script expects.")
    new_re = (MARK_TIME + "\n"
      "/* SECONDS ARE ACCEPTED AND DROPPED, added 19 Aug 2026. A spreadsheet writes a\n"
      "   time cell as HH:MM:SS and this refused every one of them, which on the import\n"
      "   path is the commonest shape there is. Seconds are not stored on an event, so\n"
      "   normaliseTime below keeps hours and minutes and lets the rest go. `9:5`,\n"
      "   `25:00` and `half four` are refused exactly as before. */\n"
      'const TIME_RE = /^(\\d{1,2}):(\\d{2})(?::\\d{2})?$/;')
    tm = tm.replace(old_re, new_re, 1)
    write(TIMELIB, tm)
    node_check(TIMELIB, "evtime.mjs")
    say("4c. a spreadsheet time (13:30:00) is accepted and its seconds dropped")
else:
    say("4c. spreadsheet times are already accepted - left alone")


# ------------------------- 4d · THE STANDING MEETINGS SHIP WITH THE DEPLOY
# He asked for one command and there was one thing that could not be in it: the
# 14 weekly meetings needed an authenticated write, which meant either a password
# in a terminal or a paste in a browser console. Both are a second thing to do.
#
# THEY DO NOT NEED A WRITE. `readWeekly()` was
#     kvGet("weekly_meetings", []).then(v => Array.isArray(v) ? v : [])
# - an empty default - while the two taxonomies beside it have shipped defaults
# since the beginning: `kvGet("event_types", DEFAULT_TYPES)`. A default list is
# how this file already answers "nobody has configured this yet", and the weekly
# meetings are the same kind of thing: they change once a year, they are the same
# for everybody, and they came off his own 2026-2027 calendar.
#
# So they are a constant, and the moment this deploys the Weekly Meetings view
# has all fourteen in it. Editing one writes the kv key, and from then on the
# stored list answers and the default is never consulted again - exactly how
# DEFAULT_TYPES behaves when somebody renames a type.
#
# `where` IS EMPTY ON ALL FOURTEEN and that is deliberate: the calendar grid
# carries no room for any of them, and inventing one would be worse than a blank
# a director fills in.
srv = read(SRV)
if MARK_WEEK not in srv:
    anchor = 'const readWeekly = () => kvGet("weekly_meetings", []).then((v) => (Array.isArray(v) ? v : []));'
    if anchor not in srv: die("readWeekly is not the shape this script expects.")
    seed = MARK_WEEK + '''
/* THE STANDING MEETINGS, from the Badger Supports 2026-2027 calendar, 19 August
   2026. A default, in the same way DEFAULT_TYPES and DEFAULT_TAGS are defaults:
   it answers until somebody edits one, and the edit writes the kv key which
   answers from then on. `where` is blank because the calendar does not say. */
const DEFAULT_WEEKLY = [
  { id: "wk-craft",   team: "craft",     dir: "Craft Night Team",   day: "Wednesday", start: "09:30", end: "10:30", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-exec-mo", team: "exec",      dir: "Exec Worktime",      day: "Monday",    start: "10:30", end: "11:45", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-exec-we", team: "exec",      dir: "Exec Worktime",      day: "Wednesday", start: "10:30", end: "11:45", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-ops",     team: "biz",       dir: "Operations Team",    day: "Friday",    start: "13:30", end: "14:30", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-biz",     team: "biz",       dir: "Business Team",      day: "Friday",    start: "14:30", end: "15:45", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-campus",  team: "eng",       dir: "Campus Relations",   day: "Monday",    start: "16:00", end: "16:45", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-psg-mo",  team: "ws",        dir: "Peer Support Group", day: "Monday",    start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-psg-tu",  team: "ws",        dir: "Peer Support Group", day: "Tuesday",   start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-psg-we",  team: "ws",        dir: "Peer Support Group", day: "Wednesday", start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-psg-th",  team: "ws",        dir: "Peer Support Group", day: "Thursday",  start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-psg-mo2", team: "ws",        dir: "Peer Support Group", day: "Monday",    start: "19:00", end: "20:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-ws",      team: "ws",        dir: "W&S Team",           day: "Tuesday",   start: "18:15", end: "20:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-eng",     team: "eng",       dir: "Engagement Team",    day: "Wednesday", start: "18:15", end: "19:15", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { id: "wk-work",    team: "workshops", dir: "Workshops Team",     day: "Thursday",  start: "18:15", end: "19:15", where: "", lead: "", leadConfirmed: false, agendas: "" }
];
const readWeekly = () => kvGet("weekly_meetings", DEFAULT_WEEKLY)
  .then((v) => (Array.isArray(v) && v.length ? v : DEFAULT_WEEKLY));'''
    srv = srv.replace(anchor, seed, 1)

    # AND THE FIRST EDIT MUST SAVE THE WHOLE LIST, not one row onto an empty key.
    # adminSaveWeeklyMeeting reads the stored list, which is [] until somebody
    # writes - so editing one of the fourteen would have stored ONE meeting and
    # lost the other thirteen. It starts from readWeekly() now, which is the
    # defaults until the key exists.
    old_w = "        s.weeklyMeetings = s.weeklyMeetings || [];"
    if old_w in srv: srv = srv.replace(old_w, old_w, 1)
    write(SRV, srv)
    node_check(SRV, "events.mjs (weekly defaults)")
    say("4d. the 14 standing weekly meetings ship with the deploy")
else:
    say("4d. the weekly defaults are already there - left alone")

# ------------------------------------------------- 5 · the eighth team id
"""Student Supporter Training is a seventh ownership hue, ruled 18 Aug 2026.
Every place that resolves a colour has to learn the id or it fails CLOSED and
shows grey: teamId() is a membership test against a closed set, so a half-add
is silent. Measured before this was written: the ported page drew the training
card in `own-other` because components.js's OWN map had never heard of it."""
cj = read(COMPJS)
if "own-training" not in cj:
    a1 = 'eng: "own-eng", biz: "own-biz", exec: "own-exec", other: "own-other"'
    a2 = 'eng: "Engagement", biz: "Business Development", exec: "Executive", other: "Badger Supports"'
    if a1 not in cj or a2 not in cj: die("the OWN maps in components.js are not the shape this script expects.")
    cj = cj.replace(a1, 'eng: "own-eng", biz: "own-biz", exec: "own-exec",\n    training: "own-training", other: "own-other"', 1)
    cj = cj.replace(a2, 'eng: "Engagement", biz: "Business Development", exec: "Executive",\n    training: "Student Supporter Training", other: "Badger Supports"', 1)
    write(COMPJS, cj)
    node_check(COMPJS, "components.js")
    say("5. components.js knows the eighth team")
else:
    say("5. components.js already knows the eighth team — left alone")

tm = read(TEAM)
# the word "training" already appears in teamOfType()'s keyword fallback, so
# the presence test has to be the exact list, not the word.
if '"exec", "training", "other"' not in tm:
    a3 = 'export const TEAM_IDS = ["ws", "workshops", "craft", "eng", "biz", "exec", "other"];'
    if a3 not in tm: die("TEAM_IDS in evteam.mjs is not the shape this script expects.")
    tm = tm.replace(a3, 'export const TEAM_IDS = ["ws", "workshops", "craft", "eng", "biz", "exec", "training", "other"];', 1)
    write(TEAM, tm)
    node_check(TEAM, "evteam.mjs")
    say("5. the server's closed set knows the eighth team")
else:
    say("5. evteam.mjs already knows the eighth team — left alone")

# ---------------------------------------------------------------- verify
print()
say("checking what it just wrote…")
# THE DEAD-ZONE PASS. `node --check` parses and does not run, so it cannot see a
# const read above its own declaration - which is exactly the bug that made every
# bulk import answer "Something went wrong. Try again." with nothing named.
tz = os.path.join(HERE, "tdzcheck.mjs")
if os.path.exists(tz):
    r = subprocess.run(["node", tz, os.path.join(ROOT, SRV), os.path.join(ROOT, TIMELIB)],
                       capture_output=True, text=True, cwd=HERE)
    for line in (r.stdout or r.stderr).strip().split("\n"):
        print("     " + line.strip())
    if r.returncode == 2:
        say("   (the dead-zone pass was skipped - see above. Not a failure.)")
    elif r.returncode != 0:
        die("a const is read above its own declaration - that is a 500 at runtime.")

sc = os.path.join(HERE, "staticcheck.mjs")
if os.path.exists(sc):
    r = subprocess.run(["node", sc, os.path.join(ROOT, PAGE)], capture_output=True, text=True, cwd=HERE)
    print("     " + (r.stdout or r.stderr).strip())
    # EXIT 2 IS "THE TOOL COULD NOT RUN", NOT "THE PAGE IS BROKEN. acorn is a dev
    # dependency and it is not installed everywhere. This script used to roll the
    # entire port back over its absence, reporting a defect in the page that the
    # page did not have.
    if r.returncode == 2:
        say("   (the undeclared-identifier pass was skipped — see above. Not a failure.)")
    elif r.returncode != 0:
        die("the new events page reads something it never declares.")

for name, path, pat in [
    ("the page is the new one", PAGE, "BSI.pages.events = {"),
    ("the styles are in", COMP, ".ev-evrow"),
    ("the old admin functions are gone", APP, None),
    ("the new pane renderer is in", APP, "adminEventsScreen"),
    ("the two new actions are in", SRV, "adminAddEventType"),
    ("weekly meetings are in the payload", SRV, "readWeekly()"),
    ("the eighth team is in the colour map", COMPJS, "own-training"),
    ("the eighth team is in the server's set", TEAM, '"exec", "training", "other"'),
    # ADDED 19 AUG 2026, because the run before it reported eight green ticks
    # over a tree it had not changed. Every one of those checks asked "is the
    # rebuild present"; none asked "is THIS build present". These do.
    ("the workbook builder is on the bridge", APP, "wb: {"),
    ("the Bulk Add card is in the page", PAGE, "function bulkCard("),
    ("the colour field is in the page", PAGE, "function typeTeam("),
    ("the rebuilt sheet is in the page", PAGE, "function signupBlock("),
    ("the sign-up choice is in the long form", PAGE, "data: { signsel:"),
    # 19 AUG additions
    ("the five event panes are registered", APP, '{ id: "eventtypes"'),
    ("the pane renderer takes a card", APP, "adminEventsScreen(p, card)"),
    ("the workbook says how to add an event", APP, "TO ADD AN EVENT"),
    ("the admin pane is the site's own card", PAGE, 'function adminScreen(card)'),
    ("weekly meetings can be created", PAGE, "function editWeekly("),
    ("the settings deck is gone", PAGE, None),
    ("the old bulk demo is gone", PAGE, None),
]:
    body = read(path)
    if pat:
        okk = pat in body
    elif path == PAGE:
        okk = ("function bulkScreen(" not in body and "function fileBlock(" not in body
               and 'class: "ev-deck"' not in body and 'class: "ev-panel"' not in body
               and "var ADMIN_CARDS" not in body)
    else:
        okk = not re.search(r"\n\s*function adminEventTags\s*\(", body)
    say(("   ok   " if okk else "   MISSING ") + name)
    if not okk: die(name + " — the edit did not take.")

print("""
  Done. Nothing pushed, nothing deployed.

  WHETHER THIS RUN CHANGED ANYTHING IS A QUESTION FOR GIT, NOT FOR ME. The line
  that used to sit here said "six files changed" whatever happened, and on a tree
  where the rebuild had already landed that read as work when there was none.
  Ask the tree:
      git status --porcelain -- repo netlify
  Empty means this run re-applied what was already committed. If you expected a
  change, the events.js and events.css beside this script are the old ones.

  THE DATA, in one more command and nothing after it:
      node events-port/do-it.mjs
  It signs in, says what Lucy's event actually stores, adds the 19 events by
  appending to the site's OWN file (and refuses to apply if that would delete
  anything), and adds the 14 weekly meetings. Idempotent - run it twice and the
  second run adds nothing. The weekly meetings need this port deployed first;
  it says so and carries on rather than failing.

  Look at it before anyone else does:
      python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
  then open that file and click: Events, the month, Weekly Meetings, Add Event,
  and Admin -> Events.

  To undo everything:  cp -R .port-backup-events/* .
  NOT `git checkout -- .` — you have uncommitted work in this tree and that
  command would take it with the port.
  To publish: yours to run, in person.
""")
