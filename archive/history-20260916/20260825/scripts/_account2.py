"""Account for EVERY neither-route finding, with no catch-all bucket.

v1 of this file put 652 of 1,104 into "composed at render time" and called the job done. That is
a named remainder, not an explanation, and it is the same failure as the 408 it replaced. It also
mis-attributed 141 findings to seed(), resolveGeo() and pad2() because it took the FIRST substring
match anywhere in app.js — common words land in demo data long before they reach a renderer.

Two fixes:
  · an app.js match must be inside a QUOTED LITERAL, and a match inside seed/fake/mock* is only
    accepted if there is no better one elsewhere.
  · anything not authored in app.js or the module JSON is a RECORD, and records are subdivided by
    the component that draws them — route plus class prefix — so every class names a real screen.
"""
import io, json, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = io.open(os.path.join(ROOT, "repo/assets/js/app.js"), encoding="utf-8").read()
LINES = APP.split("\n")
FN_AT, _cur = {}, "(top level)"
_fn = re.compile(r'^\s{0,6}(?:function\s+([A-Za-z_$][\w$]*)|(?:var|const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*function)')
for i, l in enumerate(LINES, 1):
    m = _fn.match(l)
    if m: _cur = m.group(1) or m.group(2)
    FN_AT[i] = _cur
NOISE = re.compile(r'^(seed|fake|mock|demo)', re.I)

def app_fn(text):
    """Enclosing function of a QUOTED occurrence, preferring a real renderer over demo data."""
    if len(text) < 4: return None
    best = None
    for q in ('"', "'"):
        needle = q + text[:58]
        i = APP.find(needle)
        while i >= 0:
            fn = FN_AT.get(APP.count("\n", 0, i) + 1, "(top level)")
            if not NOISE.match(fn): return fn
            best = best or fn
            i = APP.find(needle, i + 1)
    return best

def module_texts():
    out = set()
    d = os.path.join(ROOT, "repo/modules")
    for fn in os.listdir(d) if os.path.isdir(d) else []:
        if not fn.endswith(".json"): continue
        try: data = json.load(io.open(os.path.join(d, fn), encoding="utf-8"))
        except Exception: continue
        st = [data]
        while st:
            n = st.pop()
            if isinstance(n, dict): st.extend(n.values())
            elif isinstance(n, list): st.extend(n)
            elif isinstance(n, str) and len(n.strip()) > 2:
                out.add(re.sub(r"<[^>]*>", "", n).strip())
    return out
MODULES = module_texts()

# component -> the screen it draws, and what closes it under the 28 August standard
COMPONENT = [
    (r'^#/admin/links',            "lk",   "the links admin — one stored record per row",         "an export column per link field"),
    (r'^#/module/design-system',   "ds",   "the style guide — token names and colour values",     "an export column per token"),
    (r'^#/admin/import',           "imp",  "the roster import preview — cell values from the file","an export column, or leave: it is the uploaded file's own text"),
    (r'^#/admin/notice',           "anot", "the notice admin — version and agreement metadata",   "an export column per notice field"),
    (r'^#/admin/contacts',         "ct",   "the contacts admin — one stored record per card",     "an export column per contact field"),
    (r'^#/admin/event',            "ev",   "the events admin — stored event records",             "an export column per event field"),
    (r'^#/(admin/)?resources',     "res",  "the resource library — 304 records",                  "already in the sheet as resources:items=*"),
    (r'^#/(admin/)?(people|person)',"pers","people and person pages — roster-derived",            "an export column per roster field"),
    (r'^#/area/',                  "dp",   "a directorate page — stored area records",            "an export column per area field"),
    (r'^#/module/initiatives',     "ini",  "the initiatives module",                              "an export column per initiative field"),
    (r'^#/admin/training',         "trn",  "the training admin — stored requirement records",     "an export column per training field"),
]

def component_of(route):
    for pat, _pfx, name, fix in COMPONENT:
        if re.match(pat, route): return name, fix
    return None, None

def main(report, export_json):
    L = io.open(report, encoding="utf-8").read().split("\n")
    start = L.index("## Every finding")
    REAL = {"not-in-AUTO_SEL","nostamp","outside-view","should-have-been-stamped","stamped-descendant","stamped-empty"}
    route, rows = None, []
    for l in L[start:]:
        m = re.match(r'^### (#/\S*|#/)$', l.strip())
        if m: route = m.group(1); continue
        m = re.match(r'^- `([A-Za-z_-]+)` `<(\w+)(?: class="([^"]*)")?>` — "(.*)"$', l)
        if m and route and m.group(1) in REAL:
            rows.append(dict(route=route, why=m.group(1), tag=m.group(2), cls=m.group(3) or "", text=m.group(4)))
    EXPORT = set(json.load(io.open(export_json, encoding="utf-8")))
    def in_sheet(t):
        t = t.strip()
        if t in EXPORT: return True
        if len(t) >= 88:
            h = t[:88]; return any(c.startswith(h) for c in EXPORT)
        return False
    neither = [r for r in rows if not in_sheet(r["text"])]

    classes = defaultdict(list); fixes = {}
    for r in neither:
        fn = app_fn(r["text"])
        if fn:
            k = "AUTHORED IN app.js · " + fn
            classes[k].append(r); fixes[k] = "a key at source — ed()/edb(), or edf() if a number is inside the sentence"
            continue
        if r["text"].strip() in MODULES:
            k = "AUTHORED module content (repo/modules/*.json)"
            classes[k].append(r); fixes[k] = "already keyed by the workbook; confirm the export row exists"
            continue
        name, fix = component_of(r["route"])
        if name:
            k = "RECORD · " + name
            classes[k].append(r); fixes[k] = fix
        else:
            k = "RECORD · elsewhere · " + r["route"]
            classes[k].append(r); fixes[k] = "NO FIX NAMED YET — this is the remainder, and it is the finding"
    return neither, classes, fixes

if __name__ == "__main__":
    neither, classes, fixes = main(sys.argv[1], sys.argv[2])
    print("REACHABLE BY NEITHER: %d\n" % len(neither))
    print("%-52s %5s  %s" % ("CLASS", "n", "FIX"))
    print("-" * 118)
    tot = 0
    for k, rs in sorted(classes.items(), key=lambda kv: -len(kv[1])):
        print("%-52s %5d  %s" % (k[:52], len(rs), fixes[k][:58]))
        tot += len(rs)
    print("-" * 118)
    print("%-52s %5d" % ("TOTAL", tot))
    print("\nsums exactly: %s" % (tot == len(neither)))
    un = sum(len(v) for k, v in classes.items() if "NO FIX NAMED" in fixes[k])
    print("with NO fix named: %d  %s" % (un, "(that is the remainder, and it is the finding)" if un else "(every class has a fix)"))
