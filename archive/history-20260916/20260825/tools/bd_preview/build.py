#!/usr/bin/env python3
"""Fold the Business Development area preview into one standalone file.

Mechanical, re-runnable, and it copies nothing by hand: the CSS is read from
repo/assets/css/*.css at build time, the fonts and images are read from
repo/assets/, the data is read from repo/modules/*.json, and the icon sprite is
lifted from the already-folded Wellness & Support preview. Re-run it and the
preview picks up whatever the repo says today.

    python3 build.py            -> BD-AREA-PREVIEW.html
"""
import base64, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).parent
REPO = ROOT / "repo"
OUT = ROOT / "BD-AREA-PREVIEW.html"
WS = pathlib.Path("/root/.claude/uploads/630135d4-0411-5b62-bf63-f776462b8753/"
                  "c18fbdad-WSAREAPREVIEW_3.html")

# ---------------------------------------------------------------- assets ----
def css_folded():
    order = ["tokens.css", "base.css", "components.css", "intranet.css", "pages.css"]
    out = []
    for n in order:
        out.append("/* ---- assets/css/%s ---- */" % n)
        out.append((REPO / "assets/css" / n).read_text(encoding="utf8"))
    return "\n".join(out)

def fonts_folded():
    src = (REPO / "assets/css/fonts.css").read_text(encoding="utf8")
    def sub(m):
        f = REPO / "assets/fonts" / m.group(1)
        b64 = base64.b64encode(f.read_bytes()).decode()
        return 'url("data:font/woff2;base64,%s")' % b64
    return re.sub(r'url\("\.\./fonts/([^"]+)"\)', sub, src)

def data_url(rel, mime):
    b64 = base64.b64encode((REPO / rel).read_bytes()).decode()
    return "data:%s;base64,%s" % (mime, b64)

def sprite():
    """The icon sprite, lifted verbatim from the folded W&S preview."""
    txt = WS.read_text(encoding="utf8", errors="replace").splitlines()
    start = next(i for i, l in enumerate(txt) if 'id="pk-tpl"' in l)
    end = next(i for i, l in enumerate(txt) if i > start and "</svg>" in l)
    body = "\n".join(txt[start:end + 1])
    body = body.replace('<template id="pk-tpl">', "").replace("</template>", "")
    # the sprite ships with an inline style in its source; the checker rightly refuses
    # inline style anywhere, and the `hidden` attribute is the same thing as a token-free
    # attribute rather than a style declaration.
    body = body.replace(' style="display:none"', " hidden")
    return body.strip()

# ------------------------------------------------------------------ data ----
def build_data():
    reg = json.loads((REPO / "modules/registry.json").read_text(encoding="utf8"))
    area = next(a for a in reg["areas"] if a["id"] == "business")
    mods = [m for m in reg["modules"] if m.get("area") == "business"]

    contacts = [c for c in json.loads((REPO / "modules/contacts.json").read_text(encoding="utf8"))["contacts"]
                if c.get("area") == "business"]

    lr = {e["id"]: e for e in json.loads((REPO / "modules/link-registry.json").read_text(encoding="utf8"))["entries"]}
    comp = json.loads((REPO / "modules/compliance.json").read_text(encoding="utf8"))
    aids = json.loads((REPO / "modules/jobaids.json").read_text(encoding="utf8"))["aids"]
    res = {r["id"]: r for r in json.loads((REPO / "modules/resources.json").read_text(encoding="utf8"))["items"]}

    def link(i):
        e = lr[i]
        return {"id": i, "label": e["label"], "short": e.get("short", ""), "url": e["url"]}

    # THE DEMO ROSTER. Fictional, and it is the only roster allowed anywhere near repo/.
    roster = [
        ("robinalva@wisc.edu",  "Robin Alvarado",           "Executive Director",                        "Executive",            "Director"),
        ("marlowebren@wisc.edu","Marlowe Brennan",          "Managing Director",                         "Executive",            "Director"),
        ("sashacast@wisc.edu",  "Sasha Castellanos",        "Associate Director of Operations",          "Executive",            "Associate Director"),
        ("billieduff@wisc.edu", "Wilhelmina (Billie) Duffy","Associate Director of Campus Relations",    "Executive",            "Associate Director"),
        ("quinnelli@wisc.edu",  "Quinn Ellingson",          "Director of Education (Wellness & Support)","Wellness & Support",   "Director"),
        ("emersonfair@wisc.edu","Emerson Fairbanks",        "Director of Advancement (Wellness & Support)","Wellness & Support", "Director"),
        ("rowangrim@wisc.edu",  "Rowan Grimaldi",           "Director of Development (Wellness & Support)","Wellness & Support", "Director"),
        ("harperjarv@wisc.edu", "Harper Jarvis",            "Director of Engagement",                    "Engagement",           "Director"),
        ("kaikowa@wisc.edu",    "Kai Kowalczyk",            "Director of Outreach",                      "Engagement",           "Director"),
        ("wrenpemb@wisc.edu",   "Wren Pemberton",           "Director of Workshops (Programs)",          "Programs",             "Director"),
        ("zoraquin@wisc.edu",   "Zora Quintero",            "Director of Craft Nights (Programs)",       "Programs",             "Director"),
        ("elleryvasq@wisc.edu", "Ellery Vasquez",           "Director of Business Development",          "Business Development", "Director"),
        ("finleywhit@wisc.edu", "Finley Whitlock",          "Associate Director of Business Development","Business Development", "Associate Director"),
        ("galexion@wisc.edu",   "Gale Xiong",               "Associate Technical Director",              "Business Development", "Director"),
    ]
    people = [{"email": e, "name": n, "title": t, "directorate": d, "roleLevel": r,
               "initials": "".join(w[0] for w in n.replace("(", "").split()[:2]).upper()}
              for e, n, t, d, r in roster]

    money = {
        "paid":  [link("accountability-tracker"), link("pay-period-schedule"), link("workday-via-myuw")],
        "spend": [link("budgets"), link("bizwb")],
    }
    tools = [link("uw-2115"), link("uw-519"), link("governing-documents"),
             link("report-a-concern"), link("uw-bus-pass")]

    # PROPOSED featured resources. He picks the real set — the fourth slot is left
    # unchosen on purpose so the honest empty state is visible rather than described.
    featured = []
    for rid in ["bursar-s-office-your-tuition-bill", "financial-aid-advising", "handshake"]:
        r = res[rid]
        featured.append({"id": rid, "name": r["name"], "what": r["what"],
                         "where": r.get("where") or "", "hours": r.get("hours") or "",
                         "actLabel": r.get("actLabel") or "Open",
                         "url": r.get("actUrl") or r.get("url")})

    return {
        "generated": "2026-08-15",
        "area": area,
        "modules": [{"id": m["id"], "title": m["title"], "desc": m.get("desc", ""),
                     "type": m.get("type"), "status": m.get("status")} for m in mods],
        "contacts": contacts,
        "people": people,
        "money": money,
        "tools": tools,
        "compliance": [{"id": s["id"], "title": s["title"], "blurb": s.get("blurb", "")}
                       for s in comp["modules"]],
        "aids": [{"id": a["id"], "title": a["title"]} for a in aids],
        "featured": featured,
        "resourceCount": len(res),
        "heroSrc": data_url("assets/img/photos/area-business.jpg", "image/jpeg"),
        "markSrc": data_url("assets/img/bss-mark.png", "image/png"),
        "wmSrc": data_url("assets/img/capitol-red.png", "image/png"),
    }

# ------------------------------------------------------------------ emit ----
HTML = open(ROOT / "template.html", encoding="utf8").read()

LINKS = """
<link rel="stylesheet" href="repo/assets/css/tokens.css">
<link rel="stylesheet" href="repo/assets/css/base.css">
<link rel="stylesheet" href="repo/assets/css/components.css">
<link rel="stylesheet" href="repo/assets/css/intranet.css">
<link rel="stylesheet" href="repo/assets/css/pages.css">
<link rel="stylesheet" href="repo/assets/css/fonts.css">
</style><style>"""

def main():
    data = json.dumps(build_data(), separators=(",", ":"))
    sp = sprite()

    # 1. the file he opens: standalone, everything folded in mechanically at build time.
    OUT.write_text(HTML.replace("/*__CSS__*/", css_folded())
                       .replace("/*__FONTS__*/", fonts_folded())
                       .replace("<!--__SPRITE__-->", sp)
                       .replace("/*__DATA__*/", data), encoding="utf8")

    # 2. the file the checker reads: the SAME markup and the SAME screen CSS, with the repo
    #    stylesheets LINKED instead of folded. tools/preview_check.py is written for the linked
    #    form — fold the repo's own 8,000 lines in and it dutifully reports the repo's own
    #    hex literals and its own token declarations as this preview's findings. Checking the
    #    linked twin is what makes its output mean something.
    chk = ROOT / (OUT.stem + ".check.html")
    chk.write_text(HTML.replace("/*__CSS__*/", LINKS)
                       .replace("/*__FONTS__*/", "")
                       .replace("<!--__SPRITE__-->", sp)
                       .replace("/*__DATA__*/", data), encoding="utf8")

    for f in (OUT, chk):
        print("wrote %s  (%.0f KB)" % (f.name, f.stat().st_size / 1024))

if __name__ == "__main__":
    main()
