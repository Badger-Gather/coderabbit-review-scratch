#!/usr/bin/env python3
"""
Phase J — cleanup: the declarations phases B–G left empty, each carrying two proofs.

The plan's two proofs were written for FILE removals ("the built site is byte-identical, and
every import resolves"). A deleted CSS rule changes the built stylesheet's bytes by definition,
so for rules the two proofs are: the RENDERED site is identical on every address at both widths
(_run/shots.mjs + shotdiff, exhaustive), and every reference still resolves (no var() reads a
deleted token; no source mints a deleted class — grep exhausted, not counted to expectation).

What goes, and why each is empty:
  J1  the legacy event-card rules in intranet.css — 28 class names (.ev-card, .ev-actions,
      .ev-photo, .ev-dnum, …) that no JS, HTML, module JSON or python mints and no other sheet
      owns. The Events page was regenerated into components.css/pages.css on 11 August under
      new names; these were the card it replaced. A rule goes only if EVERY selector in it is
      made of dead names — a rule shared with a live name stays.
  J2  the older role layer in tokens.css section 13 — --surface --surface-raised --text
      --text-muted --text-on-accent --accent --accent-hover --danger --danger-hover
      --success-hover: added 9 August as aliases for a future rebrand, read by nothing.
  J3  `.btn.btn-icon` in components.css — the (0,2,0) re-assertion written on 19 August against
      the second .btn block. Phase B merged that block away; the plain .btn-icon (0,1,0) above
      now follows the one .btn and carries the control on its own.
  J4  `.btn:disabled` in components.css — restates `.btn[disabled]` (same four properties, same
      (0,2,0)); the earlier rule also sets opacity:1 and pointer-events, so it is the fuller one.
  J5  `.find-modes` in intranet.css — six rules for a control app.js removed on 15 August.
  J6  `@media(max-width:700px){:root{--sticky-h:64px}}` in intranet.css — dead since tokens.css
      declared --sticky-h later at equal specificity, and app.js republishes it inline anyway.

    python3 _run/phaseJ.py            # dry run
    python3 _run/phaseJ.py --apply
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
APPLY = '--apply' in sys.argv
DEAD_EV = {'ev-card', 'ev-actions', 'ev-has-photo', 'ev-desc', 'ev-signup', 'ev-pencil', 'ev-sw', 'ev-icobtn', 'ev-mth-c',
           'ev-mth-h', 'ev-rowacts', 'ev-photo', 'ev-dnum', 'ev-time', 'ev-body', 'ev-kind-sep', 'ev-kind-team', 'ev-wm',
           'ev-btn-lab', 'ev-mth-emo', 'ev-chip', 'ev-blk', 'ev-plus', 'ev-mth-in', 'ev-grid', 'ev-cell', 'ev-row-out', 'ev-pick'}
ROLE = ['--surface', '--surface-raised', '--text', '--text-muted', '--text-on-accent', '--accent', '--accent-hover',
        '--danger', '--danger-hover', '--success-hover']

# ---- proof 2, before anything is touched: every reference resolves ------------------------
src = ''
for p in list((ROOT / 'repo' / 'assets' / 'js').rglob('*.js')) + [ROOT / 'repo' / 'index.html'] + list((ROOT / 'repo' / 'modules').glob('*.json')) \
        + list((ROOT / 'repo' / 'scripts').glob('*.py')) + list((ROOT / 'netlify').rglob('*.mjs')):
    # gates/ and ops/ SELECT classes, they do not mint them: gates/editable.mjs:427 still lists
    # `.ev-desc` in its leaf selectors and its own comment at 331 records that eventCard() and
    # `.ev-card` were deleted in wave F. A stale selector matches nothing before and after.
    try:
        src += p.read_text(encoding='utf-8', errors='replace') + '\n'
    except Exception:
        pass
sheets = {n: (CSS / n).read_text(encoding='utf-8') for n in ['intranet.css', 'components.css', 'base.css', 'pages.css', 'training.css', 'skills-guide.css', 'tokens.css']}
allcss = ''.join(sheets.values())
bad = []
for c in sorted(DEAD_EV | {'find-modes'}):
    if re.search(r'(?<![\w-])' + re.escape(c) + r'(?![\w-])', src):
        bad.append(f'class {c} is minted in a source')
    if re.search(r'\.' + re.escape(c) + r'(?![\w-])', ''.join(v for k, v in sheets.items() if k != 'intranet.css')):
        bad.append(f'class {c} is styled by another sheet')
for t in ROLE:
    if re.search(r'var\(\s*' + re.escape(t) + r'\s*[,)]', allcss) or re.search(re.escape(t) + r'(?![\w-])', src):
        bad.append(f'token {t} is read')
if bad:
    print('REFUSED — a candidate is still referenced:'); [print('  ' + b) for b in bad]; sys.exit(1)
print('proof 2 (references): no source mints the 29 classes, no sheet but intranet.css styles them, nothing reads the 10 tokens')


# ---- J1 + J5: rule-level deletion in intranet.css --------------------------------------------
def delete_dead_rules(css, dead_classes, label):
    """Remove every top-level rule whose selectors are ALL made only of dead class names.
    Walks the sheet outside comments and at brace depth 0; @media blocks are entered and their
    inner rules judged the same way; an @media left empty is removed too."""
    out = []
    i = 0
    n = len(css)
    removed = []
    def is_dead(selector_text):
        sels = [s.strip() for s in selector_text.split(',') if s.strip()]
        if not sels:
            return False
        for s in sels:
            classes = re.findall(r'\.([a-zA-Z_][\w-]*)', s)
            if not classes or not all(c in dead_classes for c in classes):
                return False
        return True
    def scan_block(start):
        """From css[start] == '{' return index just past the matching '}' (comment/string aware)."""
        depth = 0; j = start
        while j < n:
            ch = css[j]
            if css.startswith('/*', j):
                j = css.find('*/', j + 2) + 2; continue
            if ch in '"\'':
                k = j + 1
                while k < n and css[k] != ch:
                    k += 2 if css[k] == '\\' else 1
                j = k + 1; continue
            if ch == '{': depth += 1
            elif ch == '}':
                depth -= 1
                if depth == 0: return j + 1
            j += 1
        return n
    while i < n:
        if css.startswith('/*', i):
            k = css.find('*/', i + 2) + 2; out.append(css[i:k]); i = k; continue
        m = re.match(r'\s+', css[i:])
        if m:
            out.append(m.group(0)); i += len(m.group(0)); continue
        # a rule or an at-rule: selector/prelude up to '{' (or ';' for a statement at-rule)
        j = i
        while j < n and css[j] not in '{;' and not css.startswith('/*', j):
            j += 1
        prelude = css[i:j]
        if j >= n or css[j] == ';' or css.startswith('/*', j):
            out.append(css[i:j + 1] if j < n else css[i:]); i = j + 1; continue
        end = scan_block(j)
        block = css[i:end]
        if prelude.strip().startswith('@media'):
            inner = css[j + 1:end - 1]
            new_inner, rem = delete_dead_rules(inner, dead_classes, label)
            removed.extend(rem)
            if new_inner.strip():
                out.append(prelude + '{' + new_inner + '}')
            else:
                removed.append(prelude.strip() + ' (emptied)')
        elif prelude.strip().startswith('@'):
            out.append(block)
        elif is_dead(prelude):
            removed.append(prelude.strip().replace('\n', ' ')[:70])
        else:
            out.append(block)
        i = end
    return ''.join(out), removed


intr = sheets['intranet.css']
if 'used to sit here — dead since tokens.css declared' in intr and '.btn.btn-icon` — the (0,2,0) re-assertion' in sheets['components.css']:
    print('phaseJ: already applied. Nothing to do.'); sys.exit(0)
new_intr, removed = delete_dead_rules(intr, DEAD_EV | {'find-modes'}, 'J1/J5')
print(f'J1+J5: {len(removed)} rules go from intranet.css (legacy event card + find-modes):')
for r in removed:
    print('   ', r)
# J6
old6 = '@media(max-width:700px){:root{--sticky-h:64px}}\n'
assert new_intr.count(old6) == 1, '--sticky-h media rule not found once'
new_intr = new_intr.replace(old6, '/* @media(max-width:700px){:root{--sticky-h:64px}} used to sit here — dead since tokens.css declared\n   --sticky-h later at equal specificity, and app.js republishes the real height inline. Removed 27 Aug 2026 (phase J). */\n', 1)
print('J6: the dead --sticky-h media rule goes')

# ---- J2: the role layer in tokens.css section 13 -------------------------------------------
tok = sheets['tokens.css']
lines = tok.split('\n')
keep = []; dropped = 0
for line in lines:
    m = re.match(r'\s*(--[\w-]+)\s*:', line)
    if m and m.group(1) in ROLE:
        dropped += 1; continue
    keep.append(line)
assert dropped == len(ROLE), f'expected {len(ROLE)} role-layer lines, found {dropped}'
new_tok = '\n'.join(keep)
new_tok = new_tok.replace("       · The role layer (--surface, --text, --accent, --danger, --success …) was added\n         9 August 2026 as aliases for a future rebrand; most of it has no reader yet.",
                          "       · The role layer of 9 August 2026 (--surface, --text, --accent, --danger …) was ten\n         aliases for a future rebrand that nothing ever read; removed 27 August (phase J).\n         --success (read by 9 rules) and --info, --warning-ink, --text-muted-strong stay.", 1)
print(f'J2: {dropped} unread role-layer tokens go from tokens.css')

# ---- J3 + J4: components.css ------------------------------------------------------------------
comp = sheets['components.css']
j3_start = comp.find('/* THE ICON BUTTON, RE-ASSERTED — 19 August 2026')
j3_end = comp.find('.btn.btn-icon svg{width:15px;height:15px;flex:none}\n', j3_start)
assert j3_start > 0 and j3_end > j3_start, 'J3 block not found'
j3_end += len('.btn.btn-icon svg{width:15px;height:15px;flex:none}\n')
j3_block = comp[j3_start:j3_end]
new_comp = comp[:j3_start] + ("/* `.btn.btn-icon` — the (0,2,0) re-assertion of 19 August 2026 — used to sit here. It defended\n"
                              "   the icon button against a second .btn block that phase B merged away; the plain .btn-icon\n"
                              "   above now follows the one .btn and carries the control alone. Removed 27 Aug 2026 (phase J). */\n") + comp[j3_end:]
old4 = '.btn:disabled{background:var(--surface-disabled);color:var(--ink-disabled);border-color:var(--edge-disabled);cursor:not-allowed}\n'
assert new_comp.count(old4) == 1, 'J4 rule not found once'
new_comp = new_comp.replace(old4, '', 1)
print('J3: the .btn.btn-icon re-assertion goes (3 rules + its comment); J4: .btn:disabled goes (restated .btn[disabled])')

if not APPLY:
    print('\nphaseJ: dry run — nothing written')
    sys.exit(0)
(CSS / 'intranet.css').write_text(new_intr, encoding='utf-8')
(CSS / 'tokens.css').write_text(new_tok, encoding='utf-8')
(CSS / 'components.css').write_text(new_comp, encoding='utf-8')
print('\nphaseJ: applied')
