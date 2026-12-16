#!/usr/bin/env python3
"""MAP.md -> MAP-VIZ.html : the map, as one self-contained page you can open.

    python3 tools/make_map_viz.py                 # MAP.md  -> MAP-VIZ.html
    python3 tools/make_map_viz.py MAP.md out.html
    python3 tools/make_map_viz.py MAP.md out.html --artifact   # body only, no <html> shell

GENERATED OUTPUT. Do not hand-edit MAP-VIZ.html: the next run overwrites it.

Every figure on the page is read out of MAP.md when it is built, so the chain is

    the tree  ->  tools/make_map.py  ->  MAP.md  ->  this  ->  MAP-VIZ.html

and nothing on the page is typed. If a number looks wrong, re-run make_map.py.

Standard library only. The two typefaces are embedded from repo/assets/fonts/,
so the file opens with no server and no network.
"""
import base64
import html
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent if HERE.name == 'tools' else HERE


def _rows(block):
    """Split a markdown table into header cells and body rows."""
    lines = [l.rstrip() for l in block.strip().splitlines() if l.strip().startswith('|')]
    if len(lines) < 2:
        return [], []
    def cells(line):
        return [c.strip() for c in line.strip().strip('|').split('|')]
    head = cells(lines[0])
    body = [cells(l) for l in lines[2:] if set(l.replace('|', '').strip()) != set('-')]
    return head, body


def tables(md):
    """Every markdown table in the document, in order, as (header, rows)."""
    out = []
    buf = []
    for line in md.splitlines():
        if line.strip().startswith('|'):
            buf.append(line)
        else:
            if len(buf) >= 2:
                out.append(_rows('\n'.join(buf)))
            buf = []
    if len(buf) >= 2:
        out.append(_rows('\n'.join(buf)))
    return out


def find_table(tbls, *header_starts):
    """First table whose header begins with these cells."""
    want = [h.lower() for h in header_starts]
    for head, body in tbls:
        if [h.lower() for h in head[:len(want)]] == want:
            return head, body
    return None, []


def strip_code(s):
    return s.replace('`', '').strip()


def parse(md):
    tbls = tables(md)
    d = {}

    # --- headline counts, from the "Measured from" sentence ------------------
    m = re.search(r'Measured from(.+?)\.\s*$', md, re.M | re.S)
    counts = {}
    if m:
        for num, label in re.findall(r'\*\*([\d,]+)\s+([a-z ]+?)\*\*', m.group(1)):
            counts[label.strip()] = int(num.replace(',', ''))
    d['counts'] = counts

    # --- 2. Where things live ------------------------------------------------
    _, rows = find_table(tbls, 'Path', 'Tracked files')
    d['dirs'] = [
        {'path': strip_code(r[0]), 'files': int(re.sub(r'\D', '', r[1]) or 0),
         'what': r[2], 'edit': r[3]}
        for r in rows if len(r) >= 4
    ]

    # --- root files, and the front-end file table ----------------------------
    # Both have the header `File | Size | What it is`, so take every match and
    # split them on whether the path sits under repo/.
    root, front = [], []
    for head, rows in tbls:
        if [h.lower() for h in head[:3]] != ['file', 'size', 'what it is']:
            continue
        for r in rows:
            if len(r) < 3:
                continue
            name = strip_code(r[0])
            kb = re.sub(r'\D', '', r[1])
            item = {'name': name, 'kb': int(kb) if kb else None, 'what': r[2]}
            (front if name.startswith('repo/') else root).append(item)
    d['root_files'] = root
    d['front_files'] = front

    # --- 3. front end: script load order ------------------------------------
    m = re.search(r'Script load order is fixed[^:]*:\*\*\s*(.+)', md)
    d['load_order'] = ([strip_code(x).rstrip('.') for x in m.group(1).split('→')]
                       if m else [])

    # --- content modules -----------------------------------------------------
    m = re.search(r'^Areas:\s*(.+)$', md, re.M)
    d['areas'] = []
    if m:
        for label, key in re.findall(r'\*\*(.+?)\*\*\s*\(`(.+?)`\)', m.group(1)):
            d['areas'].append({'key': key, 'label': label})
    _, rows = find_table(tbls, 'Module', 'Area', 'Type')
    d['modules'] = []
    for r in rows:
        if len(r) < 5:
            continue
        name = r[0]
        mm = re.match(r'`(.+?)`\s*—\s*(.+)', name)
        d['modules'].append({
            'key': mm.group(1) if mm else strip_code(name),
            'title': mm.group(2) if mm else name,
            'area': strip_code(r[1]) or None,
            'type': strip_code(r[2]),
            'data': strip_code(r[3]) or None,
            'hidden': r[4].strip().lower() == 'yes',
        })

    m = re.search(r'\*\*Routes checked by the browser gates:\s*(\d+)\*\*', md)
    d['routes'] = int(m.group(1)) if m else None

    # --- 4. tiers ------------------------------------------------------------
    _, rows = find_table(tbls, 'Tier', 'Who may call it')
    d['tiers'] = []
    for r in rows:
        if len(r) < 3:
            continue
        tier = strip_code(r[0])
        n = re.sub(r'\D', '', r[2])
        if not tier and 'total' in r[1].lower():
            d['actions_total'] = int(n)
            continue
        if tier:
            d['tiers'].append({'tier': tier, 'who': r[1], 'n': int(n) if n else 0})

    # --- every action --------------------------------------------------------
    _, rows = find_table(tbls, 'Action', 'Tier', 'Declared in')
    d['actions'] = [
        {'action': strip_code(r[0]), 'tier': strip_code(r[1]), 'file': strip_code(r[2])}
        for r in rows if len(r) >= 3
    ]

    # --- libraries -----------------------------------------------------------
    _, rows = find_table(tbls, 'File', 'What it is')
    d['libs'] = [{'file': strip_code(r[0]), 'what': r[1]} for r in rows if len(r) >= 2]

    _, rows = find_table(tbls, 'Library', 'Imported by')
    d['most_imported'] = [
        {'file': strip_code(r[0]), 'n': int(re.sub(r'\D', '', r[1]) or 0)}
        for r in rows if len(r) >= 2
    ]

    _, rows = find_table(tbls, 'File', 'Imports')
    d['imports'] = [
        {'file': strip_code(r[0]),
         'imports': [strip_code(x) for x in r[1].split(',') if strip_code(x)]}
        for r in rows if len(r) >= 2
    ]
    m = re.search(r'(\d+)\s+edges across\s+(\d+)\s+files', md)
    if m:
        d['edges'] = int(m.group(1))
        d['edge_files'] = int(m.group(2))

    # --- migrations ----------------------------------------------------------
    _, rows = find_table(tbls, 'Migration', 'Creates', 'Alters')
    d['migrations'] = []
    for r in rows:
        if len(r) < 3:
            continue
        def lst(cell):
            cell = cell.strip()
            if cell in ('—', '-', ''):
                return []
            return [strip_code(x) for x in cell.split(',') if strip_code(x)]
        d['migrations'].append({'id': strip_code(r[0]),
                                'creates': lst(r[1]), 'alters': lst(r[2])})

    # --- gates / tools / ops -------------------------------------------------
    def section_files(heading):
        m = re.search(r'###\s*`?' + re.escape(heading) + r'`?.*?\n(.*?)(?=\n##|\Z)',
                      md, re.S)
        if not m:
            return []
        head, rows = _rows(m.group(1))
        return [{'file': strip_code(r[0]), 'what': r[1]} for r in rows if len(r) >= 2]

    d['gates'] = section_files('gates/')
    d['tools'] = section_files('tools/')
    d['ops'] = section_files('ops/')

    # --- 6. generated --------------------------------------------------------
    _, rows = find_table(tbls, 'Path', 'Written by', 'Rebuild it with')
    d['generated'] = [
        {'path': strip_code(r[0]), 'by': strip_code(r[1]), 'cmd': strip_code(r[2])}
        for r in rows if len(r) >= 3
    ]

    # --- the two standing warnings, quoted, not paraphrased -------------------
    m = re.search(r'\*\*The trap this picture exists to show\.\*\*(.+?)\n\n', md, re.S)
    d['trap'] = ' '.join(m.group(1).split()) if m else ''
    m = re.search(r"\*\*A gate's result is its stdout[^*]*\*\*(.+?)\n\n", md, re.S)
    d['gate_rule'] = ' '.join(m.group(1).split()) if m else ''
    return d


CSS = r"""
:root{
  /* the intranet's own tokens, copied from repo/assets/css/tokens.css */
  --cream:#F2EBE1; --cream-deep:#EAE0D0; --paper:#FFFFFF;
  --ink:#393737; --ink-strong:#4A4644; --muted:#5C5755;
  --line:#E6DDD0; --rule-strong:#CDBBA2;
  --red:#B60000; --red-dark:#8F0000; --red-tint:#FBECEC;
  --green:#2C6E4E; --green-tint:#E7F2EC;
  --blue:#1F5E86;  --blue-tint:#E8F1F8;
  --orange:#A85207;--orange-tint:#FBEEE1;
  --yellow:#8A6100;--yellow-tint:#FAF1DC;
  --purple:#6E4194;--purple-tint:#F1EAF8;
  --grey:#57524F;  --grey-tint:#EFEDEA;
  --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
  --body:"Montserrat","Helvetica Neue",Arial,sans-serif;
  --display:"Baloo 2","Montserrat","Trebuchet MS",sans-serif;
  --dot:radial-gradient(rgba(57,55,55,.045) 1px,transparent 1px),
        radial-gradient(rgba(57,55,55,.030) 1px,transparent 1px);
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{
  margin:0; background:var(--cream); background-image:var(--dot);
  background-size:7px 7px,11px 11px; background-position:0 0,4px 5px;
  color:var(--ink); font:400 15px/1.55 var(--body);
  font-feature-settings:"tnum" 1;
}
.wrap{max-width:1220px;margin:0 auto;padding:0 20px}
h1,h2,h3,h4{font-family:var(--display);font-weight:700;letter-spacing:-.01em;margin:0}
a{color:var(--red-dark)}
a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible,[tabindex]:focus-visible{
  outline:3px solid var(--red); outline-offset:2px; border-radius:2px}
code,.mono{font-family:var(--mono);font-size:14px}

/* ---------- masthead ---------- */
.mast{padding:44px 0 30px;border-bottom:2px solid var(--ink)}
.mast .kicker{font:600 14px/1 var(--body);letter-spacing:.16em;text-transform:uppercase;color:var(--red);margin-bottom:14px}
.mast h1{font-size:clamp(34px,5.2vw,58px);line-height:1.02}
.mast .sub{max-width:62ch;margin-top:14px;color:var(--muted);font-size:16px}
.stats{display:flex;flex-wrap:wrap;gap:0;margin-top:30px;border:1px solid var(--rule-strong);background:var(--paper)}
.stat{flex:1 1 150px;min-width:0;padding:14px 16px;border-right:1px solid var(--line)}
.stat:last-child{border-right:0}
.stat b{display:block;font-family:var(--display);font-size:34px;line-height:1;font-weight:700}
.stat span{display:block;margin-top:5px;font-size:14px;color:var(--muted)}

/* ---------- nav ---------- */
.nav{position:sticky;top:0;z-index:40;background:var(--cream);border-bottom:1px solid var(--rule-strong)}
.nav .wrap{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding-top:9px;padding-bottom:9px}
.nav a{font:600 14px/1 var(--body);color:var(--ink-strong);text-decoration:none;padding:7px 2px;border-bottom:2px solid transparent;white-space:nowrap}
.nav a:hover{border-bottom-color:var(--rule-strong)}
.nav a[aria-current="true"]{border-bottom-color:var(--red);color:var(--red-dark)}
.nav form{margin-left:auto;position:relative}
.nav input{font:400 14px/1 var(--body);padding:8px 11px;width:230px;border:1px solid var(--rule-strong);background:var(--paper);color:var(--ink);border-radius:2px}
.nav input::placeholder{color:var(--muted)}

/* ---------- sections ---------- */
section{padding:52px 0 6px;scroll-margin-top:64px}
.shead{display:flex;align-items:baseline;gap:14px;border-top:1px solid var(--rule-strong);padding-top:16px;margin-bottom:8px}
.shead .n{font-family:var(--display);font-size:15px;font-weight:700;color:var(--red);letter-spacing:.1em}
.shead h2{font-size:clamp(24px,3vw,34px)}
.q{max-width:68ch;color:var(--muted);font-size:15px;margin:2px 0 22px}
.q b{color:var(--ink);font-weight:600}

/* ---------- shared bits ---------- */
.card{background:var(--paper);border:1px solid var(--line);padding:18px 20px}
.legend{display:flex;flex-wrap:wrap;gap:8px 22px;margin-top:14px;padding:12px 14px;border:1px dashed var(--rule-strong);background:rgba(255,255,255,.55);font-size:14px}
.legend .lt{font-weight:700;font-size:14px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-right:2px}
.legend .li{display:flex;align-items:center;gap:7px;color:var(--ink-strong)}
.sw{width:15px;height:15px;border:1px solid rgba(0,0,0,.28);flex:none}
.note{margin-top:16px;padding:14px 16px 14px 18px;border-left:4px solid var(--red);background:var(--red-tint);font-size:15px}
.note b{font-family:var(--display)}
.note code{background:rgba(255,255,255,.6);padding:.06em .3em}
.plain{margin-top:16px;padding:14px 16px 14px 18px;border-left:4px solid var(--rule-strong);background:var(--paper);font-size:15px}
.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
figure{margin:0;overflow-x:auto}
figcaption{font-size:14px;color:var(--muted);margin-top:9px}

/* ---------- svg diagrams ---------- */
.dia{background:var(--paper);border:1px solid var(--line);padding:10px}
.dia svg{display:block;width:100%;height:auto;min-width:760px}
.n-box{fill:var(--paper);stroke:var(--ink);stroke-width:1.5}
.n-gen{fill:#FAF7F2;stroke:var(--rule-strong);stroke-width:1.5;stroke-dasharray:5 3}
.n-live{fill:var(--cream-deep);stroke:var(--ink);stroke-width:1.5}
.n-trap{fill:var(--red-tint);stroke:var(--red);stroke-width:2}
.n-t{font:600 15px var(--body);fill:var(--ink)}
.n-s{font:400 14px var(--mono);fill:var(--muted)}
.n-c{font:400 14px var(--body);fill:var(--muted)}
.e{stroke:var(--ink);stroke-width:1.6;fill:none;marker-end:url(#ar)}
.e-d{stroke:var(--muted);stroke-width:1.6;fill:none;stroke-dasharray:6 4;marker-end:url(#ard)}
.e-r{stroke:var(--red);stroke-width:2;fill:none;marker-end:url(#arr)}
.e-l{font:400 14px var(--mono);fill:var(--muted)}
.lane{font:700 14px var(--body);fill:var(--muted);letter-spacing:.14em}
.laneband{fill:rgba(57,55,55,.035)}

/* ---------- proportion bar ---------- */
.pbar{display:flex;width:100%;height:44px;border:1px solid var(--ink);background:var(--paper);overflow:hidden}
.pseg{position:relative;display:flex;align-items:center;justify-content:center;border-right:1px solid var(--paper);
  font:600 14px var(--mono);color:#fff;overflow:hidden;white-space:nowrap;min-width:2px;transition:filter .12s}
.pseg:last-child{border-right:0}
.pseg:hover,.pseg:focus-visible{filter:brightness(1.18)}
.pkey{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:10px;font-size:14px;color:var(--muted)}
.pkey span{display:flex;align-items:center;gap:6px}

/* ---------- row lists ---------- */
table{border-collapse:collapse;width:100%;font-size:14.5px;background:var(--paper)}
th,td{border-bottom:1px solid var(--line);padding:9px 11px;text-align:left;vertical-align:top}
th{background:var(--cream-deep);font:700 14px var(--body);white-space:nowrap}
.stickyhead thead th{position:sticky;top:0;z-index:5;box-shadow:0 1px 0 var(--rule-strong)}
tbody tr:hover{background:#FDFBF7}
td.num{text-align:right;font-family:var(--mono);white-space:nowrap}
.rowbar{display:block;height:9px;background:var(--rule-strong);min-width:2px}
.tag{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border:1px solid;font:600 14px var(--body);white-space:nowrap}
.path{font-family:var(--mono);font-size:14px;white-space:nowrap}

/* ---------- module grid ---------- */
.filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;align-items:center}
.filters .fl{font-size:14px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-right:4px}
.chip{font:600 14px var(--body);padding:6px 12px;border:1px solid var(--rule-strong);background:var(--paper);color:var(--ink-strong);cursor:pointer;border-radius:2px}
.chip[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:#fff}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(238px,1fr));gap:12px}
.mod{background:var(--paper);border:1px solid var(--line);border-left:6px solid var(--grey);padding:12px 14px}
.mod.hid{border-style:dashed;border-left-style:solid;background:#FBF8F4}
.mod h4{font-size:16px;line-height:1.25}
.mod .k{font-family:var(--mono);font-size:14px;color:var(--muted);margin-top:3px;overflow-wrap:anywhere}
.mod .meta{margin-top:9px;display:flex;flex-wrap:wrap;gap:6px}
.mod .df{margin-top:8px;font-family:var(--mono);font-size:14px;color:var(--muted);word-break:break-all}

/* ---------- action table ---------- */
.tierbar{display:flex;gap:0;border:1px solid var(--ink);height:56px;background:var(--paper);overflow:hidden}
.tierseg{display:flex;flex-direction:column;align-items:center;justify-content:center;border-right:1px solid var(--ink);min-width:0;padding:0 2px;overflow:hidden}
.tierseg:last-child{border-right:0}
.tierseg b{font-family:var(--display);font-size:20px;line-height:1}
.tierseg span{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.t-public{background:#F7F4EF}.t-user{background:#EAE0D0}.t-admin{background:#D6C5AC}
.t-area{background:#BFA684}.t-super{background:var(--red-tint);box-shadow:inset 0 0 0 2px var(--red)}
.tt{border-color:var(--rule-strong)}
.tt.public{background:#F7F4EF;color:#4A4644}
.tt.user{background:#EAE0D0;color:#3A342E}
.tt.admin{background:#D6C5AC;color:#332A1D}
.tt.area{background:#BFA684;color:#2A2216}
.tt.super{background:var(--red-tint);color:var(--red-dark);border-color:var(--red)}
.hitcount{font-size:14px;color:var(--muted);margin:10px 0}
mark{background:#FFF0A8;color:inherit;padding:0 1px}

/* ---------- timeline ---------- */
.tl{position:relative;padding-left:30px}
.tl::before{content:"";position:absolute;left:8px;top:6px;bottom:6px;width:2px;background:var(--rule-strong)}
.tlr{position:relative;padding:11px 0 11px 6px;border-bottom:1px solid var(--line)}
.tlr:last-child{border-bottom:0}
.tlr::before{content:"";position:absolute;left:-27px;top:17px;width:12px;height:12px;background:var(--paper);border:2px solid var(--ink);border-radius:50%}
.tlr.new::before{background:var(--ink)}
.tlr .mid{font-family:var(--mono);font-weight:600;font-size:14.5px}
.tbl-chip{display:inline-block;font-family:var(--mono);font-size:14px;padding:2px 8px;margin:4px 5px 0 0;background:var(--cream-deep);border:1px solid var(--rule-strong)}
.tbl-chip.alt{background:transparent;border-style:dashed}

/* ---------- search results ---------- */
#results{display:none;margin:0 0 14px}
#results.on{display:block}
#results ol{list-style:none;margin:0;padding:0;max-height:420px;overflow:auto;border:1px solid var(--rule-strong);background:var(--paper)}
#results li{border-bottom:1px solid var(--line)}
#results li:last-child{border-bottom:0}
#results a{display:flex;gap:12px;align-items:baseline;padding:9px 13px;text-decoration:none;color:var(--ink)}
#results a:hover{background:var(--cream)}
#results .kind{font:600 14px var(--body);color:var(--muted);min-width:96px;text-transform:lowercase}
#results .nm{font-family:var(--mono);font-size:14px;overflow-wrap:anywhere}
#results .ds{font-size:14px;color:var(--muted);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:target{animation:flash 1.6s ease-out}
@keyframes flash{from{background:#FFF0A8}to{background:transparent}}

footer{margin-top:56px;padding:26px 0 60px;border-top:2px solid var(--ink);font-size:14px;color:var(--muted)}
footer .wrap>p{max-width:70ch}

@media (max-width:720px){
  .nav{position:static}
  section{scroll-margin-top:8px}
  .mast h1{overflow-wrap:anywhere}
  #results .kind{min-width:0}
  #results a{flex-wrap:wrap}
  .tierseg span{font-size:14px}
  .nav form{margin-left:0;width:100%}
  .nav input{width:100%}
  th{position:static}
  .stat{flex-basis:50%;border-bottom:1px solid var(--line)}
}
@media (prefers-reduced-motion:reduce){
  *{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
@media (prefers-color-scheme:dark){
  /* the intranet has no dark theme; it deepens the paper after dark instead. */
  :root:not([data-theme="light"]){--cream:#EDE1D2;--cream-deep:#E2D4C2}
}
@media print{
  .nav,#results,.filters{display:none!important}
  body{background:#fff;font-size:11pt}
  section{page-break-inside:auto;padding-top:18px}
  .dia,.card,table{page-break-inside:avoid}
  .dia svg{min-width:0}
  a{color:inherit;text-decoration:none}
}
"""



E = lambda s: html.escape(str(s), quote=True)


def M(s):
    """MAP.md's own inline markdown, rendered rather than shown raw."""
    t = E(s)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'(?<![*\w])\*([^*]+)\*(?!\*)', r'<i>\1</i>', t)
    return t

# --- the ownership palette, from badger-intranet-design -----------------------
AREA_COLOR = {
    'engagement': ('#8A6100', '#FAF1DC'),
    'programs':   ('#1F5E86', '#E8F1F8'),
    'wellness':   ('#2C6E4E', '#E7F2EC'),
    'business':   ('#6E4194', '#F1EAF8'),
    'executive':  ('#B60000', '#FBECEC'),
    '':           ('#57524F', '#EFEDEA'),
}
# Directories: colour AND glyph, so the encoding never depends on colour alone.
EDIT_STYLE = {
    'EDIT THIS':      ('#B60000', '▲', 'you change this by hand'),
    'edit with care': ('#8A6100', '◆', 'machinery — change it knowingly'),
    'reference':      ('#1F5E86', '○', 'read it, do not change it'),
    'history':        ('#57524F', '·', 'a pointer into git history'),
}
TIER_GLYPH = {'public': '○', 'user': '◑', 'admin': '●',
              'area': '◧', 'super': '▲'}


# ---------------------------------------------------------------- fonts -----
FONT_DIRS = [ROOT / 'repo' / 'assets' / 'fonts', HERE / 'fonts']


def fonts_css():
    """The site's own two typefaces, embedded so the file needs no network.

    Read from repo/assets/fonts/ — the same files fonts.css serves. If they are
    missing the page still renders, in the fallback stack named in --body.
    """
    faces = [('Montserrat', 400, 'montserrat-400.woff2'),
             ('Montserrat', 600, 'montserrat-600.woff2'),
             ('Montserrat', 700, 'montserrat-700.woff2'),
             ('Baloo 2', 600, 'baloo2-600.woff2'),
             ('Baloo 2', 700, 'baloo2-700.woff2')]
    out, missing = [], []
    for fam, wt, fn in faces:
        p = next((d / fn for d in FONT_DIRS if (d / fn).exists()), None)
        if p is None:
            missing.append(fn)
            continue
        b64 = base64.b64encode(p.read_bytes()).decode()
        out.append("@font-face{font-family:'%s';font-style:normal;font-weight:%d;"
                   "font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}"
                   % (fam, wt, b64))
    if missing:
        print('  note: no woff2 found for ' + ', '.join(missing) +
              ' — the page will use the fallback stack', file=sys.stderr)
    return ''.join(out)


# ------------------------------------------------------------ svg helpers ---
def box(x, y, w, h, title, sub='', cls='n-box', tw=None):
    """A labelled node. `title` may be a list of lines."""
    lines = title if isinstance(title, list) else [title]
    o = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" class="{cls}" rx="2"/>']
    ty = y + (h - (len(lines) * 19 + (18 if sub else 0))) / 2 + 15
    for ln in lines:
        o.append(f'<text x="{x + w/2:.0f}" y="{ty:.0f}" class="{tw or "n-t"}" '
                 f'text-anchor="middle">{E(ln)}</text>')
        ty += 19
    if sub:
        o.append(f'<text x="{x + w/2:.0f}" y="{ty + 1:.0f}" class="n-s" '
                 f'text-anchor="middle">{E(sub)}</text>')
    return ''.join(o)


def arrow(x1, y1, x2, y2, label='', cls='e', dy=-8, mid=None):
    if mid:
        d = f'M{x1},{y1} L{mid[0]},{mid[1]} L{x2},{y2}'
    else:
        d = f'M{x1},{y1} L{x2},{y2}'
    o = [f'<path d="{d}" class="{cls}"/>']
    if label:
        lx, ly = ((x1 + x2) / 2, (y1 + y2) / 2) if not mid else mid
        o.append(f'<text x="{lx:.0f}" y="{ly + dy:.0f}" class="e-l" '
                 f'text-anchor="middle">{E(label)}</text>')
    return ''.join(o)


DEFS = '''<defs>
 <marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"
   orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#393737"/></marker>
 <marker id="ard" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"
   orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#5C5755"/></marker>
 <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"
   orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#B60000"/></marker>
</defs>'''


# ------------------------------------------------------------- diagram 1 ----
def dia_pipeline(d):
    s = [f'<svg viewBox="0 0 1160 470" role="img" aria-label="Two lanes leave the '
         'source tree. The top lane builds the folded preview that every browser '
         'check reads. The bottom lane builds the published bundle that members '
         'use. The lanes never meet.">', DEFS]
    s.append('<rect x="330" y="30" width="820" height="150" class="laneband"/>')
    s.append('<rect x="330" y="252" width="820" height="150" class="laneband"/>')
    s.append('<text x="336" y="24" class="lane">CHECK LANE — WHAT THE GATES SEE</text>')
    s.append('<text x="336" y="246" class="lane">PUBLISH LANE — WHAT MEMBERS SEE</text>')

    s.append(box(20, 155, 200, 120, ['repo/', 'netlify/'],
                 'what you edit', 'n-box'))
    n_edit = sum(x['files'] for x in d['dirs'] if x['edit'] == 'EDIT THIS')
    s.append(f'<text x="120" y="292" class="n-c" text-anchor="middle">'
             f'{n_edit} tracked files</text>')

    s.append(box(345, 62, 250, 92, ['preview/…PREVIEW.html'],
                 'one folded file, demo data', 'n-gen'))
    s.append(box(660, 62, 220, 92, ['gates/ · ops/'],
                 'every browser check', 'n-box'))
    s.append(box(930, 62, 210, 92, ['a green check'],
                 'proves the Mock', 'n-trap'))

    s.append(box(345, 285, 250, 92, ['public/'], 'the published bundle', 'n-gen'))
    s.append(box(660, 285, 105, 92, ['Netlify', 'CDN'], '', 'n-live'))
    s.append(box(790, 285, 90, 92, ['POST', '/api'], '', 'n-live'))
    s.append(box(930, 285, 210, 92, ['Postgres'], 'Neon', 'n-live'))

    s.append(arrow(220, 190, 341, 110, '', 'e', mid=(280, 110)))
    s.append('<text x="338" y="98" class="e-l" text-anchor="end">'
             'repo/scripts/fold_preview.py</text>')
    s.append(arrow(595, 108, 656, 108, 'reads', 'e-d', -10))
    s.append(arrow(880, 108, 926, 108, '', 'e'))
    s.append(arrow(220, 240, 341, 331, '', 'e', mid=(280, 331)))
    s.append('<text x="338" y="352" class="e-l" text-anchor="end">'
             'ops/build_public.mjs</text>')
    s.append(arrow(595, 331, 656, 331, 'git push main', 'e', -56))
    s.append(arrow(765, 331, 786, 331, '', 'e'))
    s.append(arrow(880, 331, 926, 331, '', 'e'))

    # the divider that is the whole point of the picture
    s.append('<path d="M330,216 L1150,216" stroke="#B60000" stroke-width="1.5" '
             'stroke-dasharray="3 5" fill="none"/>')
    s.append('<text x="740" y="211" class="e-l" text-anchor="middle" '
             'fill="#B60000">the two lanes never meet</text>')

    s.append(box(430, 410, 250, 52, ['ops/dev.mjs'], '', 'n-box'))
    s.append(arrow(680, 436, 835, 436, '', 'e-r', mid=(835, 436)))
    s.append('<text x="845" y="459" class="e-l" fill="#B60000">'
             'the only local rig that drives this lane</text>')
    s.append('<path d="M835,436 L835,381" class="e-r"/>')
    s.append('</svg>')
    return ''.join(s)


# ------------------------------------------------------------- diagram 6 ----
def dia_backend(d):
    per = {}
    for a in d['actions']:
        per[a['file']] = per.get(a['file'], 0) + 1
    acts = [('content.mjs', 'netlify/actions/content.mjs'),
            ('events.mjs', 'netlify/actions/events.mjs'),
            ('people.mjs', 'netlify/actions/people.mjs'),
            ('training.mjs', 'netlify/actions/training.mjs')]
    top = d['most_imported'][:6]
    s = [f'<svg viewBox="0 0 1160 560" role="img" aria-label="One request enters '
         'one router, which fans out to four action files, all of which stand on '
         'a shared library layer that alone talks to Postgres.">', DEFS]
    s.append(box(400, 20, 360, 66, ['the page — repo/assets/js/app.js'], '',
                 'n-box'))
    n_router = per.get('netlify/functions/api.mjs', 0)
    s.append(arrow(580, 86, 580, 128, 'POST /api', 'e', -6))
    s.append(box(330, 130, 500, 74, ['netlify/functions/api.mjs'],
                 f'refuses an unknown or untiered action · {n_router} declared here',
                 'n-box'))

    x = 55
    for label, path in acts:
        s.append(box(x, 262, 240, 74, [label], f'{per.get(path, 0)} actions', 'n-box'))
        s.append(arrow(580, 204, x + 120, 258, '', 'e', mid=(x + 120, 232)))
        x += 265

    s.append('<rect x="55" y="392" width="1050" height="86" class="n-box"/>')
    s.append('<text x="72" y="416" class="n-t">netlify/lib/ — shared rules, one fact each</text>')
    tx = 72
    for lib in top:
        nm = lib['file'].split('/')[-1]
        w = max(96, 9 * len(nm) + 46)
        s.append(f'<rect x="{tx}" y="430" width="{w}" height="30" fill="#EAE0D0" '
                 f'stroke="#CDBBA2"/>')
        s.append(f'<text x="{tx + 9}" y="450" class="n-s">{E(nm)} ×{lib["n"]}</text>')
        tx += w + 9
    s.append(f'<text x="{tx + 4}" y="450" class="n-c">… and more</text>')

    for i in range(4):
        cx = 175 + i * 265
        s.append(f'<path d="M{cx},336 L{cx},388" class="e"/>')
    s.append('<path d="M830,167 L1128,167 L1128,388" class="e-d"/>')
    s.append('<text x="1124" y="158" class="e-l" text-anchor="end">'
             'the router uses them too</text>')

    s.append(arrow(580, 478, 580, 512, '', 'e'))
    s.append(box(430, 514, 300, 44, ['Postgres'], '', 'n-live'))
    s.append('</svg>')
    return ''.join(s)


# ----------------------------------------------------------------- pieces ---
def legend(title, items):
    li = ''.join(
        f'<span class="li"><span class="sw" style="background:{c}"></span>'
        f'<span aria-hidden="true">{E(g)}</span> {E(t)}</span>' for c, g, t in items)
    return f'<div class="legend"><span class="lt">{E(title)}</span>{li}</div>'


def shead(n, title, question):
    return (f'<div class="shead"><span class="n">{E(n)}</span><h2>{E(title)}</h2></div>'
            f'<p class="q">{question}</p>')


def sec_territory(d):
    dirs = d['dirs']
    root_n = len(d['root_files'])
    total = sum(x['files'] for x in dirs) + root_n
    segs, rows = [], []
    for x in dirs:
        col, glyph, _ = EDIT_STYLE.get(x['edit'], EDIT_STYLE['reference'])
        pct = 100 * x['files'] / total
        lbl = x['path'] if pct > 6 else ''
        segs.append(
            f'<span class="pseg" style="width:{pct:.3f}%;background:{col}" '
            f'tabindex="0" title="{E(x["path"])} — {x["files"]} files — {E(x["edit"])}">'
            f'{E(lbl)}</span>')
        w = 100 * x['files'] / dirs[0]['files']
        rows.append(
            f'<tr><td class="path">{E(x["path"])}</td>'
            f'<td class="num">{x["files"]}</td>'
            f'<td style="width:22%"><span class="rowbar" style="width:{w:.1f}%;'
            f'background:{col}"></span></td>'
            f'<td><span class="tag" style="color:{col};border-color:{col};'
            f'background:{col}18">{E(glyph)} {E(x["edit"])}</span></td>'
            f'<td>{M(x["what"])}</td></tr>')
    pct = 100 * root_n / total
    segs.append(f'<span class="pseg" style="width:{pct:.3f}%;background:#8E8681" '
                f'tabindex="0" title="{root_n} files at the root">·</span>')
    rows.append(
        f'<tr><td class="path">(root)</td><td class="num">{root_n}</td>'
        f'<td><span class="rowbar" style="width:{100*root_n/dirs[0]["files"]:.1f}%;'
        f'background:#8E8681"></span></td><td><span class="tag" '
        f'style="color:#57524F;border-color:#57524F;background:#57524F18">'
        f'· mixed</span></td>'
        f'<td>Configuration, the six documents, and the approved preview files.</td></tr>')

    lg = legend('Do you edit it', [(c, g, f'{k} — {w}')
                                   for k, (c, g, w) in EDIT_STYLE.items()])
    editable = sum(x['files'] for x in dirs if x['edit'] == 'EDIT THIS')
    return f'''<section id="territory">
{shead('02', 'Where the mass is',
       'Of <b>%d</b> tracked files, <b>%d</b> sit in the two directories you change by '
       'hand. Everything else is machinery, reference, or history. Width is file count.'
       % (total, editable))}
<div class="pbar">{''.join(segs)}</div>
<div class="pkey"><span>each block is one directory, sized by tracked files</span>
<span>hover a block for its name</span></div>
{lg}
<div class="scroll" style="margin-top:20px"><table>
<thead><tr><th>Directory</th><th>Files</th><th>Share</th><th>Do you edit it</th><th>What it is</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></div>
</section>'''


def sec_frontend(d):
    chain = ' <span style="color:#B60000">→</span> '.join(
        f'<span class="tag" style="border-color:#CDBBA2;background:#fff">{E(x)}</span>'
        for x in d['load_order'])
    js = [f for f in d['front_files'] if f['name'].endswith('.js') and f['kb']]
    css = [f for f in d['front_files'] if f['name'].endswith('.css') and f['kb']]

    def bars(files, colour):
        mx = max(f['kb'] for f in files)
        out = []
        for f in sorted(files, key=lambda x: -x['kb']):
            gen = 'GENERATED' in (f['what'] or '')
            nm = f['name'].split('/')[-1]
            style = (f'width:{100*f["kb"]/mx:.1f}%;background:{colour};'
                     + ('opacity:.4' if gen else ''))
            out.append(
                f'<tr><td class="path">{E(nm)}{" <span class=n-c style=color:#5C5755>gen</span>" if gen else ""}</td>'
                f'<td class="num">{f["kb"]:,} KB</td>'
                f'<td style="width:46%"><span class="rowbar" style="{style}"></span></td></tr>')
        return ''.join(out)

    jt = sum(f['kb'] for f in js)
    ct = sum(f['kb'] for f in css)
    return f'''<section id="frontend">
{shead('03', 'The front end',
       'One page, one script order, and two files that carry almost all of the weight: '
       '<b>app.js</b> is %d%% of the JavaScript and <b>intranet.css</b> is %d%% of the '
       'stylesheet. Faded bars are generated files — never hand-edit those.'
       % (round(100 * max(f['kb'] for f in js) / jt),
          round(100 * max(f['kb'] for f in css) / ct)))}
<div class="card"><p style="margin:0 0 10px;font-weight:600">Script load order is fixed and part of the cascade</p>
<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">{chain}</div></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:18px;margin-top:18px">
<figure><table><thead><tr><th>JavaScript</th><th>Size</th><th>{jt:,} KB total</th></tr></thead>
<tbody>{bars(js, '#6E4194')}</tbody></table></figure>
<figure><table><thead><tr><th>Stylesheets</th><th>Size</th><th>{ct:,} KB total</th></tr></thead>
<tbody>{bars(css, '#1F5E86')}</tbody></table></figure>
</div>
<p class="plain"><b>{d['routes']} routes</b> are visited by the browser gates, listed in
<code>gates/routes.json</code>. Adding a route means adding it there in the same edit, or the
gates never visit it.</p>
</section>'''


def sec_modules(d):
    areas = d['areas']
    lookup = {a['key']: a['label'] for a in areas}
    cards = []
    for m in sorted(d['modules'], key=lambda x: (x['area'] or 'zzz', x['key'])):
        key = (m['area'] or '')
        short = key.split('-')[0] if key else ''
        col, tint = AREA_COLOR.get(short, AREA_COLOR[''])
        al = lookup.get(m['area'], 'no area')
        hid = ' hid' if m['hidden'] else ''
        tags = [f'<span class="tag" style="color:{col};border-color:{col};'
                f'background:{tint}">{E(al)}</span>',
                f'<span class="tag" style="color:#5C5755;border-color:#CDBBA2;'
                f'background:#fff">{E(m["type"])}</span>']
        if m['hidden']:
            tags.append('<span class="tag" style="color:#57524F;border-color:#57524F;'
                        'background:#EFEDEA">⊘ hidden</span>')
        df = (f'<div class="df">{E(m["data"])}</div>' if m['data']
              else '<div class="df">no data file</div>')
        cards.append(
            f'<article class="mod{hid}" style="border-left-color:{col}" '
            f'data-area="{E(short)}" data-hidden="{str(m["hidden"]).lower()}" '
            f'data-s="{E((m["key"] + " " + m["title"] + " " + m["type"]).lower())}">'
            f'<h4>{E(m["title"])}</h4><div class="k">{E(m["key"])}</div>'
            f'<div class="meta">{"".join(tags)}</div>{df}</article>')
    chips = ['<button class="chip" data-f="all" aria-pressed="true">All 21</button>']
    for a in areas:
        short = a['key'].split('-')[0]
        n = sum(1 for m in d['modules'] if (m['area'] or '').split('-')[0] == short)
        chips.append(f'<button class="chip" data-f="area:{E(short)}" '
                     f'aria-pressed="false">{E(a["label"])} {n}</button>')
    nh = sum(1 for m in d['modules'] if m['hidden'])
    chips.append(f'<button class="chip" data-f="area:" aria-pressed="false">No area '
                 f'{sum(1 for m in d["modules"] if not m["area"])}</button>')
    chips.append(f'<button class="chip" data-f="hidden" aria-pressed="false">'
                 f'Hidden {nh}</button>')
    chips.append(f'<button class="chip" data-f="visible" aria-pressed="false">'
                 f'Live {len(d["modules"]) - nh}</button>')
    lg = legend('Colour is ownership', [
        (AREA_COLOR[a['key'].split('-')[0]][0], '■', a['label']) for a in areas
    ] + [('#57524F', '■', 'no area'), ('#FBF8F4', '⊘',
          'dashed edge = hidden from members')])
    return f'''<section id="modules">
{shead('04', 'The 21 content modules',
       '<b>%d</b> are live for members; <b>%d</b> are hidden. Colour is the directorate '
       'that owns the module, the same six hues the site itself uses — never a '
       'seventh.' % (len(d['modules']) - nh, nh))}
<div class="filters"><span class="fl">Show</span>{''.join(chips)}</div>
{lg}
<div class="grid" id="modgrid" style="margin-top:16px">{''.join(cards)}</div>
<p class="hitcount" id="modcount"></p>
</section>'''


def sec_backend(d):
    tiers = d['tiers']
    total = d['actions_total']
    segs = []
    for t in tiers:
        pct = 100 * t['n'] / total
        segs.append(
            f'<div class="tierseg t-{E(t["tier"])}" style="width:{pct:.3f}%" '
            f'title="{E(t["tier"])} — {E(t["who"])} — {t["n"]} actions">'
            f'<b>{t["n"]}</b><span>{E(TIER_GLYPH.get(t["tier"], ""))}'
            f'{(" " + E(t["tier"])) if pct >= 9 else ""}</span></div>')
    rows = []
    for a in d['actions']:
        f = a['file'].split('/')[-1]
        rows.append(
            f'<tr data-tier="{E(a["tier"])}" data-s="{E((a["action"]+" "+f).lower())}">'
            f'<td class="path">{E(a["action"])}</td>'
            f'<td><span class="tag tt {E(a["tier"])}">{E(TIER_GLYPH.get(a["tier"],""))} '
            f'{E(a["tier"])}</span></td>'
            f'<td class="path" style="color:#5C5755">{E(a["file"])}</td></tr>')
    chips = ['<button class="chip" data-t="all" aria-pressed="true">All 107</button>']
    for t in tiers:
        chips.append(f'<button class="chip" data-t="{E(t["tier"])}" aria-pressed="false">'
                     f'{E(TIER_GLYPH.get(t["tier"],""))} {E(t["tier"])} {t["n"]}</button>')
    who = ''.join(f'<tr><td><span class="tag tt {E(t["tier"])}">'
                  f'{E(TIER_GLYPH.get(t["tier"],""))} {E(t["tier"])}</span></td>'
                  f'<td>{E(t["who"])}</td><td class="num">{t["n"]}</td></tr>'
                  for t in tiers)
    return f'''<section id="backend">
{shead('05', 'Who may call what',
       'One function answers <code>POST /api</code>. All <b>%d</b> actions declare a tier, '
       'and <code>assertTiers()</code> refuses to let the backend start if one is missing '
       'or misspelt. Darker means further from the public.' % total)}
<div class="tierbar">{''.join(segs)}</div>
{legend('Tier', [('#F7F4EF','○','public — anyone, signed out'),
                 ('#EAE0D0','◑','user — any signed-in member'),
                 ('#D6C5AC','●','admin — any director'),
                 ('#BFA684','◧','area — a director, own directorate only'),
                 ('#FBECEC','▲','super — super admin only')])}
<div class="scroll" style="margin-top:18px;max-width:560px"><table>
<thead><tr><th>Tier</th><th>Who may call it</th><th>Actions</th></tr></thead>
<tbody>{who}</tbody></table></div>
<div class="filters" style="margin-top:26px"><span class="fl">Filter</span>{''.join(chips)}
<input id="actq" type="search" placeholder="find an action…"
  style="font:400 14px var(--body);padding:6px 11px;border:1px solid #CDBBA2;background:#fff;border-radius:2px">
</div>
<p class="hitcount" id="actcount"></p>
<div class="scroll" style="max-height:560px;overflow-y:auto;border:1px solid #E6DDD0"><table id="acttable" class="stickyhead">
<thead><tr><th>Action</th><th>Tier</th><th>Declared in</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></div>
<p class="plain">The table in <code>MAP.md</code> is built from two independent readings of
<code>netlify/functions/api.mjs</code> — the imports, and the source text — because a
list of who may call what is a security claim, not a convenience.</p>
</section>'''


def sec_libs(d):
    mx = d['most_imported'][0]['n']
    bars = ''.join(
        f'<tr><td class="path">{E(l["file"])}</td><td class="num">{l["n"]}</td>'
        f'<td style="width:52%"><span class="rowbar" style="width:'
        f'{100*l["n"]/mx:.1f}%;background:#2C6E4E"></span></td></tr>'
        for l in d['most_imported'])
    what = {l['file']: l['what'] for l in d['libs']}
    imp = ''.join(
        f'<tr><td class="path">{E(i["file"])}</td><td class="num">{len(i["imports"])}</td>'
        f'<td>{" ".join(f"<span class=tbl-chip>{E(x)}</span>" for x in i["imports"])}</td></tr>'
        for i in sorted(d['imports'], key=lambda x: -len(x['imports'])))
    return f'''<section id="libs">
{shead('06', 'What stands on what',
       'The backend is <b>%d</b> import edges across <b>%d</b> files. A change to a file '
       'near the bottom reaches everything above it — those are where the '
       'one-copy-of-any-fact rule is doing the most work.' % (d['edges'], d['edge_files']))}
<div class="dia scroll">{dia_backend(d)}</div>
{legend('Lines', [('#393737','—','solid: calls into'),
                  ('#5C5755','– –','dashed: the router uses the libraries directly too'),
                  ('#EAE0D0','■','a shared library, with its importer count')])}
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px;margin-top:22px">
<figure><table><thead><tr><th>Most-imported library</th><th>By</th><th></th></tr></thead>
<tbody>{bars}</tbody></table>
<figcaption>Ten of the {len(d['libs'])} files in <code>netlify/</code>. The rest are imported once or twice.</figcaption></figure>
<figure><details open><summary style="font:600 15px var(--body);padding:10px 0">
Every import, file by file</summary>
<div class="scroll" style="max-height:520px;overflow-y:auto;border:1px solid #E6DDD0">
<table class="stickyhead"><thead><tr><th>File</th><th>Imports</th><th>What it pulls in</th></tr></thead>
<tbody>{imp}</tbody></table></div></details></figure>
</div>
</section>'''


def sec_checks(d):
    names = [g['file'].split('/')[-1][:-4] for g in d['gates']]
    cal = {n[4:] for n in names if n.startswith('cal_')}
    real = [g for g in d['gates']
            if not g['file'].split('/')[-1].startswith('cal_')]
    rows = []
    for g in real:
        n = g['file'].split('/')[-1][:-4]
        has = n in cal
        mark = ('<span class="tag" style="color:#2C6E4E;border-color:#2C6E4E;'
                'background:#E7F2EC">✓ has one</span>' if has else
                '<span class="tag" style="color:#B60000;border-color:#B60000;'
                'background:#FBECEC">✗ none</span>')
        rows.append(f'<tr><td class="path">{E(n)}</td><td>{mark}</td>'
                    f'<td>{M(g["what"])}</td></tr>')
    miss = [g['file'].split('/')[-1][:-4] for g in real
            if g['file'].split('/')[-1][:-4] not in cal]
    strip = ''.join(
        f'<div class="stat"><b>{v}</b><span>{E(k)}</span></div>' for k, v in [
            ('checks in gates/', len(real)),
            ('with a calibration twin', len(real) - len(miss)),
            ('without one', len(miss)),
            ('utilities in tools/', len(d['tools'])),
            ('runners in ops/', len(d['ops']))])
    return f'''<section id="checks">
{shead('07', 'The checks, and what checks them',
       'A calibration file breaks its gate on purpose and proves it goes red. <b>%d</b> of '
       'the <b>%d</b> checks have one. The %d that do not are named below — a check '
       'that has never failed is not evidence.' % (len(real)-len(miss), len(real), len(miss)))}
<div class="stats">{strip}</div>
<p class="note"><b>A gate’s result is its stdout, never its exit code.</b>
{M(d['gate_rule'])}</p>
<div class="scroll" style="margin-top:20px"><table>
<thead><tr><th>Check</th><th>Calibration</th><th>What it is</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></div>
<p class="plain">Without a calibration twin: {', '.join(f'<code>{E(m)}</code>' for m in miss)}.
Read across to what each one is before drawing a conclusion — one of them is a list of
the others, not a check.</p>
</section>'''


def sec_db(d):
    rows = []
    for m in d['migrations']:
        chips = ''.join(f'<span class="tbl-chip">{E(t)}</span>' for t in m['creates'])
        chips += ''.join(f'<span class="tbl-chip alt">{E(t)} ↻</span>'
                         for t in m['alters'])
        if not chips:
            chips = '<span class="n-c" style="color:#5C5755;font-size:14px">no table change</span>'
        cls = ' new' if m['creates'] else ''
        rows.append(f'<div class="tlr{cls}"><span class="mid">{E(m["id"])}</span> '
                    f'<div>{chips}</div></div>')
    tables = sorted({t for m in d['migrations'] for t in m['creates']})
    return f'''<section id="db">
{shead('08', 'How the database got here',
       '<b>%d</b> migrations, <b>%d</b> tables. A filled dot creates a table; a dashed chip '
       'means an existing table was altered.' % (len(d['migrations']), len(tables)))}
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px;align-items:start">
<div class="card"><div class="tl">{''.join(rows)}</div></div>
<div class="card"><h4 style="font-size:17px">The {len(tables)} tables</h4>
<div style="margin-top:10px">{''.join(f'<span class="tbl-chip">{E(t)}</span>' for t in tables)}</div>
{legend('Key', [('#EAE0D0','■','created by that migration'),
                ('#F2EBE1','↻','altered by that migration')])}</div>
</div>
</section>'''


def sec_generated(d):
    rows = ''.join(
        f'<tr><td class="path">{E(g["path"])}</td><td class="path" '
        f'style="color:#5C5755">{E(g["by"])}</td>'
        f'<td><code>{E(g["cmd"])}</code></td></tr>' for g in d['generated'])
    return f'''<section id="generated">
{shead('09', 'Generated — never edit, never commit',
       'Five outputs are written by a script. Editing one by hand is wiped silently by the '
       'next run. Change the source, then run the command.')}
<div class="scroll"><table><thead><tr><th>Path</th><th>Written by</th>
<th>Rebuild it with</th></tr></thead><tbody>{rows}</tbody></table></div>
<p class="note"><b>This page is one of them.</b> It is built from <code>MAP.md</code>, which is
itself built from the tree. Rebuild it with <code>python3 tools/make_map_viz.py MAP.md
MAP-VIZ.html</code>.</p>
</section>'''


# ---------------------------------------------------------------- assemble ---
def build_index(d):
    ix = []
    for a in d['actions']:
        ix.append(['action', a['action'], 'backend', f'{a["tier"]} · {a["file"]}'])
    for m in d['modules']:
        ix.append(['module', m['key'], 'modules',
                   f'{m["title"]} · {m["type"]}' + (' · hidden' if m['hidden'] else '')])
    for x in d['dirs']:
        ix.append(['directory', x['path'], 'territory', f'{x["files"]} files · {x["edit"]}'])
    for f in d['root_files']:
        ix.append(['root file', f['name'], 'territory', f['what'][:110]])
    for f in d['front_files']:
        ix.append(['front end', f['name'], 'frontend', (f['what'] or '')[:110]])
    for l in d['libs']:
        ix.append(['backend file', l['file'], 'libs', l['what'][:110]])
    for g in d['gates']:
        ix.append(['check', g['file'], 'checks', g['what'][:110]])
    for t in d['tools']:
        ix.append(['tool', t['file'], 'checks', t['what'][:110]])
    for o in d['ops']:
        ix.append(['runner', o['file'], 'checks', o['what'][:110]])
    for m in d['migrations']:
        ix.append(['migration', m['id'], 'db',
                   'creates ' + (', '.join(m['creates']) or 'nothing')])
    return ix


JS = r"""
(function(){
 var IX = window.__IX__ || [];
 // ---- global search -------------------------------------------------------
 var q=document.getElementById('q'), res=document.getElementById('results'),
     ol=res.querySelector('ol'), cnt=document.getElementById('rescount');
 function esc(s){return String(s).replace(/[&<>"]/g,function(c){
   return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
 function search(){
  var v=q.value.trim().toLowerCase();
  if(v.length<2){res.classList.remove('on');ol.innerHTML='';return;}
  var hits=IX.filter(function(r){return (r[0]+' '+r[1]+' '+r[3]).toLowerCase().indexOf(v)>=0;});
  cnt.textContent = hits.length+' match'+(hits.length===1?'':'es')+' for “'+q.value.trim()+'”';
  ol.innerHTML = hits.slice(0,80).map(function(r){
    var nm=esc(r[1]).replace(new RegExp('('+v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>');
    return '<li><a href="#'+r[2]+'"><span class="kind">'+esc(r[0])+'</span>'+
      '<span class="nm">'+nm+'</span><span class="ds">'+esc(r[3])+'</span></a></li>';
  }).join('') + (hits.length>80?'<li><a href="#"><span class="kind"></span><span class="ds">'+
    (hits.length-80)+' more not listed — narrow the search</span></a></li>':'');
  res.classList.add('on');
 }
 q.addEventListener('input',search);
 q.addEventListener('keydown',function(e){if(e.key==='Escape'){q.value='';search();q.blur();}});
 ol.addEventListener('click',function(e){var a=e.target.closest('a');
   if(a&&a.getAttribute('href')!=='#'){res.classList.remove('on');q.value='';}});

 // ---- module filter -------------------------------------------------------
 var grid=document.getElementById('modgrid'), mc=document.getElementById('modcount');
 function modFilter(f){
  var n=0;
  [].forEach.call(grid.children,function(el){
   var ok = f==='all' ? true
     : f==='hidden' ? el.dataset.hidden==='true'
     : f==='visible'? el.dataset.hidden==='false'
     : f.indexOf('area:')===0 ? el.dataset.area===f.slice(5) : true;
   el.style.display = ok?'':'none'; if(ok) n++;
  });
  mc.textContent = 'Showing '+n+' of '+grid.children.length+' modules.';
 }
 document.querySelectorAll('.filters [data-f]').forEach(function(b){
  b.addEventListener('click',function(){
   document.querySelectorAll('.filters [data-f]').forEach(function(o){
     o.setAttribute('aria-pressed', o===b ? 'true':'false');});
   modFilter(b.dataset.f);
  });
 });
 modFilter('all');

 // ---- action filter -------------------------------------------------------
 var rows=[].slice.call(document.querySelectorAll('#acttable tbody tr')),
     ac=document.getElementById('actcount'), aq=document.getElementById('actq'),
     tier='all';
 function actFilter(){
  var v=aq.value.trim().toLowerCase(), n=0;
  rows.forEach(function(r){
   var ok=(tier==='all'||r.dataset.tier===tier)&&(!v||r.dataset.s.indexOf(v)>=0);
   r.style.display=ok?'':'none'; if(ok)n++;
  });
  ac.textContent='Showing '+n+' of '+rows.length+' actions.';
 }
 document.querySelectorAll('[data-t]').forEach(function(b){
  b.addEventListener('click',function(){
   document.querySelectorAll('[data-t]').forEach(function(o){
     o.setAttribute('aria-pressed',o===b?'true':'false');});
   tier=b.dataset.t; actFilter();
  });
 });
 aq.addEventListener('input',actFilter); actFilter();

 // ---- nav current section -------------------------------------------------
 var links={}; document.querySelectorAll('.nav a[href^="#"]').forEach(function(a){
   links[a.getAttribute('href').slice(1)]=a;});
 var obs=new IntersectionObserver(function(es){
  es.forEach(function(e){
   var a=links[e.target.id]; if(!a)return;
   if(e.isIntersecting){
     Object.keys(links).forEach(function(k){links[k].setAttribute('aria-current','false');});
     a.setAttribute('aria-current','true');
   }
  });
 },{rootMargin:'-45% 0px -50% 0px'});
 document.querySelectorAll('section[id]').forEach(function(s){obs.observe(s);});
})();
"""


def render(d, artifact=False):
    c = d['counts']
    stats = ''.join(
        f'<div class="stat"><b>{v:,}</b><span>{E(k)}</span></div>'
        for k, v in c.items())
    nav = ''.join(
        f'<a href="#{i}">{E(t)}</a>' for i, t in [
            ('pipeline', 'Pipeline'), ('territory', 'Territory'),
            ('frontend', 'Front end'), ('modules', 'Modules'),
            ('backend', 'Permissions'), ('libs', 'Dependencies'),
            ('checks', 'Checks'), ('db', 'Database'), ('generated', 'Generated')])
    ix = json.dumps(build_index(d), separators=(',', ':'))
    editable = sum(x['files'] for x in d['dirs'] if x['edit'] == 'EDIT THIS')

    body = f'''<div class="wrap"><header class="mast">
<p class="kicker">Badger Supports intranet · repository map</p>
<h1>Where everything is</h1>
<p class="sub">A static front end, one serverless function, one Postgres database. This page
answers <b>where is it and what does it do</b>. It does not answer <i>why</i> — that is
<code>DECISIONS.md</code> — or <i>how the seams work</i> — that is
<code>ARCHITECTURE.md</code>.</p>
<div class="stats">{stats}</div>
</header></div>

<nav class="nav" aria-label="Sections"><div class="wrap">{nav}
<form role="search" onsubmit="return false"><label class="sr" for="q"></label>
<input id="q" type="search" placeholder="search 400+ files, actions, modules…"
 aria-label="Search everything on this page" autocomplete="off"></form>
</div></nav>

<div class="wrap">
<div id="results" role="region" aria-live="polite"><p class="hitcount" id="rescount"></p><ol></ol></div>

<section id="pipeline">
{shead('01', 'Two lanes leave the same tree',
       'Every browser check reads the folded preview, and the folded preview runs the Mock '
       'inside <code>app.js</code> — not the function. Read this picture once and the '
       'rest of the map is safe to trust.')}
<div class="dia scroll">{dia_pipeline(d)}</div>
{legend('How to read it', [
    ('#FFFFFF', '□', 'what you edit'),
    ('#FAF7F2', '┄', 'generated — never hand-edited'),
    ('#EAE0D0', '■', 'live at home.badgersupports.org'),
    ('#FBECEC', '▲', 'the trap'),
    ('#393737', '→', 'solid: a build step you run'),
    ('#5C5755', '⇢', 'dashed: read by, not built by')])}
<p class="note"><b>The trap this picture exists to show.</b> {M(d['trap'])}</p>
</section>

{sec_territory(d)}
{sec_frontend(d)}
{sec_modules(d)}
{sec_backend(d)}
{sec_libs(d)}
{sec_checks(d)}
{sec_db(d)}
{sec_generated(d)}
</div>

<footer><div class="wrap">
<p><b>Every figure on this page was read out of <code>MAP.md</code> when it was built</b>, and
<code>MAP.md</code> was read out of the tree by <code>tools/make_map.py</code>. Nothing here was
typed. If a number looks wrong, re-run the generator — do not correct the page.</p>
<p style="margin-top:12px">{c.get('tracked files', 0):,} tracked files · {editable} of them
edited by hand · {d['actions_total']} backend actions · {len(d['modules'])} modules ·
{d['routes']} routes · {len(d['migrations'])} migrations.</p>
</div></footer>'''

    head = f'''<title>Where everything is — Badger Supports intranet</title>
<style>{fonts_css()}</style>
<style>{CSS}
.sr{{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}
</style>'''
    page = f'''{head}
{body}
<script>window.__IX__={ix};</script>
<script>{JS}</script>'''
    if artifact:
        return page
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="A visual map of the Badger Supports intranet repository, built from MAP.md.">
{head}</head><body>
{body}
<script>window.__IX__={ix};</script>
<script>{JS}</script>
</body></html>'''


if __name__ == '__main__':
    argv = [a for a in sys.argv[1:] if not a.startswith('--')]
    artifact = '--artifact' in sys.argv
    src = Path(argv[0] if argv else ROOT / 'MAP.md')
    dst = Path(argv[1] if len(argv) > 1 else ROOT / 'MAP-VIZ.html')
    data = parse(src.read_text(encoding='utf-8'))
    dst.write_text(render(data, artifact=artifact), encoding='utf-8')
    kb = dst.stat().st_size / 1024
    print(f'{dst} — {kb:,.0f} KB — '
          f'{data["counts"]["tracked files"]} files, {data["actions_total"]} actions, '
          f'{len(data["modules"])} modules, {len(data["migrations"])} migrations')
