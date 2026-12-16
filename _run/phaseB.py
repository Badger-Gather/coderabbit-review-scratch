#!/usr/bin/env python3
"""
Phase B of the 27 August port plan — the two pre-port clean-ups, and only those.

  B1  .btn is declared twice in components.css (161 and 1791, the second with the Events
      port). The second one wins on five properties by source order. Fold those winning
      values into the first declaration and delete the second, together with the four
      modifier duplicates that followed it (.btn-primary/.btn-secondary/.btn-quiet/.btn-compact).
  B2  .card is declared three times — components.css:86 (August) and intranet.css:544 and
      :2485 (older). components.css already wins on every property both older rules set
      EXCEPT `margin`, which only :2485 sets, to 0. Add margin:0 to the August rule; delete both
      older rules.
  B3  --border means a COLOUR in intranet.css (:340, `var(--line)`) and a full border in
      tokens.css (:330, `1px solid var(--line)`). tokens.css loads later and wins, and both of
      intranet.css's two `var(--border)` uses are written against the August meaning. Delete the
      older declaration; the name keeps one meaning.

Every edit is an exact-string replacement that must match exactly once. Running the script a
second time must report zero writes — that is the idempotency proof the framework asks for.
Pixel-identical by design; proved by _run/shots.mjs + _run/shotdiff.py, not asserted here.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
writes = 0
skips = 0


def edit(path, old, new, label):
    global writes, skips
    s = path.read_text(encoding='utf-8')
    n = s.count(old)
    if n == 0:
        if new in s:
            skips += 1
            print(f'  already applied  {label}')
            return
        print(f'  FAILED: {label}: old text not found in {path.name}')
        sys.exit(1)
    if n > 1:
        print(f'  FAILED: {label}: old text found {n} times in {path.name} — refusing an ambiguous edit')
        sys.exit(1)
    path.write_text(s.replace(old, new, 1), encoding='utf-8')
    writes += 1
    print(f'  wrote            {label}')


comp = CSS / 'components.css'
intr = CSS / 'intranet.css'

# ---- B1: the button ------------------------------------------------------------------------
edit(comp,
"""  display: inline-flex; align-items: center; justify-content: center; gap: var(--s2);
  min-height: var(--target-min);
  padding: var(--s2) var(--s4);
  font-family: inherit; font-size: var(--fs-sentence); font-weight: var(--fw-bold);
  line-height: var(--lh-tight);
  border: 1px solid transparent; border-radius: var(--radius-btn);
  background: transparent; color: var(--ink);
""",
"""  /* MERGED 27 August 2026 (port plan, phase B). This file declared .btn twice — here and
     again in the Events block near the foot — and the later one won on five properties by
     source order: gap --s1, padding 0 --s4, weight --fw-medium, a --border edge and a white
     ground. Those five values now live here and the duplicate is gone, so this is the ONE
     .btn. Every other value is what this block always said. */
  display: inline-flex; align-items: center; justify-content: center; gap: var(--s1);
  min-height: var(--target-min);
  padding: 0 var(--s4);
  font-family: inherit; font-size: var(--fs-sentence); font-weight: var(--fw-medium);
  line-height: var(--lh-tight);
  border: var(--border); border-radius: var(--radius-btn);
  background: var(--white); color: var(--ink);
""", 'B1 .btn base takes the five winning values')

edit(comp,
""".btn-primary   { background: var(--red); border-color: var(--red); color: var(--ink-on-brand); }
.btn-primary:hover { background: var(--red-dark); border-color: var(--red-dark); }""",
""".btn-primary   { background: var(--red); border-color: var(--red); color: var(--ink-on-brand); font-weight: var(--fw-bold); }
.btn-primary:hover { background: var(--red-dark); border-color: var(--red-dark); }""",
     'B1 .btn-primary keeps bold now the base is medium')

edit(comp,
""".btn-quiet     { background: transparent; border-color: transparent; color: var(--ink-muted); }""",
""".btn-quiet     { background: transparent; border-color: transparent; color: var(--ink-strong); }""",
     'B1 .btn-quiet ink is --ink-strong (the value the later block set)')

edit(comp,
""".btn-compact { padding: var(--s1) var(--s3); font-size: var(--fs-sentence); }""",
""".btn-compact { padding: 0 var(--s3); font-size: var(--fs-sentence); }""",
     'B1 .btn-compact padding is 0 --s3 (the value the later block set)')

edit(comp,
"""/* ====================== component: PrimaryAction =========================
   "Give the primary Events action a stronger highlight/glow." It is now the
   only filled red control on the page — one emphasised button per surface —
   and it carries a standing glow plus ONE arrival pulse. Nothing loops.
   ========================================================================== */
.btn{
  display:inline-flex;align-items:center;justify-content:center;gap:var(--s1);
  min-height:var(--target-min);padding:0 var(--s4);border-radius:var(--radius-btn);
  font-size:var(--fs-4);font-weight:var(--fw-medium);cursor:pointer;
  border:var(--border);background:var(--white);color:var(--ink);text-decoration:none;
}
.btn-primary{background:var(--red);border-color:var(--red);color:var(--ink-on-brand);font-weight:var(--fw-bold)}
.btn-primary:hover{background:var(--red-dark);border-color:var(--red-dark)}
.btn-secondary{background:var(--white);border-color:var(--charcoal);color:var(--ink);font-weight:var(--fw-medium)}
.btn-quiet{background:transparent;border-color:transparent;color:var(--ink-strong)}
.btn-quiet:hover{background:var(--surface-sunken)}
.btn-compact{min-height:var(--target-min);padding:0 var(--s3);font-size:var(--fs-4)}
/* THE ICON BUTTON, RE-ASSERTED — 19 August 2026, and this is a defect fix, not a
   style. THIS FILE DECLARES `.btn` TWICE: once at the top of the button block and
   again immediately above, and the second one re-states `padding:0 var(--s4)`,
   `border` and `background`. `.btn-icon` sits between them, so the second `.btn`
   silently undid its `padding:0` — every round pencil and every icon button on the
   site was a 44px box with 18px of padding each side, leaving 8px for a 28px disc.
   Measured on the untouched build before this change: the disc rendered 6px wide
   and the pencil inside it 4px wide by 15px tall, a vertical hairline. It is the
   same fault in both directions: a modifier written before a base rule is a
   modifier the base rule outranks.

   Written as `.btn.btn-icon` — (0,2,0) — so it beats EITHER `.btn` block whatever
   order the file ends up in, rather than depending on this line staying below that
   one. The real repair is one `.btn`; this restores the control and says where the
   duplicate is, so the merge is a separate, measurable change. */""",
"""/* ====================== component: PrimaryAction =========================
   "Give the primary Events action a stronger highlight/glow." It is now the
   only filled red control on the page — one emphasised button per surface —
   and it carries a standing glow plus ONE arrival pulse. Nothing loops.

   THE SECOND `.btn` THAT USED TO SIT HERE IS GONE — merged into the one at the
   top of the button block on 27 August 2026 (port plan, phase B), together with
   the .btn-primary / .btn-secondary / .btn-quiet / .btn-compact restatements
   that followed it. The glow below is the modifier that was always the point.
   ========================================================================== */
/* THE ICON BUTTON, RE-ASSERTED — 19 August 2026, and this is a defect fix, not a
   style. This file used to declare `.btn` twice, and the second one re-stated
   `padding:0 var(--s4)`, `border` and `background` after `.btn-icon`, so it
   silently undid `padding:0` — every round pencil and every icon button on the
   site was a 44px box with 18px of padding each side, leaving 8px for a 28px disc.
   Measured on the untouched build before this change: the disc rendered 6px wide
   and the pencil inside it 4px wide by 15px tall, a vertical hairline.

   Written as `.btn.btn-icon` — (0,2,0) — so it beats a `.btn` block whatever
   order the file ends up in. The duplicate it defended against was merged away on
   27 August 2026; this stays as belt and braces until the cleanup phase proves the
   plain `.btn-icon` above carries the control on its own. */""",
     'B1 delete the second .btn block and its four modifier duplicates')

# ---- B2: the card --------------------------------------------------------------------------
edit(comp,
"""  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: var(--pad-card);
}
.card > :last-child { margin-bottom: 0; }""",
"""  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: var(--pad-card);
  /* margin:0 came from the older sheet's second .card rule, the one property of the
     three declarations this one did not already win. Merged 27 August 2026 (phase B);
     intranet.css no longer declares .card at all. The space BETWEEN cards is the
     section flow's, never a card's own margin. */
  margin: 0;
}
.card > :last-child { margin-bottom: 0; }""",
     'B2 .card in components.css takes margin:0')

edit(intr,
"""/* Cards */
.card{background:var(--white);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:var(--s4) var(--s4) var(--s3);margin:0 0 var(--s3)}
.grid{""",
"""/* Cards. The base .card rule that opened this block was merged into components.css's
   on 27 August 2026 (port plan, phase B) — that sheet loads later and already won every
   property it set. One card, declared once. */
.grid{""",
     'B2 delete the first older .card rule (intranet.css:544)')

edit(intr,
""".card{padding:var(--s4) var(--s5) var(--s3);margin:0}
.grid{gap:var(--s3)}""",
"""/* .card{padding;margin:0} used to sit here. Its margin:0 moved to components.css's .card
   on 27 August 2026 (phase B); its padding had already lost to that sheet's --pad-card. */
.grid{gap:var(--s3)}""",
     'B2 delete the second older .card rule (intranet.css:2485)')

# ---- B3: the border name -------------------------------------------------------------------
edit(intr,
"""  --text-on-accent:    var(--white);
  --border:            var(--line);
  --accent:            var(--red);""",
"""  --text-on-accent:    var(--white);
  /* --border WAS DECLARED HERE AS A COLOUR (var(--line)) and in tokens.css as a full border
     (1px solid var(--line)). One name, two kinds of thing; tokens.css loads later and won, and
     both uses of var(--border) in this file were written against that meaning. Removed 27
     August 2026 (port plan, phase B) so the name means one thing. */
  --accent:            var(--red);""",
     'B3 delete the older sheet\'s colour-meaning --border')

print(f'\nphaseB: {writes} edits written, {skips} already applied')
