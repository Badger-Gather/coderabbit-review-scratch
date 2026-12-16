#!/usr/bin/env python3
"""
shotdiff.py — compare two runs of _run/shots.mjs and name every difference.

    python3 _run/shotdiff.py <before-dir> <after-dir> [--html out.html] [--allow 'prop1,prop2']

For every address-width present in both runs it reports one of:
    IDENTICAL   PNG bytes equal AND every element's rectangle and properties equal
    STYLE       PNG equal but the dump differs (something below the fold or inside a scroller)
    PIXELS      PNG differs — with the count of differing pixels, the bounding box, and the
                first elements/properties in the dump that differ, so the cause is named
    MISSING     present in one run only

The result is the stdout. It exits 0 always. --html writes a side-by-side gallery of every
address that differs, for a human to look at; the tally line at the end is what a batch
log quotes.
"""
import json
import sys
from pathlib import Path

try:
    from PIL import Image, ImageChops
except ImportError:  # pragma: no cover
    Image = None

args = sys.argv[1:]
if len(args) < 2:
    print(__doc__)
    sys.exit(0)
A, B = Path(args[0]), Path(args[1])
HTML = None
ALLOW = set()
if '--html' in args:
    HTML = Path(args[args.index('--html') + 1])
if '--allow' in args:
    ALLOW = set(x.strip() for x in args[args.index('--allow') + 1].split(',') if x.strip())

PROPS = ['display', 'visibility', 'opacity', 'position',
         'color', 'background-color', 'background-image', 'background-size', 'background-position', 'background-attachment',
         'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
         'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
         'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
         'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
         'box-shadow', 'outline-width', 'outline-style', 'outline-color', 'outline-offset',
         'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
         'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
         'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform',
         'text-decoration-line', 'text-align', 'white-space', 'overflow-x', 'overflow-y',
         'width', 'height', 'min-height', 'max-width', 'gap', 'filter', 'transform', 'z-index', 'fill', 'stroke']


def load_dump(p):
    rows = {}
    order = []
    if not p.exists():
        return rows, order
    for line in p.read_text(encoding='utf-8').splitlines():
        parts = line.split('\t')
        if len(parts) < 4:
            continue
        path, rect, cls, props = parts[0], parts[1], parts[2], parts[3]
        rows[path] = (rect, cls, props.split('|'))
        order.append(path)
    return rows, order


def diff_dump(pa, pb, limit=12):
    ra, oa = load_dump(pa)
    rb, ob = load_dump(pb)
    out = []
    added = [p for p in ob if p not in ra]
    removed = [p for p in oa if p not in rb]
    changed = 0
    for p in oa:
        if p not in rb:
            continue
        (recta, clsa, propsa), (rectb, clsb, propsb) = ra[p], rb[p]
        deltas = []
        if recta != rectb:
            deltas.append(f'rect {recta} → {rectb}')
        for i, name in enumerate(PROPS):
            if i < len(propsa) and i < len(propsb) and propsa[i] != propsb[i] and name not in ALLOW:
                deltas.append(f'{name}: {propsa[i][:60]} → {propsb[i][:60]}')
        if deltas:
            changed += 1
            if len(out) < limit:
                out.append(f'      {p[-70:]}  [{clsa or clsb}]\n        ' + '\n        '.join(deltas[:6]) + ('' if len(deltas) <= 6 else f'\n        …and {len(deltas) - 6} more properties'))
    return changed, added, removed, out


def compare_png(pa, pb):
    ba, bb = pa.read_bytes(), pb.read_bytes()
    if ba == bb:
        return 'same', None
    if Image is None:
        return 'differs (no PIL to measure)', None
    ia, ib = Image.open(pa).convert('RGB'), Image.open(pb).convert('RGB')
    if ia.size != ib.size:
        return f'size {ia.size[0]}x{ia.size[1]} → {ib.size[0]}x{ib.size[1]}', None
    d = ImageChops.difference(ia, ib)
    bbox = d.getbbox()
    # count differing pixels: any channel non-zero
    mask = d.convert('L').point(lambda v: 255 if v else 0)
    n = mask.histogram()[255]
    total = ia.size[0] * ia.size[1]
    return f'{n} of {total} pixels differ ({100.0 * n / total:.3f}%), bbox {bbox}', bbox


keys = set()
for d in (A, B):
    for w in d.iterdir():
        if w.is_dir():
            for f in w.glob('*.png'):
                keys.add(f'{w.name}/{f.stem}')
keys = sorted(keys, key=lambda k: (int(k.split('/')[0]), k))

tally = {'IDENTICAL': 0, 'STYLE': 0, 'PIXELS': 0, 'MISSING': 0}
gallery = []
for k in keys:
    pa, pb = A / (k + '.png'), B / (k + '.png')
    ta, tb = A / (k + '.tsv'), B / (k + '.tsv')
    if not pa.exists() or not pb.exists():
        tally['MISSING'] += 1
        print(f'MISSING   {k}  (only in {"before" if pa.exists() else "after"})')
        continue
    png, bbox = compare_png(pa, pb)
    changed, added, removed, lines = diff_dump(ta, tb)
    if png == 'same' and changed == 0 and not added and not removed:
        tally['IDENTICAL'] += 1
        continue
    kind = 'PIXELS' if png != 'same' else 'STYLE'
    tally[kind] += 1
    print(f'{kind:9} {k}  png: {png}; dump: {changed} elements changed, {len(added)} added, {len(removed)} removed')
    for ln in lines:
        print(ln)
    if added:
        print('      added: ' + ', '.join(p[-50:] for p in added[:4]) + ('' if len(added) <= 4 else f' …+{len(added) - 4}'))
    if removed:
        print('      removed: ' + ', '.join(p[-50:] for p in removed[:4]) + ('' if len(removed) <= 4 else f' …+{len(removed) - 4}'))
    gallery.append((k, png, bbox, changed, added, removed, lines))

print()
print(f'shotdiff: {len(keys)} address-widths — {tally["IDENTICAL"]} identical, {tally["STYLE"]} style-only, {tally["PIXELS"]} pixel, {tally["MISSING"]} missing')
print('shotdiff: ' + ('NO DIFFERENCES' if tally['STYLE'] == 0 and tally['PIXELS'] == 0 and tally['MISSING'] == 0 else 'DIFFERENCES FOUND'))

if HTML is not None:
    import base64
    def b64(p):
        return 'data:image/png;base64,' + base64.b64encode(p.read_bytes()).decode()
    parts = ['<!doctype html><meta charset="utf-8"><title>shotdiff</title>',
             '<style>body{font:14px system-ui;margin:20px;background:#f6f6f6}h2{margin:28px 0 6px}'
             '.pair{display:flex;gap:12px;align-items:flex-start}.pair figure{margin:0;flex:1;min-width:0}'
             'img{max-width:100%;border:1px solid #ccc;background:#fff}figcaption{font-weight:600;margin:4px 0}'
             'pre{background:#fff;border:1px solid #ddd;padding:8px;overflow:auto;font-size:12px}</style>',
             f'<h1>shotdiff — {A.name} → {B.name}</h1><p>{len(gallery)} address-widths differ of {len(keys)}.</p>']
    for k, png, bbox, changed, added, removed, lines in gallery:
        parts.append(f'<h2>{k}</h2><p>png: {png}; dump: {changed} elements changed, {len(added)} added, {len(removed)} removed</p>')
        parts.append('<div class="pair"><figure><figcaption>before</figcaption><img src="%s"></figure>' % b64(A / (k + '.png')))
        parts.append('<figure><figcaption>after</figcaption><img src="%s"></figure></div>' % b64(B / (k + '.png')))
        if lines:
            parts.append('<pre>' + '\n'.join(lines).replace('<', '&lt;') + '</pre>')
    HTML.write_text('\n'.join(parts), encoding='utf-8')
    print(f'shotdiff: gallery → {HTML}')
