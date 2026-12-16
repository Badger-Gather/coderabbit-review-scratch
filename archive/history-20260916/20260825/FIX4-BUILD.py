#!/usr/bin/env python3
"""
FIX4-BUILD.py — the Badger SPILL links sometimes do not appear.

Run from the package root:   python3 FIX4-BUILD.py [--check] [--revert]

THE BRIEF HAS THE SYMPTOM RIGHT AND THE MECHANISM WRONG, and the difference decides the fix.

It says: "the rejection handler is an empty function. A fetch that fails or is slow leaves the
placeholder empty forever, with nothing logged and no retry."

That handler never runs. ensureData() NEVER REJECTS — its own comment in warmRouteData says so
and every failure path returns a RESOLVED false:

    GATE_PENDING[id] = loadJSON(ex.path).then(function (d) {
      delete GATE_PENDING[id]; ex.set(d); return true;
    }, function () { delete GATE_PENDING[id]; return false; });

So on a failed fetch the SUCCESS handler runs, with `false` it ignores, and calls dpLinkPaint
anyway. dpLinkPaint asks dpLinkList for html, gets "" because there is no registry, and then:

    if (!html) {
      var card = box.closest(".card");
      if (card && card.id === "home-spill") card.remove(); else box.remove();

THE SLOT IS REMOVED. Not an empty placeholder for ever — the Forms and Tools links section
vanishes from the page. That is what "sometimes the links aren't showing up" actually is, and it
is why it looks intermittent: it happens exactly when the registry is not already in memory AND
the fetch for it fails or is slow enough to lose the race.

AND TWO THINGS IN THE BRIEF'S OWN ACCOUNT ARE WRONG, both checked rather than taken:
  · "it removes the WHOLE SPILL card" — it does not, and it cannot. NOTHING IN THIS TREE HAS
    id="home-spill". The only occurrence of that string anywhere is the comparison itself, so
    `card.remove()` is a dead branch and `box.remove()` is the one that runs. The section goes;
    the card stays. The dead branch is left where it is rather than tidied away in a fix commit,
    but it is worth somebody's attention.
  · this is not on Home. dpLinkSlot has exactly ONE call site — renderAreaSpill — so everything
    here happens on the Badger SPILL directorate page at #/area/spill, in its right-hand rail.

A failed fetch and a genuinely empty registry are the same outcome on screen today, and one of
them is a bug. So:

  · the resolved value is READ. `false` means the registry could not be read, and that is not
    the same fact as "there are no links".
  · ONE RETRY, and it is free: ensureData deletes GATE_PENDING on settle, so a second call
    really does re-fetch rather than handing back the same failed promise.
  · A CARD IS NEVER REMOVED BECAUSE A FETCH FAILED. If the registry cannot be read after the
    retry, the slot is left alone and the card keeps its other content. Only a registry that was
    READ and genuinely holds nothing removes the card, which is what that rule was written for.
  · the failure is no longer swallowed. It is not LOGGED either — `console.*` in shipped JS is a
    P0 that ops/build_public.mjs refuses to publish over, and it caught exactly that on the first
    attempt at this fix. It is handled instead, and handled visibly: the card survives with its
    other content rather than vanishing, and the next route through the slot tries again.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

edit(APP, "app.js - dpLinkPaint distinguishes 'no links' from 'could not be read'",
     "  function dpLinkPaint(id, opts) {\n"
     "    var box = document.getElementById(\"dp-links-\" + id);\n"
     "    if (!box) return;\n"
     "    var html = dpLinkList(id, opts);\n"
     "    /* NOTHING TO SHOW MEANS THE CARD GOES, not an empty heading. A card that is drawn and\n"
     "       then never filled is the \"reads as unfinished\" failure with a loading spinner on it. */\n"
     "    if (!html) {\n"
     "      var card = box.closest(\".card\");\n"
     "      if (card && card.id === \"home-spill\") card.remove(); else box.remove();\n"
     "      return;\n"
     "    }\n"
     "    box.outerHTML = html;\n"
     "  }\n",
     "  /* FIX 4, 26 August 2026 - `readable` is the whole of it. This used to be called whether or\n"
     "     not the registry had actually loaded, because ensureData() resolves false on failure\n"
     "     rather than rejecting, so the caller's success handler ran regardless. With no registry\n"
     "     dpLinkList returns \"\", and the branch below then removed the links slot - the Forms and\n"
     "     Tools section - from the Badger SPILL page.\n"
     "     A failed fetch and an empty registry were the same outcome on screen, and only one of\n"
     "     them is a fact about the data. */\n"
     "  function dpLinkPaint(id, opts, readable) {\n"
     "    var box = document.getElementById(\"dp-links-\" + id);\n"
     "    if (!box) return;\n"
     "    /* COULD NOT BE READ: leave the slot and the card exactly where they are. The card keeps\n"
     "       whatever else it holds, and a later route through here can still fill this in. */\n"
     "    if (readable === false) return;\n"
     "    var html = dpLinkList(id, opts);\n"
     "    /* NOTHING TO SHOW MEANS THE CARD GOES, not an empty heading. A card that is drawn and\n"
     "       then never filled is the \"reads as unfinished\" failure with a loading spinner on it.\n"
     "       This is now reached ONLY when the registry was read and genuinely holds nothing for\n"
     "       this id, which is what the rule was written for. */\n"
     "    if (!html) {\n"
     "      var card = box.closest(\".card\");\n"
     "      if (card && card.id === \"home-spill\") card.remove(); else box.remove();\n"
     "      return;\n"
     "    }\n"
     "    box.outerHTML = html;\n"
     "  }\n")

edit(APP, "app.js - dpLinkSlot reads the answer, retries once, and never swallows the failure",
     "  function dpLinkSlot(id, opts) {\n"
     "    if (DATA.linkRegistry || DATA.modules[\"link-registry\"]) return dpLinkList(id, opts);\n"
     "    ensureData(\"link-registry\").then(function () { dpLinkPaint(id, opts); }, function () {});\n"
     "    return '<div id=\"dp-links-' + esc(id) + '\"></div>';\n"
     "  }\n",
     "  function dpLinkSlot(id, opts) {\n"
     "    if (DATA.linkRegistry || DATA.modules[\"link-registry\"]) return dpLinkList(id, opts);\n"
     "    /* FIX 4 - THE ANSWER IS READ. ensureData resolves true or false and never rejects, so\n"
     "       the second handler here was dead code and the first ran on failure as well as on\n"
     "       success. One retry, which is free: ensureData deletes its pending entry on settle, so\n"
     "       a second call genuinely re-fetches rather than handing back the same failed promise. */\n"
     "    ensureData(\"link-registry\").then(function (ok) {\n"
     "      if (ok) { dpLinkPaint(id, opts, true); return; }\n"
     "      ensureData(\"link-registry\").then(function (ok2) {\n"
     "        if (ok2) { dpLinkPaint(id, opts, true); return; }\n"
     "        /* NOT SWALLOWED, and not logged either: `console.*` in shipped JS is a P0 that\n"
     "           ops/build_public.mjs refuses to publish over, and it caught exactly that here.\n"
     "           The answer is read, acted on, and VISIBLE - the card survives with its other\n"
     "           content instead of vanishing, and the next route through this slot tries again,\n"
     "           because ensureData clears its pending entry on settle. That is the difference\n"
     "           between a failure that is swallowed and one that is handled. */\n"
     "        dpLinkPaint(id, opts, false);\n"
     "      });\n"
     "    });\n"
     "    return '<div id=\"dp-links-' + esc(id) + '\"></div>';\n"
     "  }\n")

# The directorate-card twin has the same swallowed rejection. Same family, same one-line shape.
edit(APP, "app.js - the directorate cards' twin, same swallowed answer",
     '    ensureData("link-registry").then(paintDirCardLinks, function () {});\n',
     '    /* FIX 4 - the same swallowed answer as dpLinkSlot had. This one only repaints a card\n'
     '       rather than removing one, so a failure is cosmetic here, but it is the same shape and\n'
     '       leaving it would leave the next reader to work that out again. */\n'
     '    ensureData("link-registry").then(function (ok) { if (ok) paintDirCardLinks(); });\n')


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
    print("\n  Fix 4 %s. Next:  node ops/build_public.mjs   then   node FIX4-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
