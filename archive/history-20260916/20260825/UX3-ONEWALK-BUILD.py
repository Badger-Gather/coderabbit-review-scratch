#!/usr/bin/env python3
"""
gates/ux3.mjs walks its 31-route list NINE times. Make it walk it TWICE.

    python3 UX3-ONEWALK-BUILD.py            show exactly what it would do, change nothing
    python3 UX3-ONEWALK-BUILD.py --apply    do it

Eight of the nine loops run at 1280px and every one of them is READ-ONLY: each does
`await go(r)` and then a single `page.evaluate()` that only reads. So one visit per route can
feed all eight. The ninth changes the viewport to 320px before it runs, so it stays its own
walk - folding it in would silently measure reflow at the wrong width.

WHAT IT DOES NOT DO: it does not move, merge or rewrite any block's finding logic. Each block
keeps its own comments, its own locals and its own `find()` calls exactly where they are. All
that changes is where its data comes from - a pre-collected walk instead of its own navigation.

Idempotent. Refuses unless it finds exactly nine loops, exactly one of which follows a viewport
change, and every one of the eight is read-only.
"""
import sys, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY = "--apply" in sys.argv
TARGET = "gates/ux3.mjs"
MARK = "ONE WALK, NOT NINE"


def die(msg):
    print("\n  REFUSED - nothing was written:\n   " + msg + "\n")
    sys.exit(1)


src = open(os.path.join(ROOT, TARGET), encoding="utf-8").read()
if MARK in src:
    print("\n  " + TARGET + "  already done\n")
    sys.exit(0)

lines = src.split("\n")

# ---------------------------------------------------------------- find the nine loops
starts = [i for i, l in enumerate(lines) if "for (const r of ROUTES)" in l]
if len(starts) != 9:
    die(f"expected 9 loops over ROUTES, found {len(starts)}")


def close_of(s):
    d = 0
    for i in range(s, len(lines)):
        for c in lines[i]:
            if c == "{":
                d += 1
            elif c == "}":
                d -= 1
        if d == 0 and i >= s:
            return i
    die(f"unbalanced braces from line {s+1}")


regions = [(s, close_of(s)) for s in starts]

# the one that follows a viewport change is the 320px walk and stays put
viewport_idx = []
for n, (s, e) in enumerate(regions):
    above = "\n".join(lines[max(0, s - 6):s])
    if "setViewportSize" in above:
        viewport_idx.append(n)
if len(viewport_idx) != 1:
    die(f"expected exactly one loop preceded by a viewport change, found {len(viewport_idx)}")
KEEP = viewport_idx[0]

MUT = re.compile(r"\.click\(|\.fill\(|\.type\(|dispatchEvent|setViewportSize|"
                 r"localStorage\.setItem|sessionStorage\.setItem|location\.hash\s*=|newContext|newPage")

# ---------------------------------------------------------------- pull each loop apart
merge = []
for n, (s, e) in enumerate(regions):
    if n == KEEP:
        continue
    block = "\n".join(lines[s:e + 1])
    if MUT.search(block):
        die(f"the loop at line {s+1} is not read-only, so one visit cannot feed it")
    i = block.index("await go(r);")
    body = block[i + len("await go(r);"):]
    body = body[:body.rindex("}")]
    j = body.index("await page.evaluate(")
    lhs = body[:j].strip()
    # match the parentheses of the evaluate call
    d, k = 0, j + len("await page.evaluate(") - 1
    while k < len(body):
        if body[k] == "(":
            d += 1
        elif body[k] == ")":
            d -= 1
            if d == 0:
                break
        k += 1
    if d != 0:
        die(f"could not match the page.evaluate() parentheses in the loop at line {s+1}")
    expr = body[j:k + 1]
    rest = body[k + 1:].lstrip()
    if rest.startswith(";"):
        rest = rest[1:]
    merge.append({"n": n, "s": s, "e": e, "lhs": lhs, "expr": expr, "rest": rest,
                  "key": "k%d" % n})

if len(merge) != 8:
    die(f"expected 8 mergeable loops, prepared {len(merge)}")

# ---------------------------------------------------------------- the collector
coll = ["""
/* ONE WALK, NOT NINE. =========================================================
   MEASURED 25 August 2026: this gate made 577 navigations and took 1,165 s, 63% of the whole
   audit pass. Its own header already said it - "this gate walks its whole ROUTES list nine
   times" - and that was the cost: nine separate loops, each re-navigating all 31 routes to ask
   one WCAG question about each.

   Every one of those eight 1280px loops is READ-ONLY. Each did `await go(r)` and then a single
   page.evaluate() that only reads the rendered page. So one visit per route can answer all
   eight, and the walk below does exactly that: navigate once, run the eight reads, keep the
   answers.

   THE NINTH LOOP IS NOT HERE, AND THAT IS THE POINT. It measures reflow at 320px and the
   viewport is changed just before it runs. Folding it in would have measured reflow at 1280px
   and reported it clean - a silent coverage loss in the accessibility gate, which is precisely
   the failure class this harness exists to catch. It keeps its own walk.

   NOTHING BELOW THIS BLOCK MOVED. Every check keeps its own comments, its own locals and its
   own find() calls exactly where they were; each now reads its answer out of this walk instead
   of navigating for itself. The proof that it is the same gate is that the finding set is
   unchanged and the ROUTE COUNT is unchanged - equal findings alone could not tell "walked
   faster" from "walked fewer routes". */
const PAGE_DATA = [];
for (const r of ROUTES) {
  await go(r);
  PAGE_DATA.push({
    r,"""]
for m in merge:
    coll.append("    %s: %s," % (m["key"], m["expr"]))
coll.append("""  });
}
""")
collector = "\n".join(coll)

# ---------------------------------------------------------------- rewrite each loop in place
out = list(lines)
for m in merge:
    lhs = m["lhs"]
    read = ("      %s d.%s;" % (lhs, m["key"])) if lhs.endswith(("=", "+=")) else ("      const _ = d.%s;" % m["key"])
    body_lines = [
        "for (const d of PAGE_DATA) {",
        "      const r = d.r;",
        read,
    ] + [l for l in m["rest"].split("\n")] + ["    }"]
    indent = re.match(r"\s*", lines[m["s"]]).group(0)
    out[m["s"]] = indent + body_lines[0]
    for i in range(m["s"] + 1, m["e"] + 1):
        out[i] = None
    out[m["s"]] = indent + "\n".join([body_lines[0]] + [indent + b for b in body_lines[1:]])

# drop the removed lines, then insert the collector above the first merged loop
out = [l for l in out if l is not None]
idx = next(i for i, l in enumerate(out) if l and "for (const d of PAGE_DATA) {" in l)

# INSERT AT BRACE DEPTH ZERO, NOT JUST ABOVE THE LOOP. The first merged block is wrapped in
# `{ let drag = 0; ... }`, so inserting immediately above the loop put `const PAGE_DATA` inside
# that wrapper - depth 1 - where the other seven blocks could never see it. node --check passes
# on that happily; only running it would have thrown. Walk back to the last blank line that sits
# outside every brace, and assert the depth before writing.
depth = [0] * (len(out) + 1)
d = 0
for i, l in enumerate(out):
    for c in (l or ""):
        if c == "{":
            d += 1
        elif c == "}":
            d -= 1
    depth[i + 1] = d
back = idx
while back > 0 and not (depth[back] == 0 and (out[back - 1] or "").strip() == ""):
    back -= 1
if depth[back] != 0:
    die("could not find a top-level insertion point above the first merged loop")
out.insert(back, collector)

new = "\n".join(out)

print()
print("  %-22s %s" % (TARGET, "will change" if not APPLY else "changed"))
print("  eight 1280px loops now read one walk; the 320px reflow loop keeps its own")
print("  route walks: 9 -> 2      navigations: %d -> %d" % (31 * 9, 31 * 2))
print()
for m in merge:
    print("    line %-5s %s" % (m["s"] + 1, (m["lhs"] or "(no assignment)")[:64]))
print()
if not APPLY:
    print("  Re-run with --apply.")
    sys.exit(0)
open(os.path.join(ROOT, TARGET), "w", encoding="utf-8").write(new)
print("  written.")
