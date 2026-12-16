#!/usr/bin/env python3
"""
FIX3-BUILD.py — the Resources tab downloads with headers and no rows, and it is a different
cause from Contacts and the more serious of the two.

Run from the package root:   python3 FIX3-BUILD.py [--check] [--revert]

TWO SOURCES OF TRUTH, AND THE DOWNLOAD READ THE ONE NOBODY HAS WRITTEN TO.

  adminResourcesCsv   const d = body.current || (await kvGet("resources", { items: [] })) || …

It reads the kv OVERRIDE store. The site displays resources from the published
modules/resources.json whenever kv is empty — the boot payload's own guard says so:
`if (ch.resources && ch.resources.items && ch.resources.items.length)`. So the screen shows 304
resources out of the module file while the download reads an empty kv and emits a header row and
nothing else. Nobody has ever saved through the Resources admin pane on this site, so kv is
empty, so the download has been wrong since the day it shipped.

THE FIX IS ALREADY A PARAMETER. That action takes `body.current`, so the client sends what it is
actually displaying. A Netlify function cannot read the static site's own data files — the note
above search-vocabulary in EXTRA_DATA says exactly this — which is why the client has to carry it.

AND `current` GOES TO THE IMPORTER TOO, which is the half that matters and the question the brief
said to answer before shipping. adminImportResources computes its preview as

    const preview = diffResources(current, incoming);

against the same `body.current || kvGet(...)`. Send the module file on the download and NOT on
the upload and every one of the 304 resources reads as CREATED, because the diff baseline is an
empty kv — a director would be shown "304 created" for a file they changed one phone number in.
Sending it on both makes the diff honest: 303 unchanged, 1 updated.

WHAT APPLYING STILL DOES, stated plainly rather than discovered later. The write goes to kv,
because that is the only place adminImportResources writes. So the first apply migrates the list
from the module file into the override store, and from then on the boot guard prefers kv and the
module file stops being what members see. That is NOT new behaviour and this commit does not
introduce it — it is exactly what already happens the first time anybody saves on the Resources
admin pane, and it is the shipped design of the override store. What this commit changes is that
the migration now carries all 304 records instead of wiping them down to zero.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ------------------------------------------------------------------ the download
edit(APP, "app.js - the resources sheet sends what the screen is displaying",
     '    if (id === "resources") {\n'
     '      return api("adminResourcesCsv", {}).then(function (r) {\n'
     '        return r && r.ok ? wb.csvRows(r.csv || "") : null;\n'
     '      });\n'
     '    }\n',
     '    if (id === "resources") {\n'
     '      /* FIX 3, 26 August 2026 - `current` IS THE WHOLE FIX. adminResourcesCsv reads the kv\n'
     '         OVERRIDE store, and the site displays the published module file whenever kv is empty\n'
     '         - the boot payload\'s own guard is `if (ch.resources && ch.resources.items &&\n'
     '         ch.resources.items.length)`. Nobody has saved through the Resources admin pane on\n'
     '         this site, so kv is empty, so the download emitted a header and nothing under it\n'
     '         while the screen showed three hundred records. The action already takes `current`;\n'
     '         a Netlify function cannot read the static site\'s own data files, which is why the\n'
     '         client has to carry it - the same note is written above search-vocabulary. */\n'
     '      return ensureData("resources").then(function () {\n'
     '        var cur = (DATA.modules || {}).resources || null;\n'
     '        return api("adminResourcesCsv", cur ? { current: cur } : {}).then(function (r) {\n'
     '          if (!r || !r.ok) return null;\n'
     '          var rows = wb.csvRows(r.csv || "");\n'
     '          /* Unreadable, not empty. Refused by name rather than shipped as a header. */\n'
     '          return rows.length ? rows : null;\n'
     '        });\n'
     '      });\n'
     '    }\n')

# ------------------------------------------------------------------ the upload
edit(APP, "app.js - and the same baseline goes to the importer, or the diff lies",
     '      return api(meta.action, { csv: SOY.csv[id], apply: false })\n'
     '        .then(function (r) { return { id: id, r: r }; },\n'
     '              function () { return { id: id, r: null }; });\n',
     '      /* FIX 3 - the SAME baseline the sheet was built from. adminImportResources diffs\n'
     '         against `body.current || kvGet("resources", …)`, so sending the module file on the\n'
     '         download and not on the upload would show a director "304 created" for a file they\n'
     '         changed one phone number in. Only resources needs it; every other area\'s importer\n'
     '         reads the one store its own screen writes. */\n'
     '      return api(meta.action, soyImportBody(id, false))\n'
     '        .then(function (r) { return { id: id, r: r }; },\n'
     '              function () { return { id: id, r: null }; });\n')

edit(APP, "app.js - the apply sends it too",
     '          return api(s.action, { csv: SOY.csv[s.id], apply: true }).then(function (r) {\n',
     '          return api(s.action, soyImportBody(s.id, true)).then(function (r) {\n')

edit(APP, "app.js - one place that decides what an importer is sent",
     '  /* ONE shape out of every importer\'s reply,',
     '  /* WHAT AN IMPORTER IS SENT, in one place, so the preview and the apply cannot disagree\n'
     '     about it - which is exactly how a diff comes to be computed against a different baseline\n'
     '     from the one the file was built out of. Only resources carries `current`, and only\n'
     '     because its action reads a store the site does not display from. */\n'
     '  function soyImportBody(id, apply) {\n'
     '    var body = { csv: SOY.csv[id], apply: !!apply };\n'
     '    if (id === "resources") {\n'
     '      var cur = (DATA.modules || {}).resources || null;\n'
     '      if (cur) body.current = cur;\n'
     '    }\n'
     '    return body;\n'
     '  }\n'
     '\n'
     '  /* ONE shape out of every importer\'s reply,')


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
    print("\n  Fix 3 %s. Next:  node ops/build_public.mjs   then   node FIX3-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
