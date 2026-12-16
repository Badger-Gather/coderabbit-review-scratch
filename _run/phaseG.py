#!/usr/bin/env python3
"""
Phase G — the Skills Guide comes off its island. One screen, done late and alone.

  G1  FENCE. The module mounts into <div id="skills-root"> (app.js renderSkills) and its sheet
      scopes 408 rules by that id. The root gains class="skills-root" (the id stays: the module
      script finds its root by it) and every `#skills-root` in the sheet becomes `.skills-root`.
      The three inner ids the script reads (#sSearch, #ovSearch, #sgLb) keep their ids for the
      script and gain classes for the sheet: .sg-search, .sg-ovsearch, .sg-lb.
  G2  MAP its private names onto the shared tokens. The root used to declare its own --red,
      --cream, --ink and --line (shadowing the site's), plus --redD --creamD --paper --r --rs
      --display and --okgreen. Those become the shared tokens; the module's own content palette
      (--khaki --blue --good --goodL --edge --peer* --work* --craft*) and its texture stay.
  G3  LET THE NEW LOOK IN: the guide's hand-typed corners and shadows take the shared tokens
      (cards --radius, inner corners --radius-sm, controls --radius-btn, pills --radius-pill,
      circles --radius-round; the warm rgba(80,60,20,…) shadows become --shadow / --shadow-lift).
      Its px type scale has no exact tokens and stays; it is listed with the refusals.

Visible by design on one address (#/module/skills-guide); the comparison names every change.

    python3 _run/phaseG.py            # dry run
    python3 _run/phaseG.py --apply
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css' / 'skills-guide.css'
APP = ROOT / 'repo' / 'assets' / 'js' / 'app.js'
MOD = ROOT / 'repo' / 'assets' / 'js' / 'module-skills.js'
APPLY = '--apply' in sys.argv

text = {CSS: CSS.read_text(encoding='utf-8'), APP: APP.read_text(encoding='utf-8'), MOD: MOD.read_text(encoding='utf-8')}
writes = 0
failures = []


def sub(path, rx, rep, n, note, flags=0):
    global writes
    s = text[path]
    spans = [(m.start(), m.end()) for m in re.finditer(r'/\*.*?\*/', s, flags=re.S)] if path == CSS else []
    out, last, found = [], 0, 0
    for m in re.finditer(rx, s, flags):
        if any(a <= m.start() < b for a, b in spans):
            continue
        out.append(s[last:m.start()]); out.append(m.expand(rep)); last = m.end(); found += 1
    out.append(s[last:])
    if found == 0 and n > 0 and re.search(re.escape(rep) if '\\' not in rep else rep, s):
        print(f'  already applied  {note}')
        return
    if found != n:
        print(f'  MISMATCH: {path.name}: /{rx[:60]}/ matched {found}, expected {n} — {note}')
        failures.append(note)
        return
    print(f'  {"wrote" if APPLY else "would write":12} {path.name}: {found:3d} × {note}')
    text[path] = ''.join(out)
    writes += found


# ---- G1 the fence ------------------------------------------------------------------------
sub(APP, r"\$view\.innerHTML = back \+ '<div id=\"skills-root\"></div>';",
    "$view.innerHTML = back + '<div id=\"skills-root\" class=\"skills-root\"></div>';", 1,
    'the root carries class="skills-root" (the id stays for the script)')
sub(MOD, r'<input id="sSearch" type="search"', '<input id="sSearch" class="sg-search" type="search"', 1, 'the sidebar search field gains a class')
sub(MOD, r'<input id="ovSearch" type="search"', '<input id="ovSearch" class="sg-ovsearch" type="search"', 1, 'the overview search field gains a class')
sub(MOD, r'd\.className = "lb"; d\.id = "sgLb";', 'd.className = "lb sg-lb"; d.id = "sgLb";', 1, 'the lightbox gains a class')
sub(CSS, r'#skills-root #sSearch', '.skills-root .sg-search', 3, '#sSearch → .sg-search')
sub(CSS, r'#skills-root #ovSearch', '.skills-root .sg-ovsearch', 3, '#ovSearch → .sg-ovsearch')
sub(CSS, r'#sgLb\b', '.sg-lb', 5, '#sgLb → .sg-lb')
sub(CSS, r'#skills-root\b', '.skills-root', 395, 'the fence: #skills-root → .skills-root')

# ---- G2 the token map ----------------------------------------------------------------------
sub(CSS,
    r"  --red:#B60000; --redD:#8F0000; --cream:#F2EBE1; --creamD:#EAE0D0; --paper:#fff;\n"
    r"  --ink:#393737; --khaki:#6E6136; --blue:#0A6285; --line:#E2D8C6;\n"
    r"  --good:#EAF3EC; --goodL:#BFD9C4; --okgreen:#2C5B42;",
    "  /* THE SHARED TOKENS REACH IN — 27 August 2026, port plan phase G. This root used to\n"
    "     re-declare --red, --cream, --ink and --line with values of its own (shadowing the\n"
    "     site's inside the guide) and keep private names for the pressed red, the sunken cream,\n"
    "     the card surface, the corners and the display face. Those are the site's tokens now, so\n"
    "     a change to the paper, the corner or the face reaches this screen like every other. The\n"
    "     guide's own content palette below — khaki, blue, the three level hues, its edge — is its\n"
    "     own and stays. */\n"
    "  --redD:var(--red-dark); --creamD:var(--cream-deep); --paper:var(--surface-card);\n"
    "  --khaki:#6E6136; --blue:#0A6285;\n"
    "  --good:#EAF3EC; --goodL:#BFD9C4; --okgreen:var(--done-green);",
    1, 'private brand names → the shared tokens (--red --cream --ink --line no longer shadowed)')
sub(CSS, r"  --display:'Baloo 2','Montserrat',system-ui,sans-serif;\n  --r:16px; --rs:10px;",
    "  --display:var(--font-display);\n  --r:var(--radius); --rs:var(--radius-sm);",
    1, '--display --r --rs read the shared face and corners')

# ---- G3 the new look in --------------------------------------------------------------------
sub(CSS, r'border-radius:999px', 'border-radius:var(--radius-pill)', 13, 'pills (one is the editor button\'s phone rule)')
sub(CSS, r'border-radius:50%', 'border-radius:var(--radius-round)', 2, 'circles')
sub(CSS, r'\.skills-root \.lesson\{background:var\(--paper\);border:1px solid var\(--line\);border-radius:20px;\n  box-shadow:0 6px 22px rgba\(80,60,20,\.08\);',
    '.skills-root .lesson{background:var(--paper);border:1px solid var(--line);border-radius:var(--radius);\n  box-shadow:var(--shadow);', 1,
    'the lesson card: card corner and the shared shadow')
sub(CSS, r'\.skills-root \.shot\{margin:20px 0 6px;background:var\(--cream\);border:1px solid var\(--line\);border-radius:14px;',
    '.skills-root .shot{margin:20px 0 6px;background:var(--cream);border:1px solid var(--line);border-radius:var(--radius);', 1,
    'the screenshot figure: card corner')
sub(CSS, r'border-radius:12px;overflow:hidden;cursor:zoom-in\}', 'border-radius:var(--radius-sm);overflow:hidden;cursor:zoom-in}', 1, 'the work figure: inner corner')
sub(CSS, r'position:absolute;inset:0;border-radius:12px;pointer-events:none;', 'position:absolute;inset:0;border-radius:var(--radius-sm);pointer-events:none;', 1, 'the work figure hover shadow: inner corner')
sub(CSS, r'border-radius:9px;padding:8px 9px;font:600 14px', 'border-radius:var(--radius-sm);padding:8px 9px;font:600 14px', 1, 'the sidebar item: inner corner')
sub(CSS, r'  border-radius:9px;padding:7px 10px;margin:12px 0 4px;', '  border-radius:var(--radius-sm);padding:7px 10px;margin:12px 0 4px;', 1, 'the module label: inner corner')
sub(CSS, r'\.markbtn \.box\{width:22px;height:22px;border-radius:6px;', '.markbtn .box{width:22px;height:22px;border-radius:var(--radius-btn);', 1, 'the mark-done box: control corner')
sub(CSS, r':focus-visible\{outline:3px solid var\(--red\);outline-offset:2px;border-radius:6px\}', ':focus-visible{outline:3px solid var(--red);outline-offset:2px;border-radius:var(--radius-btn)}', 1, 'the focus ring corner')
sub(CSS, r'box-shadow:0 3px 14px rgba\(80,60,20,\.05\)', 'box-shadow:var(--shadow)', 2, 'the sidebar and module cards: the shared shadow')
sub(CSS, r'box-shadow:0 10px 24px rgba\(80,60,20,\.13\)', 'box-shadow:var(--shadow-lift)', 1, 'the module card hover: the shared lift')
sub(CSS, r'box-shadow:0 8px 18px rgba\(80,60,20,\.14\)', 'box-shadow:var(--shadow-lift)', 1, 'the skill card hover: the shared lift')
sub(CSS, r'box-shadow:0 8px 20px rgba\(80,60,20,\.16\)', 'box-shadow:var(--shadow-lift)', 1, 'the work figure hover: the shared lift')
sub(CSS, r'\.skills-root \.seg\{display:flex;gap:3px;margin-top:4px\}', "/* padding:0 IS LOAD-BEARING — 27 August 2026, the fence. This sheet used to scope by id, and\n   `#skills-root *{padding:0}` (1,0,0) beat the site's own `.seg{padding:5px}` (the segmented\n   control in components.css). `.skills-root *` is (0,1,0), the same as that rule and earlier\n   in load order, so the guide's progress notches took 5px of padding and doubled in height.\n   Named here so the pairing cannot depend on order. */\n.skills-root .seg{display:flex;gap:3px;margin-top:4px;padding:0}", 1,
    'the progress notches keep padding:0 now the id no longer outranks the site\'s .seg')
sub(CSS, r'color:#fff\b', 'color:var(--white)', 12, 'white ink')
sub(CSS, r'background:#fff\b', 'background:var(--white)', 17, 'white grounds')

if failures:
    print(f'\nphaseG: {len(failures)} anchor(s) did not match their expected count — nothing written')
    sys.exit(1)
if APPLY:
    for p, s in text.items():
        p.write_text(s, encoding='utf-8')
print(f"\nphaseG: {'applied' if APPLY else 'dry run'} — {writes} replacements")
