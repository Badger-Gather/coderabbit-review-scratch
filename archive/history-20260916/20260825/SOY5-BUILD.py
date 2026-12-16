#!/usr/bin/env python3
"""
SOY5-BUILD.py — SOY-5: Apply Changes takes a restore point first, and nothing is applied
without one.

Run from the package root:   python3 SOY5-BUILD.py [--check] [--revert]

NO NEW MECHANISM. The Backup pane already snapshots every editable store together —
adminSnapshotSite, tier super, twelve stores in one version — and Start of Year calls the same
action the same way, then names the restore point in the result exactly as that pane does:
"Restore Point {v} Saved." So a director who has used Restore Points has already learned this
half of the screen.

REFUSES IF THE SNAPSHOT FAILS, and that is the whole of the slice. The importers run in
sequence AFTER the snapshot has come back ok, never beside it and never before it, so a
half-applied upload is always one click from undone. If the snapshot refuses, nothing is sent
to any importer at all and the screen says so:

    Unable to Save Changes. A restore point could not be saved.

THE TIER IS ALREADY RIGHT. adminSnapshotSite is super and the Start of Year pane is superOnly,
so the action cannot refuse halfway through an apply a director was allowed to start.

WHAT THIS SLICE DOES NOT DO, and it is worth stating rather than leaving to be discovered.
The applied marks live in SOY for the life of the screen, so "Applied {when}" is true until the
page is reloaded. Persisting them needs a store, and the only one that exists is
`yearsetup_<year>` — which SOY-2's queue item explicitly forbids reading or writing, so that the
old screen's ticks are not touched. A new key needs a new action, both halves, which is a slice
of its own and not this one. Recorded here so nobody reads the gap as an oversight.

ONE MORE THING THE SNAPSHOT COSTS, measured rather than assumed: restore points are capped at
TWELVE per kind and recordVersion prunes the oldest on every write, counting them into
`pruned`. An automatic snapshot before every apply therefore consumes a slot, and the Backup
pane already discards `r.pruned` without showing it. Twelve slots is about six apply-and-undo
cycles before the oldest hand-saved point is gone. The screen now says how many were pruned
when any were, which is the one place on this site that does.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written. If any anchor has
moved, NOTHING is written and the script names the anchor that failed.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ============================================ 1 . the apply, and the restore point before it
APPLY = r'''
  /* ===== SOY-5, 26 August 2026 - APPLY TAKES A RESTORE POINT FIRST ===========================
     The snapshot is not a courtesy here, it is the precondition: an upload writes through as
     many as six importers in sequence, and the fifth can refuse after four have written. One
     restore point taken before the first of them turns that from an afternoon of unpicking
     into one click, and it is the same restore point the Backup pane makes - the same action,
     the same twelve stores, named the same way in the result.

     NOTHING IS APPLIED WITHOUT ONE. If the snapshot refuses, no importer is called at all. */
  function soyApply() {
    var ids = soyInFile().filter(function (s) { return SOY.apply[s.id]; });
    if (!ids.length) return Promise.resolve(false);
    var btn = document.getElementById("soy-apply");
    if (btn) btn.disabled = true;
    soyErr("soy-st3", "");

    return api("adminSnapshotSite", {
      note: edt("admin:soy:restore-note", "Before Start of Year was applied")
    }).then(function (snap) {
      if (!snap || !snap.ok) {
        soyErr("soy-st3", edt("admin:soy:no-restore-point",
          "Unable to Save Changes. A restore point could not be saved."));
        soyPaint();
        return false;
      }
      SOY.restorePoint = snap.version;
      SOY.pruned = Number(snap.pruned || 0);
      /* IN SEQUENCE, NEVER IN PARALLEL. Two importers writing at once is two versions of the
         site being decided by whichever finished last, and the restore point above was taken
         for the state before all of them. */
      var done = [];
      return ids.reduce(function (chain, s) {
        return chain.then(function () {
          return api(s.action, { csv: SOY.csv[s.id], apply: true }).then(function (r) {
            done.push({ id: s.id, title: s.title, r: r });
            SOY.result[s.id] = soyCounts(r);
          }, function () {
            done.push({ id: s.id, title: s.title, r: null });
            SOY.result[s.id] = soyCounts(null);
          });
        });
      }, Promise.resolve()).then(function () {
        var bad = done.filter(function (d) { return !d.r || !d.r.ok; });
        var when = edf("admin:soy:applied-when", "{date} by {who}",
          { date: soyToday(), who: soyWho() });
        done.forEach(function (d) { if (d.r && d.r.ok) SOY.applied[d.id] = when; });
        /* THE RESTORE POINT IS NAMED WHETHER IT WENT WELL OR BADLY - it is more use after a
           refusal than after a success, and a director who has just been told something failed
           should not have to go and look for the number. */
        var point = edf("admin:soy:restore-saved", "Restore Point {v} Saved.", { v: SOY.restorePoint }) +
          (SOY.pruned ? " " + edf("admin:soy:restore-pruned",
            "The {n} oldest were removed to make room.", { n: SOY.pruned }) : "");
        if (bad.length) {
          soyErr("soy-st3", edf("admin:soy:apply-part",
            "Unable to Save Changes. {area} was refused, so it was not applied. {point}",
            { area: bad[0].title, point: point }));
        } else {
          toast(edf("admin:soy:applied-ok", "Changes Applied. {point}", { point: point }));
          SOY.downloaded = null; SOY.file = false; SOY.csv = {}; SOY.apply = {};
          yearSheets().forEach(function (s) { SOY.pick[s.id] = !SOY.applied[s.id]; });
        }
        soyPaint();
        return !bad.length;
      });
    }, function () {
      soyErr("soy-st3", edt("admin:soy:no-restore-point",
        "Unable to Save Changes. A restore point could not be saved."));
      soyPaint();
      return false;
    });
  }

  /* Who applied it, from the session this browser already holds - the same object
     myDirectorate() reads, and shownName() is the site's one answer to "what do we call them". */
  function soyWho() {
    var u = (SESSION && SESSION.user) || {};
    return shownName(u.name || u.username || "");
  }

  /* The day an area was applied, in the same words the rest of this site uses for a date. */
  function soyToday() {
    var d = new Date();
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

'''
edit(APP, "app.js - soyApply(), the snapshot first",
     "  /* ===== THE WIZARD \u2014 the SAME three steps",
     APPLY + "  /* ===== THE WIZARD \u2014 the SAME three steps")

# ============================================ 2 . wire the button
edit(APP, "app.js - wire Apply Changes",
     '    document.getElementById("soy-dl").addEventListener("click", soyDownload);\n',
     '    document.getElementById("soy-dl").addEventListener("click", soyDownload);\n'
     '    document.getElementById("soy-apply").addEventListener("click", soyApply);\n')

# ============================================ 3 . the wizard applies through the same function
edit(APP, "app.js - the wizard's Apply is the page's Apply, not a second one",
     '      apply: { label: edt("admin:soy:apply", "Apply Changes"),\n'
     '               onApply: function () { soyPaint(); } }\n',
     '      /* ONE apply, reached two ways. The wizard hands the same SOY object to the same\n'
     '         function the page\'s button calls, so a restore point is taken either way. */\n'
     '      apply: { label: edt("admin:soy:apply", "Apply Changes"),\n'
     '               onApply: function () { soyApply(); } }\n')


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
        print("\n  Either SOY-5 is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  SOY-5 %s. Next:  node ops/build_public.mjs   then   node SOY5-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
