#!/usr/bin/env python3
"""
One skeleton batch, end to end — the discipline _skel/SKELETON-RUN.md asks for, as one command:
make the change, refold, run the gate on the addresses the batch touches, write the result into
the log, commit, move on. It refuses to commit if the gate still reports SK3, SK4, SK5 or SK6 on
any of the batch's addresses, and prints the rows so the shape can be retuned.

    python3 _run/skel_batch.py <spec.json>

spec.json:
  { "title": "the report page",                       # for the commit subject
    "shapes": { "report": {"seq": [...]} , ... },      # SKEL_SHAPE entries to add or replace
    "routes": ["#/module/report"],                     # what to measure
    "tall": { "#/module/legal": "reason" },            # optional: gates/skeleton-exemptions.json
    "comment": "one line for SKEL_SHAPE",              # optional: written above the shape(s)
    "log": "the run-log line",                         # appended to _run/RUN-LOG.md with the numbers
    "allow": ["SK3"] }                                 # optional: findings that may stand (UNPROVEN)
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / 'repo' / 'assets' / 'js' / 'app.js'
EX = ROOT / 'gates' / 'skeleton-exemptions.json'
spec = json.loads(Path(sys.argv[1]).read_text())

# ---- 1. the shapes -------------------------------------------------------------------------
src = APP.read_text(encoding='utf-8')
start = src.index('  var SKEL_SHAPE = {')
end = src.index('\n  };', start)
block = src[start:end]
for key, shape in spec['shapes'].items():
    js = json.dumps(shape, separators=(', ', ': '))
    # a key with a hyphen (notice-doc, design-system) is not an identifier and must be quoted
    name = key if re.fullmatch(r'[A-Za-z_$][\w$]*', key) else json.dumps(key)
    line = f'    {name + ":":<11}{js},'
    rx = re.compile(r'^    ' + re.escape(name) + r':\s*\{[^\n]*$', re.M)
    if rx.search(block):
        block = rx.sub(lambda m: line, block, count=1)
        print(f'  replaced  {key}')
    else:
        # append before the `_` fallback so the file reads top to bottom
        anchor = block.rindex('\n    _:')
        block = block[:anchor] + ('\n    /* ' + spec['comment'] + ' */' if spec.get('comment') else '') + '\n' + line + block[anchor:]
        print(f'  added     {key}')
# the last entry before `};` must not carry a trailing comma if it is `_` (it never does — `_` is last)
src = src[:start] + block + src[end:]
APP.write_text(src, encoding='utf-8')

# ---- 2. tall exemptions --------------------------------------------------------------------
if spec.get('tall'):
    ex = json.loads(EX.read_text(encoding='utf-8'))
    ex.setdefault('tall', {}).update(spec['tall'])
    EX.write_text(json.dumps(ex, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f"  tall      {', '.join(spec['tall'])}")

# ---- 3. refold and measure -----------------------------------------------------------------
subprocess.run(['python3', 'repo/scripts/fold_preview.py', 'repo', 'preview/Badger_Supports_Intranet_PREVIEW.html'], cwd=ROOT, check=True, capture_output=True)
env = dict(__import__('os').environ, BSI_SKEL_ROUTES=','.join(spec['routes']))
out = subprocess.run(['node', 'gates/skeleton.mjs'], cwd=ROOT, env=env, capture_output=True, text=True, timeout=600).stdout
report = json.loads((ROOT / '_skel' / 'report.json').read_text())
rows = {r['route']: r for r in report['rows']}
lines = []
# The demo person's route carries a fictional @wisc.edu address; the leak hook refuses any staged
# file that carries one outside its allowlist, and it is right to. Masked in the log and message.
mask = lambda s: re.sub(r'[A-Za-z0-9._%+-]+@wisc\.edu', '<demo member>', s)
for r in spec['routes']:
    x = rows.get(r)
    if not x:
        lines.append(f'{r}  NOT MEASURED'); continue
    real, skel = x['real'], x['skel']
    lines.append(f"{r}  stand-in {skel.get('h')}px against {x['tolerance'] and (real.get('atSwap') if not x.get('tall') else 800)}px at hand-off"
                 f" (gap {x.get('gap')}, tolerance ±{x.get('tolerance')}{'; ' + x['tall'] if x.get('tall') else ''}) · opens with {skel.get('tokens', ['?'])[0]} / page {real.get('tokens', ['?'])[0]}"
                 f" · stand-in [{' '.join(skel.get('tokens', []))}] · page [{' '.join(real.get('tokens', []))}]")
findings = [f for f in report['findings'] if f['id'] in ('SK3', 'SK4', 'SK5', 'SK6') and any(f['where'].startswith(r + ' ') or f['where'].startswith(r + '/') for r in spec['routes'])]
bad = [f for f in findings if f['id'] not in spec.get('allow', [])]
print('\n'.join('  ' + l for l in lines))
for f in findings:
    print(f"  {f['sev']} {f['id']} {f['where']}\n      {f['found'][:220]}")
if bad:
    print(f'\nskel_batch: {len(bad)} finding(s) still stand on this batch\'s addresses — not committed. Retune and run again.')
    sys.exit(1)

# ---- 4. log and commit ---------------------------------------------------------------------
unproven = [f for f in findings]
with open(ROOT / '_run' / 'RUN-LOG.md', 'a', encoding='utf-8') as fh:
    fh.write('\n- ' + spec['log'].rstrip() + '\n')
    for l in lines:
        fh.write('    · ' + mask(l) + '\n')
    for f in unproven:
        fh.write(mask(f"    · UNPROVEN {f['id']} {f['where']}: {f['found'][:200]}\n"))
files = ['repo/assets/js/app.js', '_run/RUN-LOG.md'] + (['gates/skeleton-exemptions.json'] if spec.get('tall') else [])
subprocess.run(['git', 'add'] + files, cwd=ROOT, check=True)
msg = f"Skeleton: {spec['title']}\n\n" + '\n'.join(mask(l) for l in lines) + '\n\nSK3/SK4/SK5/SK6 on ' + str(len(spec['routes'])) + ' address(es): ' + (f"{len(unproven)} standing, marked UNPROVEN in the log" if unproven else 'nothing')
subprocess.run(['git', 'commit', '-q', '-F', '-'], cwd=ROOT, input=msg, text=True, check=True)
print('\ncommitted: ' + subprocess.run(['git', 'log', '--oneline', '-1'], cwd=ROOT, capture_output=True, text=True).stdout.strip())
