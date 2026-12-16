#!/usr/bin/env python3
"""
FIX2-BUILD.py — the Contacts tab downloads with headers and no rows.

Run from the package root:   python3 FIX2-BUILD.py [--check] [--revert]

THE DIAGNOSIS IN THE BRIEF IS RIGHT ABOUT THE SYMPTOM AND WRONG ABOUT THE CAUSE, and the real
cause is smaller, worse and mine.

The brief says DATA.contacts is never fetched because "the only two ensureData call sites in the
file are for link-registry". That is not so — there are eight, and the important one is
`routeNeeds()`, whose ids route() genuinely WAITS for before it paints:

    Promise.all(need.map(function (id) { return ensureData(id); }) … ).then(function (got) { …

SOY-3 added a routeNeeds branch that names contacts, resources and the link registry for the
Start of Year address, precisely so this could not happen. SOY-6 then renamed the pane from
`yearsetup-new` to `yearsetup` — and left the branch testing the old id:

    if (page === "admin" && parts[1] === "yearsetup-new") {

That address is now a redirect, so the predicate is never true, so NOTHING is prefetched, so
DATA.contacts is whatever the boot payload left it — which is null, because the boot payload
fills SRV_CONTACTS and applyServerContacts() copies it across only `if (… && DATA.contacts)`.
SOY-6's verify checked the pane, the renderer, the redirect and the route manifest. It did not
check this, and one stale word is the whole defect.

SO THE FIX IS THREE THINGS, not one:

  1. THE PREDICATE. One word, and the download of three of six areas depends on it.

  2. BELT AND BRACES IN soyRowsFor. The prefetch is the mechanism, but a screen that silently
     ships an empty sheet when the mechanism is bypassed is a screen that will do it again the
     next time somebody renames something. So the contacts branch now awaits ensureData itself
     and falls back to SRV_CONTACTS, which is where the server's copy actually lands.

  3. REFUSE RATHER THAN SHIP AN EMPTY SHEET, and the distinction matters: a source that CANNOT
     BE READ is refused by name, while an area that genuinely holds nothing downloads as an
     empty sheet, because those are different facts and a director is entitled to both. The
     gatherer already has a `failed` list and already knows how to say so; what was missing is
     that the contacts branch returned a header-and-nothing instead of null.

WHY THE EMPTY SHEET WAS NOT A CATASTROPHE, measured against a live database rather than reasoned:
applying a header-only sheet is REFUSED by adminImportContacts with "Nothing to save.", and the
contacts list is unchanged afterwards. Nobody could have wiped anything with it. What they could
have done is waste an afternoon filling in a sheet that was never going to apply.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ------------------------------------------------------------------ 1 . the stale predicate
edit(APP, "app.js - routeNeeds names the address the screen actually has",
     '    if (page === "admin" && parts[1] === "yearsetup-new") {\n',
     '    /* FIX 2, 26 August 2026 - THIS SAID "yearsetup-new" UNTIL TODAY. SOY-3 wrote the branch\n'
     '       against the hidden address the screen was built behind; SOY-6 gave the screen the real\n'
     '       `yearsetup` id and did not come back here. The predicate was then never true, nothing\n'
     '       was prefetched, and Contacts downloaded as a header with no rows beneath it. One word.\n'
     '       route() genuinely waits for these before it paints - see the Promise.all in its gate -\n'
     '       so this is the mechanism and not a hint. */\n'
     '    if (page === "admin" && parts[1] === "yearsetup") {\n')

# ------------------------------------------------------------------ 2 . the source, and refusing
edit(APP, "app.js - the contacts sheet reads a source it has made sure of",
     '    if (id === "contacts") {\n'
     '      var list = (((DATA.contacts || {}).contacts) || []);\n'
     '      return Promise.resolve([["id", "need", "area", "match", "url", "urlLabel", "tone", "role", "kind"]].concat(\n'
     '        list.map(function (c) {\n'
     '          return [c.id || "", c.need || "", c.area || "", (c.match || []).join("; "),\n'
     '                  c.url || "", c.urlLabel || "", c.tone || "", c.role || "", c.kind || ""];\n'
     '        })));\n'
     '    }\n',
     '    if (id === "contacts") {\n'
     '      /* FIX 2 - MAKE SURE OF THE SOURCE, then read it. routeNeeds() already asks for this\n'
     '         and route() waits for it, so in the ordinary case this resolves at once; it is here\n'
     '         because a screen that ships a header with no rows when the prefetch is bypassed is a\n'
     '         screen that will do it again the next time somebody renames an address.\n'
     '         SRV_CONTACTS is the fallback and not an afterthought: the boot payload puts the\n'
     '         server\'s list THERE, and applyServerContacts() copies it into DATA.contacts only\n'
     '         `if (... && DATA.contacts)` - which is null until the module file lands. */\n'
     '      return ensureData("contacts").then(function () {\n'
     '        var list = ((DATA.contacts || {}).contacts) ||\n'
     '                   (SRV_CONTACTS && SRV_CONTACTS.length ? SRV_CONTACTS : null);\n'
     '        /* NULL MEANS UNREADABLE AND THE DOWNLOAD REFUSES BY NAME. An area that genuinely\n'
     '           holds nothing is a different fact and downloads as an empty sheet - a director is\n'
     '           entitled to both answers, and a header with no rows underneath cannot tell them\n'
     '           apart, which is what makes it dangerous to upload back. */\n'
     '        if (!list) return null;\n'
     '        return [["id", "need", "area", "match", "url", "urlLabel", "tone", "role", "kind"]].concat(\n'
     '          list.map(function (c) {\n'
     '            return [c.id || "", c.need || "", c.area || "", (c.match || []).join("; "),\n'
     '                    c.url || "", c.urlLabel || "", c.tone || "", c.role || "", c.kind || ""];\n'
     '          }));\n'
     '      });\n'
     '    }\n')

# ------------------------------------------------------------------ 3 . links, the same audit
edit(APP, "app.js - the links sheet makes sure of its source too",
     '    if (id === "links") {\n'
     '      var entries = ((DATA.linkRegistry || {}).entries || []);\n'
     '      return Promise.resolve([["id", "label", "short", "url", "owner", "hidden"]].concat(\n'
     '        entries.map(function (e) {\n'
     '          return [e.id || "", e.label || "", e.short || "", e.url || "", e.owner || "",\n'
     '                  e.hidden ? "yes" : ""];\n'
     '        })));\n'
     '    }\n',
     '    if (id === "links") {\n'
     '      /* FIX 2 - the same audit. This one only ever worked because the boot payload happens\n'
     '         to fill DATA.linkRegistry, which is luck rather than a guarantee: a registry that is\n'
     '         empty on the server is not sent, and then this read a null the same way contacts\n'
     '         did. Made sure of, and refused by name when it cannot be read. */\n'
     '      return ensureData("link-registry").then(function () {\n'
     '        var reg = DATA.linkRegistry || DATA.modules["link-registry"] || null;\n'
     '        if (!reg || !reg.entries) return null;\n'
     '        return [["id", "label", "short", "url", "owner", "hidden"]].concat(\n'
     '          reg.entries.map(function (e) {\n'
     '            return [e.id || "", e.label || "", e.short || "", e.url || "", e.owner || "",\n'
     '                    e.hidden ? "yes" : ""];\n'
     '          }));\n'
     '      });\n'
     '    }\n')

# ------------------------------------------------------------------ 4 . say WHICH area, and why
edit(APP, "app.js - the refusal names the areas it could not read",
     '        soyErr("soy-st1", edf("admin:soy:no-area-data",\n'
     '          "Unable to Download. {areas} could not be read. Try again.",\n'
     '          { areas: gathered.failed.join(", ") }));\n',
     '        /* FIX 2 - this fires now, where before an unreadable area quietly became a header\n'
     '           with no rows. A sheet nobody can fill in is better than a sheet that reads as\n'
     '           "delete everything" when it is uploaded back. */\n'
     '        soyErr("soy-st1", edf("admin:soy:no-area-data",\n'
     '          "Unable to Download. {areas} could not be read. Try again.",\n'
     '          { areas: gathered.failed.join(", ") }));\n')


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
        print("\n  Either this is already applied, or the source moved. Re-read before forcing.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  Fix 2 %s. Next:  node ops/build_public.mjs   then   node FIX2-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
