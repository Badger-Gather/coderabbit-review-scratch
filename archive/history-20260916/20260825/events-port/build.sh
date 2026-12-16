#!/bin/bash
cd /home/claude/ev
python3 - <<'PY'
import json, glob, re
A=json.load(open("assets.json"))
s="".join(open(p).read() for p in sorted(glob.glob("parts/*.html")))
# THE WORKBOOK BLOCK, taken from the live app.js at build time rather than
# pasted here, so the preview's .xlsx and the site's cannot diverge. The bounds
# are the section comment and the close of evWorkbookHelp(); the build fails
# loudly rather than shipping a preview with a dead download button.
APP="/mnt/user-data/uploads/BSS Intranet Transfer v23/repo/assets/js/app.js"
L=open(APP,encoding="utf-8").read().split("\n")
a=next(i for i,x in enumerate(L) if "THE EVENTS FILE AS A WORKBOOK" in x)
b=next(i for i,x in enumerate(L) if "function evWorkbookHelp" in x)
c=next(i for i,x in enumerate(L[b:], b) if x == "  }")
WB="\n".join(L[a:c+1])
assert "function evWorkbookBuild" in WB and "function evWorkbookRead" in WB and "function evWorkbookToCsv" in WB
s=s.replace("__WORKBOOK_BLOCK__", WB)
assert "__WORKBOOK_BLOCK__" not in s

for k,v in {"__BALOO6__":A["baloo6"],"__BALOO7__":A["baloo7"],"__MONT4__":A["mont4"],
 "__MONT6__":A["mont6"],"__MONT7__":A["mont7"],"__IMG_CARILLON__":A["carillon"],"__IMG_UNION__":A["union"],
 "__IMG_SCIENCEHALL__":A["sciencehall"],"__IMG_REDGYM__":A["redgym"],"__IMG_CAPITOL__":A["capitol"],
 "__IMG_BASCOM__":A["bascom"],"__IMG_OBSERVATORY__":A["observatory"]}.items(): s=s.replace(k,v)
open("EVENTS-WIZARD-PREVIEW.html","w").write(s)
open("extract.js","w").write(re.search(r"<script>(.*)</script>", s, re.S).group(1))
PY
node --check extract.js && echo BUILD_OK
