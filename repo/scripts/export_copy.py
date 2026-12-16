#!/usr/bin/env python3
"""export_copy.py — the copy export for the Badger Supports Intranet.

Every string the BUILD wrote, one row each, with a key that survives a rewrite.
Run it again after any phase that adds copy: rows Nicholas has already edited come
back marked done, and only new rows are open.

    python3 repo/scripts/export_copy.py --repo repo --out Intranet_Copy.xlsx
    python3 repo/scripts/export_copy.py --repo repo --write-ids     # data change, idempotent
    python3 repo/scripts/export_copy.py --repo repo --verify Intranet_Copy.xlsx

WAVE 1 covers the module data files plus the strings in index.html that already
carry a data-edit key. The ~515 unstamped strings in app.js are wave 2: a string
with no id cannot come home, and stamping them is a code change with its own gate.

TWO RULES THIS FILE EXISTS TO HOLD
----------------------------------
1. Classification is derived from each file's OWN declaration -- a `source:` /
   `provenance` field, a per-row `src` -- never from a list of filenames. A list
   misclassifies the first module added after it is written.
2. A key never contains an array index for a record that has an id. Every index in
   this data moves the first time somebody reorders a module, and an index key
   silently re-points an edit at a different row. Where a record has no id, one is
   written into the data by --write-ids before the export, and it is sequential
   rather than derived from the text -- an id derived from text stops being stable
   the moment the text is rewritten, which is the whole point of the exercise.

Index keys survive in exactly one place: a flat array of sentences with nothing to
hang an id on (a job aid's `rules`, a skill's `steps`). Reordering those is itself
an edit you would make in the sheet.
"""
import argparse
import json
import os
import re
import sys
from collections import OrderedDict, defaultdict

# --------------------------------------------------------------------------- id generation
# array path -> (id prefix). Each is one of the nine arrays the inventory found with no
# stable id of its own. `skills-guide.principles` is absent on purpose: it already carries
# a `key`, which is an id under another name.
ID_ARRAYS = {
    "compliance:modules[].quiz": "q",
    "compliance:modules[].sections[].pairs": "p",
    "compliance:modules[].cites": "c",
    "compliance:modules[].sections[].cites": "c",
    "contacts:contacts": "c",
    "registry:gallery": "g",
    "skills-guide:levels": "l",
    "skills-guide:items[].work": "w",
    "report:advisors": "a",
    "report:university": "u",
}


def _shape(path):
    """`modules[3].quiz[0]` -> `modules[].quiz` — the array's shape, free of indices."""
    return re.sub(r"\[\d+\]$", "", re.sub(r"\[\d+\]", "[]", path))


def write_ids(repo, dry=False):
    """Give every record in the nine id-less arrays a stable id. Idempotent."""
    added = []
    for fn in sorted(os.listdir(f"{repo}/modules")):
        if not fn.endswith(".json"):
            continue
        stem = fn[:-5]
        p = f"{repo}/modules/{fn}"
        data = json.load(open(p, encoding="utf-8"), object_pairs_hook=OrderedDict)
        changed = [0]

        def walk(node, path):
            if isinstance(node, list):
                shape = f"{stem}:{_shape(path)}"
                prefix = ID_ARRAYS.get(shape)
                if prefix and all(isinstance(x, dict) for x in node) and node:
                    seen = {x["id"] for x in node if x.get("id")}
                    n = 0
                    for rec in node:
                        if not rec.get("id"):
                            n += 1
                            while f"{prefix}{n}" in seen:
                                n += 1
                            new = OrderedDict([("id", f"{prefix}{n}")])
                            new.update(rec)
                            rec.clear()
                            rec.update(new)
                            seen.add(f"{prefix}{n}")
                            changed[0] += 1
                            added.append(f"{shape} -> {prefix}{n}")
                for i, v in enumerate(node):
                    walk(v, f"{path}[{i}]")
            elif isinstance(node, dict):
                for k, v in node.items():
                    walk(v, f"{path}.{k}" if path else k)

        walk(data, "")
        if changed[0] and not dry:
            with open(p, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
                f.write("\n")
    return added


# ------------------------------------------------------------------- what counts as copy
# A leaf is copy when a person reads it as words rather than as a value.
NOT_COPY_FIELD = {
    "id", "url", "href", "src", "photo", "img", "icon", "art", "tone", "type", "status",
    "area", "module", "match", "links", "also", "imgDims", "scheme", "v", "date",
    "sheetColumn", "assign", "due", "defaultView", "prominent", "foldQuote",
    "openDoorFold", "campusOnly", "publicUrl", "needs", "criteria", "_comment", "alsoIn",
    "home", "data", "nav", "superOnly", "group", "route", "n", "key", "bucket", "kind",
    "answer", "mode", "accent", "standard", "inPersonCount", "minutes", "related",
    "unfinished", "activity", "steps_flag", "level", "items", "lastChecked", "owner",
    "sheetRows", "curated", "imported", "sheetCounts", "version", "updated", "current",
    "sourceDate", "short", "urgent", "time",
    # `terms` on a resource is GENERATED — 11 August 2026. It is the finder's keyword field,
    # derived from the record's `tags` and modules/search-vocabulary.json by
    # repo/scripts/fold_preview.py, and the next fold overwrites whatever a reviewer typed.
    # Offering it in a copy sheet asks somebody to rewrite words no member ever sees, promises
    # their edit will take effect, and then throws it away on the next build — the
    # "looks saved, changes nothing" failure, 303 rows of it. `tags` is here for the same
    # reason from the other end: the values are controlled ids, not somebody's sentence, and
    # the vocabulary is where a phrasing is added.
    "terms", "tags",
}
# Whole files that are not copy at all. modules/search-vocabulary.json is the search index —
# labels, definitions and the alternative phrasings a student might type. None of it renders,
# so a copy reviewer editing it would change nothing they can see; a phrasing is added there
# deliberately, against the search judgments in ops/fixtures/search-judgments.json, not in a
# bulk wording pass.
# compass-bank (Badger Compass, staged 4 Oct 2026): the question bank holds every question's
# answers and explanations. The copy index is a PUBLISHED file, so the bank's words never enter it;
# they are reviewed and edited through Admin › Recognition › Compass, which re-stamps the evidence.
NOT_COPY_STEM = {"search-vocabulary", "compass-bank", "compass-locations", "compass-buildings"}
# RELAXED 28 August 2026. His ruling: "nothing should be locked, either editable on the page or
# as an exportable spreadsheet." A hex colour, a telephone number and an email address were each
# dropped here as "not prose" — and each is a string a director can read on the site and could not
# change by ANY route, because the page does not stamp them either. Measured against the
# editability pass: 105 distinct strings, 151 findings, reachable by neither. They are not prose,
# but the standard is not about prose. They keep their own `kind` below so a copy reviewer can
# filter them out of a wording pass without them being absent from the workbook.
# What stays excluded: a URL, a mailto/tel target and an image filename — machine addresses that
# a person does not reword, and whose fields (url, href, src, img) NOT_COPY_FIELD already drops.
NOT_COPY_VALUE = re.compile(
    r"^(https?://|mailto:|tel:|/|[A-Za-z0-9_.-]+\.(png|jpg|jpeg|svg|gif|webp)$)")
# Values that ARE exported but are not prose — given a kind of their own so the wording pass can
# skip them and the completeness standard can still count them.
NOT_PROSE_VALUE = [
    (re.compile(r"^#[0-9A-Fa-f]{3,8}$"),              "Colour value"),
    (re.compile(r"^--[a-z0-9-]+$"),                   "Design token"),
    (re.compile(r"^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$"), "Email address"),
    (re.compile(r"^[-+()\d][-+()\d\s.]{6,}$"),       "Telephone number"),
]


# FIELDS THAT ARE READ ON SCREEN AND WERE EXCLUDED ANYWAY. 29 August 2026.
# Measured against the editability pass: 41 distinct strings live in a module file, are on screen,
# and reach NEITHER route — every one of them stopped here rather than by anybody's decision.
#
# `items` is the one that was simply wrong. It sits in NOT_COPY_FIELD because in five places it
# names a list of RECORDS, whose own fields get walked anyway — but in nine places it is a BULLET
# LIST of plain strings, and a bullet is copy. "Adopt a Stress-Cow, or Mini-Duck." is somebody's
# writing. Excluding a field by NAME cannot tell those two apart; excluding it by name AND shape
# can, and a leaf only ever reaches is_copy() as `items` when it is a plain string.
#
# The rest are read on screen and are not prose: a subdomain under a link tile, the version line
# under a policy, "about 15 min" on a training card. Each keeps its own Kind so a wording pass can
# skip it, and the completeness standard still counts it.
FIELD_KIND = {
    "items":   "List item",          # a bullet — ordinary copy, and the reason this map exists
    "short":   "Short link",         # win.badgersupports.org, printed under a link tile
    "updated": "Version line",       # "August 7, 2026 · Version 1.0"
    "time":    "Duration",           # "about 15 min"
    "v":       "Version",            # "v1.0.0"
    "tier":    "Tier label",         # "primitive", "component" — the style guide's own vocabulary
    "phone":   "Telephone number",   # "988" is too short for the pattern below and is still a number
}


def not_prose_kind(val):
    """The kind for a value the sheet carries but a wording pass should skip. None if it is prose."""
    v = (val or "").strip()
    for rx, kind in NOT_PROSE_VALUE:
        if rx.match(v):
            return kind
    return None


def is_copy(field, val):
    if not isinstance(val, str):
        return False
    v = val.strip()
    if len(v) < 2:
        return False
    # A named field beats the NOT_COPY_FIELD exclusion: see FIELD_KIND above. It is a small,
    # explicit list, so the next field to be wrongly excluded still has to be added by hand
    # rather than absorbed by a rule.
    if field in FIELD_KIND:
        return True
    if field in NOT_COPY_FIELD:
        return False
    if NOT_COPY_VALUE.match(v):
        return False
    # ASKED FIRST, above the slug and the letters rules, and it has to be. "608-265-5600" is all
    # digits and hyphens, so the slug rule claimed every telephone number before anything else
    # could see it; and the letters rule was letting hex through by ACCIDENT — "#DDEEE1" has two
    # letters in a row and "#B60000" does not, so half the palette was in the sheet and half was
    # not. "Not prose" stopped being a reason to withhold a string on 28 August.
    if not_prose_kind(v):
        return True
    if re.fullmatch(r"[a-z0-9][a-z0-9_-]*", v):          # a slug or an id
        return False
    return bool(re.search(r"[A-Za-z]{2}", v))


# --------------------------------------------------------------- provided, and why
def provided_reason(stem, path, field, ctx):
    """Why this leaf is somebody else's words, or None if the build wrote it.

    Read from each file's own declaration. Every branch below quotes the line in the
    data that puts it there.
    """
    if stem == "compliance":
        # source: "Transcribed from the 27 July 2026 compliance training draft by the
        # Director of Business Development. The wording is unchanged."
        # The build owns the module chrome, the quiz, the curated cites, and the four
        # sorting exercises, which carry `kind` and are in no deck.
        if re.match(r"modules\[\d+\]\.sections\[\d+\]\.", path) and not ctx.get("build_section"):
            if field in ("title", "html", "intro", "sourceNote", "modeLabel"):
                return "transcribed from the author's compliance deck"
        if re.match(r"modules\[\d+\]\.(title|blurb|outcome|standard)$", path):
            return "transcribed from the author's compliance deck"
        return None
    if stem == "initiatives":
        # provenance: "Transcribed from badgersupports.org on 27 July 2026."
        # RIBBON, 9 August 2026 — one named exception, decided by Nicholas: a body entry
        # marked `own: true` is the organisation's own wording, not a transcription, so it is
        # not frozen here either. `ctx["own"]` is set above in rec() from the entry's own
        # `own: true`, never from this path string, so this stays true for that one entry
        # (init:ribbons:pickup today) and every OTHER items[...] path — including every other
        # body entry on the very same "ribbons" item — is still frozen exactly as before.
        if ctx.get("own"):
            return None
        if path.startswith("items["):
            return "transcribed from badgersupports.org"
        return None
    if stem == "resources":
        # provenance.source names Wellness & Support's workbook; each row declares `src`.
        m = re.match(r"items\[(\d+)\]\.(name|what|where|hours|phone)$", path)
        if m and ctx.get("item_src") == "workbook":
            return "from Wellness & Support's resource workbook"
        return None
    if stem == "report":
        # sourceNote: "The form's own wording is quoted below." howSrc/quoteSrc:
        # "From the compliance training."
        if re.match(r"routes\[\d+\]\.(quote|anon|monitored)$", path) \
                or path.startswith("how[") \
                or path in ("openDoorQuote", "openDoorClose", "universityNote"):
            return "quoted from the feedback form / the compliance training"
        return None
    return None


# ----------------------------------------------------------------------------- the Kind
KIND_BY_FIELD = {
    "title": "Page title", "heroTitle": "Page title", "areasTitle": "Section heading",
    "galleryTitle": "Section heading", "purposeTitle": "Section heading",
    "legendTitle": "Section heading", "ackTitle": "Section heading",
    "quizTitle": "Section heading", "standardTitle": "Section heading",
    "howTitle": "Section heading", "openDoorTitle": "Section heading",
    "urgentTitle": "Section heading", "universityTitle": "Section heading",
    "pickTitle": "Section heading", "termsTitle": "Section heading",
    "h": "Section heading", "label": "Label", "urlLabel": "Link text",
    "kicker": "Kicker", "blurb": "Body", "desc": "Body", "intro": "Body",
    "lede": "Body", "body": "Body", "html": "Body", "purposeHtml": "Body",
    "legendHtml": "Body", "ackHtml": "Body", "text": "Body", "what": "Body",
    "outcome": "Body", "when": "Body", "before": "Body", "example": "Body",
    "try": "Body", "tag": "Body", "bss": "Body", "caption": "Caption",
    "alt": "Alt text", "photoAlt": "Alt text", "heroAlt": "Alt text",
    "note": "Helper", "notes": "Helper", "reviewNote": "Helper",
    "sittingsNote": "Helper", "quizNote": "Helper", "inPersonNote": "Helper",
    "legendNote": "Helper", "ackNote": "Helper", "hostNote": "Helper",
    "accessNote": "Helper", "disclaimer": "Helper", "addNote": "Helper",
    "presetNote": "Helper", "actionWordsNote": "Helper", "programsNote": "Helper",
    "locationNote": "Helper", "urgentNote": "Helper", "help": "Helper",
    "policy": "Helper", "rules": "Helper", "sourceNote": "Provenance",
    "source": "Provenance", "provenance": "Provenance", "howSrc": "Provenance",
    "quoteSrc": "Provenance", "images": "Provenance",
    "ackButton": "Button", "postLabel": "Button", "action": "Button",
    "quizPassNote": "Feedback", "quizRetry": "Feedback",
    "why": "Feedback", "whyWrong": "Feedback",
    "placeholder": "Helper", "emptyText": "Empty state", "empty": "Empty state",
    "emptyLevel": "Empty state", "badLink": "Error", "q": "Question",
    "options": "Answer option", "name": "Label", "need": "Label",
    "whoLabel": "Label", "thanks": "Body", "covers": "Body", "pick": "Body",
    "scheme": "Body", "modeLabel": "Label", "worksub": "Helper",
    "recommend": "Helper", "access": "Helper", "allDone": "Empty state",
}
KIND_BY_PATH = [
    (re.compile(r"\.steps\[\d+\]$"), "Step"),
    (re.compile(r"\.rules\[\d+\]$"), "Body — a numbered rule"),
    (re.compile(r"\.options\[\d+\]$"), "Answer option"),
    (re.compile(r"^ui\."), "UI label"),
    (re.compile(r"^how\[\d+\]$"), "Body"),
    (re.compile(r"^openDoor\[\d+\]$"), "Body"),
    (re.compile(r"actionWords\[\d+\]$"), "Label"),
    (re.compile(r"programs\[\d+\]$"), "Label"),
    (re.compile(r"\.members\[\d+\]$|\.admins\[\d+\]$|\.fixes\[\d+\]$"), "Body"),
    (re.compile(r"cites\[\d+\]\.label$|entries\[\d+\]\.label$"), "Link text"),
    (re.compile(r"^(advisors|university)\[\d+\]\.label$"), "Link text"),
]


# These keep their own Kind even inside `ui.`, where the path rule would flatten them
# to "UI label". An empty state and a button are not the same writing problem.
FIELD_WINS = {"empty", "emptyLevel", "allDone", "badLink", "placeholder", "access",
              "recommend", "worksub"}


def kind_of(field, path, val=None):
    """A `title` at the root of a file is the page's title. The same field inside a
    record is that card's heading, and calling both 'Page title' would put 119 rows
    under a label that is true of nineteen of them."""
    npk = not_prose_kind(val) if val is not None else None
    if npk:
        return npk
    if field in FIELD_KIND:
        return FIELD_KIND[field]
    if field in FIELD_WINS:
        return KIND_BY_FIELD.get(field, "Body")
    for rx, k in KIND_BY_PATH:
        if rx.search(path):
            return k
    if field in ("title", "h") and re.search(r"\[\d+\]", path):
        return "Card title"
    return KIND_BY_FIELD.get(field, "Body")


# --------------------------------------------------------------------------- the key
def key_path(stem, segs):
    return stem + ":" + ":".join(segs) if segs else stem


def walk_file(stem, data, reg_index):
    """Yield (key, path, field, value, provided_reason, ctx) for every leaf."""
    out = []

    def rec(node, path, segs, ctx):
        if isinstance(node, dict):
            ctx = dict(ctx)
            if "kind" in node and "pairs" in node:
                ctx["build_section"] = True          # a build-owned sorting exercise
            if "src" in node and stem == "resources":
                ctx["item_src"] = node.get("src")
            # RIBBON, 9 August 2026. `own: true` on a body entry (initiatives.json today; the
            # shape is general) marks the organisation's own wording rather than a faithful
            # transcription — see repo/modules/README.md's "The own flag". Read here, the same
            # way `build_section` is, so provided_reason() below can tell an own:true leaf apart
            # from the transcribed ones around it without hard-coding which path it lives at.
            if node.get("own") is True:
                ctx["own"] = True
            for k, v in node.items():
                rec(v, f"{path}.{k}" if path else k, segs + [k] if not isinstance(v, (dict, list)) else segs + [k], ctx)
        elif isinstance(node, list):
            for i, v in enumerate(node):
                if isinstance(v, dict) and v.get("id"):
                    child = segs[:-1] + [f"{segs[-1]}={v['id']}"] if segs else [f"[{i}]"]
                    rec(v, f"{path}[{i}]", child, ctx)
                elif isinstance(v, dict) and v.get("key"):
                    child = segs[:-1] + [f"{segs[-1]}={v['key']}"] if segs else [f"[{i}]"]
                    rec(v, f"{path}[{i}]", child, ctx)
                else:
                    child = segs[:-1] + [f"{segs[-1]}[{i}]"] if segs else [f"[{i}]"]
                    rec(v, f"{path}[{i}]", child, ctx)
        else:
            field = path.split(".")[-1].split("[")[0]
            if is_copy(field, node):
                why = provided_reason(stem, path, field, ctx)
                out.append((key_path(stem, segs), path, field, node, why, ctx))

    rec(data, "", [], {})
    return out


# ------------------------------------------------------------------------------ Where
def build_where(reg):
    """module id -> (area title, module title), read from the registry."""
    areas = {a["id"]: a["title"] for a in reg.get("areas", [])}
    mods = {}
    for m in reg.get("modules", []):
        mods[m["id"]] = (areas.get(m.get("area"), m.get("area", "")), m.get("title", m["id"]))
    return mods


# Keyed by stem where the same path shape means different things in different files:
# `items[]` is a skill in the guide, a resource on the resources page, an initiative on
# initiatives. One list would have labelled all three "a skill card".
COMPONENT_BY_STEM = {
    "resources": [(re.compile(r"^items\[\d+\]"), "a resource card")],
    "initiatives": [(re.compile(r"^items\[\d+\]"), "an initiative page")],
    "links": [(re.compile(r"^categories\[\d+\]|^tasks\[\d+\]"), "a link group")],
}
COMPONENT = [
    (re.compile(r"^modules\[\d+\]\.quiz"), "the module's quick check"),
    (re.compile(r"^modules\[\d+\]\.sections\[\d+\]\.(pairs|buckets|intro|sourceNote)"),
     "a sorting exercise"),
    (re.compile(r"^modules\[\d+\]\.sections\[\d+\]\.cites"), "a section's source links"),
    (re.compile(r"^modules\[\d+\]\.sections"), "a section"),
    (re.compile(r"^modules\[\d+\]\.cites"), "a module's source links"),
    (re.compile(r"^modules\[\d+\]"), "a module card"),
    (re.compile(r"^items\[\d+\]\.work"), "See it in our work"),
    (re.compile(r"^items\[\d+\]\.steps"), "the steps list"),
    (re.compile(r"^items\[\d+\]\.note"), "the tip box"),
    (re.compile(r"^items\[\d+\]\.mcq"), "the skill's quick check"),
    (re.compile(r"^items\[\d+\]"), "a skill card"),
    (re.compile(r"^aids\[\d+\]"), "a job aid"),
    (re.compile(r"^releases\[\d+\]"), "a release entry"),
    (re.compile(r"^sections\[\d+\]|^terms\[\d+\]"), "a section"),
    (re.compile(r"^routes\[\d+\]"), "a route card"),
    (re.compile(r"^categories\[\d+\]|^tasks\[\d+\]"), "a link group"),
    (re.compile(r"^entries\[\d+\]"), "a link"),
    (re.compile(r"^needs\[\d+\]|^criteria\[\d+\]"), "a filter label"),
    (re.compile(r"^requirements\[\d+\]"), "a requirement row"),
    (re.compile(r"^contacts\[\d+\]"), "a contact row"),
    (re.compile(r"^gallery\[\d+\]"), "the home gallery"),
    (re.compile(r"^areas\[\d+\]"), "an area card"),
    (re.compile(r"^home\."), "the home hero"),
    (re.compile(r"^ui\."), "the guide's own labels"),
    (re.compile(r"^levels\[\d+\]"), "the level legend"),
    (re.compile(r"^paths\[\d+\]"), "a suggested path"),
    (re.compile(r"^principles\[\d+\]"), "the design principles"),
]


def component_of(path, stem=""):
    for rx, c in COMPONENT_BY_STEM.get(stem, []):
        if rx.match(path):
            return c
    for rx, c in COMPONENT:
        if rx.match(path):
            return c
    return "the page itself"


# A file that hangs off no registry module still needs a readable destination.
PAGE_NAME = {
    "registry": "Home, the area pages and the module index",
    "contacts": "People", "link-registry": "Links",
    "index": "The shell — nav, header and footer",
}


# ------------------------------------------------------------------------------- tabs
ROUTE = {
    "compliance": "Compliance training", "jobaids": "Job aids",
    "changelog": "Changelog", "registry": "Shell, nav & module index",
    "report": "Raise something", "resources": "Resources", "legal": "Legal & terms",
    "contacts": "People", "links": "Links", "link-registry": "Links",
    "training": "Training", "shoutouts": "Shoutouts", "initiatives": "Initiatives",
    "index": "Shell, nav & module index",
}


SG_MODULE_TAB = "Skills Guide — {}"
SG_CHROME_TAB = "Skills Guide — the guide's own chrome"


def collect(repo, no_app=False):
    """Every build-written row, plus the provided ones (kept, for the reconciliation)."""
    reg = json.load(open(f"{repo}/modules/registry.json", encoding="utf-8"))
    where_of = build_where(reg)
    sg = json.load(open(f"{repo}/modules/skills-guide.json", encoding="utf-8"))
    sg_mod_title = {m["id"]: m["title"] for m in sg.get("modules", [])}
    sg_item_mod = {it["id"]: it.get("module") for it in sg.get("items", [])}

    rows, provided = [], []
    for fn in sorted(os.listdir(f"{repo}/modules")):
        if not fn.endswith(".json"):
            continue
        stem = fn[:-5]
        if stem in NOT_COPY_STEM:
            continue
        data = json.load(open(f"{repo}/modules/{fn}", encoding="utf-8"))
        for key, path, field, val, why, ctx in walk_file(stem, data, where_of):
            if why:
                provided.append((key, why))
                continue
            area, mtitle = where_of.get(stem, ("", stem))
            if stem == "skills-guide":
                m = re.match(r"items\[(\d+)\]", path)
                if m:
                    iid = data["items"][int(m.group(1))]["id"]
                    modid = sg_item_mod.get(iid)
                    tab = SG_MODULE_TAB.format(sg_mod_title.get(modid, modid))
                else:
                    tab = SG_CHROME_TAB
            else:
                tab = ROUTE.get(stem, mtitle or stem)
            page = PAGE_NAME.get(stem) or data.get("title") or mtitle or stem
            where = f"{page} → {component_of(path, stem)}"
            rows.append({
                "key": key, "tab": tab, "where": where,
                "kind": kind_of(field, path, val), "text": val,
                "stem": stem, "path": path,
            })

    observed = {}
    wf = os.path.join(os.path.dirname(repo.rstrip('/')) or '.', 'where.json')
    if os.path.exists(wf):
        observed = json.load(open(wf, encoding='utf-8'))
    if not no_app:
        rows.extend(app_rows(repo, observed))
        rows.extend(server_rows(repo))
        rows.extend(roster_field_rows(repo))
        rows.extend(css_token_rows(repo))

    # index.html — only the strings that already carry a data-edit key.
    html = open(f"{repo}/index.html", encoding="utf-8").read()
    for m in re.finditer(r'data-edit="([^"]+)"[^>]*>([^<>]{2,})<', html):
        k, t = m.group(1), m.group(2).strip()
        if re.search(r"[A-Za-z]{2}", t):
            rows.append({"key": f"app:{k}", "tab": "Shell, nav & module index",
                         "where": "The shell → nav, header and footer",
                         "kind": "UI label", "text": t, "stem": "index", "path": k})
    return rows, provided


def dedupe(rows):
    """One row per key. A repeated key with different text is a bug worth shouting about."""
    seen, out, clashes = {}, [], []
    for r in rows:
        if r["key"] in seen:
            if seen[r["key"]]["text"] != r["text"]:
                clashes.append((r["key"], seen[r["key"]]["text"], r["text"]))
            continue
        seen[r["key"]] = r
        out.append(r)
    return out, clashes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="repo")
    ap.add_argument("--out")
    ap.add_argument("--write-ids", action="store_true")
    ap.add_argument("--verify")
    ap.add_argument("--csv")
    ap.add_argument("--no-app", action="store_true",
                    help="skip the code strings — a deliberately partial export")
    a = ap.parse_args()

    if a.write_ids:
        added = write_ids(a.repo)
        print(f"ids written: {len(added)}")
        for x in added[:12]:
            print("  ", x)
        if len(added) > 12:
            print(f"   … and {len(added) - 12} more")
        return

    rows, provided = collect(a.repo, no_app=a.no_app)
    rows, clashes = dedupe(rows)
    if clashes:
        print(f"!! {len(clashes)} keys collide with different text — fix before exporting")
        for k, x, y in clashes[:10]:
            print("  ", k, "|", x[:50], "|", y[:50])

    by_tab = defaultdict(list)
    for r in rows:
        by_tab[r["tab"]].append(r)
    print(f"{'tab':46} {'rows':>5}")
    for t in sorted(by_tab, key=lambda x: -len(by_tab[x])):
        print(f"{t:46} {len(by_tab[t]):5}")
    print(f"{'TOTAL IN SCOPE':46} {len(rows):5}")
    print(f"{'excluded as provided':46} {len(provided):5}")

    if a.csv:
        import csv
        with open(a.csv, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["Key", "Tab", "Where", "Kind", "Current text"])
            for r in rows:
                w.writerow([r["key"], r["tab"], r["where"], r["kind"], r["text"]])
        print("wrote", a.csv)

    if a.verify:
        sys.exit(0 if verify(rows, a.verify) else 1)

    if a.out:
        prior = read_workbook(a.out) if os.path.exists(a.out) else None
        if prior:
            kept = sum(1 for v in prior.values() if v["rewrite"])
            print(f"merging {kept} rewrites already in {a.out}")
        ordered = write_workbook(rows, a.out, prior)
        print(f"wrote {a.out} — {len(ordered) + 1} tabs, {len(rows)} rows")


# ------------------------------------------------------------------------ the workbook
# Excel caps a sheet name at 31 characters, so the long destination names get a short
# form here. The map is by tab name, not by index, so re-ordering the tabs cannot
# silently re-point one.
SHORT_TAB = {
    SG_CHROME_TAB: "Skills Guide — chrome",
    "Skills Guide — Find your way around Canva": "SG1 · Find your way around",
    "Skills Guide — Sound and look like us": "SG2 · Sound and look like us",
    "Skills Guide — Build a piece from scratch": "SG3 · Build a piece",
    "Skills Guide — Get it out the door": "SG4 · Get it out the door",
    "Skills Guide — Put photos to work": "SG5 · Put photos to work",
    "Skills Guide — Sharpen the details": "SG6 · Sharpen the details",
    "Skills Guide — Reach further": "SG7 · Reach further",
}
TAB_ORDER = [
    "Shell, nav & module index", "Compliance training", "Job aids", "Training",
    "Resources", "People", "Links", "Raise something", "Initiatives", "Shoutouts",
    "Home & area pages", "Sign-in & account", "Events", "Shell, nav & chrome",
    "Server messages",
    "Shared across pages", "Admin panel",
    "Changelog", "Legal & terms", SG_CHROME_TAB,
    "Skills Guide — Find your way around Canva", "Skills Guide — Sound and look like us",
    "Skills Guide — Build a piece from scratch", "Skills Guide — Get it out the door",
    "Skills Guide — Put photos to work", "Skills Guide — Sharpen the details",
    "Skills Guide — Reach further",
]
HEADERS = ["Key", "Where", "Kind", "Current text", "Your rewrite", "Status"]

READ_ME = [
    ("Badger Supports Intranet — the copy sheet", "h1"),
    ("", ""),
    ("Every string on the intranet that the build wrote, one row each. Rewrite what you "
     "want changed in column E and leave the rest alone. Anything you leave blank stays "
     "as it is.", "p"),
    ("", ""),
    ("What to do", "h2"),
    ("Column E, 'Your rewrite', is the only column you need to touch. Column F, 'Status', "
     "is there if you want it — write 'done' to mark a row you have finished, or leave it "
     "empty. Nothing else is required, and there is no box asking you to explain a change.",
     "p"),
    ("", ""),
    ("Column A is the machine key. It is how a rewrite finds its way back to the right "
     "place in the code, and it has nothing to do with the text beside it — rewriting "
     "'Resources' to 'Where to get help' moves nothing. The sheet is protected so that "
     "column A and the current text cannot be edited or sorted away by accident. Sorting "
     "would break the import. If you need the protection off, Review → Unprotect Sheet; "
     "there is no password.", "p"),
    ("", ""),
    ("A worked example", "h2"),
    ("Key", "th"),
    ("app:home:resTitle", "td"),
    ("Where", "th"),
    ("Home, the area pages and the module index → the resources card", "td"),
    ("Kind", "th"),
    ("Section heading", "td"),
    ("Current text", "th"),
    ("Resources", "td"),
    ("Your rewrite", "th"),
    ("Where to get help", "td"),
    ("Status", "th"),
    ("done", "td"),
    ("", ""),
    ("Two things worth knowing", "h2"),
    ("A few rows carry HTML tags (<p>, <li>, <a href=…>) or **double asterisks** for bold. "
     "Change the words and keep the markup — the tags are what make the paragraph a "
     "paragraph and the link a link.", "p"),
    ("Rows marked 'Provenance' in the Kind column are statements about where content came "
     "from, like 'Transcribed from the 27 July 2026 compliance training draft'. They can "
     "be reworded, but they have to stay true — if a rewrite makes one of them false, it "
     "comes back to you as a question rather than going onto the site.", "p"),
    ("", ""),
    ("What is not here", "h2"),
    ("Anything the organisation or a third party provided, because it is not ours to "
     "rewrite: the compliance training's section bodies (transcribed from the Director of "
     "Business Development's deck), the initiatives pages (transcribed from "
     "badgersupports.org), the resource entries from Wellness & Support's workbook, and "
     "the wording the feedback form quotes.", "p"),
    ("The strings that live in the site's code are here now too — they arrived in the second "
     "pass and sit in the same tabs. A few tabs name a function instead of a page ("
     "\"renderAid()\"): those strings are emitted by a helper that several pages share, and "
     "naming one page would be a guess. Where the built page could be driven to find out, the "
     "Where column lists the real routes instead.", "p"),
    ("Rows whose Kind is 'Sentence with values' contain {placeholders} — 'Due in {days} days'. "
     "Rewrite the sentence however you like, including moving the placeholder, but keep every "
     "one of them and spell them the same way. {days} is where the number goes; delete it and "
     "the number disappears. An import that drops or renames one is refused rather than "
     "applied.", "p"),
]


def write_workbook(rows, path, prior=None):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Protection, Side
    from openpyxl.utils import get_column_letter

    NAVY, CREAM, HAIR = "393737", "F2EBE1", "E6DDD0"
    base = Font(name="Arial", size=10)
    wb = Workbook()
    ws = wb.active
    ws.title = "Read me"
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 22
    ws.column_dimensions["B"].width = 104
    r = 1
    for text, style in READ_ME:
        if style == "h1":
            c = ws.cell(r, 1, text)
            c.font = Font(name="Arial", size=16, bold=True, color=NAVY)
            r += 1
        elif style == "h2":
            c = ws.cell(r, 1, text)
            c.font = Font(name="Arial", size=11, bold=True, color="B60000")
            r += 1
        elif style == "p":
            c = ws.cell(r, 2, text)
            c.font = base
            c.alignment = Alignment(wrap_text=True, vertical="top")
            ws.row_dimensions[r].height = max(15, 13 * (len(text) // 100 + 1))
            r += 1
        elif style == "th":
            c = ws.cell(r, 1, text)
            c.font = Font(name="Arial", size=10, bold=True, color=NAVY)
            c.fill = PatternFill("solid", fgColor=CREAM)
        elif style == "td":
            c = ws.cell(r, 2, text)
            c.font = base
            c.alignment = Alignment(wrap_text=True, vertical="top")
            r += 1
        else:
            r += 1

    by_tab = defaultdict(list)
    for row in rows:
        by_tab[row["tab"]].append(row)
    ordered = [t for t in TAB_ORDER if t in by_tab] + \
              [t for t in sorted(by_tab) if t not in TAB_ORDER]

    thin = Side(style="thin", color=HAIR)
    for tab in ordered:
        name = SHORT_TAB.get(tab, tab)[:31]
        sh = wb.create_sheet(name)
        sh.freeze_panes = "A2"
        for i, h in enumerate(HEADERS, 1):
            c = sh.cell(1, i, h)
            c.font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor=NAVY)
            c.alignment = Alignment(vertical="center")
        sh.row_dimensions[1].height = 22
        for j, row in enumerate(by_tab[tab], 2):
            vals = [row["key"], row["where"], row["kind"], row["text"],
                    (prior or {}).get(row["key"], {}).get("rewrite", ""),
                    (prior or {}).get(row["key"], {}).get("status", "")]
            for i, v in enumerate(vals, 1):
                c = sh.cell(j, i, v)
                c.font = base
                c.alignment = Alignment(wrap_text=(i in (2, 4, 5)), vertical="top")
                c.border = Border(bottom=thin)
                # only the two columns he fills in are unlocked
                c.protection = Protection(locked=(i not in (5, 6)))
                if i == 1:
                    c.font = Font(name="Arial", size=9, color="5C5755")
        widths = {1: 46, 2: 40, 3: 17, 4: 68, 5: 68, 6: 10}
        for i, w in widths.items():
            sh.column_dimensions[get_column_letter(i)].width = w
        sh.auto_filter.ref = f"A1:F{len(by_tab[tab]) + 1}"
        # Protection blocks a stray edit to the key and blocks sorting, which would break
        # the import. Filtering stays on, because working through 350 rows without it is
        # miserable. No password: Review -> Unprotect Sheet.
        sh.protection.sheet = True
        sh.protection.autoFilter = False
        sh.protection.sort = True
        sh.protection.formatCells = False
        sh.protection.formatColumns = False
        sh.protection.formatRows = False
    wb.save(path)
    return ordered


def read_workbook(path):
    """Read an export back: key -> {rewrite, status, text, tab}."""
    from openpyxl import load_workbook
    wb = load_workbook(path, data_only=True)
    out = {}
    for name in wb.sheetnames:
        if name == "Read me":
            continue
        sh = wb[name]
        head = [c.value for c in sh[1]]
        if head[:4] != HEADERS[:4]:
            continue
        for row in sh.iter_rows(min_row=2, values_only=True):
            if not row or not row[0]:
                continue
            out[row[0]] = {"where": row[1], "kind": row[2], "text": row[3],
                           "rewrite": (row[4] or ""), "status": (row[5] or ""),
                           "tab": name}
    return out


# ---------------------------------------------------------------------- the round-trip
def verify(rows, path):
    """Re-import the export and prove it is a no-op.

    An export that cannot survive its own round-trip is not ready. This is the check
    that catches a key scheme which looked fine: a duplicate key, a key that no longer
    resolves, a value Excel quietly reformatted.
    """
    book = read_workbook(path)
    live = {r["key"]: r for r in rows}
    bad = defaultdict(list)

    for k, v in book.items():
        if k not in live:
            bad["in the sheet, not in the source"].append(k)
        elif v["text"] != live[k]["text"]:
            bad["text differs from source"].append(
                f"{k}\n      sheet:  {v['text'][:90]!r}\n      source: {live[k]['text'][:90]!r}")
    for k in live:
        if k not in book:
            bad["in the source, not in the sheet"].append(k)

    # A rewrite may not drop or rename a placeholder. gates/placeholders.mjs watches the
    # build side; this watches the sheet side, which is where the rewrite actually arrives.
    PH = re.compile(r"\{(\w+)\}")
    for r in rows:
        v = book.get(r["key"])
        if not v or not v.get("rewrite"):
            continue
        was, now = set(PH.findall(r["text"])), set(PH.findall(str(v["rewrite"])))
        if was != now:
            lost, added = sorted(was - now), sorted(now - was)
            bad["a rewrite changed a placeholder"].append(
                r["key"] + (" — dropped {" + "}, {".join(lost) + "}" if lost else "")
                + (" — invented {" + "}, {".join(added) + "}" if added else ""))

    seen = defaultdict(int)
    for r in rows:
        seen[r["key"]] += 1
    for k, n in seen.items():
        if n > 1:
            bad["duplicated key"].append(f"{k} ({n}×)")

    from openpyxl import load_workbook
    wb = load_workbook(path)
    tabs = [s for s in wb.sheetnames if s != "Read me"]
    per_tab = defaultdict(int)
    for v in book.values():
        per_tab[v["tab"]] += 1
    total = sum(per_tab.values())
    if total != len(rows):
        bad["per-tab counts do not reconcile"].append(f"{total} in tabs vs {len(rows)} rows")

    print(f"round-trip: {len(book)} rows read back from {len(tabs)} tabs")
    for t in tabs:
        print(f"  {t:32} {per_tab.get(t, 0):5}")
    if not bad:
        print(f"\nOK — {len(rows)} keys resolve, every current-text value matches the "
              f"source byte for byte, nothing dropped, nothing duplicated.")
        return True
    print()
    for what, items in bad.items():
        print(f"FAIL — {what}: {len(items)}")
        for x in items[:8]:
            print("   ", x)
    return False



# ============================================================================ app.js (wave 2)
# The ~900 strings that live in the code rather than the content files. They reach the sheet
# through `scan_app_strings.mjs`, which parses app.js — this file must never try to read that
# file itself, with a regex or otherwise.
#
# `Where` is derived from the enclosing function, which is an honest proxy and is labelled as
# one: a renderer named adminPeople only ever paints #/admin/people, but a helper named `paint`
# is shared by four modules and the map says so rather than picking one.
FN_WHERE = {
    "renderHome": ("Home & area pages", "Home"),
    "renderArea": ("Home & area pages", "an area page"),
    "renderSignin": ("Sign-in & account", "Sign in"),
    "renderAccount": ("Sign-in & account", "My account"),
    "renderPerson": ("People", "a person's page"),
    "renderDirectory": ("People", "the directory"),
    "renderResources": ("Resources", "the page"),
    "renderAid": ("Job aids", "a job aid"),
    "renderTrack": ("Compliance training", "the module page"),
    "renderEvents": ("Events", "the page"),
    "eventCard": ("Events", "an event card"),
    "eventICS": ("Events", "the downloaded .ics file"),
    "report": ("Raise something", "the page"),
    "reqRow": ("Training", "a requirement row"),
    "dueLabel": ("Training", "a due date, anywhere it appears"),
    "refreshPersonPlan": ("Training", "the plan"),
    "paintMyTraining": ("Training", "My training"),
    "paintPlanEditor": ("Training", "the plan editor"),
    "paintAddReq": ("Training", "add a requirement"),
    "paintPastYear": ("Training", "past years"),
    "paintAnns": ("Home & area pages", "announcements"),
    "adminHome": ("Admin panel", "the panel home"),
    "adminPeople": ("Admin panel", "People"),
    "adminPermissions": ("Admin panel", "Permissions"),
    "adminEvents": ("Admin panel", "Events"),
    "adminResources": ("Admin panel", "Resources"),
    "adminContacts": ("Admin panel", "Contacts"),
    "adminLinks": ("Admin panel", "Links"),
    "adminAnnounce": ("Admin panel", "Announcements"),
    "adminImport": ("Admin panel", "Import"),
    "adminHead": ("Admin panel", "the header"),
    "editConfig": ("Shell, nav & chrome", "the theme editor"),
    "pickPhoto": ("Shell, nav & chrome", "the photo picker"),
    "setDocTitle": ("Shell, nav & chrome", "the browser tab title"),
    "buildSearchIndex": ("Shell, nav & chrome", "search"),
    "tally": ("Compliance training", "the quick check"),
    "wireSort": ("Compliance training", "a sorting exercise"),
    "fillRow": ("Admin panel", "a table row"),
    "paint": ("Shared across pages", "a shared renderer"),
    "(top level)": ("Shared across pages", "module scope"),
}
KIND_BY_WRAPPER = {"edb": "Label", "ed": "Body", "edt": "UI label", "edf": "Template"}

# Sixty more renderers exist than it is worth naming one at a time, and a hand-kept list of
# names is the mistake this project has already paid for four times. Derive the destination
# from what the function is called instead: paintTrainingMatrix, wireReqChecks and reqRow all
# say "training" in their own name. Order matters — the first match wins.
FN_PATTERNS = [
    (r"^admin", ("Admin panel", "the panel")),
    (r"track|quiz|sort|step|order|tally", ("Compliance training", "the module")),
    (r"event", ("Events", "the page")),
    (r"shoutout", ("Shoutouts", "the page")),
    (r"announce|anns", ("Home & area pages", "announcements")),
    (r"changelog", ("Changelog", "the page")),
    (r"aid", ("Job aids", "a job aid")),
    (r"req|training|plan", ("Training", "the page")),
    (r"legal|terms", ("Legal & terms", "the page")),
    (r"resource", ("Resources", "the page")),
    (r"person|people|directory|roster", ("People", "the page")),
    (r"link", ("Links", "the page")),
    (r"signin|account|password", ("Sign-in & account", "the page")),
    (r"home|area", ("Home & area pages", "the page")),
    (r"image|photo|crop|icon", ("Shell, nav & chrome", "the photo tools")),
    (r"search|nav|shell|title|toast|banner|modal|confirm", ("Shell, nav & chrome", "the shell")),
]


def where_of_fn(fn):
    if fn in FN_WHERE:
        return FN_WHERE[fn]
    low = fn.lower()
    for rx, dest in FN_PATTERNS:
        if re.search(rx, low):
            return (dest[0], dest[1] + " — " + fn + "()")
    return ("Shared across pages", fn + "()")


TAB_FOR_ROUTE = {
    "Home": "Home & area pages", "Engagement": "Home & area pages",
    "Programs": "Home & area pages", "Wellness & Support": "Home & area pages",
    "Business & Operations": "Home & area pages", "Executive": "Home & area pages",
    "Announcements": "Home & area pages",
    "Events": "Events", "People": "People", "Training": "Training",
    "My account": "Sign-in & account", "Search": "Shell, nav & chrome",
    "Compliance training": "Compliance training", "Job aids": "Job aids",
    "Resources": "Resources", "Links": "Links", "Raise something": "Raise something",
    "Legal & terms": "Legal & terms", "Shoutouts": "Shoutouts",
    "Initiatives": "Initiatives", "Changelog": "Changelog",
    "Admin panel": "Admin panel", "Admin → People": "Admin panel",
    "Admin → Training": "Admin panel", "Admin → Content": "Admin panel",
    "Admin → Events": "Admin panel", "Admin → System": "Admin panel",
}


def server_rows(repo):
    """The messages the server returns: every fmt("srv:…", "…") in netlify/. Until 5 October 2026 this read
    apps-script/Code.gs, which left with the move to Netlify — so the read returned nothing and the Server messages
    tab went empty without a word. They take no runtime override; the Mock in app.js carries a twin of each, and
    tools/import_copy_review.py writes both halves in one change (CLAUDE.md rule 2) or refuses when they differ."""
    import subprocess
    scan = SCANNER                     # this file's own scanner, whatever tree is read: an older one cannot parse modules
    root = os.path.dirname(os.path.abspath(repo))
    rows, seen = [], set()
    for f in server_files(repo):
        try:
            raw = subprocess.run(["node", scan, f], capture_output=True, text=True, check=True).stdout
        except Exception as e:
            raise SystemExit("REFUSED — could not read %s: %s" % (f, e))
        for r in json.loads(raw):
            if r.get("wrapper") != "fmt" or "text" not in r or r["key"] in seen:
                continue
            seen.add(r["key"])
            rows.append({
                "key": r["key"], "tab": "Server messages",
                "where": "the server's reply — %s%s" % (os.path.relpath(f, root),
                                                        "" if r["fn"] == "(top level)" else ", %s()" % r["fn"]),
                "kind": "Sentence with values" if r.get("placeholders") else "Error",
                "text": r["text"], "stem": "srv", "path": r["key"],
                "placeholders": r.get("placeholders") or [],
            })
    return rows


def server_files(repo):
    """Every hand-written server module: netlify/**/*.mjs, without the generated builtin-*.mjs."""
    nroot = os.path.join(os.path.dirname(os.path.abspath(repo)), "netlify")
    out = []
    for dp, dns, fns in os.walk(nroot):
        dns.sort()
        for fn in sorted(fns):
            if fn.endswith(".mjs") and not fn.startswith("builtin-"):
                out.append(os.path.join(dp, fn))
    return out


def css_token_rows(repo):
    """The design system's token values, from repo/assets/css/intranet.css.

    Added 29 August 2026, and it is the "new source" named three times without being built.
    #/module/design-system prints its palette by reading the LIVE STYLESHEET — dsVal() calls
    getComputedStyle().getPropertyValue() — so "#B60000" is on the page and exists in no file this
    export walked. Not the module JSON; not app.js's keyed strings. Reachable by neither route.

    Values only, and not clickable: what the style guide prints must equal what the stylesheet
    paints, and an override would make the page lie about the colour it is documenting.
    """
    import subprocess
    reader = os.path.join(repo, "scripts", "read_css_tokens.mjs")
    if not os.path.exists(reader):
        return []
    try:
        raw = subprocess.run(["node", reader], capture_output=True, text=True, check=True).stdout
    except Exception as e:
        raise SystemExit("REFUSED — could not read the stylesheet's tokens: %s" % e)
    return [{
        "key": r["key"], "tab": "Content", "where": "Style Guide \u00b7 Tokens",
        "kind": r["kind"], "text": r["text"], "stem": "design", "path": r["key"],
    } for r in json.loads(raw)]


def roster_field_rows(repo):
    """The roster columns, from netlify/lib/fields.mjs.

    Added 29 August 2026. These are read on #/admin/import — a column heading, a sentence saying
    what the cell takes, and the other headings the importer accepts — and NOT ONE of them could be
    changed by any route: the file is server-side so it holds no key helper, and nothing here read
    it. 38 distinct strings, measured against the editability pass.

    They stay unclickable on purpose. `label` and the aliases are what the parser matches on, so a
    director editing them on the page would make the screen lie about what the importer accepts.
    The sheet is the right route for a machine fact somebody may still need to reword.

    REFUSES rather than returns [] if the reader fails, for the same reason app_rows() does: a
    workbook quietly short by 139 rows looks complete and marks every one of them missing next run.
    """
    import subprocess
    reader = os.path.join(repo, "scripts", "read_fields.mjs")
    if not os.path.exists(reader):
        return []
    try:
        raw = subprocess.run(["node", reader], capture_output=True, text=True, check=True).stdout
    except Exception as e:
        raise SystemExit(
            "REFUSED — could not read netlify/lib/fields.mjs: %s\n"
            "  The roster columns are ~139 rows of this export. A workbook without them is not a\n"
            "  smaller export, it is a wrong one." % e)
    out = []
    for r in json.loads(raw):
        out.append({
            "key": r["key"], "tab": "Admin", "where": "Import Roster \u00b7 Column Requirements",
            "kind": r["kind"], "text": r["text"], "stem": "roster", "path": r["key"],
        })
    return out


# The files the scanner reads, app.js first. One list: app_rows() below, and tools/export_copy_review.py and
# tools/import_copy_review.py, read the same files, so a string the export lists is a string the import can write.
SCANNER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scan_app_strings.mjs")
APP_SOURCES = ("app.js", "ui/shell.js", "ui/components.js", "ui/router.js", "ui/dom.js", "pages/events.js")


def app_rows(repo, observed=None):
    """Run the scanner and turn its records into rows. Requires node."""
    import subprocess
    observed = observed or {}
    scan = os.path.join(repo, "scripts", "scan_app_strings.mjs")
    # EVERY MODULE THE SITE SHIPS, not just app.js. 28 August 2026.
    # app.js is 33k lines and it is not the whole site: ui/shell.js, ui/components.js, ui/router.js,
    # ui/dom.js and pages/events.js ship beside it — 5,167 more lines, and events.js alone draws a
    # whole page. Scanning only app.js meant a string in any of them could not reach the sheet no
    # matter how it was written, so the Events page had NO route to editing at all: not clickable,
    # and invisible to the export. A missing file here is not an error — dom.js may legitimately
    # carry no copy — but a file that exists and is skipped is a silent hole.
    sources = [os.path.join(repo, "assets", "js", "app.js")]
    for rel in APP_SOURCES[1:]:
        f = os.path.join(repo, "assets", "js", *rel.split("/"))
        if os.path.exists(f):
            sources.append(f)
    try:
        raw_parts = []
        for f in sources:
            raw_parts.append(subprocess.run(["node", scan, f], capture_output=True, text=True, check=True).stdout)
        merged = []
        for part in raw_parts:
            merged.extend(json.loads(part))
        raw = json.dumps(merged)
    except Exception as e:
        # REFUSE rather than return []. Degrading quietly here writes a workbook that is short
        # by ~890 rows and looks complete, and the re-run would mark every one of those rows
        # as newly missing. `npm i` from the package root installs acorn.
        raise SystemExit(
            "REFUSED — could not read app.js: %s\n"
            "  The code strings are ~40%% of this export and a workbook without them is not a\n"
            "  smaller export, it is a wrong one. Run `npm i` from the package root (acorn and\n"
            "  acorn-walk are declared there), then run this again.\n"
            "  To export the content files ONLY, and knowing what that leaves out: --no-app"
            % e)
    rows = []
    for r in json.loads(raw):
        if r.get("wrapper") == "fmt":
            continue          # server-owned; server_rows() reads it from netlify/
        if "text" not in r:
            # a key whose text comes from a module JSON file: the cell already exists on that
            # file's tab, and duplicating it here would give one string two rows.
            continue
        tab, where = where_of_fn(r["fn"])
        # An observed route beats a derived one. where.json is written by resolve_where.mjs,
        # which drives the built page and records where each data-edit key actually appears.
        obs = observed.get(r["key"]) or observed.get("app:" + r["key"])
        if obs:
            where = " · ".join(obs[:3]) + ("" if len(obs) <= 3 else " and %d more" % (len(obs) - 3))
            # File it under the first route it appears on and list the rest in Where. A string
            # shared by four pages still has to sit on one tab, and "shared" is not a
            # destination anybody can be handed.
            if obs[0] in TAB_FOR_ROUTE:
                tab = TAB_FOR_ROUTE[obs[0]]
        kind = KIND_BY_WRAPPER.get(r["wrapper"], "Body")
        if r["wrapper"] == "edf":
            kind = "Sentence with values"
        rows.append({
            "key": "app:" + r["key"] if not r["key"].startswith("app:") else r["key"],
            "tab": tab, "where": where + " (in the code)", "kind": kind,
            "text": r["text"], "stem": "app", "path": r["key"],
            "placeholders": r.get("placeholders") or [],
        })
    return rows

if __name__ == "__main__":
    main()
