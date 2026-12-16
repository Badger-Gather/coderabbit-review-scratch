#!/usr/bin/env python3
"""Build the prairie art sheet: every figure at full size on the real ground.

The point of this file is that a drawing is judged by looking at it, and
rebuilding a 10MB preview to look at one shape is why drawings do not get
judged. It inlines the REAL tokens.css and the REAL art.js, so what the sheet
shows is byte-identical to what the theme draws.
"""
import pathlib, sys

import os
ROOT = pathlib.Path(__file__).resolve().parent.parent
# See build_preview.py for why this is a variable: the theme tree moved out of the shipped
# assets on 10 September 2026 and moves back when the theme is wired. BSS_THEME_ROOT overrides.
THEME_BASE = pathlib.Path(
    os.environ.get("BSS_THEME_ROOT")
    or ((ROOT / "repo/assets/themes") if (ROOT / "repo/assets/themes/season.css").exists()
        else (ROOT / "seasonal-themes/assets-themes"))
)
T = THEME_BASE / "prairie"
tokens = (T / "tokens.css").read_text()
art = (T / "art.js").read_text()

FIGURES = [
    ("The lattice", "A.lattice(300, 240, 48)",
     "The 60/120 diamond grid. Meeting House, 1949–51 — a four-foot module, incised into the floor.",
     "Recognition: two families of parallel lines at 60°, not drawn diamonds. The crossing makes the grid."),
    ("Sumac — 300", "A.sumac(300)",
     "The site's one motif. Wright drew sumac for the Dana House, 1902–04; staghorn sumac is a Wisconsin native.",
     "Recognition: the terminal CONE of fruit, and leaflets in opposite pairs, nearly equal, tapering only near the tip. Without the cone it is a fern; with a steady taper it is a conifer."),
    ("Sumac — 220", "A.sumac(220)", "Smaller, for a narrower gutter.", "The cone is the last thing that may go."),
    ("Sumac — 150", "A.sumac(150)", "The size at which it stops working.", "Judge whether the leaflets have become noise."),
    ("Ice record — 760×26", "A.iceRecord(760, 26, 170)",
     "Lake Mendota, one bar per winter since 1855–56. Values GENERATED from the published statistics — see art.js.",
     "Recognition: the shrinking. 113 days average over the first fifty years; 81 over the last thirty."),
    ("Ice record — 380×26", "A.iceRecord(380, 26, 170)", "At half width, for narrow screens.",
     "Does the decline still read when the bars are a pixel apart?"),
    ("Sumac sprig — 120 at 40 wide", "A.sumac(120, false, 40)",
     "The same motif at a third of the size, for an empty state. One motif per building, repeated throughout it.",
     "The cone is the last thing that may go. If it reads as a plant with a seed head at this size, it holds."),
    ("Drumlin field", "A.drumlins(320, 260, 9)",
     "Over 5,000 in the Green Bay Lobe's area, all oriented south-southwest. The Capitol sits on one.",
     "Recognition is the FIELD, not the shape. One asymmetric lozenge is a leaf; a dozen on one bearing is glacial."),
    ("Glass square", "A.GLASS", "The smallest unit of the motif.", "Straight lines only. No curve anywhere."),
]

cards = "\n".join(
    f'''<figure class="fig">
  <div class="ground cream"><div class="art" data-art="{i}"></div></div>
  <div class="ground white"><div class="art" data-art="{i}"></div></div>
  <div class="ground ink"><div class="art sil" data-art="{i}"></div></div>
  <figcaption><b>{name}</b><span class="why">{why}</span><span class="rec">{rec}</span></figcaption>
</figure>''' for i, (name, expr, why, rec) in enumerate(FIGURES))

calls = ",\n    ".join(expr for _, expr, _, _ in FIGURES)

html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Prairie — the drawings, at full size</title>
<style>
{tokens}
:root {{ color-scheme: light; }}
body {{ margin:0; background:#F3EFE8; color:#393737;
  font:15px/1.5 ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif; }}
header {{ padding:34px 40px 24px; border-bottom:1px solid #E8E0D4; background:#FAF7F2; }}
h1 {{ margin:0 0 8px; font-size:26px; letter-spacing:-.01em; }}
header p {{ margin:0; max-width:78ch; color:#6B6560; }}
.rule {{ display:flex; gap:26px; flex-wrap:wrap; margin-top:16px; font-size:13px; color:#6B6560; }}
.rule b {{ color:#393737; }}
main {{ padding:28px 40px 80px; }}
.fig {{ display:grid; grid-template-columns:1fr 1fr 1fr; gap:0; margin:0 0 26px;
  background:#fff; border:1px solid #E8E0D4; border-radius:10px; overflow:hidden; }}
.ground {{ display:flex; align-items:center; justify-content:center; padding:26px; min-height:150px;
  border-right:1px solid #EFE7DB; }}
.cream {{ background:#FAF7F2; }}
.white {{ background:#FFFFFF; }}
.ink   {{ background:#FAF7F2; }}
/* THE SILHOUETTE TEST: fill every path black and try to name it. */
.sil svg * {{ fill:#2b2724 !important; stroke:#2b2724 !important; }}
figcaption {{ grid-column:1 / -1; padding:14px 20px 18px; border-top:1px solid #EFE7DB;
  display:flex; flex-direction:column; gap:5px; }}
figcaption b {{ font-size:15px; }}
.why {{ color:#6B6560; font-size:13.5px; }}
.rec {{ color:#8A6A4C; font-size:13.5px; }}
@media (max-width:860px) {{ .fig {{ grid-template-columns:1fr; }} .ground {{ border-right:0; border-bottom:1px solid #EFE7DB; }} }}
</style></head>
<body data-season="prairie">
<header>
  <h1>Prairie — the drawings, at full size</h1>
  <p>Three grounds per figure: the site's cream, plain white, and the <b>silhouette test</b> — every path
  filled black. If you cannot name it from the third column, the outline is wrong and no amount of colour
  will fix it. Judge the drawings here; the placement is a separate question and a separate review.</p>
  <div class="rule">
    <span><b>Rule</b> every angle is 60°, 90° or 120°</span>
    <span><b>Rule</b> no curve in any ornament</span>
    <span><b>Rule</b> mostly clear, colour in small pieces</span>
    <span><b>Rule</b> one motif, repeated</span>
  </div>
</header>
<main>
{cards}
</main>
<script>
{art}
</script>
<script>
document.documentElement.setAttribute("data-season","prairie");
(function () {{
  var A = window.BSS_PRAIRIE_ART;
  var SVG = [
    {calls}
  ];
  document.querySelectorAll("[data-art]").forEach(function (el) {{
    el.innerHTML = SVG[+el.dataset.art];
  }});
}})();
</script>
</body></html>"""

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/prairie-sheet.html")
out.write_text(html)
print("wrote %s  %d bytes  %d figures" % (out, len(html), len(FIGURES)))
