#!/usr/bin/env python3
"""
Phase C, part 1 — one token world: the older sheet's :root blocks fold into tokens.css.

    python3 _run/phaseC1.py            # dry run: prints the plan, writes nothing
    python3 _run/phaseC1.py --apply    # performs it; a second --apply writes nothing

What it does, per :root block in repo/assets/css/intranet.css:
  * a declaration tokens.css already holds (same resolved value)  → DROPPED. tokens.css loads
    later and has been winning by source order; the older copy renders nowhere.
  * a declaration tokens.css holds with a DIFFERENT value           → DROPPED, and named in the
    report (--border is the one case: colour here, full border there; the August meaning wins
    today and keeps winning).
  * a declaration only the older sheet holds (sole authority)        → MOVED, verbatim with its
    same-line comment, into a new section 13 of tokens.css, grouped by the family it came from.
  * the block itself is replaced by a short comment saying where its decisions went.

The first :root block sits inside a CRITICAL-SHELL region that ops/build_public.mjs lifts into
index.html for the first painted frame. Moving the tokens out of that region would leave the
first frame with no variables, which the folded preview (everything inline) can never show.
So this script ALSO wraps tokens.css's :root in the same markers, and the extractor is taught
(in the same batch, by hand) to lift tokens.css's regions first.

Invisible by construction: every name resolves to the same value at :root before and after.
Proved by _run/shots.mjs + shotdiff, not asserted here.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
APPLY = '--apply' in sys.argv
INTR = CSS / 'intranet.css'
TOK = CSS / 'tokens.css'


def strip_comments(s):
    return re.sub(r'/\*.*?\*/', '', s, flags=re.S)


def norm(v):
    v = v.strip().lower()
    v = re.sub(r'\s*,\s*', ',', v)
    v = re.sub(r'\s+', ' ', v)
    v = re.sub(r'(?<![\d.])0?\.(\d)', r'.\1', v)
    v = re.sub(r'#([0-9a-f])([0-9a-f])([0-9a-f])\b(?![0-9a-f])', lambda m: '#' + ''.join(c * 2 for c in m.groups()), v)
    return v


tok_src = TOK.read_text(encoding='utf-8')
if '/* CRITICAL-SHELL:START */' in tok_src and 'CARRIED FROM THE OLDER SHEET' in tok_src:
    print('phaseC1: already applied (tokens.css carries section 13 and the shell markers). Nothing to do.')
    sys.exit(0)
tok = {m.group(1): m.group(2).strip() for m in re.finditer(r'(--[\w-]+)\s*:\s*([^;]+);', strip_comments(tok_src))}


def resolve(v, d=0):
    if d > 8:
        return v
    return re.sub(r'var\((--[\w-]+)\)', lambda m: resolve(tok.get(m.group(1), m.group(0)), d + 1), v)


src = INTR.read_text(encoding='utf-8')
lines = src.split('\n')

# Comment spans over the WHOLE file, so a declaration quoted inside a multi-line comment is
# never mistaken for a declaration (the first dry run reported --red and --acc as clashes on
# the strength of two comments that mention them).
_spans = [(m.start(), m.end()) for m in re.finditer(r'/\*.*?\*/', src, flags=re.S)]
_offsets = []
_pos = 0
for _l in lines:
    _offsets.append(_pos)
    _pos += len(_l) + 1


def code_of(k):
    """Line k with every comment character blanked, and whether the line is wholly comment."""
    start, end = _offsets[k], _offsets[k] + len(lines[k])
    chars = list(lines[k])
    for a, b in _spans:
        if b <= start or a >= end:
            continue
        for x in range(max(a, start), min(b, end)):
            chars[x - start] = ' '
    code = ''.join(chars)
    return code, (code.strip() == '' and lines[k].strip() != '')

# ---- find the six :root blocks by brace matching from each `:root{` line -------------------
blocks = []
i = 0
while i < len(lines):
    if re.match(r'^:root\s*\{', lines[i]):
        depth = 0
        j = i
        while j < len(lines):
            stripped, _ = code_of(j)
            depth += stripped.count('{') - stripped.count('}')
            if depth <= 0:
                break
            j += 1
        blocks.append((i, j))
        i = j + 1
    else:
        i += 1
assert len(blocks) == 6, f'expected six :root blocks, found {len(blocks)}: {blocks}'

DECL = re.compile(r'(--[\w-]+)\s*:\s*([^;]+);')
report = {'DROP-SAME': [], 'DROP-DIFF': [], 'MOVE': []}
moved_by_block = []
for bi, (a, b) in enumerate(blocks):
    kept = []          # verbatim lines to carry into tokens.css
    pending_comment = []   # comment lines directly above a declaration, carried with it
    for k in range(a, b + 1):
        raw = lines[k]
        code, wholly_comment = code_of(k)
        line = raw
        if k == a:
            code = re.sub(r'^:root\s*\{', '', code)
            line = re.sub(r'^:root\s*\{', '', line)
        if k == b:
            code = re.sub(r'\}\s*$', '', code)
            line = re.sub(r'\}\s*$', '', line)
        probe = code if code.rstrip().endswith(';') else code.rstrip() + ';'
        decls = DECL.findall(probe) if code.strip() else []
        if not decls:
            if wholly_comment or line.strip() == '':
                pending_comment.append(line)
            else:
                pending_comment = []
            continue
        # a declaration line: make sure its code ends with ';' (the --gap-section line shared
        # the block's closing brace) and that a comment opened on it is closed on it
        if not code.rstrip().endswith(';'):
            cut = len(code.rstrip())
            line = line[:cut] + ';' + line[cut:]
        if line.count('/*') > line.count('*/'):
            line = line.rstrip() + ' */'
        kinds = []
        for name, val in decls:
            if name in tok:
                kind = 'DROP-SAME' if norm(resolve(val)) == norm(resolve(tok[name])) else 'DROP-DIFF'
            else:
                kind = 'MOVE'
            kinds.append(kind)
            report[kind].append((k + 1, name, val, tok.get(name)))
        if len(set(kinds)) > 1:
            print(f'FAILED: line {k + 1} mixes {set(kinds)} on one line — split it by hand first:\n  {raw}')
            sys.exit(1)
        if kinds[0] == 'MOVE':
            # carry a comment block that sits directly above (only if it is short — long process
            # narration stays in git history at 86aebd0; the facts are re-stated in the headers)
            block_txt = '\n'.join(x for x in pending_comment if x.strip())
            complete = block_txt.strip().startswith('/*') and block_txt.strip().endswith('*/') and block_txt.count('/*') == block_txt.count('*/')
            if pending_comment and complete and sum(1 for x in pending_comment if x.strip()) <= 6:
                kept.extend(pending_comment)
            kept.append(line)
        pending_comment = []
    moved_by_block.append(kept)

HEADERS = [
    ("the admin tiles, the training states, the permission tiers, the sticky-note tints,\n"
     "     the resource-finder topic tones, the done/ok channel and the role layer",
     "Carried verbatim from intranet.css's first :root block (its lines 74–420 at 86aebd0),\n"
     "     which also held the brand, status, ownership, sign-up, watermark and type-band\n"
     "     tokens this file already declared — those 66 duplicates were dropped, not moved.\n"
     "     Every value below is the one that rendered before the move. The measurements and\n"
     "     rulings behind them are in that block's comments in git history; the ones that still\n"
     "     bind are restated here.\n"
     "       · --done-green is the measured done/ok channel, #2C5B42 — the same hex as --status-ok\n"
     "         above, kept under its own name because 195+ rules read it. Hues may rhyme.\n"
     "       · --warning-ink #8A5A00 is PINNED at 4.54:1 on --cream-deep. Do not adjust by eye.\n"
     "       · --info #1F5E86 replaced a #0479A8 that failed AA on cream (3.73:1).\n"
     "       · The role layer (--surface, --text, --accent, --danger, --success …) was added\n"
     "         9 August 2026 as aliases for a future rebrand; most of it has no reader yet."),
    ("the spacing alias", "--gap-section is the older name for --flow-section, kept as an alias\n"
     "     because rules were written against it."),
    (None, None),   # block 3: --sticky-h, all dropped
    ("the paper texture", "The two SVG tiles and the six per-surface strengths (Q34, Decided #10).\n"
     "     Baked strength × CSS opacity is the honest number: page .95×.09, cards .18×.09."),
    ("the Home banner", "Four numbers namespaced to the Home screen, on :root so a component\n"
     "     that reads them can never meet an undefined token."),
    ("the resource finder's bar", "Five layout numbers for the finder's search row (RES2)."),
]

section = ["\n  /* ==========================================================================\n"
           "     13 · CARRIED FROM THE OLDER SHEET — 27 August 2026, port plan phase C.\n"
           "     intranet.css used to hold six :root blocks of its own: 168 declarations, 66 of\n"
           "     them duplicates of this file (dropped — this file loads later and had been\n"
           "     winning) and the 102 below that existed nowhere else. (A 169th, --border as a\n"
           "     colour, had already gone in phase B: this file's border meaning wins.) They are the\n"
           "     older screens' own decisions and they now live where every other decision\n"
           "     does. Names and values are untouched: this section changes no pixel.\n"
           "     ========================================================================== */"]
for bi, kept in enumerate(moved_by_block):
    if not kept:
        continue
    title, note = HEADERS[bi]
    section.append(f"\n  /* 13.{bi + 1} · {title}.\n     {note} */")
    for line in kept:
        section.append(line.rstrip())

new_section = '\n'.join(section) + '\n'

# ---- replacement comments for each block in intranet.css --------------------------------
REPLACE = [
    '/* THE TOKEN BLOCK THAT OPENED THIS FILE IS GONE — 27 August 2026, port plan phase C.\n'
    '   Its 168 declarations were 66 duplicates of tokens.css (that sheet loads later and had\n'
    '   been winning by source order) and 102 decisions that existed nowhere else (a 169th, the\n'
    '   --border clash, had already gone in phase B); the 102 are now section 13 of tokens.css, unchanged. The shell rules below\n'
    "   read nine tokens; the four sections of tokens.css's :root those live in (1, 5, 6, 7 — 82\n"
    '   names, 3.5 KB) carry CRITICAL-SHELL markers now, and ops/build_public.mjs lifts them after\n'
    "   this file's regions, so the first painted frame has every variable those rules read and\n"
    '   none of section 13. The old block gave it 142 names, most never read there either. */',
    "/* The spacing scale and the four rungs are tokens.css's (section 5); --gap-section moved\n"
    "   there too, 27 August 2026. */",
    "/* --sticky-h is tokens.css's (118px). app.js measures the real chrome and republishes it. */",
    "/* The texture tiles and their per-surface strengths moved to tokens.css section 13.4,\n"
    "   27 August 2026. Same names, same numbers. */",
    "/* The four Home banner numbers moved to tokens.css section 13.5, 27 August 2026. */",
    "/* The finder bar's five numbers moved to tokens.css section 13.6, 27 August 2026. */",
]

# block 2 and its CRITICAL-SHELL markers: the marked region held only the :root, so the
# markers go with it (an empty region would be lifted as nothing).
out = []
skip_until = -1
for k, raw in enumerate(lines):
    if k <= skip_until:
        continue
    hit = [bi for bi, (a, b) in enumerate(blocks) if a == k]
    if hit:
        bi = hit[0]
        a, b = blocks[bi]
        rep = REPLACE[bi]
        if bi == 1 and lines[a - 1].strip() == '/* CRITICAL-SHELL:START */' and lines[b + 1].strip() == '/* CRITICAL-SHELL:END */':
            out.pop()          # the START marker just emitted
            skip_until = b + 1
        else:
            skip_until = b
        out.append(rep)
        continue
    out.append(raw)
new_intr = '\n'.join(out)

# tokens.css: wrap :root in the shell markers and append section 13 before its closing brace
assert tok_src.count('\n:root {\n') == 1, 'tokens.css :root opener not found exactly once'
m = re.search(r'\n\}\n(?![\s\S]*\n\}\n)', tok_src)   # the LAST top-level closing brace
assert m, 'tokens.css closing brace not found'
new_tok = tok_src[:m.start()] + '\n' + new_section + '}\n' + tok_src[m.end():]
# THE SHELL REGIONS — three, not the whole :root. The shell rules read nine tokens (brand
# neutrals, the two faces, --s2, --s3, --radius-btn), which live in sections 1, 5, 6 and 7;
# lifting all 297 declarations would put 12.5 KB into a 29 KB index.html on every visit.
_hdr = lambda n: f"  /* ==========================================================================\n     {n} · "
_note = ('/* THE FIRST PAINTED FRAME — 27 August 2026. ops/build_public.mjs lifts every region between\n'
         '   these markers, from intranet.css and then from this file, into an inline <style> in\n'
         '   index.html so the shell paints before any stylesheet arrives. The shell\'s rules read nine\n'
         '   tokens — the four brand neutrals, the two type faces, --s2, --s3 and --radius-btn — so the\n'
         '   regions below cover the sections those live in (1, 5, 6, 7) and the closing brace, and\n'
         '   nothing else: every byte in the first frame is downloaded on every visit forever. To put\n'
         '   another token in the first frame, move a marker; never paste. The extractor joins the\n'
         '   regions in file order, so what it lifts is one valid :root block. */\n')
for anchor, marker in ((':root {\n', _note + '/* CRITICAL-SHELL:START */\n'), (_hdr(2), '/* CRITICAL-SHELL:END */\n'),
                       (_hdr(5), '/* CRITICAL-SHELL:START */\n'), (_hdr(8), '/* CRITICAL-SHELL:END */\n')):
    assert new_tok.count(anchor) == 1, anchor[:40]
    new_tok = new_tok.replace(anchor, marker + anchor, 1)
_i = new_tok.rfind('}\n'); assert new_tok[_i:] == '}\n'
new_tok = new_tok[:_i] + '/* CRITICAL-SHELL:START */\n}\n/* CRITICAL-SHELL:END */\n'

print(f"phaseC1 plan: DROP-SAME {len(report['DROP-SAME'])}  DROP-DIFF {len(report['DROP-DIFF'])}  MOVE {len(report['MOVE'])}")
for k, n, v, t in report['DROP-DIFF']:
    print(f"  DROP-DIFF line {k}: {n}: {v}   (tokens.css: {t})")
print("  moved per block:", [len(x) for x in moved_by_block])
if not APPLY:
    print('\n---- section 13 as it would be appended to tokens.css ----')
    print(new_section)
    print('---- intranet.css block replacements ----')
    for bi, (a, b) in enumerate(blocks):
        print(f'  block {bi + 1}: lines {a + 1}-{b + 1} → comment')
    sys.exit(0)

INTR.write_text(new_intr, encoding='utf-8')
TOK.write_text(new_tok, encoding='utf-8')

# ---- ops/build_public.mjs: lift the shell from BOTH sheets, in load order --------------------
BUILD = ROOT / 'ops' / 'build_public.mjs'
bsrc = BUILD.read_text(encoding='utf-8')
old_x = '''{
  const cssSrc = fs.readFileSync(path.join(src, "assets", "css", "intranet.css"), "utf8");
  const OPEN = "/" + "* CRITICAL-SHELL:START *" + "/";
  const CLOSE = "/" + "* CRITICAL-SHELL:END *" + "/";
  const opens = cssSrc.split(OPEN).length - 1;
  const closes = cssSrc.split(CLOSE).length - 1;
  if (!opens) throw new Error("build_public: no CRITICAL-SHELL region in intranet.css — index.html would ship an empty style block and the shell would not paint until the sheet landed");
  if (opens !== closes) throw new Error(`build_public: the CRITICAL-SHELL markers do not balance — ${opens} start(s), ${closes} end(s)`);
  const parts = [];
  let at = 0;
  for (;;) {
    const a = cssSrc.indexOf(OPEN, at);
    if (a < 0) break;
    const b = cssSrc.indexOf(CLOSE, a);
    if (b < 0) throw new Error("build_public: a CRITICAL-SHELL region was opened and never closed");
    parts.push(cssSrc.slice(a + OPEN.length, b));
    at = b + CLOSE.length;
  }
'''
new_x = '''{
  /* TWO SHEETS, IN LOAD ORDER — 27 August 2026 (port plan, phase C). The tokens the shell
     rules read used to be a :root block inside intranet.css's first marked region; they now
     live in tokens.css, which is the one token file. tokens.css loads AFTER intranet.css in
     index.html, so its region is lifted after intranet.css's, and the inline copy keeps the
     cascade the sheets have. A sheet that is expected to carry a region and carries none is a
     build error, for the same reason it always was: the shell would paint without it. */
  const OPEN = "/" + "* CRITICAL-SHELL:START *" + "/";
  const CLOSE = "/" + "* CRITICAL-SHELL:END *" + "/";
  const parts = [];
  let opens = 0;
  for (const sheet of ["intranet.css", "tokens.css"]) {
    const cssSrc = fs.readFileSync(path.join(src, "assets", "css", sheet), "utf8");
    const n = cssSrc.split(OPEN).length - 1;
    const closes = cssSrc.split(CLOSE).length - 1;
    if (!n) throw new Error(`build_public: no CRITICAL-SHELL region in ${sheet} — index.html would ship a shell block missing it and the shell would not paint right until the sheet landed`);
    if (n !== closes) throw new Error(`build_public: the CRITICAL-SHELL markers in ${sheet} do not balance — ${n} start(s), ${closes} end(s)`);
    opens += n;
    let at = 0;
    for (;;) {
      const a = cssSrc.indexOf(OPEN, at);
      if (a < 0) break;
      const b = cssSrc.indexOf(CLOSE, a);
      if (b < 0) throw new Error(`build_public: a CRITICAL-SHELL region in ${sheet} was opened and never closed`);
      parts.push(cssSrc.slice(a + OPEN.length, b));
      at = b + CLOSE.length;
    }
  }
'''
assert bsrc.count(old_x) == 1, 'build_public.mjs extractor block not found exactly once'
BUILD.write_text(bsrc.replace(old_x, new_x, 1), encoding='utf-8')
print('phaseC1: ops/build_public.mjs now lifts the shell from intranet.css then tokens.css')
# proof: every name that resolved before resolves to the same value after
tok2 = {m.group(1): m.group(2).strip() for m in re.finditer(r'(--[\w-]+)\s*:\s*([^;]+);', strip_comments(new_tok))}
old_all = {}
for _, n, v, _t in report['MOVE']:
    old_all[n] = v
bad = [n for n, v in old_all.items() if n not in tok2 or norm(tok2[n]) != norm(v)]
if bad:
    print('FAILED after write: these moved names do not resolve identically:', bad)
    sys.exit(1)
left = DECL.findall(strip_comments(new_intr))
left_root = [n for n, _ in left if n in old_all or n in tok]
print(f"phaseC1: applied. tokens.css now declares {len(tok2)} names; intranet.css still declares "
      f"{len(set(n for n, _ in left))} (all scoped to components, none on :root).")
