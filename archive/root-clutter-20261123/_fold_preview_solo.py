#!/usr/bin/env python3
"""Fold CONTINUITY-HEADERS-GLASS-PREVIEW-20260913.html into a self-contained copy.
Run from the package root:  python3 _fold_preview_solo.py   (its input preview is ignored by git)
Inlines repo/assets/css/*.css in repo/index.html's order and base64s the woff2 faces.
Never hand-edit the -SOLO file; re-run this."""
import base64, re, os, pathlib, sys, datetime
SRC = sys.argv[1] if len(sys.argv) > 1 else 'CONTINUITY-HEADERS-GLASS-PREVIEW-20260913.html'
OUT = sys.argv[2] if len(sys.argv) > 2 else SRC.replace('.html', '-SOLO.html')
ORDER = ['fonts.css','intranet.css','skills-guide.css','tokens.css','base.css','components.css','pages.css','training.css']
s = open(SRC, encoding='utf-8').read()
css = {n: open(f'repo/assets/css/{n}', encoding='utf-8').read() for n in ORDER}
def embed(m):
    p = (pathlib.Path('repo/assets/css') / m.group(1).strip('\'"')).resolve()
    if not p.exists(): print('  MISSING', m.group(1)); return m.group(0)
    return 'url("data:font/woff2;base64,%s")' % base64.b64encode(p.read_bytes()).decode()
css['fonts.css'] = re.sub(r'url\((\s*["\'][^"\')]+\.woff2["\']\s*)\)', embed, css['fonts.css'])
stamp = datetime.date.today().isoformat()
block = "\n".join('<!-- ===== INLINED repo/assets/css/%s, folded %s, byte-for-byte. DO NOT HAND-EDIT. ===== -->\n<style>\n%s\n</style>' % (n, stamp, css[n]) for n in ORDER)
link_re = re.compile(r'<link rel="stylesheet" href="repo/assets/css/[a-z-]+\.css">\n?')
n = len(link_re.findall(s)); assert n == len(ORDER), 'expected %d links, found %d' % (len(ORDER), n)
s = link_re.sub('', s).replace('</head>', block + '\n</head>', 1)
open(OUT, 'w', encoding='utf-8').write(s)
print('folded %d sheets + %d faces -> %s (%d bytes)' % (n, css['fonts.css'].count('base64'), OUT, len(s)))
