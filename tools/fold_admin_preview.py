#!/usr/bin/env python3
"""Fold ADMIN-PREVIEW.html into one standalone file.

The source preview LINKS the three production stylesheets, because
PREVIEW-STANDARD Rule 2 says a copied token block is a fork with a delay fuse.
Nicholas opens the delivered file from his downloads folder, where those links
do not resolve, so this script inlines them MECHANICALLY at build time — the
same thing repo/scripts/fold_preview.py does for the site itself. Nothing is
hand-copied, and re-running this after any change to tokens.css picks the
change up.

It also inlines the eight woff2 faces as data URLs. fonts.googleapis.com is
unreachable from the sandbox and document.fonts.check() answers about the CSS
match rather than the network, so a preview that does not carry its own faces
renders in a fallback and lies about it.

Usage: python3 tools/fold_admin_preview.py [src] [out]
"""
import base64
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "archive" / "root-clutter-20261123" / "ADMIN-PREVIEW.html"
OUT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "out" / "Admin-Design-Round-20260814.html"

FACES = [
    ("Montserrat", 400, "normal", "montserrat-400.woff2"),
    ("Montserrat", 600, "normal", "montserrat-600.woff2"),
    ("Montserrat", 700, "normal", "montserrat-700.woff2"),
    ("Montserrat", 800, "normal", "montserrat-800.woff2"),
    ("Baloo 2", 400, "normal", "baloo2-400.woff2"),
    ("Baloo 2", 600, "normal", "baloo2-600.woff2"),
    ("Baloo 2", 700, "normal", "baloo2-700.woff2"),
    ("Caveat", 600, "normal", "caveat-600.woff2"),
]


def main():
    html = SRC.read_text(encoding="utf-8")

    # 1 — the three production stylesheets, inlined verbatim, in order.
    def inline_link(m):
        href = m.group(1)
        path = ROOT / href
        if not path.exists():
            raise SystemExit("missing stylesheet: %s" % path)
        css = path.read_text(encoding="utf-8")
        return (
            '<style data-folded-from="%s">\n/* FOLDED VERBATIM from %s at build time.\n'
            "   Re-link it at port time; do not hand-edit it here. */\n%s\n</style>"
            % (href, href, css)
        )

    html, n = re.subn(
        r'<link rel="stylesheet" href="(repo/assets/css/[^"]+)">', inline_link, html
    )
    """The count used to be hardcoded at 3 and the previews link 4 — tokens, base, components
    and intranet — so this tool could not fold its own source file. Derived from the file now:
    every production stylesheet link must have been inlined, and there must have been at least
    one, which is the property that actually matters. Hardcoding the number is the same defect
    class as hand-maintaining a list beside the list it mirrors."""
    left = re.findall(r'<link rel="stylesheet" href="(repo/assets/css/[^"]+)">', html)
    if left:
        raise SystemExit("stylesheet links left unfolded: %s" % ", ".join(left))
    if n < 1:
        raise SystemExit("no production stylesheet links found — is this file beside repo/?")

    # 2 — the fonts.
    blocks = []
    fdir = ROOT / "repo" / "assets" / "fonts"
    for family, weight, style, fname in FACES:
        f = fdir / fname
        if not f.exists():
            raise SystemExit("missing font: %s" % f)
        b64 = base64.b64encode(f.read_bytes()).decode("ascii")
        blocks.append(
            "@font-face{font-family:'%s';font-style:%s;font-weight:%d;font-display:swap;"
            "src:url(data:font/woff2;base64,%s) format('woff2')}" % (family, style, weight, b64)
        )
    fonts_css = (
        "/* PREVIEW-ONLY. Eight faces from repo/assets/fonts, inlined because the "
        "sandbox has no network to a font host. Deleted at port time — the site "
        "loads these from repo/assets/css/fonts.css. */\n" + "\n".join(blocks)
    )
    before = html
    html = html.replace('<style id="pk-fonts"></style>',
                        '<style id="pk-fonts">\n%s\n</style>' % fonts_css)
    if html == before:
        raise SystemExit("font placeholder <style id=pk-fonts> not found")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print("folded %s -> %s  (%.0f KB, %d faces)" % (SRC.name, OUT, len(html) / 1024, len(FACES)))


if __name__ == "__main__":
    main()
