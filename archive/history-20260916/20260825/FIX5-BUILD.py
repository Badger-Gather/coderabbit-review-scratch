#!/usr/bin/env python3
"""
FIX5-BUILD.py — adminImportContacts reads the contacts store as an object; it is a bare array.
So its review says every existing contact is NEW and that nothing would be removed.

Run from the package root:   python3 FIX5-BUILD.py [--check] [--revert]

NOT IN THE BRIEF. Found by seeding two contacts on a live database, applying a header-only sheet,
and reading the numbers that came back:

    preview of the empty sheet -> ok: true  created 0  updated 0  unchanged 0  removed 0

`removed 0`, with two contacts in the store and none in the sheet. It should have said two.

THE CAUSE, and it is the fix document's own closing thesis arriving in a fourth place. The kv
store and the module file that shadows it have DIFFERENT SHAPES under the same name:

    repo/modules/contacts.json   { "contacts": [ … ] }        an object
    kvSet("contacts_list", clean)                             a bare ARRAY

adminSaveContacts writes the array; the `contacts` action hands it back as
`{ contacts: <array> }`; and adminImportContacts, which I wrote in SOY-4, did

    const cur = (await kvGet("contacts_list", null)) || { contacts: [] };
    const before = new Map((cur.contacts || []).map(…));

`cur` IS the array, so `cur.contacts` is undefined, so `before` is always empty. Every existing
contact then falls down the `if (!was) { created++; return; }` branch, and `removed` — which
counts stored contacts absent from the sheet — is computed from that same empty list and is
therefore always nought.

WHY IT MATTERS MORE THAN A WRONG NUMBER. adminSaveContacts REPLACES the whole list. So a director
who downloads the file, deletes some rows and uploads it back is deleting those contacts — and
the review told them "0 removed". The count that would have warned them was the one that could
not work. Nothing is destroyed by this commit's absence, because the write is the same either
way, but the review lied about a deletion, which is the one thing a review is for.

BOTH HALVES. The Mock has the identical mistake in the identical place — `s.contacts` is set to
the array by its own adminSaveContacts and read as `(s.contacts && s.contacts.contacts)`.

THE CLIENT IS NOT WRONG AND IS NOT CHANGED. soyRowsFor reads `(DATA.contacts || {}).contacts`,
and DATA.contacts genuinely is the module-file shape. Same name, two shapes, and each side was
right about its own.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CONTENT = os.path.join(ROOT, "netlify/actions/content.mjs")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ------------------------------------------------------------------ the server
edit(CONTENT, "content.mjs - read contacts_list as the array it is",
     '      const cur = (await kvGet("contacts_list", null)) || { contacts: [] };\n'
     '      const before = new Map((cur.contacts || []).map((c) => [String(c.id || ""), c]));\n',
     '      /* FIX 5, 26 August 2026 - THE STORE IS A BARE ARRAY. adminSaveContacts writes\n'
     '         `kvSet("contacts_list", clean)` where clean is the array itself, while\n'
     '         repo/modules/contacts.json - the file that shadows it on the client - is\n'
     '         `{ contacts: [ … ] }`. Reading `.contacts` off the array gave undefined, so every\n'
     '         stored contact looked new and `removed` was always nought. Since adminSaveContacts\n'
     '         REPLACES the list, that is the count that should have warned a director who deleted\n'
     '         rows from the sheet. Both shapes are accepted here because both exist in the wild:\n'
     '         an array from the store, an object from anything that hands over the module file. */\n'
     '      const stored = await kvGet("contacts_list", null);\n'
     '      const curList = Array.isArray(stored) ? stored\n'
     '                    : (stored && Array.isArray(stored.contacts) ? stored.contacts : []);\n'
     '      const before = new Map(curList.map((c) => [String(c.id || ""), c]));\n')

edit(CONTENT, "content.mjs - and count what would be removed off the same list",
     '      const removed = (cur.contacts || [])\n'
     '        .filter((c) => !contacts.some((x) => x.id && x.id === String(c.id || ""))).length;\n',
     '      const removed = curList\n'
     '        .filter((c) => !contacts.some((x) => x.id && x.id === String(c.id || ""))).length;\n')

# ------------------------------------------------------------------ kind, as the save stores it
# adminSaveContacts decides `kind` with ONE line — `kind: c.kind === "external" ? "external" : ""`
# — so every other value becomes "". Comparing the raw cell against the stored value reported any
# row carrying another kind as UPDATED for ever, because applying it writes "" again and changes
# nothing. A count that can never reach zero is a count a director learns to ignore. The rule is
# mirrored rather than re-decided, and it is named here so the mirror is findable from either end.
edit(CONTENT, "content.mjs - normalise kind before comparing, the way the save stores it",
     '        const same = ["need", "area", "url", "urlLabel", "tone", "role", "kind"]\n'
     '            .every((k) => String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]))\n'
     '          && (was.match || []).join("|") === one.match.join("|");\n',
     '        /* FIX 5 - a deliberate mirror of adminSaveContacts\'s own line, which is the only\n'
     '           place `kind` is decided: anything that is not "external" is stored as "". */\n'
     '        const asStored = (k) => (String(k || "") === "external" ? "external" : "");\n'
     '        const same = ["need", "area", "url", "urlLabel", "tone", "role"]\n'
     '            .every((k) => String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]))\n'
     '          && asStored(was.kind) === asStored(one.kind)\n'
     '          && (was.match || []).join("|") === one.match.join("|");\n')

edit(APP, "app.js - the Mock mirrors it too",
     '            var same = ["need", "area", "url", "urlLabel", "tone", "role", "kind"].every(function (k) {\n'
     '              return String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]);\n'
     '            }) && (was.match || []).join("|") === one.match.join("|");\n',
     '            /* FIX 5 - the same mirror as the server half. See the note there. */\n'
     '            var asStored = function (k) { return String(k || "") === "external" ? "external" : ""; };\n'
     '            var same = ["need", "area", "url", "urlLabel", "tone", "role"].every(function (k) {\n'
     '              return String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]);\n'
     '            }) && asStored(was.kind) === asStored(one.kind)\n'
     '              && (was.match || []).join("|") === one.match.join("|");\n')

# ------------------------------------------------------------------ the Mock
edit(APP, "app.js - the Mock has the identical mistake in the identical place",
     "          var cur = (s.contacts && s.contacts.contacts) || [];\n",
     "          /* FIX 5 - same as the server half: s.contacts IS the array, set by the Mock's own\n"
     "             adminSaveContacts. Reading `.contacts` off it gave undefined and `removed` was\n"
     "             always nought. Both shapes accepted, for the same reason. */\n"
     "          var cur = Array.isArray(s.contacts) ? s.contacts\n"
     "                  : ((s.contacts && s.contacts.contacts) || []);\n")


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
    print("\n  Fix 5 %s. Next:  node ops/build_public.mjs   then   node FIX5-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
