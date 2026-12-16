#!/usr/bin/env python3
"""
AUG25-SELFNOTE-BUILD.py — two lines come off the member's training row.

His instruction: remove ". Confirm this once you have finished it."

"Self-reported." is the label. The sentence after it was helper text under a control — the
thing bss-intranet-copy rule 0 exists to stop — and it also told the reader to do the exact
thing the tick beside it already is.

  python3 AUG25-SELFNOTE-BUILD.py --apply
  python3 AUG25-SELFNOTE-BUILD.py --revert --apply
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
 'edb("app:reqRow:this-one-is-self-reported", "Self-reported. Confirm this once you have finished it.")',
 'edb("app:reqRow:this-one-is-self-reported", "Self-reported.")',
 "app.js — the self-reported note is a label, not an instruction")

edit("repo/assets/js/app.js",
 '      (function () {\n        /* No due line at all rather than an empty one — item 15, the wrapper goes with the\n           words. "assigned individually" is a fact about the requirement and not about its\n           deadline, so it still shows on a finished row, on its own. */\n        var d = dueLabel(due, r.done);\n        var ind = r.individual ? edt("app:reqRow:assigned-to-you-individually", " · assigned individually") : "";\n        if (!d && !ind) return "";\n        return \'<p class="req-due" data-nostamp>\' + esc(d) + (d ? ind : ind.replace(/^\\s*·\\s*/, "")) + "</p>";\n      })() +\n',
 '      (function () {\n        /* No due line at all rather than an empty one — item 15, the wrapper goes with the\n           words.\n           " · assigned individually" WAS APPENDED HERE and is gone, 25 August 2026, on his\n           instruction. It answered a question the member reading this page had not asked: how\n           they came to owe the item changes nothing about what they now have to do, and it was\n           the only thing on the row that described the ROSTER rather than the work. A director\n           still sees it, in the words that make the distinction useful — "Assigned individually"\n           against "Assigned by role" — on the person\'s own page in refreshPersonPlan(). The flag\n           itself is untouched; only this one line stopped printing it. */\n        var d = dueLabel(due, r.done);\n        if (!d) return "";\n        return \'<p class="req-due" data-nostamp>\' + esc(d) + "</p>";\n      })() +\n',
 "app.js — the member's row stops saying how it came to be assigned")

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
