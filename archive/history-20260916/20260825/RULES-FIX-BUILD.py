#!/usr/bin/env python3
"""
gates/rules.mjs and its calibration have not run since the screen it waited for was reshaped.

    python3 RULES-FIX-BUILD.py            check the anchor, change nothing
    python3 RULES-FIX-BUILD.py --apply    make the change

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


OLD = """await page.waitForSelector('#view .hero', { timeout: 15000 });"""

NEW = """/* WAIT FOR THE ROUTER, NOT FOR ONE PAGE'S MARKUP. This was
     await page.waitForSelector('#view .hero', { timeout: 15000 });
   and it is why this gate and its calibration have not run since the walkthrough shipped on
   24 August 2026. Two things were wrong with it and they compound:

     1. `#view .hero` is a property of ONE screen. Waiting on it asserts which page you landed
        on, not that you signed in - so a change to the landing screen stops the gate rather
        than reporting on it.
     2. It ran BEFORE the spotlight dismissal twelve lines below. The walkthrough opens over
        the whole page on a first sign-in, so the gate sat waiting for an element underneath
        the overlay it had not dismissed yet, timed out at 15 s, and threw. The runner saw a
        gate that printed no findings line and reported DID NOT RUN - correctly, and for six
        days nobody could tell that from a gate finding nothing.

   gates/editing.mjs and gates/render.mjs both wait on the ROUTER instead - the address stops
   saying signin - and both have been passing throughout. The comment below already says "same
   three lines as editing.mjs and render.mjs"; this is the line that was missing from that
   alignment. */
await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
await page.waitForTimeout(400);"""

sub("gates/rules.mjs", "wait on the router, so the overlay can be dismissed",
    OLD, NEW, "WAIT FOR THE ROUTER, NOT FOR ONE PAGE'S MARKUP")

sub("gates/cal_rules.mjs", "point the report case at the field the page actually renders",
    """  ['a report route cites the deck again', () => {
    const d = JSON.parse(readFileSync(JSON_R, 'utf8'));
    d.routes[1].quoteSrc = 'Compliance training, slide 37';
    writeFileSync(JSON_R, JSON.stringify(d, null, 1));
  }, /\[deck\]/],""",
    """  /* REPOINTED 25 August 2026, not retired. This case broke `d.routes[1].quoteSrc` in
     repo/modules/report.json to prove the [deck] rule fires on the REPORT surface and not only
     on the compliance one. That field is gone - the Report a Concern page was rebuilt as one
     form with two owners and no picker, and report.json now has no `routes` array and no
     `quoteSrc` anywhere in any module. So the case threw TypeError at the destructure, before
     its first assertion, and took the whole calibration with it: gates/cal_rules.mjs has been
     reported DID NOT RUN alongside the gate it calibrates.

     `openDoorQuote` is the quotation the rebuilt page still renders, so it is the same
     assertion on the same surface with the field it moved to. Verified by hand before this
     edit: putting a slide citation in it produces
       P1 [deck] the page cites the internal deck on #/module/report - "slide 37"
     which is the finding this case has always required. */
  ['a report route cites the deck again', () => {
    const d = JSON.parse(readFileSync(JSON_R, 'utf8'));
    d.openDoorQuote = 'Compliance training, slide 37';
    writeFileSync(JSON_R, JSON.stringify(d, null, 1));
  }, /\[deck\]/],""",
    "REPOINTED 25 August 2026, not retired")

sub("gates/cal_rules.mjs", "the fold-label break was a silent no-op; repoint and guard it",
    """  ['a fold label describes its content again', () => {
    const s = readFileSync(JS, 'utf8').replace('<summary>What the policy says</summary>', '<summary>The exact wording</summary>');
    writeFileSync(JS, s);
  }, /\[label\]/],""",
    """  /* REPOINTED 25 August 2026. This broke the literal `<summary>What the policy says</summary>`
     in app.js. Every fold label goes through edb() now, so that literal is gone and the
     replace() was a SILENT NO-OP - the break did not apply, the gate stayed quiet, and the case
     reported MISSED for a reason that had nothing to do with the gate. That is the cal_spacing
     failure this project already paid for once: recorded 3/3, actually 2/3.
     The rule is /the exact wording|the form's own list|what it takes/, so the break now puts a
     describing label into a fold that the walked training route actually renders. Guarded, so a
     future rename fails loudly the way case 5 below does rather than reporting a false MISSED. */
  ['a fold label describes its content again', () => {
    const s = readFileSync(JS, 'utf8');
    const out = s.replace('edb("app:training:show-me-how", "View Instructions")',
                          'edb("app:training:show-me-how", "The exact wording")');
    if (out === s) throw new Error('calibration target string not found - the break did not apply');
    writeFileSync(JS, out);
  }, /\[label\]/],""",
    "REPOINTED 25 August 2026. This broke the literal")

sub("gates/cal_rules.mjs", "the requirement break names a line that has been rewritten",
    """    s = s.replace('var selfTick = canMark && !walkable;', 'var selfTick = false; /* CAL */');""",
    """    /* REPOINTED 25 August 2026. The anchor was `var selfTick = canMark && !walkable;`; the
       line now reads `var selfTick = !!canMark && !walkable && !reqDerivedElsewhere(r);`. The
       guard below caught it properly - it threw rather than reporting a false MISSED - which is
       why this one was found immediately and the fold-label case above was not. */
    s = s.replace('var selfTick = !!canMark && !walkable && !reqDerivedElsewhere(r);', 'var selfTick = false; /* CAL */');""",
    "REPOINTED 25 August 2026. The anchor was `var selfTick")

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
