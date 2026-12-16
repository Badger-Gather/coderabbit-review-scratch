#!/usr/bin/env python3
"""Build the seasonal preview: the REAL site, folded, with the seasonal layer inlined.

    python3 season-tools/build_preview.py <repo-dir> <out.html>

WHY THIS SCRIPT EXISTS RATHER THAN A MOCKED-UP PAGE
---------------------------------------------------
badger-intranet-design, on showing a whole look to the owner: "To show him a
whole look, REPAINT THE REAL SITE: fold the preview, inject a token-override
layer and a toolbar before </body>." A hand-built page proves a drawing; folding
the real one proves the theme against the real cards, the real tables, the real
dialogs and the real admin panes, at the real widths.

So this does exactly three things and nothing else:
  1. runs repo/scripts/fold_preview.py, unmodified, to produce the site
  2. inlines the seasonal CSS and JS (a file:// page cannot fetch its siblings)
  3. appends a preview-only toolbar before </body>

THE PRODUCTION FILES ARE NOT TOUCHED. Nothing here writes into repo/. The theme
in the preview is byte-identical to the theme on disk, which is the only way the
thing being approved is the thing that would ship.

WHAT THE PREVIEW CANNOT PROVE, stated here because it is easy to forget:
  - Web fonts fall back if the sandbox cannot reach the font files. That is the
    environment, not the file.
  - The pause control writes to localStorage, which a file:// page keeps per
    file. Switching themes in the toolbar therefore carries the pause state.
"""
import pathlib, re, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent

# Every theme that has an implementation. Add a slug here when its folder exists;
# the toolbar, the inline lists and the --theme flag all read this one list.
BUILT = ["halloween"]
LABELS = {"halloween": "Halloween", "prairie": "Prairie"}

# WHERE THE THEME TREE IS, AND WHY IT IS A VARIABLE. It was built at repo/assets/themes/
# and moved to seasonal-themes/assets-themes/ on 10 September 2026, because an unwired
# season.js in the shipped assets is a build P0. It moves back when the theme is wired.
# BSS_THEME_ROOT overrides; the default prefers the built location if it exists, so this
# needs no second edit after the move back.
import os
THEME_BASE = pathlib.Path(
    os.environ.get("BSS_THEME_ROOT")
    or ((ROOT / "repo/assets/themes") if (ROOT / "repo/assets/themes/season.css").exists()
        else (ROOT / "seasonal-themes/assets-themes"))
)

CSS = ["season.css"] + [
    "%s/%s" % (t, f)
    for t in BUILT for f in ("tokens.css", "theme.css", "motion.css")
]
JS = ["season.js"] + [
    "%s/%s" % (t, f)
    for t in BUILT for f in ("art.js", "config.js")
]

MARK_CSS_OPEN = "/* ====== INLINED BY season-tools/build_preview.py — %s ====== */"
MARK_JS_OPEN = "/* ====== INLINED BY season-tools/build_preview.py — %s ====== */"


def read(root: pathlib.Path, rel: str) -> str:
    f = root / rel
    if not f.exists():
        sys.exit("build_preview: %s is missing — refusing to write a preview whose "
                 "seasonal layer is not the one on disk" % rel)
    return f.read_text()


def toolbar(boot_theme: str = "halloween") -> str:
    """The preview-only control panel.

    IT IS DELIBERATELY NOT PART OF THE SITE. It is fixed to the bottom of the
    window, it is labelled as a preview control, it carries its own class prefix
    (`pv-`) that appears nowhere in repo/, and it is injected HERE rather than
    written into repo/ — so there is no path by which it reaches a member.

    WHAT IT OFFERS, and what it deliberately does not: the two decisions already
    ruled on (the pause control, and the per-member off switch) are shown as
    fixed facts, not as sliders. badger-intranet-design: "Remove the controls for
    things he has decided ... A settled choice left adjustable invites re-opening
    it, and the toolbar stops showing what is actually still open." What is still
    open is how strong the layer is and how often a surprise fires, so those are
    the two that move.
    """
    buttons = "\n    ".join(
        '<button type="button" data-theme="%s" aria-pressed="%s">%s</button>'
        % (t, "true" if t == boot_theme else "false", LABELS.get(t, t.title()))
        for t in BUILT)
    return r"""
<!-- ================= PREVIEW TOOLBAR — NOT PART OF THE SITE =================
     Injected by season-tools/build_preview.py. Never written into repo/, never
     built, never deployed. Class prefix pv- appears nowhere else in the tree.
     ========================================================================= -->
<style>
.pv-bar{position:fixed;left:0;right:0;bottom:0;z-index:9000;background:#1B1A1E;color:#F3EFE8;
  font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;padding:10px 14px;
  display:flex;flex-wrap:wrap;gap:14px;align-items:center;box-shadow:0 -2px 14px rgba(0,0,0,.35)}
.pv-bar b{font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:11px;color:#F49C4E}
.pv-g{display:flex;gap:7px;align-items:center;border-left:1px solid #3A373E;padding-left:14px}
.pv-g:first-of-type{border-left:0;padding-left:0}
.pv-bar button{font:inherit;font-size:13px;background:#2B2930;color:#F3EFE8;border:1px solid #46424B;
  border-radius:6px;padding:5px 9px;cursor:pointer}
.pv-bar button:hover{background:#3A373E}
.pv-bar button[aria-pressed=true]{background:#F49C4E;color:#1B1A1E;border-color:#F49C4E;font-weight:600}
.pv-bar label{font-size:12px;color:#C6C1CC}
.pv-bar input[type=range]{width:104px;vertical-align:middle}
.pv-out{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:#9C96A4}
.pv-note{font-size:11.5px;color:#9C96A4;max-width:340px}
.pv-hide{position:fixed;right:10px;bottom:10px;z-index:9001}
body.pv-off .pv-bar{display:none}
</style>
<div class="pv-bar" id="pv-bar">
  <b>Preview</b>

  <div class="pv-g">
    <label>Theme</label>
    <button type="button" data-theme="default"   aria-pressed="false">Default</button>
    """ + buttons + r"""
  </div>

  <div class="pv-g">
    <label for="pv-int">Strength</label>
    <input id="pv-int" type="range" min="0" max="140" value="100" step="5">
    <span class="pv-out" id="pv-int-o">1.00</span>
  </div>

  <div class="pv-g">
    <label for="pv-p">Surprise rate</label>
    <input id="pv-p" type="range" min="0" max="60" value="7" step="1">
    <span class="pv-out" id="pv-p-o">7% / click</span>
    <button type="button" id="pv-fire">Fire one</button>
    <button type="button" id="pv-cycle">Show all 8</button>
  </div>

  <div class="pv-g">
    <button type="button" id="pv-motion" aria-pressed="false">Simulate reduced motion</button>
    <button type="button" id="pv-state">State</button>
  </div>

  <div class="pv-g"><span class="pv-note" id="pv-note">Sign in as director@wisc.edu / 654321.
    Home, Events, Resources, People, Training, Links, Admin, My Account.</span></div>
</div>
<button class="pv-hide" type="button" id="pv-toggle" style="display:none">Show preview bar</button>
<script>
(function(){
  var S = window.BSS_SEASON;
  var bar = document.getElementById('pv-bar');
  var out = document.getElementById('pv-note');

  function press(sel, on){ document.querySelectorAll(sel).forEach(function(b){
    b.setAttribute('aria-pressed', b.dataset.theme === on ? 'true' : 'false'); }); }

  document.querySelectorAll('[data-theme]').forEach(function(b){
    b.addEventListener('click', function(){
      var id = b.dataset.theme;
      press('[data-theme]', id);
      S.set(id);   /* set() resolves through the same path the real site uses */
      setTimeout(applyDials, 60);
    });
  });

  var int = document.getElementById('pv-int'), intO = document.getElementById('pv-int-o');
  function applyDials(){
    var v = (int.value/100).toFixed(2);
    document.documentElement.style.setProperty('--sn-intensity', v);
    intO.textContent = v;
  }
  int.addEventListener('input', applyDials);

  var pr = document.getElementById('pv-p'), prO = document.getElementById('pv-p-o');
  pr.addEventListener('input', function(){
    prO.textContent = pr.value + '% / click';
    S._limits({ probability: pr.value/100, cooldownMs: pr.value > 20 ? 1200 : 90000,
                quietMs: pr.value > 20 ? 0 : 20000, perPageCap: pr.value > 20 ? 999 : 8 });
  });

  document.getElementById('pv-fire').addEventListener('click', function(){ S._fire(); });

  document.getElementById('pv-cycle').addEventListener('click', function(){
    var ids = ['hand','ghost','bat','tail','candy','eyes','spider','flare'];
    ids.forEach(function(id, i){ setTimeout(function(){ S._fireById(id); }, i*1500); });
  });

  document.getElementById('pv-motion').addEventListener('click', function(){
    var on = this.getAttribute('aria-pressed') !== 'true';
    this.setAttribute('aria-pressed', on ? 'true':'false');
    document.documentElement.setAttribute('data-season-motion', on ? 'off' : 'on');
  });

  document.getElementById('pv-state').addEventListener('click', function(){
    var st = S._state();
    out.textContent = 'theme=' + st.id + '  nodes=' + st.nodes + '  listeners=' + st.listeners +
      '  observers=' + st.observers + '  fired=' + st.fired + '  live=' + st.live;
  });

  /* The bar sits over the footer, so give it a way out and put the space back. */
  document.body.style.paddingBottom = '64px';
  var tgl = document.getElementById('pv-toggle');
  bar.addEventListener('dblclick', function(){ document.body.classList.add('pv-off');
    document.body.style.paddingBottom=''; tgl.style.display='block'; });
  tgl.addEventListener('click', function(){ document.body.classList.remove('pv-off');
    document.body.style.paddingBottom='64px'; tgl.style.display='none'; });
})();
</script>
"""


def main():
    if len(sys.argv) < 3:
        sys.exit("usage: build_preview.py <repo-dir> <out.html> [--theme=<slug>] [--omit=<file>]")
    repo = pathlib.Path(sys.argv[1]).resolve()
    out = pathlib.Path(sys.argv[2]).resolve()
    omit = set(a[len("--omit="):] for a in sys.argv if a.startswith("--omit="))
    boot_theme = next((a[len("--theme="):] for a in sys.argv if a.startswith("--theme=")), "halloween")
    if boot_theme not in BUILT:
        sys.exit("build_preview: --theme=%s is not in BUILT %r" % (boot_theme, BUILT))
    out.parent.mkdir(parents=True, exist_ok=True)

    # 1 — the real site, by the repo's own fold. Unmodified, so what is previewed
    #     is what repo/ actually renders.
    base = out.parent / (out.stem + ".__base.html")
    r = subprocess.run(["python3", str(repo / "scripts/fold_preview.py"), str(repo), str(base)],
                       capture_output=True, text=True)
    sys.stdout.write(r.stdout)
    if r.returncode != 0:
        sys.stderr.write(r.stderr)
        sys.exit("build_preview: the repo's own fold failed — nothing seasonal was attempted")

    html = base.read_text()
    base.unlink()

    # 2 — the seasonal layer, inlined verbatim. Banners on both sides of every
    #     block so any checker pointed at this file can attribute a finding to a
    #     line range instead of quoting an unpartitioned total.
    css = "\n".join((MARK_CSS_OPEN % f) + "\n" + read(THEME_BASE, f) +
                    "\n/* ====== END %s ====== */\n" % f for f in CSS)
    # --omit= drops one seasonal file, which is how the "an asset failed to load"
    #     case is tested as the real thing rather than as a stub. In production
    #     these are separate <script src> tags and a 404 means the file never
    #     runs; here, leaving it out of the bundle is the same state.
    js_files = [f for f in JS if not any(f.endswith(o) for o in omit)]
    if omit:
        print("  omitting: " + ", ".join(sorted(set(JS) - set(js_files))))
    js = "\n".join((MARK_JS_OPEN % f) + "\n" + read(THEME_BASE, f) +
                   "\n/* ====== END %s ====== */\n" % f for f in js_files)

    boot = ("<script>window.BSS_SEASON_INLINE = true;"
            "window.CONFIG = window.CONFIG || {};"
            "window.CONFIG.ACTIVE_THEME = '%s';</script>" % boot_theme)

    if "</body>" not in html:
        sys.exit("build_preview: the folded page has no </body> to inject before")

    html = html.replace("</body>",
                        boot +
                        "\n<style>\n" + css + "\n</style>\n" +
                        "\n<script>\n" + js + "\n</script>\n" +
                        toolbar(boot_theme) + "\n</body>")

    out.write_text(html)
    print("wrote %s  %d bytes  (%d seasonal CSS files, %d seasonal JS files inlined)"
          % (out, len(html), len(CSS), len(js_files)))


if __name__ == "__main__":
    main()
