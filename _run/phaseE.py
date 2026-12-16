#!/usr/bin/env python3
"""
Phase E — the type pass, shrunk by his 27 August ruling to two things:
  · the small-caps label tracking widens, .09em → .11em, in the one token every kicker reads;
  · the find bar gets a corner token of its own (12px) instead of following the card corner.
Nothing else: the headline face was offered and not taken.

    python3 _run/phaseE.py            # dry run
    python3 _run/phaseE.py --apply
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
APPLY = '--apply' in sys.argv
writes = skips = 0


def edit(path, old, new, label):
    global writes, skips
    s = path.read_text(encoding='utf-8')
    # The result is checked BEFORE the anchor: an anchor that is also the first line of its
    # replacement (the wash edit) would otherwise match again on a second run and append twice.
    if new in s:
        skips += 1
        print(f'  already applied  {label}')
        return
    n = s.count(old)
    if n != 1:
        print(f'  FAILED: {label}: old text found {n} times in {path.name}')
        sys.exit(1)
    print(f'  {"wrote" if APPLY else "would write":12} {label}')
    if APPLY:
        path.write_text(s.replace(old, new, 1), encoding='utf-8')
        writes += 1


tok = CSS / 'tokens.css'
intr = CSS / 'intranet.css'

edit(tok, "  --track-caps:.09em;   /* the letter-spacing on an uppercase kicker */",
     "  --track-caps:.11em;   /* the letter-spacing on an uppercase kicker. Widened from .09em, 27 Aug 2026 (option 1) */",
     'E --track-caps .09em → .11em')
edit(tok, "  --radius-marker:3px;  /* a rounded square: whose thing is this */",
     "  --radius-marker:3px;  /* a rounded square: whose thing is this */\n"
     "  --radius-findbar:12px; /* the find bar on Home — squarer than a pill, rounder than a card. 27 Aug 2026 */",
     'E --radius-findbar:12px declared')
edit(intr, ".findbar{display:flex;align-items:center;gap:var(--s2);background:var(--white);border:2px solid var(--charcoal);\n  border-radius:var(--radius);",
     ".findbar{display:flex;align-items:center;gap:var(--s2);background:var(--white);border:2px solid var(--charcoal);\n  border-radius:var(--radius-findbar);",
     'E .findbar reads its own corner token')

print(f'\nphaseE: {"applied" if APPLY else "dry run"} — {writes} written, {skips} already applied')
