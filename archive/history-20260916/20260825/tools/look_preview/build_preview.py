#!/usr/bin/env python3
"""
Builds PAGE-LOOK-OPTIONS.html from preview.src.html by INLINING the site's own
stylesheets, fonts, sprite, logo and shell code.

Same reasoning as tools/nav_preview/build_preview.py, and the same answer to
PREVIEW-STANDARD rule 2: this file is a BUILD OUTPUT, never hand-edited, and
every inlined block carries the path and sha1 it came from, so a stale copy is
visible rather than silent. Nothing here is retyped.
"""
import io, base64, re, hashlib, sys, os

REPO  = os.environ.get("REPO", "repo")
HERE  = os.path.dirname(os.path.abspath(__file__))
SRC   = os.path.join(HERE, "preview.src.html")
OUT   = os.environ.get("OUT", "PAGE-LOOK-OPTIONS.html")
STAMP = sys.argv[1] if len(sys.argv) > 1 else "unknown"

def read(p): return io.open(p, encoding="utf-8").read()
def b64(p):  return base64.b64encode(open(p, "rb").read()).decode("ascii")

# ---- fonts: rewrite ../fonts/x.woff2 into data: URLs ------------------------
fonts = read(REPO + "/assets/css/fonts.css")
missing = []
def font_sub(m):
    path = REPO + "/assets/fonts/" + m.group(1)
    if not os.path.exists(path):
        missing.append(path); return m.group(0)
    return 'url("data:font/woff2;base64,%s")' % b64(path)
fonts = re.sub(r'url\("\.\./fonts/([^"]+)"\)', font_sub, fonts)

sheets = [("fonts.css", fonts)]
for name in ["tokens.css", "base.css", "components.css", "intranet.css", "pages.css"]:
    sheets.append((name, read(REPO + "/assets/css/" + name)))

css_parts = []
for name, body in sheets:
    h = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]
    css_parts.append(
        "/* ==== repo/assets/css/%s · %d bytes · sha1 %s · INLINED BY build_preview.py.\n"
        "   Do not edit here — edit the file above and rebuild, or this copy forks. ==== */\n%s"
        % (name, len(body), h, body))
css_block = "<style>\n" + "\n\n".join(css_parts) + "\n</style>"

# ---- javascript ------------------------------------------------------------
js_parts = []
for name in ["dom.js", "components.js", "shell.js"]:
    body = read(REPO + "/assets/js/ui/" + name)
    h = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]
    js_parts.append("<script>\n/* ==== repo/assets/js/ui/%s · %d bytes · sha1 %s · INLINED ==== */\n%s\n</script>"
                    % (name, len(body), h, body))
js_block = "\n".join(js_parts)

# ---- sprite ----------------------------------------------------------------
index = read(REPO + "/index.html")
m = re.search(r'<svg[^>]*style="display:none".*?</svg>', index, re.S)
assert m, "sprite not found in repo/index.html"
sprite = "<!-- ==== the icon sprite, spliced verbatim out of repo/index.html ==== -->\n" + m.group(0)

mark = "data:image/png;base64," + b64(REPO + "/assets/img/bss-mark.png")

# ---- assemble --------------------------------------------------------------
out = read(SRC)
for token, value, label in [("<!--CSS-->", css_block, "CSS"),
                            ("<!--JS-->", js_block, "JS"),
                            ("<!--SPRITE-->", sprite, "sprite"),
                            ("__MARK__", mark, "mark")]:
    assert out.count(token) == 1, "%s placeholder count %d" % (label, out.count(token))
    out = out.replace(token, value)

banner = ("<!-- BUILT %s by tools/look_preview/build_preview.py — self-contained: every\n"
          "     stylesheet, font, icon and script below is inlined from the package, so this\n"
          "     file renders identically wherever it is opened. BUILD OUTPUT; edit\n"
          "     tools/look_preview/preview.src.html and rebuild. -->\n" % STAMP)
out = out.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + banner, 1)

io.open(OUT, "w", encoding="utf-8").write(out)
if missing:
    sys.stderr.write("MISSING LOCAL ASSETS:\n" + "\n".join(missing) + "\n")
    sys.exit(1)
print("built %s — %d bytes (%.2f MB)" % (OUT, len(out), len(out) / 1048576.0))
