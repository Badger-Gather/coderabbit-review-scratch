#!/usr/bin/env python3
"""
The list for Nicholas: every hand-typed value in the five August-world sheets plus intranet.css
that has NO exactly-equal token in its own role family, and so was not snapped in phase C.
Beside each, the nearest token in that family and how far away it is, so the decision meeting
is "keep it, or move it to X" per line rather than archaeology.

Writes _run/phaseC-refusals.md. Reads _run/phaseC-inventory.json (re-run phaseC_inventory.py
first if the sheets changed).
"""
import json
import re
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
inv = json.loads((ROOT / '_run' / 'phaseC-inventory.json').read_text())

tok = {}
for m in re.finditer(r'(--[\w-]+)\s*:\s*([^;]+);', re.sub(r'/\*.*?\*/', '', (CSS / 'tokens.css').read_text(), flags=re.S)):
    tok[m.group(1)] = m.group(2).strip()


def resolve(v, d=0):
    if d > 8:
        return v
    return re.sub(r'var\((--[\w-]+)\)', lambda m: resolve(tok.get(m.group(1), m.group(0)), d + 1), v)


def norm(v):
    v = v.strip().lower()
    v = re.sub(r'\s*,\s*', ',', v)
    v = re.sub(r'\s+', ' ', v)
    v = re.sub(r'(?<![\d.])0?\.(\d)', r'.\1', v)
    v = re.sub(r'#([0-9a-f])([0-9a-f])([0-9a-f])\b(?![0-9a-f])', lambda m: '#' + ''.join(c * 2 for c in m.groups()), v)
    return v


def px(v):
    m = re.fullmatch(r'([\d.]+)(px|rem|em)', v)
    if not m:
        return None
    n, u = float(m.group(1)), m.group(2)
    return n if u == 'px' else n * 16


def hexrgb(v):
    m = re.fullmatch(r'#([0-9a-f]{6})', v)
    return tuple(int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)) if m else None


FAMILY = {
    'border-radius': [t for t in tok if t.startswith('--radius')],
    'font-size': [t for t in tok if t.startswith('--fs-')],
    'box-shadow': [t for t in tok if t.startswith('--shadow')],
    'letter-spacing': [t for t in tok if t.startswith('--track')],
    'hex': [t for t in tok if hexrgb(norm(resolve(tok[t])))],
    'rgba': [t for t in tok if 'rgba' in resolve(tok[t])],
}
SNAPPED_IN_C2 = {  # (kind, value) pairs phaseC2.py took; everything else listed
    ('border-radius', '99px'), ('border-radius', '999px'), ('border-radius', '50%'), ('border-radius', '10px'),
    ('border-radius', '8px'), ('border-radius', '3px'), ('font-size', '1.05rem'), ('font-size', '1.25rem'),
    ('font-size', '11px'), ('hex', '#b60000'), ('hex', '#5c5755'), ('hex', '#ffffff'), ('rgba', 'rgba(57,55,55,.62)'),
    ('letter-spacing', '.09em'),
}
EXCEPTIONS = {   # sites that share a snapped value but were refused by role
    ('intranet.css', 'font-size', '1.25rem', '.mod-head .kicker'): 'a Caveat note-face size; no note token at 1.25rem (review, 27 Aug)',
    ('intranet.css', 'border-radius', '10px', '.pw-toggle'): 'a button; no button token holds 10px — nearest --radius-btn (review, 27 Aug)',
    ('components.css', 'font-size', '11px', '.you-ini'): 'initials, not a date edge; and under the 14px floor',
    ('intranet.css', 'border-radius', '3px', '.item-check::after'): 'a checkbox tick, not an ownership marker',
}


def nearest(kind, v):
    fam = FAMILY.get(kind, [])
    best = None
    if kind in ('border-radius', 'font-size', 'letter-spacing'):
        p = px(v) if kind != 'letter-spacing' else None
        if kind == 'letter-spacing':
            m = re.fullmatch(r'([\d.]+)em', v)
            p = float(m.group(1)) if m else None
        if p is None:
            return None
        for t in fam:
            tv = norm(resolve(tok[t]))
            q = px(tv) if kind != 'letter-spacing' else (float(re.fullmatch(r'([\d.]+)em', tv).group(1)) if re.fullmatch(r'([\d.]+)em', tv) else None)
            if q is None:
                continue
            d = abs(q - p)
            if best is None or d < best[0]:
                best = (d, t, tv)
        if best:
            unit = 'em' if kind == 'letter-spacing' else 'px'
            return f'{best[1]} ({best[2]}, {best[0]:.2g}{unit} away)'
        return None
    if kind == 'hex':
        c = hexrgb(v)
        if not c:
            return None
        for t in fam:
            tc = hexrgb(norm(resolve(tok[t])))
            d = sum((a - b) ** 2 for a, b in zip(c, tc)) ** .5
            if best is None or d < best[0]:
                best = (d, t, norm(resolve(tok[t])))
        return f'{best[1]} ({best[2]}, ΔRGB {best[0]:.0f})' if best else None
    return None


rows = collections.defaultdict(list)
for r in inv['part2']:
    k, v = r['kind'], r['value']
    if k == 'box-shadow' and v == 'none':
        continue
    key = (r['file'], k, v, r['selector'])
    if (k, v) in SNAPPED_IN_C2 and key not in EXCEPTIONS:
        continue
    if k in ('font-size',) and px(v) is not None:
        # px/rem exact equivalents were snapped too (26px→h2 refused by role; 17px→h4 refused; 2rem→datenum refused)
        pass
    rows[(k, v)].append((r['file'], r['prop'], r['selector'], EXCEPTIONS.get(key, '')))

out = ['# Phase C — the values that refused to snap',
       '',
       'Every hand-typed value in `intranet.css`, `components.css`, `base.css`, `pages.css` and `training.css`',
       'that has no token holding exactly its value in the same role family. None was changed: a nearest-but-',
       'not-equal snap moves pixels, and phase C is invisible by definition. Each line is one decision —',
       'keep it as a named exception, or move it to the token named beside it (and accept the shift).',
       'The Skills Guide sheet is not in this list; it is phase G\'s.',
       '']
by_kind = collections.defaultdict(list)
for (k, v), sites in rows.items():
    by_kind[k].append((v, sites))
total_sites = 0
for k in ('font-size', 'border-radius', 'letter-spacing', 'hex', 'rgba', 'box-shadow'):
    items = sorted(by_kind.get(k, []), key=lambda x: -len(x[1]))
    if not items:
        continue
    n = sum(len(s) for _, s in items)
    total_sites += n
    out.append(f'## {k} — {len(items)} distinct values, {n} sites')
    out.append('')
    for v, sites in items:
        near = nearest(k, v)
        out.append(f'- **`{v}`** ×{len(sites)}' + (f' — nearest {near}' if near else ' — no token in this family'))
        for f, prop, sel, why in sites[:8]:
            out.append(f'    - `{f}` `{sel[:70]}` ({prop})' + (f' — *{why}*' if why else ''))
        if len(sites) > 8:
            out.append(f'    - …and {len(sites) - 8} more')
    out.append('')
out.insert(7, f'**{sum(len(i) for i in by_kind.values())} distinct values, {total_sites} sites.**')
(ROOT / '_run' / 'phaseC-refusals.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
print(f'phaseC-refusals.md: {sum(len(i) for i in by_kind.values())} distinct values, {total_sites} sites')
