#!/usr/bin/env python3
"""export_copy_review.py — one CSV, every string on the intranet, who wrote it.

Reuses repo/scripts/export_copy.py's collect() so the build/provided split stays derived
from each module file's own declaration (provided_reason()) rather than a filename list kept
here. This file adds two things collect() does not do on its own:

  1. It keeps the ~225 rows collect() classifies as "provided" instead of dropping them —
     collect() only returns (key, why) for those, so the full row (tab/where/kind/text) is
     rebuilt here by re-walking the module files with the SAME walk_file()/kind_of()/
     component_of() helpers collect() itself calls. Nothing about what counts as "provided" is
     re-decided here; provided_reason() alone still decides that.
  2. It refines "Wrote it" past collect()'s build/provided split into four buckets a human can
     act on: a site edit beats a declared provenance, which beats an undeclared one:
       - "You — edited on the site"  the key is a heading in copyedits2.md
       - "Org — provided"            provided_reason() named a reason
       - "Org — transcribed"         the row's own module file has a top-level source/
                                      provenance field, but provided_reason() did not cover it
       - "Build"                     none of the above

Plain run:
    python3 tools/export_copy_review.py --repo repo --out out/Intranet_Copy_Review.csv

Second run, after edits, joined against the first (T5):
    python3 tools/export_copy_review.py --repo repo --out out/Intranet_Copy_Review.csv \\
        --diff-pre out/_pre.csv
"""
import argparse
import csv
import json
import os
import re
import sys
from collections import OrderedDict, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                              # /home/claude/v23

COLUMNS = ["Key", "Tab", "Where", "Kind", "Wrote it", "Current text",
           "Changed this session", "New text", "Keep / Change / Cut", "Your rewrite"]

WROTE_SITE = "You — edited on the site"
WROTE_PROVIDED = "Org — provided"
WROTE_TRANSCRIBED = "Org — transcribed"
WROTE_BUILD = "Build"


def load_export_copy(repo):
    """Import repo/scripts/export_copy.py as a module. Not copied, not re-derived — imported."""
    scripts_dir = os.path.join(repo, "scripts")
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    import export_copy as ec
    return ec


# --------------------------------------------------------------- copyedits2.md, parsed
HEADING_RE = re.compile(r"^### .+ · `([^`]+)`", re.M)


def site_edited_keys(path):
    """Every key that appears as a `### ... \\`key\\`` heading. Parsed, never hand-transcribed."""
    if not os.path.exists(path):
        return set()
    text = open(path, encoding="utf-8").read()
    raw = HEADING_RE.findall(text)
    keys = set()
    for k in raw:
        keys.add(k)
        if not k.startswith("app:"):
            keys.add("app:" + k)
    return keys


# ------------------------------------------------------------ provided rows, full detail
def provided_full_rows(repo, ec):
    """Everything walk_file() marks `why`-truthy, with the Tab/Where/Kind/text collect() would
    have attached had it not discarded them. Calls the exact functions collect() calls for a
    build row — build_where, walk_file, kind_of, component_of, PAGE_NAME, ROUTE, the skills-guide
    tab rule — so a provided row and a build row are classified by the same code path."""
    reg = json.load(open(f"{repo}/modules/registry.json", encoding="utf-8"))
    where_of = ec.build_where(reg)
    sg = json.load(open(f"{repo}/modules/skills-guide.json", encoding="utf-8"))
    sg_mod_title = {m["id"]: m["title"] for m in sg.get("modules", [])}
    sg_item_mod = {it["id"]: it.get("module") for it in sg.get("items", [])}

    out, seen = [], {}
    for fn in sorted(os.listdir(f"{repo}/modules")):
        if not fn.endswith(".json"):
            continue
        stem = fn[:-5]
        data = json.load(open(f"{repo}/modules/{fn}", encoding="utf-8"))
        for key, path, field, val, why, ctx in ec.walk_file(stem, data, where_of):
            if not why:
                continue                                    # build-owned; already in collect()'s rows
            if key in seen:
                continue
            if stem == "skills-guide":
                m = re.match(r"items\[(\d+)\]", path)
                if m:
                    iid = data["items"][int(m.group(1))]["id"]
                    modid = sg_item_mod.get(iid)
                    tab = ec.SG_MODULE_TAB.format(sg_mod_title.get(modid, modid))
                else:
                    tab = ec.SG_CHROME_TAB
            else:
                tab = ec.ROUTE.get(stem, where_of.get(stem, ("", stem))[1] or stem)
            area, mtitle = where_of.get(stem, ("", stem))
            page = ec.PAGE_NAME.get(stem) or data.get("title") or mtitle or stem
            where = f"{page} → {ec.component_of(path, stem)}"
            row = {"key": key, "tab": tab, "where": where, "kind": ec.kind_of(field, path, val),
                   "text": val, "stem": stem, "path": path, "why": why}
            seen[key] = row
            out.append(row)
    return out


# --------------------------------------------------------------- module-declared provenance
def provenance_stems(repo):
    """Every module whose OWN top-level JSON declares a `source` or `provenance` field. Derived
    by opening each file and checking, not by naming files — a module added later is covered for
    free."""
    stems = set()
    mdir = os.path.join(repo, "modules")
    for fn in sorted(os.listdir(mdir)):
        if not fn.endswith(".json"):
            continue
        try:
            d = json.load(open(os.path.join(mdir, fn), encoding="utf-8"))
        except Exception:
            continue
        if isinstance(d, dict) and ("source" in d or "provenance" in d):
            stems.add(fn[:-5])
    return stems


# --------------------------------------------------------------------------- assemble rows
def build_rows(repo, copyedits_path):
    ec = load_export_copy(repo)
    build, provided_pairs = ec.collect(repo)
    build, clashes = ec.dedupe(build)
    if clashes:
        print(f"!! {len(clashes)} keys collide with different text in collect() output:")
        for k, x, y in clashes[:10]:
            print("   ", k, "|", x[:50], "|", y[:50])

    provided = provided_full_rows(repo, ec)
    if len(provided) != len(provided_pairs):
        print(f"note: collect() reported {len(provided_pairs)} provided rows; "
              f"the full re-walk found {len(provided)} (should match)")

    site_keys = site_edited_keys(copyedits_path)
    prov_stems = provenance_stems(repo)

    all_rows = build + provided
    out = []
    for r in all_rows:
        key, tab, where, kind, text = r["key"], r["tab"], r["where"], r["kind"], r["text"]
        why = r.get("why")
        if key in site_keys:
            wrote_it = WROTE_SITE
        elif why:
            wrote_it = WROTE_PROVIDED
            where = f"{where} ({why})"
        elif r.get("stem") in prov_stems:
            wrote_it = WROTE_TRANSCRIBED
        else:
            wrote_it = WROTE_BUILD
        out.append({
            "Key": key, "Tab": tab, "Where": where, "Kind": kind, "Wrote it": wrote_it,
            "Current text": text, "Changed this session": "", "New text": "",
            "Keep / Change / Cut": "", "Your rewrite": "",
        })
    return out


def tab_sort_key(ec, tab):
    try:
        return (ec.TAB_ORDER.index(tab), tab)
    except ValueError:
        return (len(ec.TAB_ORDER), tab)


def sort_plain(rows, ec):
    rows.sort(key=lambda r: (tab_sort_key(ec, r["Tab"]), r["Key"]))
    return rows


# --------------------------------------------------------------------------- the T5 join
def diff_join(pre_rows, post_rows, ec):
    """Join on Key. Current text from pre, New text from post, Changed this session set from
    the comparison. Cut = in pre only. Added = in post only. Sorted: changed/cut first, then
    by Tab, then Key."""
    pre = {r["Key"]: r for r in pre_rows}
    post = {r["Key"]: r for r in post_rows}
    keys = set(pre) | set(post)

    out = []
    n_changed = n_cut = n_added = n_untouched = 0
    for k in keys:
        if k in pre and k in post:
            old, new = pre[k], post[k]
            if old["Current text"] != new["Current text"]:
                n_changed += 1
                row = dict(new)
                row["Current text"] = old["Current text"]
                row["New text"] = new["Current text"]
                row["Changed this session"] = "yes"
            else:
                n_untouched += 1
                row = dict(new)
                row["Current text"] = old["Current text"]
                row["New text"] = ""
                row["Changed this session"] = ""
        elif k in pre:                                       # cut
            n_cut += 1
            row = dict(pre[k])
            row["New text"] = ""
            row["Changed this session"] = "CUT"
        else:                                                 # added
            n_added += 1
            row = dict(post[k])
            row["Current text"] = ""
            row["New text"] = post[k]["Current text"]
            row["Changed this session"] = "yes"
        row["Keep / Change / Cut"] = ""
        row["Your rewrite"] = ""
        out.append(row)

    def sort_key(r):
        changed = 0 if r["Changed this session"] in ("yes", "CUT") else 1
        return (changed,) + tab_sort_key(ec, r["Tab"]) + (r["Key"],)

    out.sort(key=sort_key)
    counts = {"changed": n_changed, "cut": n_cut, "added": n_added,
              "untouched": n_untouched, "total": len(out)}
    return out, counts


# --------------------------------------------------------------------------------- CSV I/O
def write_csv(rows, path):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        for r in rows:
            w.writerow({c: r.get(c, "") for c in COLUMNS})


def read_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


# ----------------------------------------------------------------------------- summaries
def print_summary(rows):
    by_wrote = defaultdict(int)
    for r in rows:
        by_wrote[r["Wrote it"]] += 1
    print(f"{'Wrote it':32} {'rows':>6}")
    for k in (WROTE_SITE, WROTE_PROVIDED, WROTE_TRANSCRIBED, WROTE_BUILD):
        if k in by_wrote:
            print(f"{k:32} {by_wrote[k]:6}")
    for k in sorted(by_wrote):
        if k not in (WROTE_SITE, WROTE_PROVIDED, WROTE_TRANSCRIBED, WROTE_BUILD):
            print(f"{k:32} {by_wrote[k]:6}")
    print(f"{'TOTAL':32} {len(rows):6}")


# ================================================================== the review pack (AM4-3)
# His addendum of 4 October 2026: "One master .xlsx workbook, one tab per area. A matching .csv." Every row is
# one key with: where it appears, the state it appears in, the wording members are served now, this run's
# revision (or blank), an empty "Your final wording" for him, notes (shared string, placeholders that must
# stay, format limits, special care) and provenance only where it is known. The question bank is in its own
# tab, marked as content. tools/import_copy_review.py reads either file back.
#
# THE LIVE OVERRIDES ARE NOT IN IT. A director's on-site edit is stored in the database and wins over the
# file; the site's own read of them (`overrides`) is a signed-in action, and this tool reads only files.
# Every row's "Wording now live" is the file wording at --live, and the Read me says so once.
import subprocess
import tempfile

PACK_COLUMNS = ["Key", "Page or component", "Display state", "Wording now live", "This run's revision",
                "Your final wording", "Notes", "Provenance"]
CSV_COLUMNS = ["Area"] + PACK_COLUMNS
BANK_TAB = "Question bank (content)"
FALLBACK_AREA = "Shared across pages"
PLACEHOLDER_RE = re.compile(r"\{[^{}]*\}")

# Areas for the code's strings, by the namespace a key carries (app:<namespace>:…). The namespace is the
# function or feature that owns the words, so it is a better area than the function-name guess the plain
# export files them under; a namespace not listed keeps that guess, and the count that fell back prints.
NS_AREA = [
    (r"compass", "Badger Compass"),
    (r"cpa", "Admin — Badger Compass"),
    (r"pquiz|pq", "Who's That Badger?"),
    (r"lb|play", "Leaderboard and games"),
    (r"rw|rwadmin|rca|rc|goals", "Recognition, points and goals"),
    (r"shoutouts|paintShoutouts|homeShout", "Shoutouts"),
    (r"adminEditLog", "Admin — Change History"),
    (r"ev|evfile|events|homeEvents|eventICS|psg", "Events"),
    (r"find|res|resver|rsx|adminResources|adminRes", "Resources"),
    (r"trn|train|training|reqRow|refreshPersonPlan|paintPastYear|paintPlanEditor|paintMyTraining|"
     r"paintTrainingMatrix|paintAddReq|wireReqChecks|due|dueLabel|assignSummary|levelOf", "Training"),
    (r"track|trackModule|tally|tallyBy|wireOrder|quiz|sort|paintStep", "Compliance training"),
    (r"aid|wireAid|jobaids", "Job aids"),
    (r"adminNotice|notice|ack|docsign", "Legal, notices and policies"),
    (r"directory|person|personCard|prof|addperson|onePerson|adminPeople|contactWho|whoDropdown|grants|"
     r"adminContacts", "People"),
    (r"home|area|homeAnns|paintAnns|paintHomeAnns|announcements|ann|homeStrip|adminAnnounce", "Home, areas and announcements"),
    (r"nl", "Newsletters"),
    (r"links|adminLinks|linkify", "Links"),
    (r"signin|account|pwPrompt|signOut|adminSignin|mail|ip", "Sign-in and account"),
    (r"report", "Raise something"),
    (r"top|admin|adminHome|admSearch|admCards|usage|backup|import|tidy|modvis|bulk|filterRow|fillRow|rowHTML|"
     r"editConfig|palette|ds|formula|arrange|roster", "Admin panel"),
    (r"chrome|nav|subnav|ui|buildSearchIndex|paintSearch|setDocTitle|route|notfound|crash|showBanner|site|edit|"
     r"qed|richtext|loadImage|pickPhoto|secFig|module|help", "Shell, navigation and search"),
    (r"srv", "Server messages"),
]
NS_AREA = [(re.compile(r"^(?:%s)$" % rx), area) for rx, area in NS_AREA]
# The module files' own tabs, merged where two tabs are one area.
TAB_MERGE = {
    "Admin": "Admin panel", "Content": "Design system", "Design System": "Design system",
    "workshops": "Workshops", "campus-map": "Campus map", "Help": "Help",
    "AI Use Policy": "Legal, notices and policies", "Badger SPILL AI Policy": "Legal, notices and policies",
    "Legal & terms": "Legal, notices and policies",
    "Shell, nav & module index": "Shell, navigation and search", "Shell, nav & chrome": "Shell, navigation and search",
    "Listening and Leadership Competencies": "Leadership Competencies",
    "Sign-in & account": "Sign-in and account", "Home & area pages": "Home, areas and announcements",
    "org-design": "People",
}
AREA_ORDER = [
    "Shell, navigation and search", "Sign-in and account", "Home, areas and announcements", "Events", "People",
    "Resources", "Links", "Training", "Compliance training", "Avoid Phishing", "Leadership Competencies",
    "Job aids", "Skills Guide", "Badger Compass", "Who's That Badger?", "Leaderboard and games",
    "Recognition, points and goals", "Shoutouts", "Initiatives", "Newsletters", "Raise something", "Help",
    "Workshops", "Campus map", "Admin panel", "Admin — Change History", "Admin — Badger Compass",
    "Legal, notices and policies", "Changelog", "Design system", "Server messages", FALLBACK_AREA, BANK_TAB,
]
FORMAT_KINDS = {
    "Telephone number": "a telephone number", "Email address": "an email address",
    "Colour value": "a colour value, #RRGGBB", "Design token value": "a CSS value", "Design token": "a design token name",
    "Short link": "a link", "Duration": "a duration", "Version": "a version number", "Version line": "a version line",
}
FORMAT_NOTE = re.compile(r"format: ")
LABEL_KINDS = {"Label", "UI label", "Button", "Link text", "Column heading", "Tier label", "Accepted heading",
               "Column requirement", "Kicker"}


def area_of(key, tab):
    if key.startswith("app:") and key.count(":") >= 2:
        ns = key.split(":")[1]
        for rx, area in NS_AREA:
            if rx.match(ns):
                return area
    if tab.startswith("Skills Guide"):
        return "Skills Guide"
    return TAB_MERGE.get(tab, tab or FALLBACK_AREA)


def scan_sites(repo, ec):
    """Per key, from the same scanner the export reads: how many call sites, where each sits (t tooltip or
    label, m message, e empty state, p pop-up, '' the page), and the functions that write it."""
    scan = os.path.join(repo, "scripts", "scan_app_strings.mjs")
    info = {}
    for rel in ec.APP_SOURCES:
        f = os.path.join(repo, "assets", "js", *rel.split("/"))
        if not os.path.exists(f):
            continue
        out = subprocess.run(["node", scan, f], capture_output=True, text=True, check=True).stdout
        for r in json.loads(out):
            if r.get("wrapper") == "fmt" or "text" not in r:
                continue
            k = r["key"] if r["key"].startswith("app:") else "app:" + r["key"]
            d = info.setdefault(k, {"sites": 0, "where": set(), "fn": set(), "wrapper": set(), "files": set()})
            d["sites"] += 1
            d["where"].add(r.get("where") or "")
            d["fn"].add(r.get("fn") or "")
            d["wrapper"].add(r.get("wrapper") or "")
            d["files"].add(rel)
    return info


SKILLS_UI = re.compile(r"\n  var UI = \{\n(.*?)\n  \};", re.S)
SKILLS_UI_ROW = re.compile(r'(\w+):\s*"((?:[^"\\]|\\.)*)"')


def skills_ui_rows(repo, strict=True):
    """The Skills Guide module's own interface words — `var UI = {…}` in module-skills.js, stamped
    data-edit="ui.<name>". The same reading fold_preview.py gives them for the copy index."""
    f = os.path.join(repo, "assets", "js", "module-skills.js")
    m = SKILLS_UI.search(open(f, encoding="utf-8").read()) if os.path.exists(f) else None
    if not m and not strict:
        return []                              # an older commit, read only for its wording
    if not m:
        raise SystemExit("REFUSED — module-skills.js has no `var UI = {…}` map; the Skills Guide's words would "
                         "silently leave the export")
    return [{"Key": "ui." + k, "Tab": "Skills Guide", "Where": "Skills Guide → the guide's own interface",
             "Kind": "UI label", "Wrote it": WROTE_BUILD, "Current text": json.loads('"' + t + '"')}
            for k, t in SKILLS_UI_ROW.findall(m.group(1))]


def bank_rows(repo, strict=True):
    """Every wording field of every Badger Compass question, keyed by the question's id — never its index —
    and the option's id: compass-bank:<question>:<field>. Content, not interface."""
    f = os.path.join(repo, "modules", "compass-bank.json")
    if not os.path.exists(f) and not strict:
        return []                              # an older commit, from before the bank
    b = json.load(open(f, encoding="utf-8"))
    rows = []
    for q in b.get("questions", []):
        qid, fmt = q["id"], q.get("fmt", "")
        where = "Badger Compass › %s question %s" % (fmt, qid)
        acc = {x for x in (q.get("accept") or []) if isinstance(x, str)} if isinstance(q.get("accept"), list) else set()

        def add(field, text, state, note=""):
            if isinstance(text, str) and text.strip():
                rows.append({"Key": "compass-bank:%s:%s" % (qid, field), "Tab": BANK_TAB, "Where": where,
                             "Kind": "Question content", "Wrote it": WROTE_BUILD, "Current text": text,
                             "_state": state, "_note": note, "_qid": qid})
        add("prompt", q.get("prompt"), "the question")
        add("help", q.get("help"), "under the question")
        for o in q.get("options") or []:
            add("options." + o["id"], o.get("text"), "an answer option",
                "the accepted answer" if o["id"] in acc else "")
        for side in ("left", "right", "who", "steps"):
            for o in q.get(side) or []:
                add(side + "." + o["id"], o.get("text"), "a card to place",
                    "a resource's catalog name" if o.get("rid") else "")
        for p in q.get("parts") or []:
            add("parts.%s.label" % p["id"], p.get("label"), "a part of the question")
            for o in p.get("options") or []:
                add("parts.%s.options.%s" % (p["id"], o["id"]), o.get("text"), "an answer option",
                    "a resource's catalog name" if o.get("rid") else "")
        add("explain", q.get("explain"), "after Check")
    return rows


def existed_before(text, since_src):
    """Was this wording already in the older tree, under another key or none? A short label must appear there as a
    whole quoted string — "Withdrawn" inside a status value proves nothing — and a longer one by its fixed parts,
    since a sentence once built by concatenation is a template with placeholders now."""
    t = text.strip()
    if len(t) < 20:
        return ('"%s"' % t) in since_src or ("'%s'" % t) in since_src or (">%s<" % t) in since_src
    low = since_src.lower()
    frags = [f.strip().lower() for f in PLACEHOLDER_RE.split(text) if len(f.strip()) >= 5]
    return bool(frags) and all(f in low for f in frags)


def display_state(key, kind, text, site):
    low = (text or "").strip().lower()
    codes = site["where"] if site else set()
    fns = " ".join(sorted(site["fn"])) if site else ""
    if "t" in codes:
        return "screen-reader label or tooltip"
    if "m" in codes:
        return "error message" if re.match(r"(unable to|could not|refused|not allowed)", low) else "message after an action"
    if "e" in codes:
        return "empty state"
    if key.startswith(("app:compass:", "app:pquiz:")) and re.search(r"Check|Result|Feedback|Answer|Truth|Mark", fns):
        return "after Check"
    if "p" in codes:
        return "in a pop-up"
    if kind == "Feedback":
        return "after an answer"
    if kind in ("Question", "Answer option"):
        return "in a quiz"
    if kind == "Alt text":
        return "image description, read by screen readers"
    if kind.startswith("Design token"):
        return "design value"
    if low.startswith("unable to"):
        return "error message"
    if not site and re.match(r"(no |nothing |nobody |none )", low):
        return "empty state"
    return "shown on the page"


def care_of(key, kind, text, site):
    care, ns = [], (key.split(":")[1] if key.startswith("app:") and key.count(":") >= 2 else key.split(":")[0])
    if ns in ("legal", "ai-policy", "spill-ai-policy", "notice", "adminNotice", "ack", "docsign") or "privacy" in key.lower():
        care.append("policy")
    if re.search(r"(rule|point|pts|coin|bonus|allowance|daycap|score|award|reward|badge|retain|intervals|mingroup)", key, re.I) \
            and ns in ("compass", "cpa", "pquiz", "rw", "rwadmin", "rca", "lb", "goals", "trn", "compliance"):
        care.append("scoring")
    if re.search(r":(eligibility|limits|access|cost|hours|how|conditions)\b", key) or key in ("app:compass:card-how", "app:compass:card-limits"):
        care.append("resource access")
    if re.search(r"(privacy|private|agg-|hidden-me|rule-8)", key):
        care.append("privacy")
    if (site and "t" in site["where"]) or kind == "Alt text" or re.search(r"aria|-sr\b|sr-", key):
        care.append("accessibility")
    if key.startswith("phishing:") and ".mail." in key:
        care.append("a training artifact: keep exact")
    return care


def notes_for(row, site, routes, revision_why):
    key, kind, text = row["Key"], row.get("Kind", ""), row["Current text"]
    n = []
    if site and site["sites"] > 1:
        n.append("shared: one key, %d places" % site["sites"])
    elif routes and len(routes) > 1:
        n.append("shared: shown on %d pages" % len(routes))
    ph = sorted(set(PLACEHOLDER_RE.findall(text)))
    if ph:
        n.append("placeholders that must stay: " + " ".join(ph))
    if re.search(r"</?[a-z][^>]*>", text) or (site and site["wrapper"] & {"edbh", "edth"}):
        n.append("keep the HTML tags")
    if kind in FORMAT_KINDS:
        n.append("format: " + FORMAT_KINDS[kind])
    elif kind in LABEL_KINDS:
        n.append("one line")
    if row.get("_note"):
        n.append(row["_note"])
    care = care_of(key, kind, text, site)
    if care:
        n.append("needs special care: " + ", ".join(care))
    if row.get("Wrote it") == WROTE_PROVIDED:
        n.append("org-provided: the import refuses a change")
    if key.startswith("compass-bank:"):
        n.append("content: a change here gives the question a new version, which reads draft until a super admin approves it again")
    if revision_why:
        n.append("this run's revision: " + revision_why)
    return "; ".join(n)


def export_tree(ref, repo, workdir):
    """`ref`'s repo/, netlify/ and where.json in a temporary folder, read by the same code as the working tree."""
    root = os.path.dirname(os.path.abspath(repo))
    dst = tempfile.mkdtemp(prefix="copy-pack-", dir=workdir)
    arc = subprocess.run(["git", "-C", root, "archive", ref, "repo", "netlify", "where.json"],
                         capture_output=True, check=True).stdout
    subprocess.run(["tar", "-x", "-C", dst], input=arc, check=True)
    nm = os.path.join(root, "node_modules")
    if os.path.exists(nm):
        os.symlink(nm, os.path.join(dst, "node_modules"))
    return os.path.join(dst, "repo")


def all_rows(repo, copyedits_path, strict=True):
    rows = build_rows(repo, copyedits_path) + skills_ui_rows(repo, strict) + bank_rows(repo, strict)
    seen, out = set(), []
    for r in rows:
        if r["Key"] in seen:
            continue
        seen.add(r["Key"])
        out.append(r)
    return out


def read_tsv(path):
    if not path:
        return {}
    out = {}
    with open(path, encoding="utf-8") as fh:
        rd = csv.reader(fh, delimiter="\t")
        head = next(rd, None)
        for r in rd:
            if r and r[0]:
                out[r[0]] = r
    return out


def build_pack(repo, copyedits_path, live_ref, since_ref, prov_path, why_path, workdir):
    ec = load_export_copy(repo)
    cur = all_rows(repo, copyedits_path)
    live = {r["Key"]: r for r in all_rows(export_tree(live_ref, repo, workdir), copyedits_path, False)} if live_ref else None
    since = None
    since_src = ""
    if since_ref:
        srepo = export_tree(since_ref, repo, workdir)
        since = {r["Key"]: r for r in all_rows(srepo, copyedits_path, False)}
        for dp, _, fns in os.walk(os.path.dirname(srepo)):
            if "node_modules" in dp:
                continue
            for fn in fns:
                if fn.endswith((".js", ".mjs", ".json")):
                    since_src += open(os.path.join(dp, fn), encoding="utf-8", errors="replace").read()
    prov = {k: v[1] for k, v in read_tsv(prov_path).items() if len(v) > 1}
    run_label = "after %s" % since_ref if since_ref else ""
    if since_ref:
        try:
            run_label += ", %s" % subprocess.run(["git", "-C", os.path.dirname(os.path.abspath(repo)), "log", "-1",
                                                  "--format=%cs", since_ref], capture_output=True, text=True,
                                                 check=True).stdout.strip()
        except Exception:
            pass
    passed = {k: v for k, v in read_tsv(why_path).items() if len(v) > 3}     # key -> [key, before, after, why]
    why = {k: v[3] for k, v in passed.items()}
    sites = scan_sites(repo, ec)
    mock_twins = {r["key"] for r in json.loads(subprocess.run(
        ["node", os.path.join(repo, "scripts", "scan_app_strings.mjs"), os.path.join(repo, "assets", "js", "app.js")],
        capture_output=True, text=True, check=True).stdout) if r.get("wrapper") == "fmt"}
    wf = os.path.join(os.path.dirname(os.path.abspath(repo)), "where.json")
    observed = json.load(open(wf, encoding="utf-8")) if os.path.exists(wf) else {}

    out, fell_back = [], 0
    for r in cur:
        key, text = r["Key"], r["Current text"]
        lv = live.get(key) if live is not None else r
        live_text = lv["Current text"] if lv else ""
        revision = text if (lv is not None and text != live_text) else ""
        # A revision of this run's that is ALREADY LIVE still shows as the run's revision — column D says what members
        # read, column E what the run changed it to, and the wording it replaced goes in Notes.
        was_live = ""
        if not revision and key in passed and text == passed[key][2] and live_text == text:
            revision, was_live = text, passed[key][1]
        site = sites.get(key)
        routes = observed.get(key) or observed.get(key[4:] if key.startswith("app:") else key) or []
        area = BANK_TAB if key.startswith("compass-bank:") else area_of(key, r.get("Tab", ""))
        if area == FALLBACK_AREA:
            fell_back += 1
        if key in prov:
            p = prov[key]
        elif r.get("Wrote it") == WROTE_PROVIDED:
            p = "Org — provided"
        elif r.get("Wrote it") == WROTE_TRANSCRIBED:
            p = "Org — transcribed from its source document"
        elif r.get("Wrote it") == WROTE_SITE:
            p = "Nicholas — edited on the site"
        elif since is not None and key not in since:
            p = ("Existing wording; keyed for editing this run" if existed_before(live_text if lv else text, since_src)
                 else "Claude — added to the site %s" % run_label)
        elif since is not None and since[key]["Current text"] != (live_text if lv else text):
            p = "Claude — changed %s" % run_label
        else:
            p = ""
        if revision and key in why:
            p = (p + "; " if p else "") + "revised in this run's writing pass"
        if was_live and since is not None and key not in since:
            p = p.replace("Existing wording; keyed for editing this run", "Claude — added to the site %s" % run_label) \
                if not existed_before(was_live, since_src) else p
        state = r.get("_state") or display_state(key, r.get("Kind", ""), text, site)
        if key.startswith("srv:"):
            state = "error message" if re.match(r"(unable to|could not|refused|not allowed)", text.strip().lower()) else "message after an action"
        notes = notes_for(r, site, routes, why.get(key) if revision else "")
        if was_live:
            notes += "; live since its publication; it replaced: “%s”" % was_live
        if key.startswith("srv:"):
            notes = ("both halves: the server and the in-browser Mock" if key in mock_twins else "the server only") + \
                ("; " + notes if notes else "")
        if lv is None:
            notes = "not yet published" + ("; " + notes if notes else "")
        out.append(OrderedDict([("Area", area), ("Key", key), ("Page or component", r.get("Where", "")),
                                ("Display state", state), ("Wording now live", live_text if lv else ""),
                                ("This run's revision", revision if lv else text), ("Your final wording", ""),
                                ("Notes", notes), ("Provenance", p)]))

    def order(x):
        a = x["Area"]
        return (AREA_ORDER.index(a) if a in AREA_ORDER else len(AREA_ORDER), a, x["Key"])
    out.sort(key=order)
    return out, fell_back


FORMULA_LEAD = ("=", "+", "-", "@")


def csv_safe(v):
    """A spreadsheet opening this CSV would run a cell that starts with = + - or @ as a formula ("+{n} coins",
    "@wisc.edu Email", "-1"). Such a cell is written with a leading apostrophe, which the import strips again, so a
    round trip compares equal."""
    v = "" if v is None else str(v)
    return "'" + v if v[:1] in FORMULA_LEAD else v


def write_pack_csv(rows, path):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=CSV_COLUMNS)
        w.writeheader()
        for r in rows:
            w.writerow({c: csv_safe(r.get(c, "")) for c in CSV_COLUMNS})


def sheet_name(area, used):
    s = re.sub(r"[\[\]:*?/\\]", "-", area)[:31]
    base, i = s, 2
    while s in used:
        s = (base[:28] + " %d" % i)
        i += 1
    used.add(s)
    return s


def write_pack_xlsx(rows, path, readme):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    NAVY, CREAM = "393737", "F2EBE1"
    wb = Workbook()
    ws = wb.active
    ws.title = "Read me"
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 120
    for i, (txt, style) in enumerate(readme, start=1):
        c = ws.cell(row=i, column=1, value=txt)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        c.font = Font(name="Arial", size=14 if style == "h1" else 11 if style == "h2" else 10,
                      bold=style in ("h1", "h2"))
    widths = [34, 34, 20, 60, 50, 50, 44, 30]
    used = {"Read me"}
    by_area = OrderedDict()
    for r in rows:
        by_area.setdefault(r["Area"], []).append(r)
    for area, rs in by_area.items():
        sh = wb.create_sheet(sheet_name(area, used))
        sh.append(PACK_COLUMNS)
        for j, wdt in enumerate(widths, start=1):
            sh.column_dimensions[get_column_letter(j)].width = wdt
            hc = sh.cell(row=1, column=j)
            hc.font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
            hc.fill = PatternFill("solid", fgColor=NAVY)
            hc.alignment = Alignment(wrap_text=True, vertical="top")
        for r in rs:
            sh.append([r[c] for c in PACK_COLUMNS])
        fin = PACK_COLUMNS.index("Your final wording") + 1
        for row in sh.iter_rows(min_row=2, max_row=sh.max_row):
            for c in row:
                c.alignment = Alignment(wrap_text=True, vertical="top")
                c.font = Font(name="Arial", size=10)
            row[fin - 1].fill = PatternFill("solid", fgColor=CREAM)
        sh.freeze_panes = "B2"
        sh.auto_filter.ref = "A1:%s%d" % (get_column_letter(len(PACK_COLUMNS)), max(1, sh.max_row))
    wb.save(path)
    return [ws.title for ws in wb.worksheets]


COMPLICATED_NOTE = re.compile(r"(placeholders that must stay|^shared|; shared|special care|keep the HTML|format: |"
                              r"org-provided|content: |both halves|the server only)")
COMPLICATED_STATE = {"after Check", "in a quiz", "an answer option", "after an answer", "the question",
                     "under the question", "a card to place", "a part of the question"}


def complicated(r):
    """His addendum's split, item 6: straightforward is a plain label, button or sentence with nothing to keep; a row
    is complicated when it carries placeholders, a shared key, scoring, policy, access, accessibility or privacy
    wording, a value with a format, HTML, org-provided text, a server message, or quiz content."""
    return bool(COMPLICATED_NOTE.search(r["Notes"])) or r["Display state"] in COMPLICATED_STATE or r["Area"] == BANK_TAB


def pack_readme(rows, fell_back, live_ref, since_ref, stamp):
    from collections import Counter as C
    n = len(rows)
    revised = sum(1 for r in rows if r["This run's revision"] and r["Wording now live"])
    unpublished = sum(1 for r in rows if r["Notes"].startswith("not yet published"))
    prov = C(r["Provenance"].split(";")[0] for r in rows if r["Provenance"])
    areas = C(r["Area"] for r in rows)
    L = [("Badger Supports Intranet — copy review, %s" % stamp, "h1"), ("", ""),
         ("Every string the intranet's files hold, one row per key, one tab per area; the Badger Compass "
          "question bank is the last tab and is content, not interface. Write a change in “Your final wording” "
          "and leave every other cell alone. A blank cell changes nothing.", "p"), ("", ""),
         ("The columns", "h2"),
         ("Key — the stable key a change travels home by. Page or component — where it appears. Display state — "
          "shown on the page, in a pop-up, an empty state, an error or other message, after Check, or a "
          "screen-reader label. Wording now live — the file's wording on the published site (%s). This run's "
          "revision — the wording this run's writing pass changed it to, or the wording of a string not yet "
          "published; blank if untouched. A revision that is already published shows in both columns, and the wording it "
          "replaced is in Notes. Notes — a shared key, placeholders that must stay, format limits, and "
          "anything needing special care (policy, scoring, resource access, accessibility). Provenance — who "
          "wrote it, only where that is known; blank means not established." % (live_ref or "the working tree"), "p"),
         ("", ""),
         ("Live overrides are not in this workbook", "h2"),
         ("A wording a director has changed on the site is stored in the database and wins over the file. The site "
          "reads those through a signed-in action, which this export cannot make, so a row whose wording was edited "
          "on the site shows the file's wording here. Where you know a row was edited on the site, the site's "
          "wording is what members see.", "p"), ("", ""),
         ("Bringing it back", "h2"),
         ("python3 tools/import_copy_review.py --workbook <this file>        (a review of every change, nothing written)", "p"),
         ("python3 tools/import_copy_review.py --workbook <this file> --apply  (writes exactly those changes)", "p"),
         ("The import refuses, naming the tab and row: a change that drops, adds or renames a {placeholder}; a "
          "line break in a one-line label; a contact detail, colour or link that is no longer one; HTML that no "
          "longer closes its tags; an org-provided row; a row whose wording moved in the files since this export. "
          "A question-bank change is listed, not written: an approval in Admin › Recognition › Badger Compass "
          "is tied to a question's evidence, not its wording, so a reworded approved question would reach members "
          "unreviewed.", "p"), ("", ""),
         ("Review effort, in counts", "h2"),
         ("%d rows. This run's writing pass revised %d; %d are new and not yet published." % (n, revised, unpublished), "p"),
         ("  values rather than wording (telephone numbers, email addresses, colours, design tokens, links, versions) — %d"
          % sum(1 for r in rows if FORMAT_NOTE.search(r["Notes"])), "p"),
         ("  question-bank content (listed by the import, not written) — %d" % sum(1 for r in rows if r["Area"] == BANK_TAB), "p"),
         ("  org-provided (the import refuses a change) — %d" % sum(1 for r in rows if "org-provided" in r["Notes"]), "p"),
         ("  shared keys (one change, several places) — %d" % sum(1 for r in rows if r["Notes"].startswith("shared")), "p"),
         ("  with placeholders that must stay — %d" % sum(1 for r in rows if "placeholders that must stay" in r["Notes"]), "p")]
    for care in ("policy", "scoring", "resource access", "accessibility", "privacy"):
        L.append(("  needing special care: %s — %d" % (care, sum(1 for r in rows if re.search(r"special care: [^;]*\b%s\b" % care, r["Notes"]))), "p"))
    L.append(("  by display state: " + " · ".join("%s %d" % kv for kv in C(r["Display state"] for r in rows).most_common()), "p"))
    L.append(("", ""))
    L.append(("Provenance", "h2"))
    for k, v in prov.most_common():
        L.append(("  %s — %d" % (k, v), "p"))
    L.append(("  provenance not established — %d" % (n - sum(prov.values())), "p"))
    L.append(("", ""))
    L.append(("Rows per tab: straightforward and complicated", "h2"))
    hard = C(r["Area"] for r in rows if complicated(r))
    for a in AREA_ORDER + sorted(set(areas) - set(AREA_ORDER)):
        if areas.get(a):
            L.append(("  %s — %d rows: %d straightforward, %d complicated" % (a, areas[a], areas[a] - hard[a], hard[a]), "p"))
    L.append(("  all tabs — %d rows: %d straightforward, %d complicated" % (n, n - sum(hard.values()), sum(hard.values())), "p"))
    if fell_back:
        L.append(("  (%d code strings have no area of their own and sit under “%s”.)" % (fell_back, FALLBACK_AREA), "p"))
    if since_ref:
        L.append(("", ""))
        L.append(("“This run” is every commit after %s." % since_ref, "p"))
    return L


def write_pack(a):
    os.makedirs(a.pack, exist_ok=True)
    work = tempfile.mkdtemp(prefix="copy-pack-work-")
    rows, fell_back = build_pack(a.repo, a.copyedits, a.live, a.since, a.provenance, a.revisions, work)
    stamp = a.stamp
    base = os.path.join(a.pack, "Intranet-Copy-Review-%s" % stamp)
    write_pack_csv(rows, base + ".csv")
    tabs = write_pack_xlsx(rows, base + ".xlsx", pack_readme(rows, fell_back, a.live, a.since, stamp))
    print("wrote %s.xlsx (%d tabs) and %s.csv — %d rows" % (base, len(tabs), base, len(rows)))
    from collections import Counter as C
    hard = C(r["Area"] for r in rows if complicated(r))
    for k, v in C(r["Area"] for r in rows).most_common():
        print("  %-34s %6d   straightforward %6d   complicated %6d" % (k, v, v - hard[k], hard[k]))
    print("  code strings with no area of their own: %d" % fell_back)
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="repo")
    ap.add_argument("--out", help="a plain export (T1), or the T5 join with --diff-pre")
    ap.add_argument("--pack", help="AM4-3: write the review workbook (.xlsx, one tab per area) and its matching .csv "
                                   "into this folder")
    ap.add_argument("--live", help="with --pack: the commit the site serves (its wording is \"Wording now live\")")
    ap.add_argument("--since", help="with --pack: provenance — keys new or changed after this commit are this run's")
    ap.add_argument("--provenance", help="with --pack: a TSV, key<TAB>provenance, for authorship known otherwise")
    ap.add_argument("--revisions", help="with --pack: a TSV, key<TAB>before<TAB>after<TAB>why, the writing pass's reasons")
    ap.add_argument("--stamp", default=__import__("datetime").date.today().isoformat(), help="with --pack: the date in the file names")
    ap.add_argument("--copyedits", default=os.path.join(ROOT, "copyedits2.md"))
    ap.add_argument("--diff-pre", default=None,
                    help="the pristine _pre.csv from the first run; when given, the output is "
                         "the pre/post join (T5) instead of a plain export (T1)")
    a = ap.parse_args()

    if a.pack:
        return write_pack(a)
    if not a.out:
        ap.error("--out or --pack is required")
    ec = load_export_copy(a.repo)
    rows = build_rows(a.repo, a.copyedits)

    if a.diff_pre:
        pre_rows = read_csv(a.diff_pre)
        joined, counts = diff_join(pre_rows, rows, ec)
        write_csv(joined, a.out)
        print(f"wrote {a.out} — {len(joined)} rows (joined against {a.diff_pre})")
        print_summary(rows)
        print()
        print(f"changed: {counts['changed']}   cut: {counts['cut']}   "
              f"added: {counts['added']}   untouched: {counts['untouched']}   "
              f"total: {counts['total']}")
    else:
        rows = sort_plain(rows, ec)
        write_csv(rows, a.out)
        print(f"wrote {a.out} — {len(rows)} rows")
        print_summary(rows)


if __name__ == "__main__":
    sys.exit(main())
