#!/usr/bin/env python3
"""
One change to gates/ux3.mjs: stop sleeping 1.2 seconds after every navigation.

    python3 UX3-WAIT-BUILD.py            check the anchor, change nothing
    python3 UX3-WAIT-BUILD.py --apply    make the change

Idempotent. Asserts its anchor matches exactly once before writing anything.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY = "--apply" in sys.argv
edits, problems, pending = [], [], {}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def sub(rel, label, old, new, done_probe):
    src = pending.get(rel, read(rel))
    if done_probe in src:
        edits.append((rel, label, "already done"))
        return
    n = src.count(old)
    if n != 1:
        problems.append(f"{rel} - {label} - anchor matched {n} times, expected exactly 1")
        return
    pending[rel] = src.replace(old, new, 1)
    edits.append((rel, label, "will change" if not APPLY else "changed"))


OLD = """  await page.evaluate(x => { location.hash = x; }, q ? '#/module/compliance/' + q[1] : r);
  await page.waitForTimeout(q ? 900 : 1200);"""

NEW = """  const want = q ? '#/module/compliance/' + q[1] : r;
  await page.evaluate(x => { location.hash = x; }, want);
  /* WAITED FOR, NOT SLEPT THROUGH. This was `waitForTimeout(q ? 900 : 1200)` - a flat sleep on
     every navigation. This gate's own header says it walks its route list nine times, "over 330
     navigations in one page context", so the flat 1.2 s was around 400 s of pure sleep in a
     1,130 s gate: roughly a third of the longest check in the harness, spent waiting for
     something that had already happened.

     The condition is the two things the flat sleep was standing in for: the router has actually
     applied the address, and the view it repaints has something in it. Both are properties of
     the page, so a fast machine stops waiting immediately and a slow one waits as long as it
     needs - which a flat sleep gets wrong in both directions at once.

     IT DOES NOT THROW, AND THAT IS DELIBERATE. A route whose view legitimately renders nothing
     would time out here; this gate prints its findings only at the end, so an exception during
     the walk produces an EMPTY LOG, which reads exactly like "0 findings" - the failure this
     file already carries two comments about, from a crash at navigation 231 and again at 357.
     So the wait is bounded, the failure is swallowed, and the run continues; the per-navigation
     timing on stderr below is what shows a route that took the full eight seconds.

     The 120 ms after it is one settle frame, bounded and named. It is the only sleep left on
     this path and it is here because the router paints in a microtask after the hash lands. */
  await page.waitForFunction(
    x => location.hash === x && !!document.querySelector('#view') && document.querySelector('#view').children.length > 0,
    want, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(120);"""

sub("gates/ux3.mjs", "wait for the page instead of sleeping through it",
    OLD, NEW, "WAITED FOR, NOT SLEPT THROUGH. This was `waitForTimeout(q ? 900 : 1200)`")

w = max(len(r) for r, _, _ in edits)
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
    print(f"  {len(pending)} file(s) would change. Re-run with --apply.")
    sys.exit(0)
for rel, text in pending.items():
    with open(os.path.join(ROOT, rel), "w", encoding="utf-8") as f:
        f.write(text)
print(f"  {len(pending)} file(s) written.")
