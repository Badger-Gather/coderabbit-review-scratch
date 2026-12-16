#!/usr/bin/env python3
"""
gates/quiz.mjs has tested no BEHAVIOUR since the walkthrough shipped. Same cause as gates/rules.mjs.

    python3 QUIZ-FIX-BUILD.py                    check every anchor, change nothing
    python3 QUIZ-FIX-BUILD.py --apply            make the changes
    python3 QUIZ-FIX-BUILD.py --revert --apply   take them back out again

Idempotent. Every anchor must match exactly once or nothing is written.

WHAT WAS MEASURED, 25 August 2026
  gates/cal_quiz.mjs reports 3 of 7 - measured twice, on an idle machine, on both trees.
  All seven breaks were checked against their files first: every one of them applies, so this
  is NOT the cal_spacing failure where a break silently does nothing. Cases 4, 5 and 6 are the
  three that fire and they are exactly the three that read JSON. Cases 1, 2, 3 and 7 are exactly
  the four that need a BROWSER.

  Running the gate on a clean tree says why in one line:

      P1 [threw] the gate threw before finishing
      TimeoutError: elementHandle.click: Timeout 30000ms exceeded

  and a probe says what was on top of the element it was clicking:

      what is on top of the last .step-dot:  DIV#spot-ov.popup-ov spot-ov

  THE WALKTHROUGH OVERLAY. It opens over the whole page on a first sign-in and intercepts every
  click. This gate signs in, sleeps 1.2 s, and starts clicking. Playwright waited 30 s for an
  element under the overlay to become clickable, threw, and the entire behaviour half - the leak
  check, the label check, the wrong-copy check and the whole skills-guide section - never ran.

  gates/rules.mjs died of this exact thing and was fixed on 25 August; the three lines it now
  uses are copied here verbatim, because a second way of doing the same thing is how they drift.
  Proved before writing this: with those three lines, ONE click reaches [data-quizbox] and the
  page has a .qz with 16 .qz-opt in it.

  THE SECOND EDIT MATTERS AS MUCH AS THE FIRST. A blocked click threw out of the whole gate, so
  the four assertions after it went missing and the gate still printed six findings from the data
  half - which reads as a gate that ran. Bounded and caught, a blocked click now falls through to
  the `unreachable` finding that was already written for this and never reachable.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY = "--apply" in sys.argv
REVERT = "--revert" in sys.argv
edits, problems, pending = [], [], {}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


PAIRS = []


def sub(rel, label, old, new, done_probe):
    """Record one edit. Nothing is touched until run_all() below.

    THE REVERT IS NOT A COURTESY, IT IS HOW THIS WAS VERIFIED. Proving a change did not
    disturb the other round-trip flows means running them on a tree WITHOUT the change, and the
    tree being edited here is a tarball extract with no git in it. Reversing the same literal
    pairs is the measurement, and it stays in the file so the next person can take the change
    back out on a machine where `git checkout` is not available either."""
    PAIRS.append((rel, label, old, new, done_probe))


def _apply(rel, label, old, new, done_probe):
    src = pending.get(rel, read(rel))
    if REVERT:
        if done_probe not in src:
            edits.append((rel, label, "not applied"))
            return
        n = src.count(new)
        if n != 1:
            problems.append(f"{rel} - {label} - REVERT anchor matched {n} times, expected exactly 1")
            return
        pending[rel] = src.replace(new, old, 1)
        edits.append((rel, label, "reverted" if APPLY else "would revert"))
        return
    if done_probe in src:
        edits.append((rel, label, "already done"))
        return
    n = src.count(old)
    if n != 1:
        problems.append(f"{rel} - {label} - anchor matched {n} times, expected exactly 1")
        return
    pending[rel] = src.replace(old, new, 1)
    edits.append((rel, label, "will change" if not APPLY else "changed"))


sub("gates/quiz.mjs", "wait on the router, then dismiss the walkthrough",
    """  await page.click('#btn-signin');
  await page.waitForTimeout(1200);""",
    """  await page.click('#btn-signin');
  /* THE WALKTHROUGH SITS ON TOP OF THIS GATE, AND HAS SINCE 24 AUGUST 2026.
     This was `await page.waitForTimeout(1200)` and nothing else. Two things were wrong with it
     and they compound, exactly as they did in gates/rules.mjs:

       1. A flat sleep is not a signal. On a slow machine 1.2 s is not enough and on a fast one
          it is 1.2 s of nothing; either way it asserts NOTHING about whether the sign-in landed.
       2. The walkthrough opens over the whole page on a first sign-in and its overlay
          intercepts every click. The dot loop twelve lines below then clicked at an element
          underneath #spot-ov, Playwright waited its full 30 s for that element to become
          clickable, and threw.

     The throw is why this was invisible. It happened inside the try, so the gate still printed
     the six findings its DATA half had already collected and looked like a gate that ran - while
     the leak check, the marking check, the retry check, the wrong-copy check, the label check and
     the entire skills-guide section had not executed at all. gates/cal_quiz.mjs said so, in the
     only way it could: 3 of 7 cases fired, and the four that missed are exactly the four that
     need a browser.

     Same three lines as gates/rules.mjs, gates/editing.mjs and gates/render.mjs, copied
     verbatim rather than rewritten - a second way of doing the same thing is how the four
     copies drift apart. Wait for the ROUTER, not for one screen's markup: `#view .hero` is a
     property of one page, so waiting on it asserts which page you landed on. */
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }""",
    "THE WALKTHROUGH SITS ON TOP OF THIS GATE")

sub("gates/quiz.mjs", "a blocked click reports itself instead of killing the gate",
    """    const dots = await page.$$('.step-dot');
    if (!dots.length) break;
    await dots[dots.length - 1].click();
    await page.waitForTimeout(150);""",
    """    const dots = await page.$$('.step-dot');
    if (!dots.length) break;
    /* BOUNDED AND CAUGHT, SO A BLOCKED CLICK IS A FINDING AND NOT A DEAD GATE.
       This was a bare .click(). Playwright's default is 30 s and a throw, which took the whole
       behaviour half with it and left a gate that printed findings from its data half and read
       as healthy. The dismissal above is the fix for the overlay that is there TODAY; this is
       the fix for the next thing that covers this control, whatever it turns out to be.
       8 s because a dot that has not become clickable in eight is not going to. */
    const hit = await dots[dots.length - 1].click({ timeout: 8000 }).then(() => true).catch(() => false);
    if (!hit) {
      find('P1', 'blocked', 'a step dot could not be clicked — something is covering the module controls',
        await page.evaluate(() => {
          const d = [...document.querySelectorAll('.step-dot')].pop();
          if (!d) return '(no dot)';
          const r = d.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return el ? (el.tagName + '#' + el.id + '.' + el.className).slice(0, 90) : '(nothing on top)';
        }));
      break;
    }
    await page.waitForTimeout(150);""",
    "BOUNDED AND CAUGHT, SO A BLOCKED CLICK IS A FINDING")

sub("gates/cal_quiz.mjs", "the calibration says which half of it needs a browser",
    """   Cases 1, 2 and 7 touch the built page, so they refold before running. That is slow and it
   is the point: a behaviour assertion that reads the source instead of the render is not a
   behaviour assertion.""",
    """   Cases 1, 2 and 7 touch the built page, so they refold before running. That is slow and it
   is the point: a behaviour assertion that reads the source instead of the render is not a
   behaviour assertion.

   CASES 1, 2, 3 AND 7 NEED A BROWSER; 4, 5 AND 6 READ JSON. Worth knowing which is which,
   because on 25 August 2026 this file reported 3 of 7 and the three that fired were exactly the
   three that read JSON. Every one of the seven breaks was checked against its file and all seven
   applied, so it was not a break that silently did nothing - it was the gate, which had been
   throwing on a click under the walkthrough overlay since 24 August and testing no behaviour at
   all. If this ever again reports exactly 4, 5 and 6, look at gates/quiz.mjs before looking at
   the cases: that split is the signature of a dead behaviour half.""",
    "CASES 1, 2, 3 AND 7 NEED A BROWSER")

# EDITS COME BACK OUT IN THE ORDER THEY WENT IN, REVERSED. Two of these edits build on the
# text an earlier one produced - the case-5 anchor only carries its trailing comma once the
# case-6/7 edit has added the cases after it. Reverting in forward order takes that comma away
# first and then cannot find the anchor, which is exactly what happened on the first revert run:
# "REVERT anchor matched 0 times". An ordered edit list is undone from the end.
for _p in (reversed(PAIRS) if REVERT else PAIRS):
    _apply(*_p)

w = max(len(r) for r, _, _ in edits) if edits else 10
print()
for rel, label, state in edits:
    print(f"  {rel:<{w}}  {state:<14} {label}")
print()
if problems:
    print("PROBLEMS - nothing was written:")
    for p in problems:
        print("   " + p)
    sys.exit(1)
if not APPLY:
    verb = "would be reverted in" if REVERT else "would change across"
    tail = " --revert --apply" if REVERT else " --apply"
    print(f"  {len(pending)} file(s) {verb} {len(edits)} edits. Re-run with{tail}.")
    sys.exit(0)
for rel, text in pending.items():
    with open(os.path.join(ROOT, rel), "w", encoding="utf-8") as f:
        f.write(text)
print(f"  {len(pending)} file(s) written.")
