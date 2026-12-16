#!/usr/bin/env python3
"""
Phase C inventory — measured on the tree, never quoted from a document.

Part 1  The older sheet's :root declarations, one row each, classified against tokens.css:
          DUP-SAME   declared in both, same resolved value  → delete from intranet.css
          DUP-DIFF   declared in both, different value      → delete from intranet.css
                     (tokens.css already wins by load order; the older value renders nowhere)
          SOLE       only in intranet.css                    → move to tokens.css unchanged
Part 2  Every hand-typed value in rule bodies (hex, rgb/rgba, border-radius, font-size,
        box-shadow, letter-spacing) across the five August-world sheets plus intranet.css —
        skills-guide.css excluded (phase G) — with the token(s) whose resolved value is EXACTLY
        equal. A value with no exact token REFUSES to snap and goes on the list for Nicholas.
Writes _run/phaseC-inventory.json and prints the tallies.
"""
import json
import re
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
FILES = ['intranet.css', 'components.css', 'base.css', 'pages.css', 'training.css']


def strip_comments(s):
    return re.sub(r'/\*.*?\*/', '', s, flags=re.S)


def norm(v):
    v = v.strip().lower()
    v = re.sub(r'\s*,\s*', ',', v)
    v = re.sub(r'\s+', ' ', v)
    v = re.sub(r'(?<![\d.])0?\.(\d)', r'.\1', v)   # 0.5 → .5
    v = re.sub(r'(?<=\d)px\b', 'px', v)
    # 3-digit hex → 6-digit
    v = re.sub(r'#([0-9a-f])([0-9a-f])([0-9a-f])\b(?![0-9a-f])', lambda m: '#' + ''.join(c * 2 for c in m.groups()), v)
    return v


tokens_src = (CSS / 'tokens.css').read_text(encoding='utf-8')
tok = {}
for m in re.finditer(r'(--[\w-]+)\s*:\s*([^;]+);', strip_comments(tokens_src)):
    tok[m.group(1)] = m.group(2).strip()


def resolve(v, depth=0):
    if depth > 8:
        return v
    return re.sub(r'var\((--[\w-]+)\)', lambda m: resolve(tok.get(m.group(1), m.group(0)), depth + 1), v)


by_value = collections.defaultdict(list)
for n, v in tok.items():
    by_value[norm(resolve(v))].append(n)

# ---- Part 1 --------------------------------------------------------------------------------
intr = (CSS / 'intranet.css').read_text(encoding='utf-8')
lines = intr.split('\n')
part1 = []
# find :root blocks by brace matching on the comment-stripped text, but keep line numbers:
# simplest — walk lines, track when inside a :root{ ... } at brace depth
depth = 0
in_root = False
root_start = None
for i, raw in enumerate(lines, 1):
    line = re.sub(r'/\*.*?\*/', '', raw)  # single-line comments only; multi-line handled by depth heuristics
    if not in_root and re.match(r'^\s*:root\s*\{', line):
        in_root = True
        root_start = i
        depth = line.count('{') - line.count('}')
        body = line.split('{', 1)[1]
    elif in_root:
        depth += line.count('{') - line.count('}')
        body = line
    else:
        continue
    for m in re.finditer(r'(--[\w-]+)\s*:\s*([^;]+);', body):
        name, val = m.group(1), m.group(2).strip()
        if name in tok:
            same = norm(resolve(val)) == norm(resolve(tok[name]))
            kind = 'DUP-SAME' if same else 'DUP-DIFF'
        else:
            kind = 'SOLE'
        part1.append({'line': i, 'block': root_start, 'name': name, 'value': val, 'kind': kind,
                      'tokens_value': tok.get(name)})
    if in_root and depth <= 0:
        in_root = False
        root_start = None

# also scoped declarations (not :root) — reported, not moved
scoped = []
for m in re.finditer(r'^([^\n{]*\{)?[^\n]*?(--[\w-]+)\s*:', intr, flags=re.M):
    pass

# ---- Part 2 --------------------------------------------------------------------------------
HEX = re.compile(r'#(?:[0-9a-fA-F]{3}){1,2}\b')
RGBA = re.compile(r'rgba?\([^)]*\)')
part2 = []


def prop_context(text, pos):
    """The property name whose value contains pos, and the selector of the enclosing rule."""
    semi = text.rfind(';', 0, pos)
    brace = text.rfind('{', 0, pos)
    start = max(semi, brace) + 1
    decl = text[start:pos]
    pm = re.match(r'\s*([a-z-]+)\s*:', decl)
    prop = pm.group(1) if pm else '?'
    # selector: from the previous '}' or start to the '{'
    prev = max(text.rfind('}', 0, brace), text.rfind('{', 0, brace)) + 1
    sel = text[prev:brace].strip().replace('\n', ' ')
    sel = re.sub(r'\s+', ' ', sel)
    return prop, sel[:90]


for f in FILES:
    src = (CSS / f).read_text(encoding='utf-8')
    nc = strip_comments(src)
    # drop custom property declarations from the search body (they are Part 1's business)
    body = re.sub(r'--[\w-]+\s*:[^;]+;', lambda m: ' ' * len(m.group(0)), nc)
    # line-number map on the stripped text is not the file's; report by rule instead
    for kind, rx in (('hex', HEX), ('rgba', RGBA)):
        for m in rx.finditer(body):
            prop, sel = prop_context(body, m.start())
            v = norm(m.group(0))
            part2.append({'file': f, 'kind': kind, 'value': v, 'prop': prop, 'selector': sel,
                          'tokens': by_value.get(v, [])})
    for prop in ('border-radius', 'font-size', 'box-shadow', 'letter-spacing'):
        for m in re.finditer(prop + r'\s*:\s*([^;}]+)', body):
            v = m.group(1).strip()
            if 'var(' in v:
                continue
            _, sel = prop_context(body, m.start())
            nv = norm(v)
            part2.append({'file': f, 'kind': prop, 'value': nv, 'prop': prop, 'selector': sel,
                          'tokens': by_value.get(nv, [])})

out = {'tokens_count': len(tok), 'part1': part1, 'part2': part2}
(ROOT / '_run' / 'phaseC-inventory.json').write_text(json.dumps(out, indent=1), encoding='utf-8')

c1 = collections.Counter(r['kind'] for r in part1)
print(f"Part 1 — intranet.css :root declarations: {len(part1)}  "
      f"DUP-SAME {c1['DUP-SAME']}  DUP-DIFF {c1['DUP-DIFF']}  SOLE {c1['SOLE']}")
for r in part1:
    if r['kind'] == 'DUP-DIFF':
        print(f"   DUP-DIFF {r['name']}: intranet {r['value']}  vs tokens {r['tokens_value']}")
print()
print("Part 2 — hand-typed values in rule bodies (skills-guide.css excluded):")
for f in FILES:
    rows = [r for r in part2 if r['file'] == f]
    snap = [r for r in rows if r['tokens']]
    ref = [r for r in rows if not r['tokens']]
    kinds = collections.Counter(r['kind'] for r in rows)
    print(f"  {f:16} {len(rows):4d} sites  snap-exact {len(snap):4d}  refuse {len(ref):4d}   " +
          ' '.join(f'{k}:{v}' for k, v in sorted(kinds.items())))
ref_all = collections.Counter((r['kind'], r['value']) for r in part2 if not r['tokens'])
print(f"\n  distinct values with NO exact token: {len(ref_all)}  (sites: {sum(ref_all.values())})")
snap_all = collections.Counter((r['kind'], r['value'], '|'.join(r['tokens'])) for r in part2 if r['tokens'])
print(f"  distinct values WITH an exact token: {len(snap_all)}  (sites: {sum(snap_all.values())})")
print("\n  exact-snap candidates (value → tokens × sites):")
for (k, v, t), n in sorted(snap_all.items(), key=lambda x: -x[1]):
    print(f"    {k:14} {v:40.40} → {t:50.50} ×{n}")
