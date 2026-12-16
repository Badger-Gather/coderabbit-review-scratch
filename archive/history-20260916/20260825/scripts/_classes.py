"""The work list, ordered the way the 28 August ruling says: distinct strings x routes affected.

Not by finding count. A string on one busy page outranked a string on every page for three nights,
because the pass reports one finding per element per route and nothing collapsed them.

Prints, per distinct string: how many routes it draws on, where it is authored, and the fix.
"""
import io, json, os, re, sys
from collections import defaultdict, Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = io.open(os.path.join(ROOT, "repo/assets/js/app.js"), encoding="utf-8").read()

def esc(t): return t.replace("\\", "\\\\").replace('"', '\\"')
def literal(t): return ('"' + esc(t) + '"') in APP
def keyed(t):
    lit = '"' + esc(t) + '"'
    i = APP.find(lit)
    while i >= 0:
        if re.search(r'\b(ed|edb|edt|edf|edfb)\(\s*"[^"]+"\s*,\s*$', APP[max(0, i-100):i]):
            return True
        i = APP.find(lit, i + 1)
    return False

def module_texts():
    out = set(); d = os.path.join(ROOT, "repo/modules")
    for fn in (os.listdir(d) if os.path.isdir(d) else []):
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

def load(report, export_json):
    L = io.open(report, encoding="utf-8").read().split("\n")
    start = L.index("## Every finding")
    REAL = {"not-in-AUTO_SEL","nostamp","outside-view","should-have-been-stamped","stamped-descendant","stamped-empty"}
    route, rows = None, []
    for l in L[start:]:
        m = re.match(r'^### (#/\S*|#/)$', l.strip())
        if m: route = m.group(1); continue
        m = re.match(r'^- `([A-Za-z_-]+)` `<(\w+)(?: class="([^"]*)")?>` — "(.*)"$', l)
        if m and route and m.group(1) in REAL:
            rows.append(dict(route=route, why=m.group(1), tag=m.group(2), cls=m.group(3) or "", text=m.group(4).strip()))
    EX = set(json.load(io.open(export_json, encoding="utf-8")))
    def in_sheet(t):
        if t in EX: return True
        if len(t) >= 88:
            h = t[:88]; return any(c.startswith(h) for c in EX)
        return False
    return [r for r in rows if not in_sheet(r["text"])]

def where(t):
    if literal(t):
        return ("app.js, ALREADY keyed", "investigate — should be in the sheet") if keyed(t) \
               else ("app.js, NO key", "give it a key at source — one fix serves page AND sheet")
    if t in MODULES:
        return ("a module file", "an export rule drops it — check is_copy()")
    return ("no source file", "composed at render, or a stored record")

if __name__ == "__main__":
    neither = load(sys.argv[1], sys.argv[2])
    byt = defaultdict(lambda: {"routes": set(), "n": 0, "cls": Counter(), "tag": Counter()})
    for r in neither:
        e = byt[r["text"]]
        e["routes"].add(r["route"]); e["n"] += 1
        e["cls"][r["cls"]] += 1; e["tag"][r["tag"]] += 1
    print("findings: %d   distinct strings: %d\n" % (len(neither), len(byt)))
    order = sorted(byt.items(), key=lambda kv: (-len(kv[1]["routes"]), -kv[1]["n"]))
    top = int(sys.argv[3]) if len(sys.argv) > 3 else 30
    print("%-46s %7s %8s  %-22s %s" % ("STRING", "routes", "findings", "lives in", "class"))
    print("-" * 132)
    for t, e in order[:top]:
        src, fix = where(t)
        cls = (e["cls"].most_common(1)[0][0] or "-")[:20]
        print("%-46s %7d %8d  %-22s %s" % ('"'+t[:44]+'"', len(e["routes"]), e["n"], src, cls))
    print("-" * 132)
    multi = [(t, e) for t, e in order if len(e["routes"]) >= 10]
    print("strings on 10+ routes: %d  ->  %d findings  (%.0f%% of the total)"
          % (len(multi), sum(e["n"] for _, e in multi), 100.0*sum(e["n"] for _, e in multi)/max(1,len(neither))))
