#!/usr/bin/env python3
"""
Phase C, part 2 — hand-typed values snap to the token that holds EXACTLY their value, and
only within the token's own role family. Anything else refuses and is listed for Nicholas
(_run/phaseC-refusals.md), never nudged to a "nearest" token: this phase is invisible by
definition, and a nearest-but-not-equal snap moves pixels.

    python3 _run/phaseC2.py            # dry run: counts every edit, writes nothing
    python3 _run/phaseC2.py --apply    # performs it; a second --apply writes nothing

The one measured exception: `border-radius:99px` (40 sites) → --radius-pill (999px). The two
differ only on a box taller AND wider than 198px; every one of the 40 is a pill, badge, bar,
knob or ring no taller than 132px, so the rendered curve is the same. The computed value
changes (99px → 999px) and the screenshot run must show 0 differing pixels for it.

Every edit names the file, a regex, and the exact number of matches it expects; a count
that differs stops the script before anything is written.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
APPLY = '--apply' in sys.argv

# (file, regex, replacement, expected count, note)
EDITS = [
    # ---- radii ----------------------------------------------------------------------------
    ('intranet.css', r'border-radius:\s*99px', 'border-radius:var(--radius-pill)', 40,
     'pills, badges, bars, knobs and rings — 99px and 999px clamp to the same curve under 198px'),
    ('intranet.css', r'border-radius:\s*999px', 'border-radius:var(--radius-pill)', 3, 'the spill pills'),
    ('intranet.css', r'border-radius:\s*50%', 'border-radius:var(--radius-round)', 8, 'avatars, dots, the pencil'),
    ('intranet.css', r'border-radius:\s*10px', 'border-radius:var(--radius-sm)', 8,
     'inner corners: icon boxes, the crop stage and frame, the grants panel'),
    ('intranet.css', r'border-radius:\s*8px', 'border-radius:var(--radius-btn)', 2, 'the pencil and a picker button'),
    ('intranet.css', r'border-radius:14px 14px 0 0;', 'border-radius:var(--radius) var(--radius) 0 0;', 1,
     'the banded head\'s top corners are card corners'),
    ('intranet.css', r'border-radius:\s*0 0 14px 14px', 'border-radius:0 0 var(--radius) var(--radius)', 2,
     'the card joined under a band, and the finder card, close with card corners'),
    ('components.css', r'border-radius:\s*3px', 'border-radius: var(--radius-marker)', 4,
     'ownership markers: the chip dot, the kind square, the legend squares'),
    ('components.css', r'border-radius:\s*50%', 'border-radius: var(--radius-round)', 2, 'the You face and photo'),
    ('training.css', r'\.trn-dot \{ width: 10px; height: 10px; border-radius: 3px;',
     '.trn-dot { width: 10px; height: 10px; border-radius: var(--radius-marker);', 1,
     'an ownership marker — it is filled with var(--acc)'),
    # ---- type -----------------------------------------------------------------------------
    ('intranet.css', r'\.lede\{ font-size: 1\.05rem;', '.lede{ font-size: var(--fs-lead);', 1, 'the lede reads the lead token'),
    ('intranet.css', r'font-size:\s*1\.05rem', 'font-size:var(--fs-6)', 6,
     'tile titles, fold h3, mail subject, resource name, the find field, the dialog lede'),
    ('intranet.css', r'font-size:\s*1\.25rem', 'font-size:var(--fs-h3)', 4,
     'module kicker, crop heading, rail day, dialog title'),
    ('components.css', r'\.wiz-q\{font-size:1\.25rem\}', '.wiz-q{font-size:var(--fs-h3)}', 1, 'the wizard question'),
    ('intranet.css', r'\.dp-area \.dp-date span\{font-size:11px;letter-spacing:\.09em;',
     '.dp-area .dp-date span{font-size:var(--fs-dateedge);letter-spacing:var(--track-caps);', 1,
     'a date block edge line: the one place 11px is allowed'),
    ('components.css', r'\.ev-date \.dow,\.ev-date \.mon\{font-size:11px;',
     '.ev-date .dow,.ev-date .mon{font-size:var(--fs-dateedge);', 1, 'the event date block edge lines'),
    ('components.css', r'\.ev-evdate \.dow,\.ev-evdate \.mon\{font-size:11px;',
     '.ev-evdate .dow,.ev-evdate .mon{font-size:var(--fs-dateedge);', 1, 'the admin event date block edge lines'),
    # ---- colour ---------------------------------------------------------------------------
    ('intranet.css', r'\.sort-pick:hover\{border-color:var\(--acc,#B60000\);',
     '.sort-pick:hover{border-color:var(--acc,var(--red));', 1, 'the fallback literal is brand red'),
    ('intranet.css', r'\.mp-dot\{ stroke: #5C5755;', '.mp-dot{ stroke: var(--ink-muted);', 1, 'muted ink on the map dot'),
    ('intranet.css', r'position:fixed;inset:0;background:rgba\(57,55,55,\.62\);z-index:120;',
     'position:fixed;inset:0;background:var(--scrim);z-index:120;', 1, 'the full-screen crop overlay is the scrim (the other match is a commented-out rule)'),
    ('components.css', r'\.you-ini \{ font-size: 11px; font-weight: var\(--fw-heavy\); color: #fff;',
     '.you-ini { font-size: 11px; font-weight: var(--fw-heavy); color: var(--white);', 1,
     'white initials (the 11px stays hand-typed: it is not a date edge, and it is under the floor — listed)'),
]

def sub_outside_comments(rx, rep, s):
    """Replace every match that is NOT inside a comment; return (new text, count).
    One 99px pill sits inside a commented-out rule at intranet.css:2944 and is not a site."""
    spans = [(m.start(), m.end()) for m in re.finditer(r'/\*.*?\*/', s, flags=re.S)]
    out, last, n = [], 0, 0
    for m in re.finditer(rx, s):
        if any(a <= m.start() < b for a, b in spans):
            continue
        out.append(s[last:m.start()])
        out.append(m.expand(rep) if '\\' in rep else rep)
        last = m.end()
        n += 1
    out.append(s[last:])
    return ''.join(out), n


# CORRECTIONS after the adversarial review of 27 August 2026 — two sites the sweeps above caught
# that belong to another family: .mod-head .kicker inherits the Caveat note face (no note token at
# 1.25rem), and .pw-toggle is a button (no button token at 10px). Both go back to their literals
# and onto the refusals list. Applied after the sweeps so the sweeps' counts stay as measured.
EDITS += [
    ('intranet.css', r'\.mod-head \.kicker\{color:var\(--acc-ink\);font-size:var\(--fs-h3\);margin:0 0 2px\}',
     '.mod-head .kicker{color:var(--acc-ink);font-size:1.25rem;margin:0 0 2px} /* a Caveat note-face size: no note token at 1.25rem, so it stays hand-typed (phase C refusal, 27 Aug 2026) */',
     1, 'the module kicker is a note-face size, not an h3 — back to the literal'),
    ('intranet.css', r'(\.pw-toggle\{[^}]*?)border-radius:var\(--radius-sm\)',
     r'\1border-radius:10px', 1, 'the password toggle is a button; no button token holds 10px — back to the literal'),
]

# Edits apply in order to an in-memory copy of each file, so a later edit's count is measured
# on the text the earlier ones left (the .lede line is snapped by name before the 1.05rem sweep).
text = {}
writes = 0
for f, rx, rep, n, note in EDITS:
    if f not in text:
        text[f] = (CSS / f).read_text(encoding='utf-8')
    new_s, found = sub_outside_comments(rx, rep, text[f])
    # Already applied when the replacement is present for every site the sweep expected — the
    # corrections below put two sites back to their literals, so a sweep may meet 1 where it
    # expected 8 and must not fail on it.
    done = len(re.findall(re.escape(rep) if '\\' not in rep else rep.replace('\\1', ''), text[f]))
    if found < n and done >= n - found:
        print(f'  already applied  {f}: {rx[:50]}')
        continue
    if found != n:
        print(f'  FAILED: {f}: /{rx}/ matched {found} times outside comments, expected {n} — {note}')
        sys.exit(1)
    print(f'  {"wrote" if APPLY else "would write":12} {f}: {found:2d} × /{rx[:48]}/ → {rep[:44]}   ({note})')
    text[f] = new_s
    writes += found
if APPLY:
    for f, s2 in text.items():
        (CSS / f).write_text(s2, encoding='utf-8')
print(f'\nphaseC2: {"applied" if APPLY else "dry run"} — {writes} replacements')
