#!/usr/bin/env python3
"""
AUG25-QUIZ-COPY-BUILD.py — five wrong-answer explanations stop handing over the answer.

gates/quiz.mjs reports 5 P1 `names-option` findings and 1 P2: a question's whyWrong
quotes the option that IS the answer, so one guess ends the question.

THIS IS A DEFECT AGAINST THE MODULE'S OWN STATED DESIGN, not a matter of taste.
repo/assets/js/module-skills.js renderCheck() says it in the code:

    "A wrong pick marks the wrong pick and nothing else. Revealing the correct
     option here handed the answer to anyone who guessed once, which made every
     later attempt a reading exercise. `whyWrong` carries the reasoning instead,
     and the other options stay live so the next try is a real one."

The renderer was fixed to leave the other options live. The copy was never changed
to match, so whyWrong went on naming the answer in words.

WHAT SURVIVES. whyWrong is one string shown for EVERY wrong pick, so it may only
carry what is true of all of them. The rule itself is not lost: `why` — shown when
the reader gets it right — still states it in full, and each rule appears elsewhere
in its own module (Shared Drive 6 times in `documentation`, 12 hours and strike 4
times each in `space`). Measured before rewriting, not assumed.

Spelling follows each file: compliance.json is 58:10 American, and cancelled with
two Ls, 3:0.

  python3 AUG25-QUIZ-COPY-BUILD.py --apply
  python3 AUG25-QUIZ-COPY-BUILD.py --revert --apply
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

COMP = "repo/modules/compliance.json"
GUIDE = "repo/modules/skills-guide.json"

# --- compliance/documentation q3 — named "The designated Shared Drive location" -------------
edit(COMP,
 '"whyWrong": "Incorrect. Materials created for Badger Supports are organizational records and must be stored in the designated Shared Drive location."',
 '"whyWrong": "Incorrect. Work created for Badger Supports is an organizational record with one designated home. A personal account is not it, and a directorate cannot agree a different one."',
 "compliance/documentation q3 — the destination stops being named")

# --- compliance/space q4 — named "At least 12 hours in advance" -----------------------------
edit(COMP,
 '"whyWrong": "Incorrect. Cancel an unneeded reservation at least 12 hours in advance; later cancellation still counts as a strike."',
 '"whyWrong": "Incorrect. A room nobody needs has to be released early enough for another group to book it, so an unneeded reservation is cancelled well before it starts. Cancelling late, or not cancelling at all, counts as a strike."',
 "compliance/space q4 — the deadline stops being named")

# --- skills-guide/drive-photos — named "The Badger Supports shared drive" -------------------
edit(GUIDE,
 '"whyWrong": "Files in a personal Drive or downloads folder are not reliably available to the team. Use the Badger Supports shared drive."',
 '"whyWrong": "Files kept in a personal Drive or a downloads folder are not reliably available to the rest of the team, and they leave with the person who saved them."',
 "skills-guide/drive-photos — the location stops being named")

# --- skills-guide/accessibility — named "File → Accessibility" ------------------------------
edit(GUIDE,
 '"whyWrong": "The checker is under **File \u2192 Accessibility**, not the sharing controls. It reports contrast issues and missing alt text."'.replace("\\u2192", "\u2192"),
 '"whyWrong": "Canva does have an accessibility checker. It is not in the sharing controls \u2014 those decide who can open a design, not what the design does for a screen reader."'.replace("\\u2014", "\u2014"),
 "skills-guide/accessibility — the menu path stops being named")

# --- skills-guide/eraser — named the answer AND a second option -----------------------------
edit(GUIDE,
 '"whyWrong": "Magic Eraser removes a detected object automatically. Pixel Eraser lets you control exactly which pixels are removed."',
 '"whyWrong": "Removing a whole detected object in one go is the opposite of cleaning up an edge by hand, and hand control over individual pixels is exactly what one of these tools offers."',
 "skills-guide/eraser — neither tool is named")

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
