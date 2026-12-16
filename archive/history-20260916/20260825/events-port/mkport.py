import re, os
html = open("EVENTS-WIZARD-PREVIEW.html").read()
os.makedirs("port", exist_ok=True)

# ---------------- events.css ----------------
blocks = re.findall(r'<style id="(ev-port-css[^"]*)">(.*?)</style>', html, re.S)
css = []
for name, body in blocks:
    body = re.sub(r"/\* --- fonts\. PREVIEW-ONLY.*?--- \*/\n", "", body, flags=re.S)
    body = re.sub(r"@font-face\{[^}]*\}\n?", "", body)
    css.append("/* ================= " + name + " ================= */\n" + body.strip())
open("port/events.css", "w").write("""/* events.css — Badger Supports intranet · Events
 * GENERATED from EVENTS-WIZARD-PREVIEW.html, 18 August 2026, by ops/mkport.py.
 * Do not hand-edit this and the preview separately — the preview is the source.
 *
 * It ADDS tokens and REDEFINES none. Every screen value is namespaced --ev-*
 * and declared on :root, because the event card is mounted inside <dialog>s
 * that are not children of .ev-page.
 *
 * Fonts are not here: the site already serves Baloo 2 and Montserrat.
 */

""" + "\n\n".join(css) + "\n")

# ---------------- events.js ----------------
script = re.search(r"<script>(.*)</script>", html, re.S).group(1)
i = script.index("/* -------------------------------------------------------------- tiny dom --- */")
j = script.index("/* ==========================================================================\n   THE HARNESS.")
core = script[i:j].rstrip()

# the constants live just above the tiny-dom line, inside the core marker block
k = script.index("var LANDMARK_OF_TEAM = {")
consts = script[k:i]

header = open("port/_header.js").read()
footer = open("port/_footer.js").read()
open("port/events.js", "w").write(header + "\n" + consts + core + "\n" + footer)
print("wrote port/events.css and port/events.js")
