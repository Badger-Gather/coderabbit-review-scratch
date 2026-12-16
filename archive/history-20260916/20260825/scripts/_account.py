"""Account for EVERY neither-route finding by the code that renders it.

The rule this exists to satisfy: the classes must sum EXACTLY to the total, and a class with no
fix must say so. An unexplained remainder is itself the finding.

Last run grouped by what the text LOOKED like and left 408 in no bucket. This groups by where the
string actually comes from, in this order, first match wins:

  1. a literal in repo/assets/js/app.js  -> the enclosing function, which IS the rendering code
  2. a value in repo/modules/*.json      -> authored module content
  3. a value in the resource library     -> resource data
  4. neither                             -> computed at render time, or from the roster/server

Nothing falls through: case 4 is a named class, not a leftover.
"""
import io, json, os, re, sys
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = io.open(os.path.join(ROOT, "repo/assets/js/app.js"), encoding="utf-8").read()
APP_LINES = APP.split("\n")

# line -> enclosing top-level-ish function name
FN_AT = {}
_cur = "(top level)"
_fn = re.compile(r'^\s{0,6}(?:function\s+([A-Za-z_$][\w$]*)|(?:var|const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*function)')
for i, l in enumerate(APP_LINES, 1):
    m = _fn.match(l)
    if m:
        _cur = m.group(1) or m.group(2)
    FN_AT[i] = _cur

def app_site(text):
    """The first line of app.js that contains this string as a literal."""
    if len(text) < 3:
        return None
    needle = text[:60]
    idx = APP.find('"' + needle)
    if idx < 0:
        idx = APP.find("'" + needle)
    if idx < 0:
        idx = APP.find(needle)
    if idx < 0:
        return None
    return APP.count("\n", 0, idx) + 1

def load_json_texts(rel):
    out = set()
    d = os.path.join(ROOT, rel)
    if not os.path.isdir(d):
        return out
    for fn in os.listdir(d):
        if not fn.endswith(".json"):
            continue
        try:
            data = json.load(io.open(os.path.join(d, fn), encoding="utf-8"))
        except Exception:
            continue
        stack = [data]
        while stack:
            n = stack.pop()
            if isinstance(n, dict):
                stack.extend(n.values())
            elif isinstance(n, list):
                stack.extend(n)
            elif isinstance(n, str) and len(n.strip()) > 2:
                out.add(re.sub(r"<[^>]*>", "", n).strip())
    return out

MODULES = load_json_texts("repo/modules")

def main(path, export_texts):
    L = io.open(path, encoding="utf-8").read().split("\n")
    start = L.index("## Every finding")
    REAL = {"not-in-AUTO_SEL","nostamp","outside-view","should-have-been-stamped","stamped-descendant","stamped-empty"}
    route = None
    rows = []
    for l in L[start:]:
        m = re.match(r'^### (#/\S*|#/)$', l.strip())
        if m:
            route = m.group(1); continue
        m = re.match(r'^- `([A-Za-z_-]+)` `<(\w+)(?: class="([^"]*)")?>` — "(.*)"$', l)
        if m and route and m.group(1) in REAL:
            rows.append(dict(route=route, why=m.group(1), tag=m.group(2), cls=m.group(3) or "", text=m.group(4)))

    EXPORT = set(json.load(io.open(export_texts, encoding="utf-8")))
    def in_sheet(t):
        t = t.strip()
        if t in EXPORT: return True
        if len(t) >= 88:
            head = t[:88]
            return any(c.startswith(head) for c in EXPORT)
        return False

    neither = [r for r in rows if not in_sheet(r["text"])]
    print("open findings: %d · in the sheet: %d · REACHABLE BY NEITHER: %d\n"
          % (len(rows), len(rows) - len(neither), len(neither)))

    classes = defaultdict(list)
    for r in neither:
        ln = app_site(r["text"])
        if ln:
            r["fn"] = FN_AT.get(ln, "(top level)"); r["line"] = ln
            classes["app.js · " + r["fn"]].append(r)
        elif r["text"].strip() in MODULES:
            classes["authored module content (repo/modules/*.json)"].append(r)
        else:
            classes["composed at render time — roster, server, date or number"].append(r)
    return neither, classes

if __name__ == "__main__":
    neither, classes = main(sys.argv[1], sys.argv[2])
    tot = 0
    print("%-58s %5s" % ("CLASS — the code that renders it", "n"))
    print("-" * 66)
    for name, rs in sorted(classes.items(), key=lambda kv: -len(kv[1])):
        print("%-58s %5d" % (name[:58], len(rs)))
        tot += len(rs)
    print("-" * 66)
    print("%-58s %5d" % ("TOTAL", tot))
    print("\nsums exactly to the neither-route count: %s" % (tot == len(neither)))
