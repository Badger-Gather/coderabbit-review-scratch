#!/usr/bin/env python3
"""
Builds NAV-OPTIONS-PREVIEW.html from preview.src.html by INLINING the site's
own stylesheets, fonts, sprite, logo and shell code.

WHY THIS EXISTS, and why it does not violate PREVIEW-STANDARD rule 2 ("import
the real tokens, never copy them"):

  The linked form of this preview only renders when the file sits inside the
  package, beside `repo/`. Opened from a downloads folder it finds no
  stylesheet and paints in Times New Roman, which is how it reached Nicholas on
  20 August 2026. A preview that cannot be looked at fails at its only job.

  So the file is a BUILD OUTPUT, not a source. It is regenerated from the real
  files by this script and is never hand-edited. Every inlined block carries the
  path it came from, so a stale copy is visible rather than silent. Rule 2's
  actual target — a token block copied by hand and then drifting — is not
  possible here: nothing is retyped and the whole file is rebuilt in one step.
"""
import io, base64, re, hashlib, sys, os

REPO = "stage/repo"
SRC  = "preview.src.html"
OUT  = "NAV-OPTIONS-PREVIEW.html"
STAMP = sys.argv[1] if len(sys.argv) > 1 else "unknown"

def read(p):
    return io.open(p, encoding="utf-8").read()

def b64(p):
    return base64.b64encode(open(p, "rb").read()).decode("ascii")

# ---- fonts: rewrite ../fonts/x.woff2 into data: URLs ------------------------
fonts = read(REPO + "/assets/css/fonts.css")
def font_sub(m):
    name = m.group(1)
    path = REPO + "/assets/fonts/" + name
    if not os.path.exists(path):
        return m.group(0)
    return 'url("data:font/woff2;base64,%s")' % b64(path)
fonts = re.sub(r'url\("\.\./fonts/([^"]+)"\)', font_sub, fonts)

sheets = [("fonts.css", fonts)]
for name in ["tokens.css", "base.css", "components.css", "intranet.css", "pages.css"]:
    sheets.append((name, read(REPO + "/assets/css/" + name)))

css_parts = []
for name, body in sheets:
    h = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]
    css_parts.append(
        "/* ======== repo/assets/css/%s  ·  %d bytes  ·  sha1 %s ========\n"
        "   INLINED BY build_preview.py. Do not edit here — edit the file above\n"
        "   and rebuild, or this copy silently becomes a fork. ======== */\n%s"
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
sprite = ("<!-- ==== the icon sprite, spliced verbatim out of repo/index.html ==== -->\n"
          + m.group(0))

mark = "data:image/png;base64," + b64(REPO + "/assets/img/bss-mark.png")

# ---- assemble --------------------------------------------------------------
out = read(SRC)
for token, value, label in [("<!--CSS-->", css_block, "CSS"),
                            ("<!--JS-->", js_block, "JS"),
                            ("<!--SPRITE-->", sprite, "sprite"),
                            ("__MARK__", mark, "mark")]:
    assert out.count(token) == 1, "%s placeholder count %d" % (label, out.count(token))
    out = out.replace(token, value)

banner = ("<!-- BUILT %s by build_preview.py — self-contained: every stylesheet, font,\n"
          "     icon and script below is inlined from the package, so this file renders\n"
          "     identically wherever it is opened. It is a BUILD OUTPUT; edit\n"
          "     preview.src.html and rebuild. -->\n" % STAMP)
out = out.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + banner, 1)

io.open(OUT, "w", encoding="utf-8").write(out)
print("built %s — %d bytes (%.1f MB)" % (OUT, len(out), len(out) / 1048576.0))
