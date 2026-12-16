#!/usr/bin/env python3
"""
FIX1-BUILD.py — remove the Start of Year side card from #/admin.

Run from the package root:   python3 FIX1-BUILD.py [--check]

Ruled 26 August, after the Start of Year push: the muted card under the five section cards is
to go. Start of Year's only presence on the dashboard is its own card in Maintenance, with the
shield and the sparkle. No smaller version of the bar survives — that is the point of the ruling
and not a detail of it.

WHAT GOES, and the list was taken by grepping rather than from the brief:
  · admYearCard()                          the renderer, and its whole comment block
  · admYearCard();                         its one call site, in the admin shell
  · <div class="adm-yearcard" id="adm-yearcard" …>   the host it wrote into
  · .adm-cards .adm-yearcard:empty         and .adm-cards .adm-yearcard, in intranet.css
  · app:admin:ysNudge                      the only string it drew, and nothing else drew it

TWO THINGS THE BRIEF DID NOT NAME and the grep did.
  1. A comment in adminPeople() still describes the card as the current design and names
     `admYearCardHtml()`, which has never existed anywhere in this tree — SOY-SPEC.md carried the
     same phantom and was corrected on 26 August. Left alone it would send the next reader
     looking for two functions, one deleted and one imaginary.
  2. key-aliases.js's own SOY-6 header says the count that survives the checklist "is on the
     Admin side card, under app:admin:ysNudge". That stops being true here, so the sentence is
     corrected in the same commit rather than left to rot.

THE KEY. `app:admin:ysNudge` is RETIRED, not renamed: nothing replaces the card, so there is no
successor key for an alias row to point at. key-aliases.js cannot express a deletion — rule 1 is
append-only and rule 3 is one old key, one new key — so it is recorded by name in that file's
header with the date, exactly the way the five Start of Year orphans are recorded. An override
saved on it is still in the store and still in the edit log; it simply has nowhere to paint.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CSS = os.path.join(ROOT, "repo/assets/css/intranet.css")
ALIASES = os.path.join(ROOT, "repo/assets/js/key-aliases.js")
CHECK = "--check" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

def cut(path, label, start, end, new):
    """Replace from `start` up to (not including) `end`. Both must appear exactly once, in
    order. All-or-nothing like edit(); it just spares a 23-line literal for a deletion."""
    edits.append((path, label, ("CUT", start, end), new))

# ---------------------------------------------------------------- the call
edit(APP, "app.js - the call site in the admin shell",
     "    admShellFill();\n    admYearCard();\n",
     "    admShellFill();\n")

# ---------------------------------------------------------------- the host
edit(APP, "app.js - the host element it wrote into",
     '          \'<div class="adm-yearcard" id="adm-yearcard" data-nostamp></div>\' +\n',
     "")

# ---------------------------------------------------------------- the renderer
cut(APP, "app.js - admYearCard() and its comment block",
    "  /* THE MUTED CARD UNDER THE SECTIONS.",
    "  /* Everything the pane renderer wrote as a sibling",
    "  /* THE START OF YEAR SIDE CARD WAS HERE, and it was removed on 26 August 2026, the day\n"
    "     after Start of Year shipped. Ruled: the screen has its own card in Maintenance, with the\n"
    "     shield and the sparkle, and one job does not need two doors on the same page. The muted\n"
    "     card, its host div, its two rules in intranet.css and the string it drew\n"
    "     (`app:admin:ysNudge`) all went together; the string is recorded as retired in\n"
    "     repo/assets/js/key-aliases.js, which cannot express a deletion. */\n\n")

# ---------------------------------------------------------------- the CSS
edit(CSS, "intranet.css - the two rules, including the :empty collapse",
     ".adm-cards .adm-yearcard:empty{display:none}\n"
     ".adm-cards .adm-yearcard{margin-top:var(--adm-rowgap)}\n",
     "")

# ---------------------------------------------------------------- the muted card's own rules
# FOUND BY RE-READING, not by the brief, and it is the same defect the rest of this commit is
# about: a removal done partially. `adm-sidecard-muted` was worn by ONE element on this site —
# the anchor admYearCard() wrote — so with that gone nothing emits the class and these four
# rules are dead, along with a comment block describing a `:empty` collapse whose rules this
# commit already deleted. Left alone they would be the next reader's evidence that the card is
# still a thing.
cut(CSS, "intranet.css - the muted card's own four rules and their comment",
    "/* THE MUTED CARD UNDER THE SECTIONS \u2014 the start-of-year job, until it becomes a wizard.",
    "/* AN ICON IN AN ADMIN HEADING SITS ON THE HEADING'S OWN LINE.",
    "/* THE MUTED CARD'S RULES WERE HERE. `adm-sidecard-muted` was worn by exactly one element on\n"
    "   this site - the anchor admYearCard() wrote into the side rail - and both went on\n"
    "   26 August 2026 when the Start of Year side card was removed. Nothing emits the class now,\n"
    "   so the four rules and the note about the `:empty` collapse went with it. The five section\n"
    "   cards keep .adm-sidecard, which is a different class and is untouched. */\n\n"
    )

# ---------------------------------------------------------------- the stale comment
edit(APP, "app.js - the comment in adminPeople() that still describes the card",
     "       It is a muted side card under the five sections now — admYearCardHtml() and admYearCard(),\n"
     "       below the shell. Same audience (super admin only), same condition (only while steps\n"
     "       remain), same address. Wh",
     "       IT IS NOTHING ON THIS PAGE NOW. The bar became a muted side card under the five\n"
     "       sections on 18 August, and that card was removed on 26 August 2026, the day after\n"
     "       Start of Year shipped: the screen has its own card in Maintenance and one job does not\n"
     "       need two doors. (The card was drawn by admYearCard(). `admYearCardHtml()`, which this\n"
     "       comment used to name beside it, never existed anywhere in this tree — SOY-SPEC.md\n"
     "       carried the same phantom and was corrected the same day.) Wh")

# ---------------------------------------------------------------- the key record
edit(ALIASES, "key-aliases.js - record app:admin:ysNudge as retired, and correct the SOY-6 note",
     "     app:yearsetup:left    \"{n} of {total} Steps Remaining for {year}.\" - the count line\n"
     "                           above the checklist. The new screen has no count line; the number\n"
     "                           that survives is on the Admin side card, under app:admin:ysNudge,\n"
     "                           which is not a rename of this one and carries different words.\n",
     "     app:yearsetup:left    \"{n} of {total} Steps Remaining for {year}.\" - the count line\n"
     "                           above the checklist. The new screen has no count line. It briefly\n"
     "                           had a descendant on the Admin side card; see the 26 August entry\n"
     "                           below, which removed that too.\n")

edit(ALIASES, "key-aliases.js - the ysNudge record",
     "   A FOURTH WAS NAMED IN THE QUEUE AND IS NOT HERE.",
     "   ==========================================================================================\n"
     "   THE ADMIN SIDE CARD, 26 AUGUST 2026 - ONE MORE WITH NO SUCCESSOR\n"
     "   ==========================================================================================\n"
     "   The day after Start of Year shipped, the muted card under the five section cards on\n"
     "   #/admin was removed: the screen has its own card in Maintenance, with the shield and the\n"
     "   sparkle, and one job does not need two doors on the same page.\n"
     "\n"
     "     app:admin:ysNudge     \"Start of Year: {n} of {total} Areas Remaining\" - the only string\n"
     "                           that card ever drew, and nothing else drew it. RETIRED, not\n"
     "                           renamed: nothing replaces the card, so there is no successor key\n"
     "                           for a row to point at. An override saved on it is still in the\n"
     "                           store and still in the edit log; it simply has nowhere to paint.\n"
     "\n"
     "   A FOURTH WAS NAMED IN THE QUEUE AND IS NOT HERE.")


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
            i, j = text.count(a), text.count(b)
            if i != 1 or j != 1:
                problems.append("ANCHOR x%d/x%d %s\n              in %s"
                                % (i, j, label, os.path.relpath(path, ROOT)))
                continue
            s = text.index(a); e = text.index(b, s)
            if e < s:
                problems.append("ANCHORS OUT OF ORDER  " + label); continue
            files[path] = text[:s] + new + text[e:]
            continue
        n = text.count(old)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = text.replace(old, new, 1)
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
    print("\n  Fix 1 applied. THIS DELETES — `git checkout --` the files above is how it is undone.\n"
          "  Next:  node ops/build_public.mjs   then   node FIX1-VERIFY.mjs\n")

run()
