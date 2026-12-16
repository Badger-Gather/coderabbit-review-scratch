#!/usr/bin/env python3
"""Fold the intranet repo into one self-contained preview HTML.
Usage: python3 fold_preview.py <repo-dir> <out.html>
Inlines CSS, config+door JS, every modules/*.json (as __INLINE_DATA__),
and assets/img/*.png as data URLs (as __IMG__ + static src swaps).
Strips loading="lazy" so inlined images always render (preview-only).

N1, 8 August 2026: also WRITES <repo-dir>/assets/js/img-manifest.js — window.__IMG_PATHS__,
every image's bare filename mapped to its real path relative to assets/img/. This is the
build-time path manifest imgSrc() (repo/assets/js/app.js) reads on the published site and on a
plain repo/index.html, where there is no window.__IMG__ to fall back on. It is DERIVED from the
same directory walk this script already does for __IMG__'s aliases, so refolding is what keeps
it in step with whatever is actually on disk — never hand-edit it. Also inlined into THIS
preview like every other script, harmless there since window.__IMG__ always wins first.

10 AUGUST 2026: and WRITES <repo-dir>/assets/js/copy-index.js — window.__COPY_INDEX__, the
build-time inventory of every editable string in app.js that has NO ELEMENT to click, with the
route(s) it can appear on. Same pattern and the same reason as img-manifest.js above: DERIVED at
fold time from scan_app_strings.mjs, written into repo/ so the PUBLISHED site has it too, never
hand-edited. The edit layer reads it to answer one question it could not answer before — "what is
editable on this page that I cannot see right now" — for a string that renders only inside a
dialog, a toast, an error branch, or an attribute. See build_index() below for the record shape,
and for why modules/*.json is deliberately NOT a second source here."""
import json, pathlib, base64, re, sys, subprocess

# ------------------------------------------------------------------ THE COPY INDEX
# One question the edit layer could not answer before this file existed: WHAT IS EDITABLE ON
# THIS PAGE THAT I CANNOT SEE RIGHT NOW. A string that only renders inside appDialog(), a toast,
# an empty state, an error branch, a collapsed <details class="card fold"> or a title="" attribute
# has no element to click, so unlocking the page reaches none of it. `edt`/`edf`/`edth` are the
# sharp end: they already read ovText(key), so an override written against one of those keys
# ALREADY takes effect — they are overridable and unreachable at the same time.
#
# ROUTES. A key is filed against the route(s) it can appear on, so the panel shows this page
# rather than the whole site. For app.js that is derived by CALL-GRAPH REACHABILITY from each of
# route()'s render entry points (the node program below); anything reached from none of them —
# module scope, the shell, the search index — is filed as "*" and shown everywhere, which is the
# safe direction to be wrong in. The graph is cut at `route` itself: it is the one node that
# reaches every page, and without the cut every entry point reaches all 524 functions and the
# answer degenerates to "everything is on every page" (measured, 10 August 2026).
# `tsTrackStep` is cut too (EDIT-SEARCH round 3, 16 October 2026): Admin › Search All Text hands it on so its reader can
# show each section of a training module, and it draws only while a training module's own page is open. Uncut, the
# graph filed all 75 of the training page's strings under Admin as well, and the hidden-text finder would have listed
# them on every Admin page.
#
# WHY modules/*.json IS NOT A SECOND SOURCE HERE, and this was MEASURED rather than assumed.
# export_copy.collect() returns every copy leaf in modules/*.json keyed as `help:sections=hours:h`
# — a row id for the copy workbook. The key the SITE stamps on that same sentence is
# `help:hours:h`, built at render time out of the section's own id. They are two different
# namespaces: driven in a browser on 10 August 2026, the 5,413 keys collect() returns and the 207
# data-edit keys five real pages actually carry overlap in EXACTLY ZERO places. Feeding them to
# this panel would have offered a director 5,413 rows to edit, written every one of them to an
# override key nothing reads, and reported success — the "looks saved, changes nothing" failure,
# at scale. So the index carries app.js's literal keys and nothing else, and the panel gets the
# module content the only way that is actually true: FROM THE DOM. A module string that is on the
# page but out of sight has an element, and the element carries the real key; the walk in
# hiddenTextScan() finds it without needing to be told it exists. The index is for the strings
# that have no element at all, which is precisely what app.js's own wrappers emit.
#
# THE SHAPE. Front-coded because the keys are sorted and adjacent ones share long prefixes.
# One record per line:
#     <sharedPrefixLen base36><kind char><route-set index, 2 base36><key suffix>[|<preview>]
# decoded lazily by list(), so a member who never edits pays for the string literal and nothing
# else. The kind chars are the wrapper that emitted the string.
KIND_CHAR = {"ed": "e", "edb": "b", "edbh": "B", "edfb": "F",
             "edt": "t", "edf": "f", "edth": "T", "fmt": "e"}
# WHERE A STRING APPEARS (AD4OCT-2), the third character of every record since index v2: the editor's
# hidden-text list groups by it. scan_app_strings.mjs decides it from the call site.
WHERE_CHAR = {"p": "p", "m": "m", "t": "t", "e": "e", "": "-"}

# route() dispatches to exactly these; the id on the right is what the browser half computes
# from location.hash. renderNotFound is deliberately absent — an address the site does not have
# is not a page anybody edits.
ROUTE_ENTRY = [
    ("renderSignin", "signin"), ("renderHome", "home"), ("renderFinder", "resources"),
    # WAVE F, 11 August 2026 — renderEvents and renderEventOne are GONE. #/events,
    # #/events/past and #/events/<id> render from assets/js/pages/events.js, which is a
    # separate file and carries its own keys explicitly through BSI.dom.edit(); this
    # call-graph walks app.js only. Removing the two entries is not a loosening: the strings
    # they used to reach are no longer IN app.js, so nothing gets filed as site-wide. When a
    # page module's keys need indexing, this table gains a second half that reads
    # assets/js/pages/*.js — named here so the next porter does not have to rediscover it.
    ("renderNotice", "notice"),
    ("renderArea", "area"), ("renderModule", "module"), ("renderPerson", "person"),
    ("renderAccount", "account"), ("renderAnnouncements", "announcements"),
    ("renderAdmin", "admin"),
]
GRAPH_JS = r"""
import { readFileSync } from 'fs';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
const src = readFileSync(process.argv[1], 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2020 });
const spans = [];
walk.full(ast, n => {
  if (n.type === 'FunctionDeclaration' && n.id) spans.push({ name: n.id.name, s: n.start, e: n.end });
  if (n.type === 'VariableDeclarator' && n.id && n.id.type === 'Identifier' && n.init &&
      (n.init.type === 'FunctionExpression' || n.init.type === 'ArrowFunctionExpression'))
    spans.push({ name: n.id.name, s: n.start, e: n.end });
});
spans.sort((a, b) => (b.e - b.s) - (a.e - a.s));
const fnAt = pos => { let best = null; for (const sp of spans) if (pos >= sp.s && pos < sp.e) best = sp; return best ? best.name : '(top level)'; };
const names = new Set(spans.map(s => s.name));
const edges = {};
walk.full(ast, n => {
  if (n.type !== 'Identifier' || !names.has(n.name)) return;
  const from = fnAt(n.start);
  if (from === n.name) return;
  (edges[from] = edges[from] || new Set()).add(n.name);
});
const CUT = new Set(['route', 'tsTrackStep']);
const reach = start => {
  const seen = new Set(), q = [start];
  while (q.length) { const f = q.pop(); if (seen.has(f)) continue; seen.add(f);
    if (CUT.has(f)) continue;
    for (const g of (edges[f] || [])) if (!seen.has(g)) q.push(g); }
  return seen;
};
const out = {};
for (const e of process.argv.slice(2)) out[e] = names.has(e) ? [...reach(e)] : null;
process.stdout.write(JSON.stringify(out));
"""


def _node(root, args, script=None):
    """Run node from the PACKAGE root (repo/..), where node_modules lives. Same dependency
    export_copy.app_rows() already has, and the same refusal: a scan that cannot run must stop
    the fold rather than write an index that is quietly short."""
    cwd = str(pathlib.Path(root).resolve().parent)
    cmd = ["node"] + (["--input-type=module", "-e", script] if script else []) + args
    return subprocess.run(cmd, capture_output=True, text=True, check=True, cwd=cwd).stdout


def demo_span(app_src):
    """The line range app.js marks BUILD:DEMO-ONLY. Strings inside it are the demo backend's
    own — the published build cuts the whole block out, so those keys are not editable on the
    live site and must not be in an index that ships with it. One of them is a fictional login
    printed beside a fictional password, and the publish audit refuses a build carrying that
    shape in any file. REFUSES on a missing or reversed pair, the same way the publish step
    does: guessing here would put the demo's wording on the public internet."""
    a = app_src.find("/* BUILD:DEMO-ONLY-START")
    b = app_src.find("/* BUILD:DEMO-ONLY-END */")
    if a < 0 or b < 0 or b < a:
        sys.exit("fold_preview: the BUILD:DEMO-ONLY sentinels are missing or out of order in "
                 "app.js — the copy index cannot tell the demo's strings from the site's")
    return app_src.count("\n", 0, a) + 1, app_src.count("\n", 0, b) + 1


def build_index(root):
    """Every editable string on the site, keyed and routed. Returns (js, stats, text_js, text_payload):
    the copy index, its figures, and the full-wording file EDIT-SEARCH loads with the JSON it carries."""
    root = pathlib.Path(root)
    app_src = (root / "assets/js/app.js").read_text()
    demo_lo, demo_hi = demo_span(app_src)
    scan = json.loads(_node(root, [str(root / "scripts/scan_app_strings.mjs"),
                                   str(root / "assets/js/app.js")]))
    # THE PAGE AND UI SCRIPTS, SK3OCT-2 and AD4OCT-2 (4 October 2026). events.js draws the Events page,
    # its pop-ups, the event wizard and the five Events admin screens, and carries its own keys; ui/*.js
    # draws the shell and the shared components. Neither was read, so not one of their keys could be
    # listed by the hidden-text finder (INT-307). They are filed by FILE, not by the app.js call graph
    # below, which cannot see across files: events.js under the two route ids its screens answer to,
    # the shared scripts site-wide. The files read are asserted below, by name.
    PAGE_SCRIPTS = (("assets/js/pages/events.js", ("events", "admin")),
                    # PROJECT-DASHBOARD, 12 November 2026: projects.js draws the Project
                    # Dashboard board, its setup, requests and metrics, and the Projects admin
                    # pane, and carries its own keys the same way events.js does — filed under
                    # the route ids its screens answer to, in the same edit that added the file.
                    ("assets/js/pages/projects.js", ("projects", "admin")),
                    ("assets/js/ui/components.js", ("*",)),
                    ("assets/js/ui/shell.js", ("*",)),
                    # THE STANDALONE PAGES AND THE ACCESSIBILITY PANEL, 3 December 2026
                    # (the editability fix). The five pages that stand alone carried no
                    # keys at all — they load no editor — so not one of their words could
                    # be listed, searched or changed in the copy editor; the audit of
                    # that date counted them as Connect's largest editability gap. Their
                    # words now go through edt()/edf() (assets/js/page-text.js is their
                    # door; a11y.js carries its own), so they are scanned like the other
                    # page scripts: each page's keys under its own route id — the id the
                    # editability gate walks it by — and the panel's site-wide, as the
                    # shell's are, because the panel opens on every page.
                    ("assets/js/application-status.js", ("application-status",)),
                    ("assets/js/invite.js", ("invite",)),
                    ("assets/js/onboarding.js", ("onboarding",)),
                    ("assets/js/form-file.js", ("form-file",)),
                    ("assets/js/exit-survey.js", ("exit-survey",)),
                    ("assets/js/a11y.js", ("*",)),
                    # THE SIGN-IN DOOR, 10 December 2026 (Connect audit set F3). door.js draws the
                    # sign-in screen index.html loads, and carries its own keys like the page
                    # scripts above - but it was never scanned, so not one of its keys reached
                    # the index: the live door's words (app:signin:*, app:wirePw:*) were
                    # runtime-ready and undiscoverable, and their app.js twins sit in the
                    # BUILD:DEMO-ONLY span the fold deliberately drops. Filed site-wide, as
                    # the shell's are: the door stands in front of every route.
                    ("assets/js/door.js", ("*",)))
    page_scan = []
    for rel, rids in PAGE_SCRIPTS:
        rows = json.loads(_node(root, [str(root / "scripts/scan_app_strings.mjs"), str(root / rel)]))
        if rel == "assets/js/door.js":
            # The door carries its own BUILD:DEMO-ONLY span (the demo accounts hint,
            # fictional logins printed beside fictional passwords). Its rows inside
            # the span are dropped like the app.js demo span above: the published
            # build cuts the block out, and the publish audit refuses that shape
            # in any file.
            dlo, dhi = demo_span((root / rel).read_text())
            rows = [r for r in rows if not (dlo <= (r.get("line") or 0) <= dhi)]
        if not rows:
            sys.exit("fold_preview: %s gave the copy index no keys at all — a page script that is "
                     "suddenly unreadable must stop the fold, not shorten the index" % rel)
        for r in rows:
            r["_routes"] = rids
            r["_file"] = rel
        page_scan.append((rel, len(rows)))
        scan.extend(rows)
    # AD4OCT-2b, closed by AM4-1 (4 October 2026): the Skills Guide module's own words. It keys them through
    # its own map — `var UI = {…}`, stamped as data-edit="ui.<name>" — which scan_app_strings.mjs cannot see
    # (it reads wrapper calls), so not one of them could be listed by the Hidden text finder: the quick
    # check's verdicts, the empty states and the announcements had no element to click and no row to pick.
    # Filed under the module's own route id, the one routeIdsNow() offers on #/module/skills-guide.
    sk_src = (root / "assets/js/module-skills.js").read_text()
    sk_map = re.search(r"\n  var UI = \{\n(.*?)\n  \};", sk_src, re.S)
    if not sk_map:
        sys.exit("fold_preview: module-skills.js has no `var UI = {…}` map — the Skills Guide's words would "
                 "silently leave the copy index")
    sk_rows = re.findall(r'(\w+):\s*"((?:[^"\\]|\\.)*)"', sk_map.group(1))
    if len(sk_rows) < 20:
        sys.exit("fold_preview: module-skills.js's UI map read as %d entries — fewer than it has ever held" % len(sk_rows))
    for k, t in sk_rows:
        scan.append({"key": "ui." + k, "wrapper": "edb", "text": json.loads('"' + t + '"'), "fn": "SkillsGuide",
                     "line": 0, "where": "", "_routes": ("module/skills-guide",), "_file": "assets/js/module-skills.js"})
    page_scan.append(("assets/js/module-skills.js", len(sk_rows)))
    # THE SERVER'S OWN MESSAGES (PLAT-C2 Build 2, 12 November 2026). fmt("srv:...", ...) call
    # sites live in netlify/actions and netlify/lib, which no scan read before: those strings
    # stood in neither the index nor Search All Text, so the wording a director reads most —
    # the server's refusals and confirmations — was the one category with no editing path.
    # Filed site-wide: a server message belongs to no page, and "*" is how the page scripts'
    # shared rows are already filed. Refuses on a short haul, for the page scripts' reason:
    # a scan that quietly finds little would shorten the index without a word.
    srv_root = root.resolve().parent / "netlify"
    # netlify/functions joined the file set 10 December 2026 (Connect audit set F3, gap
    # G-B1): the router's own srv: keys (srv:auth:captcha-failed among them) live there,
    # and a scan that read only actions/ and lib/ never filed them. Direct fmtSrv calls
    # are accepted beside the fmt alias for the same reason — scan_app_strings.mjs now
    # reports both wrappers.
    srv_files = sorted(srv_root.glob("actions/*.mjs")) + sorted(srv_root.glob("lib/*.mjs")) \
        + sorted(srv_root.glob("functions/*.mjs"))
    srv_rows = 0
    for f in srv_files:
        rows = json.loads(_node(root, [str(root / "scripts/scan_app_strings.mjs"), str(f)]))
        for r in rows:
            if r.get("wrapper") not in ("fmt", "fmtSrv"):
                continue
            r["_routes"] = ("*",)
            r["_file"] = "netlify/" + f.relative_to(srv_root).as_posix()
            scan.append(r)
            srv_rows += 1
    if srv_rows < 400:
        sys.exit("fold_preview: the server scan read %d fmt rows from netlify/ — the server's "
                 "messages would leave the copy index, so the fold stops" % srv_rows)
    page_scan.append(("netlify/ (server messages)", srv_rows))
    reach_raw = json.loads(_node(root, [str(root / "assets/js/app.js")] +
                                 [e for e, _ in ROUTE_ENTRY], GRAPH_JS))
    missing = [e for e, _ in ROUTE_ENTRY if reach_raw.get(e) is None]
    if missing:
        sys.exit("fold_preview: app.js has no %s — route() no longer dispatches the way the copy "
                 "index assumes, and every key it reached would be filed as site-wide"
                 % ", ".join(missing) + "()")
    reach = {e: set(reach_raw[e]) for e, _ in ROUTE_ENTRY}

    def plain(t):
        t = re.sub(r"<[^>]*>", " ", str(t or ""))
        return re.sub(r"\s+", " ", t).strip()

    def preview(t):
        t = plain(t)
        return t[:59] + "\u2026" if len(t) > 60 else t

    ents = {}                                   # key -> (kind char, frozenset(routes), text)
    full = {}                                   # key -> the whole plain wording (EDIT-SEARCH)
    places = {}                                 # key -> set of (file, function) that draw it
    demo = 0
    for r in scan:
        # fmt rows are NOT skipped (PLAT-C2 Build 2, 12 November 2026 — this line used to
        # drop them: "fmt is server-owned and takes no override"). A server message takes
        # the overrides document at runtime now (netlify/lib/srvtext.mjs; the fmt twin in
        # app.js), so its key belongs in the index like any other: that is what lets
        # Admin > Search All Text find it and the plain editor save it. app.js's own fmt
        # rows inside the demo span are still dropped by the demo test below — the Mock is
        # cut from the published build, and the server's copies of the same keys arrive
        # from the netlify scan above.
        # COPY-INDEX-SPAN, 10 October 2026: the demo block is a line range IN app.js, so only a row from app.js is
        # tested against it. A page script's row carries `_file` and its own line numbers; tested against app.js's
        # range it was dropped, so the 101 keys events.js draws between those two line numbers were missing from edit
        # mode's search and the hidden-text finder, and which ones were missing moved whenever app.js grew.
        if "_file" not in r and demo_lo <= r["line"] <= demo_hi:
            demo += 1                           # see demo_span() — not on the published site
            continue
        # THE KEY IS THE LITERAL AS WRITTEN, never a prefixed one. export_copy.py files the same
        # scan under "app:" + key because its workbook needs one namespace per source; the
        # OVERRIDE key is whatever the call site passed, because that is the string ovText()
        # looks up and the string data-edit carries. edt("home:resCta", …) is overridden at
        # "home:resCta", and writing "app:home:resCta" instead would save cleanly, report
        # success and change nothing on the page — caught 10 August 2026 by the probe's
        # dialog-override-reaches-the-dialog check, which reads the words back out of the
        # dialog rather than trusting that the write happened.
        key = r["key"]
        places.setdefault(key, set()).add((r.get("_file", "app.js"), r.get("fn", "")))
        rs = set(r["_routes"]) if "_routes" in r else {rid for fn, rid in ROUTE_ENTRY if r["fn"] in reach[fn]}
        # A key whose TEXT is an expression — ed("people:contactsNote", DATA.contacts.note) — is
        # still a real override key with a real element; it just has no built-in string to
        # preview. Kept, with an empty preview: the panel reads its wording off the element.
        ents.setdefault(key, (KIND_CHAR.get(r["wrapper"], "e"),
                              frozenset(rs or {"*"}), preview(r.get("text", "")),
                              WHERE_CHAR.get(r.get("where") or "", "-")))
        full.setdefault(key, plain(r.get("text", "")))
    # COPY-INDEX-SPAN — and the refusal that would have caught it: every key a page script draws reaches the index,
    # because a key left out is a string nobody can find to edit, and nothing on the page says so.
    lost = sorted({r["key"] for r in scan if r.get("_file") and r.get("wrapper") not in ("fmt", "fmtSrv")} - set(ents))
    if lost:
        sys.exit("fold_preview: %d key(s) the page scripts draw never reached the copy index, so edit mode's search "
                 "cannot find them: %s" % (len(lost), ", ".join(lost[:5])))

    routes, sets, setix = [], [], {}
    def set_index(rs):
        key = ",".join(sorted(rs))
        if key not in setix:
            for rid in sorted(rs):
                if rid not in routes:
                    routes.append(rid)
            setix[key] = len(sets)
            sets.append(sorted(routes.index(rid) for rid in rs))
        return setix[key]

    lines, prev = [], ""
    for key in sorted(ents):
        kind, rs, text, where = ents[key]
        if "|" in key or "\n" in key or "\t" in key:
            sys.exit("fold_preview: the copy index cannot carry the key %r — a key holding | or a "
                     "line break would decode as a different key in the browser" % key)
        si = set_index(rs)
        if si > 1295:
            sys.exit("fold_preview: more than 1296 distinct route sets — the copy index's "
                     "two-character set field can no longer address them all")
        n = 0
        cap = min(len(prev), len(key), 35)
        while n < cap and prev[n] == key[n]:
            n += 1
        lines.append(D36[n] + kind + where + D36[si // 36] + D36[si % 36] + key[n:] +
                     ("|" + text if text else ""))
        prev = key
    if not lines:
        sys.exit("fold_preview: the copy index came out EMPTY. A page with nothing hidden and a "
                 "finder that was never built look identical from the outside, so this refuses "
                 "rather than writing a file that reads as 'nothing to find'")

    blob = "\n".join(lines)
    shared = {k: len(v) for k, v in places.items() if len(v) > 1 and k in ents}
    js = ("/* GENERATED. Do not hand-edit — it is rebuilt every time the preview is folded, from\n"
          "   app.js and modules/*.json. window.__COPY_INDEX__ is every editable string on this\n"
          "   site with the route it can appear on; the edit layer reads it to list the copy a\n"
          "   director can reach but cannot see — a dialog body, a toast, an error branch, a\n"
          "   collapsed fold, a title attribute. Decoded lazily, so a member who never opens the\n"
          "   editor pays nothing for it. Record shape and the reasoning are in the generator. */\n"
          "window.__COPY_INDEX__ = {\n"
          "  v: 2, n: " + str(len(lines)) + ",\n"
          "  routes: " + json.dumps(routes) + ",\n"
          "  sets: " + json.dumps(sets) + ",\n"
          "  blob: " + json.dumps(blob) + ",\n"
          # AM4-1, his fourth addendum (4 October 2026): "Where a string really is shared, the editor says
          # so." A key drawn from more than one place in the code — two screens, two dialogs, two states —
          # is one string: an edit to it changes every one of them. The count of places, for the keys where
          # it is more than one, so the editor can say so on the word itself.
          "  shared: " + json.dumps(shared, sort_keys=True) + ",\n"
          "  list: function () {\n"
          "    if (this._l) return this._l;\n"
          "    var out = [], prev = \"\", rows = this.blob.split(\"\\n\"), i, s, n, rest, bar, key, text;\n"
          "    for (i = 0; i < rows.length; i++) {\n"
          "      s = rows[i]; if (!s) continue;\n"
          "      n = parseInt(s.charAt(0), 36);\n"
          "      rest = s.slice(5); bar = rest.indexOf(\"|\"); text = \"\";\n"
          "      if (bar >= 0) { text = rest.slice(bar + 1); rest = rest.slice(0, bar); }\n"
          "      key = prev.slice(0, n) + rest; prev = key;\n"
          "      out.push({ key: key, kind: s.charAt(1), where: s.charAt(2), text: text,\n"
          "                 routes: this.sets[parseInt(s.substr(3, 2), 36)] });\n"
          "    }\n"
          "    this._l = out; return out;\n"
          "  },\n"
          "  onRoute: function (ids) {\n"
          "    var self = this, want = {}, i;\n"
          "    for (i = 0; i < this.routes.length; i++) if (ids.indexOf(this.routes[i]) >= 0) want[i] = 1;\n"
          "    return this.list().filter(function (e) {\n"
          "      for (var j = 0; j < e.routes.length; j++) {\n"
          "        if (want[e.routes[j]] || self.routes[e.routes[j]] === \"*\") return true;\n"
          "      }\n"
          "      return false;\n"
          "    });\n"
          "  }\n"
          "};\n")
    # EDIT-SEARCH, 10 October 2026 — his message: "in the edit mode I want a search mode that can search for any
    # Intranet text to edit it". The index above keeps the first 60 characters of a string, enough to recognise it
    # and not enough to search it: a word after the 60th character was in no file a browser ever holds. The whole
    # wording of every string the index cuts short goes into a SECOND file, copy-text.js, which index.html does not
    # name and which nothing loads until somebody opens Admin › Search All Text (edit mode's search, a page of its own
    # since 11 October) — so a member who never edits downloads exactly what they did before. Same keys as the index, and the index's own count beside them, so a
    # file left behind by an older fold can be told apart. ops/build_public.mjs checks both halves of that.
    # Filed by what the PREVIEW looks like, the test the editor applies: 60 characters ending in an ellipsis. That is
    # every string longer than 60, plus any string that is exactly 60 and ends in one of its own — which would
    # otherwise read as cut and send the plain editor looking for words that are not here.
    cut = {k: full[k] for k in sorted(ents) if len(ents[k][2]) == 60 and ents[k][2].endswith("…")}
    if not cut:
        sys.exit("fold_preview: no string in the copy index is longer than 60 characters — the full-wording file "
                 "would be empty, and the edit-mode search would quietly stop finding words past the cut")
    text_payload = json.dumps({"v": 1, "n": len(cut), "of": len(lines), "t": cut}, separators=(",", ":"))
    text_js = ("/* GENERATED. Do not hand-edit — rebuilt every time the preview is folded, beside copy-index.js and\n"
               "   from the same scan. window.__COPY_TEXT__ is the whole wording of every string the copy index cuts\n"
               "   at 60 characters, under the same keys. Only Admin › Search All Text's own file loads it, for that\n"
               "   page and for the plain editor when it opens one of those strings, so index.html deliberately does\n"
               "   not name it. */\n"
               "window.__COPY_TEXT__ = " + text_payload + ";\n")
    kinds = {}
    for key in ents:
        kinds[ents[key][0]] = kinds.get(ents[key][0], 0) + 1
    wheres = {}
    for key in ents:
        wheres[ents[key][3]] = wheres.get(ents[key][3], 0) + 1
    return js, {"entries": len(lines), "shared": len(shared), "routes": len(routes), "sets": len(sets),
                "bytes": len(js.encode()), "kinds": kinds, "where": wheres, "demo skipped": demo,
                "scripts read": ["assets/js/app.js"] + ["%s (%d)" % x for x in page_scan],
                "full": len(cut), "text bytes": len(text_js.encode())}, text_js, text_payload


D36 = "0123456789abcdefghijklmnopqrstuvwxyz"


# ------------------------------------------------------------------ THE SEARCH INDEX
# `terms` on a resource is the finder's keyword field — search_boost_terms in the review
# workbook, weight 9 in findScore(). It was hand-typed once per record and could be checked by
# nobody: 304 records, 646 distinct hand-typed phrases, 599 of them written on exactly one
# record. A copy pass then rewrote the VISIBLE wording of 111 records and left their hidden
# phrases behind — on 86 records `terms` had stopped being keywords at all and was a stale copy
# of `best` and `limits`. Two copies of a fact is the defect class this repo has been bitten by
# four times, and this was the biggest one left.
#
# So `terms` is GENERATED here, from two things that CAN be checked: each record's own `tags`
# (controlled ids) and modules/search-vocabulary.json, the one place every alternative phrasing
# lives. Adding a way of saying something is now one edit in the vocabulary instead of thirty
# across the library, and every tag carries a written definition because a tag nobody can define
# is a tag nobody applies the same way twice.
#
# Neither standard governing a directory like this permits the old shape. Inform USA requires
# the keyword index to be a separate classification structure with its own field beside the
# taxonomy; the Human Services Data Specification has no per-record keyword field at all —
# synonyms live once in the taxonomy and are referenced.
#
# SAME PATTERN AND SAME REASON AS img-manifest.js BELOW: one derivation, two destinations. The
# generated `terms` is written back into repo/modules/resources.json, because the PUBLISHED site
# and a plain repo/index.html fetch that file and have no preview to fall back on, and it is
# inlined into this preview like every other module. ops/build_public.mjs re-derives the same
# string and refuses to publish when the file on disk disagrees, so a hand-edit cannot ship.
#
# AND IT REFUSES RATHER THAN WRITING A QUIET HOLE. A missing vocabulary, an empty one and a tag
# no entry defines all produce the same thing: an index that is silently short. The preview
# still writes, still reports its 77 images, and the finder answers fewer questions than it did
# yesterday with nothing on screen to say so. A silently empty vocabulary and a working one must
# not look alike, so all three stop the fold.
VOCAB_FILE = "modules/search-vocabulary.json"


def derive_terms(root, data):
    """Generate every resource's `terms` from its `tags` and the shared vocabulary."""
    voc = data.get(VOCAB_FILE)
    if voc is None:
        sys.exit("fold_preview: repo/%s is missing — every resource's search keywords are "
                 "generated from it, so there is nothing to generate them from" % VOCAB_FILE)
    tags = voc.get("tags") or []
    if not tags:
        sys.exit("fold_preview: repo/%s defines no tags — an empty vocabulary would generate an "
                 "empty keyword index for all 304 resources and look exactly like a working one"
                 % VOCAB_FILE)
    syn, order = {}, []
    for t in tags:
        tid = t.get("id")
        if not tid:
            sys.exit("fold_preview: a tag in repo/%s has no id" % VOCAB_FILE)
        if not str(t.get("definition") or "").strip():
            sys.exit("fold_preview: tag %r in repo/%s has no definition — a tag nobody can "
                     "define is a tag nobody applies consistently" % (tid, VOCAB_FILE))
        syn[tid] = [s for s in (t.get("synonyms") or []) if str(s).strip()]
        order.append(tid)
    res = data.get("modules/resources.json")
    if res is None:
        sys.exit("fold_preview: repo/modules/resources.json is missing")
    changed, tagged = 0, 0
    for it in res.get("items", []):
        got = it.get("tags") or []
        for t in got:
            if t not in syn:
                sys.exit("fold_preview: resource %r carries the tag %r, which repo/%s does not "
                         "define — a tag no entry defines reaches nothing and can never be "
                         "spelled right by accident" % (it.get("id"), t, VOCAB_FILE))
        got = sorted(set(got), key=order.index)
        # SYNONYMS AND NOTHING ELSE. A tag id is a filing value, not a phrasing: findNorm()
        # turns `food_pantry` into the readable words "food pantry", so emitting ids put
        # English into records that never carried it and moved the measured ranking (five
        # pantries and fifty-three identity resources, 11 August 2026). The twenty-nine ids
        # that WERE in the hand-typed `terms` are listed as synonyms of themselves in the
        # vocabulary instead, so the generated index stays a superset of the old one.
        out = []
        for t in got:
            for s in syn[t]:
                if s not in out:
                    out.append(s)
        built = "|".join(out)
        if it.get("terms") != built:
            it["terms"] = built
            changed += 1
        if got:
            tagged += 1
    path = root / "modules/resources.json"
    on_disk = json.loads(path.read_text())
    if on_disk != res:
        path.write_text(json.dumps(res, ensure_ascii=False, indent=1) + "\n")
    return {"tags": len(order), "synonyms": sum(len(v) for v in syn.values()),
            "records": len(res.get("items", [])), "tagged": tagged, "rewritten": changed}


def main():
    if len(sys.argv) != 3:
        sys.exit("usage: fold_preview.py <repo-dir> <out.html>")
    root = pathlib.Path(sys.argv[1])
    out = pathlib.Path(sys.argv[2])
    html = (root / "index.html").read_text()
    favicon = root / "favicon.ico"
    if not favicon.is_file():
        sys.exit("fold_preview: missing required favicon.ico")
    favicon_url = "data:image/x-icon;base64," + base64.b64encode(favicon.read_bytes()).decode("ascii")
    html, icon_count = re.subn(r'(\<link\s+rel="icon"\s+href=")favicon\.ico("[^>]*>)',
                               lambda m: m.group(1) + favicon_url + m.group(2), html)
    if icon_count != 1:
        sys.exit("fold_preview: expected exactly one local favicon.ico link in index.html")
    # WAVE D, 11 August 2026 — THE FOUNDATION SHEETS, AND THE ORDER IS THE POINT.
    # Everything here ends up in ONE <style> block, so the order these are concatenated in IS
    # the cascade, and it has to be the same order index.html gives them: tokens -> base ->
    # components -> intranet -> the rest. While both systems live, intranet.css is LAST on
    # purpose so it keeps winning on .card, .btn and .chip at equal specificity, and the folded
    # preview and the published site render the same page. Moving one of these lines is a
    # visual change to every screen; treat it as one.
    # REQUIRED, not "if it exists". A missing foundation sheet used to be the silent kind of
    # failure this script exists to refuse: the fold strips every local <link> after inlining,
    # so a sheet that is named in index.html and skipped here does not 404 — it vanishes, and
    # the preview still writes, still reports its byte count and its images, and opens with a
    # component library that is simply not there.
    # WAVE F, 11 August 2026 — intranet.css NOW COMES FIRST and the four new sheets follow it.
    # The concatenation order IS the cascade and it must be the same order index.html gives
    # them. Wave D had the new sheets first, when nothing rendered through them; this wave
    # renders the shell and the events page through them, and measured what the old order did:
    # the event card came out 867px against a design of 191 because intranet.css's .card, .acts
    # and .btn all won at equal specificity. Moving one of these lines is a visual change to
    # every screen; treat it as one.
    css = "/* ---- assets/css/intranet.css ---- */\n" + (root / "assets/css/intranet.css").read_text() + "\n"
    # skills-guide.css sits between them in index.html, so it sits between them here.
    _sg = root / "assets/css/skills-guide.css"
    if _sg.exists():
        css += "/* ---- assets/css/skills-guide.css ---- */\n" + _sg.read_text() + "\n"
    for base_sheet in ("assets/css/tokens.css", "assets/css/base.css", "assets/css/components.css",
                       "assets/css/pages.css", "assets/css/training.css", "assets/css/guide.css", "assets/css/icon-motion.css",
                       "assets/css/a11y.css"):
        f = root / base_sheet
        if not f.exists():
            sys.exit("fold_preview: repo/%s is missing — index.html loads it and the fold strips "
                     "the <link>, so the preview would silently render without it" % base_sheet)
        # AND THE PAIRING IS CHECKED IN BOTH DIRECTIONS. swap() below refuses a script this
        # file inlines that index.html does not load; this is the same refusal for a sheet,
        # because the failure is worse and quieter — the preview would carry rules the real
        # page does not have, so the artefact Nicholas approves would not be the site.
        if ('href="%s"' % base_sheet) not in html:
            sys.exit('fold_preview: index.html does not load %s — refusing to write a preview '
                     "whose stylesheet is not the page's" % base_sheet)
        css += "/* ---- " + base_sheet + " ---- */\n" + f.read_text() + "\n"
    for extra in ("assets/css/fonts.css",):
        f = root / extra
        if f.exists():
            css += "\n/* ---- " + extra + " ---- */\n" + f.read_text()
    # D2, 11 August 2026. THE FACES TRAVEL INSIDE THE PREVIEW, the same way every image does.
    # assets/css/fonts.css points at real .woff2 files, because on the live site a browser
    # downloads only the two or three faces a page actually uses rather than all eight, and
    # caches them apart from the CSS. The folded preview has neither a network nor those
    # sibling files, so here — and only here — they become data: URLs. A url() naming a file
    # that is not in assets/fonts/ is left exactly as it was, so it fails as a visible 404
    # rather than as a silent fallback to the system face, which is the failure this whole
    # change exists to end.
    fonts_in = []
    def _font_blob(m):
        ff = root / "assets/fonts" / m.group(1)
        if not ff.exists():
            return m.group(0)
        fonts_in.append(m.group(1))
        return 'url("data:font/woff2;base64,' + base64.b64encode(ff.read_bytes()).decode() + '")'
    css = re.sub(r'url\("\.\./fonts/([^"]+)"\)', _font_blob, css)
    config = (root / "assets/js/config.js").read_text()
    app = (root / "assets/js/app.js").read_text()
    # THE DOOR, 30 November 2026. index.html loads door.js where it used to load the
    # application; the door is inlined like the other executed scripts, and the
    # application itself rides as inert blocks below for the door to run — the
    # arrangement the lazy page modules already use. REQUIRED, like the foundation
    # scripts: a missing door would leave the folded preview pointing at a file
    # that is not beside it.
    door_path = root / "assets/js/door.js"
    if not door_path.exists():
        sys.exit("fold_preview: repo/assets/js/door.js is missing — index.html loads it, so the preview "
                 "would point at a file that is not beside it")
    door = door_path.read_text()
    # the icon set and the skills register, if the repo carries them. The edit-layer
    # runtime rode here until 13 November 2026; it is an inert block now, with
    # pages/events.js and pages/projects.js below (LAZY-PAGE-MODULES in app.js: the
    # three load on first use — in the preview from their blocks, on the published
    # site from the files).
    extra_js = []
    # The application's own scripts, collected by name and carried as inert blocks
    # at the end (see the door's note above), in the order the door runs them.
    gated_src = {}
    for name in ("assets/js/icons.js", "assets/js/module-skills.js"):
        f = root / name
        if f.exists():
            gated_src[name] = f.read_text()
    # WAVE D, 11 August 2026 — THE FOUNDATION SCRIPTS. dom -> components -> router -> shell,
    # the order index.html gives them and the order they depend on each other in. Each one is
    # a CLASSIC script publishing onto window.BSI: `import` is refused over file:// and this
    # preview is one ~8 MB file:// page, so `type="module"` would break the only artefact
    # anybody opens. swap() below replaces each tag by exact string and exits on a miss, so
    # index.html and this list change together or the preview stops building.
    # REQUIRED rather than "if it exists", for the same reason the sheets above are: a tag
    # whose file is missing would be left pointing at a sibling that is not beside the folded
    # file — a 404 per open, a console full of them, and a fold that still printed its byte
    # count as though nothing were wrong.
    # motion.js joined this tuple on 12 September 2026 (apple-design Stage 2). It is REQUIRED
    # for the same reason the rest are: index.html loads it, so a fold that skipped it would
    # leave a <script src="assets/js/motion.js"> tag in a file that has no such sibling — a 404
    # per open, and a fold that still printed its byte count as though nothing were wrong.
    # projects.js joined this tuple on 12 November 2026 (PROJECT-DASHBOARD) and left it on
    # 13 November 2026 (LAZY-PAGE-MODULES), with pages/events.js: index.html loads neither
    # any more — app.js fetches each on first use — so there is no tag to strand. Both are
    # read further down and carried as inert blocks instead, and a repo missing either
    # still fails at the fold, at that read.
    for name in ("assets/js/a11y.js", "assets/js/motion.js", "assets/js/icon-motion.js",
                 "assets/js/ui/dom.js", "assets/js/ui/components.js",
                 "assets/js/ui/router.js", "assets/js/ui/shell.js"):
        f = root / name
        if not f.exists():
            sys.exit("fold_preview: repo/%s is missing — index.html loads it, so the preview "
                     "would point at a file that is not beside it" % name)
        # motion and icon-motion are still printed in index.html and still swap in
        # place; the four foundation scripts are the application's now, and ride as
        # inert blocks for the door to run.
        if name.startswith("assets/js/ui/"):
            gated_src[name] = f.read_text()
        else:
            extra_js.append((name, f.read_text()))
    gated_src["assets/js/app.js"] = app
    # THE COPY INDEX, derived and written the same way img-manifest.js is below: one derivation,
    # two destinations (the file on disk, which is what the published site loads, and the inline
    # copy in this preview), so the two can never say something different. Built BEFORE the fold
    # writes anything, because build_index() refuses on an empty or unroutable index and a fold
    # that had already half-written a preview would leave a stale file looking current.
    index_js, index_stats, text_js, text_payload = build_index(root)
    index_path = root / "assets/js/copy-index.js"
    if not index_path.exists() or index_path.read_text() != index_js:
        index_path.write_text(index_js)
    # COPY-INDEX-SPAN, 16 October 2026 ("Only when editing"): NOT in extra_js. index.html no longer names it — app.js
    # loads it when edit mode or Admin › Search All Text starts — so this preview carries it inert, below, as it does
    # the search's code, and runs it at the same moment the published site would fetch it.
    if re.search(r"</script|<!--", index_js, re.I):
        sys.exit("fold_preview: the copy index holds a closing script tag or an HTML comment opener, "
                 "which would end its inert block early")
    # EDIT-SEARCH's full wording: the file the published site loads on demand, written the same way. It is NOT
    # in extra_js, because index.html must not name it; this preview carries it as inert JSON instead (below).
    text_path = root / "assets/js/copy-text.js"
    if not text_path.exists() or text_path.read_text() != text_js:
        text_path.write_text(text_js)
    # DEF-13's TRACK INDEX, derived the same way: repo/scripts/track_index.mjs reads the
    # registry's track files and counts what the module player counts, so a training row
    # can say where a member stands without the page loading 46–112 KB of track to draw
    # one line. One derivation, two destinations — the committed file the published site
    # loads through index.html, and the inline copy in extra_js below — and REQUIRED in
    # extra_js for the same reason the foundation scripts are: index.html names it, so a
    # fold that skipped it would leave its tag pointing at a file that is not beside this
    # one, and swap() would refuse the fold for the miss anyway.
    track_js = _node(root, [str(root / "scripts/track_index.mjs"), "--print"])
    track_path = root / "assets/js/track-index.js"
    if not track_path.exists() or track_path.read_text() != track_js:
        track_path.write_text(track_js)
    gated_src["assets/js/track-index.js"] = track_js
    # EDIT-SEARCH round 2, 11 October 2026: Admin › Search All Text's code. Not in extra_js either, for the same reason:
    # index.html must not name it (the published site loads it when that page opens), so it rides along inert, below.
    # REQUIRED, because without it the page and the plain editor's long-string guard both fail when a director needs
    # them. A closing script tag or an HTML comment opener anywhere in it would end or derail the inert block early.
    search_path = root / "assets/js/edit-search.js"
    if not search_path.exists():
        sys.exit("fold_preview: repo/assets/js/edit-search.js is missing — Admin › Search All Text would have no code")
    search_js = search_path.read_text()
    if re.search(r"</script|<!--", search_js, re.I):
        sys.exit("fold_preview: repo/assets/js/edit-search.js holds a closing script tag or an HTML comment opener, "
                 "which would end its inert block early")
    # LAZY-PAGE-MODULES, 13 November 2026 — the two page modules and the edit layer, read to
    # ride as inert blocks below: index.html stopped loading all three (they held boot() in
    # front of the sign-in screen), and app.js runs each from its block here or fetches the
    # file on the published site (lazyModLoad). REQUIRED, as edit-search.js above is: a repo
    # missing any of them fails at these reads. The guard refuses a script close tag only —
    # the one thing that ends a text/plain block; an HTML comment opener inside is inert
    # text there (events.js carries one in a string, "<!--act-->"), unlike the two blocks
    # above, whose guards refuse both and keep doing so.
    events_path = root / "assets/js/pages/events.js"
    if not events_path.exists():
        sys.exit("fold_preview: repo/assets/js/pages/events.js is missing — the Events page would have no code")
    events_js = events_path.read_text()
    projects_path = root / "assets/js/pages/projects.js"
    if not projects_path.exists():
        sys.exit("fold_preview: repo/assets/js/pages/projects.js is missing — the Projects board would have no code")
    projects_js = projects_path.read_text()
    editor_path = root / "assets/js/editor.js"
    if not editor_path.exists():
        sys.exit("fold_preview: repo/assets/js/editor.js is missing — edit mode would have no code")
    editor_js = editor_path.read_text()
    for nm, body in (("pages/events.js", events_js), ("pages/projects.js", projects_js), ("editor.js", editor_js)):
        if "</script" in body:
            sys.exit("fold_preview: repo/assets/js/%s holds a closing script tag, which would end its inert block early" % nm)
    # THE PERMANENT KEY ALIASES, 15 August 2026. REQUIRED rather than "if it exists", for the same
    # reason the foundation scripts above are: index.html loads it unconditionally, so a missing
    # file would leave the folded preview pointing at a sibling that is not beside it. It must also
    # run before editor.js: the fold replaces each tag in place, so document order is what
    # decided it while both had tags — and since 13 November 2026 editor.js loads on first
    # edit, after this file has long run, so the order holds on the published site too.
    alias_path = root / "assets/js/key-aliases.js"
    if not alias_path.exists():
        sys.exit("fold_preview: repo/assets/js/key-aliases.js is missing — index.html loads it, "
                 "and without it a re-keyed screen silently drops every saved override")
    gated_src["assets/js/key-aliases.js"] = alias_path.read_text()
    data = {}
    for p in sorted((root / "modules").glob("*.json")):
        data["modules/" + p.name] = json.loads(p.read_text())
    # THE SEARCH INDEX — see derive_terms() above for why `terms` is generated rather than typed,
    # and why a missing or empty vocabulary stops the fold instead of writing a quiet hole.
    terms_stats = derive_terms(root, data)
    # Walk assets/img recursively and key by the path relative to assets/img, because a
    # module that brings its own image folder must need no change here (iron rule 1).
    imgs = {}
    alias = {}
    # N1: EVERY file's bare basename -> its path relative to assets/img, root-level files
    # included (mapped to themselves) so imgSrc() never has to special-case "no subfolder".
    # Sorted, first-sighted-wins, same tie-break as `alias` above — moot today (77 files, 77
    # unique basenames, checked when this was written) but a real rule rather than an assumed one.
    paths = {}
    MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
            ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp"}
    base = root / "assets/img"
    for p in sorted(base.rglob("*")):
        if not p.is_file():
            continue
        mime = MIME.get(p.suffix.lower())
        if not mime:
            continue
        key = str(p.relative_to(base)).replace("\\", "/")
        blob = "data:" + mime + ";base64," + base64.b64encode(p.read_bytes()).decode()
        imgs[key] = blob
        # a module may ask for the bare filename; alias it rather than inlining twice
        if p.name != key and p.name not in imgs and p.name not in alias:
            alias[p.name] = key
        if p.name not in paths:
            paths[p.name] = key
    inline = ("window.__INLINE_DATA__ = " + json.dumps(data) + ";\n"
              "window.__IMG__ = " + json.dumps(imgs) + ";\n"
              "(function(a,m){for(var k in a)m[k]=m[a[k]];})(" + json.dumps(alias) + ", window.__IMG__);")

    # N1: the manifest file itself — written into repo/, not just inlined here, because the
    # PUBLISHED site and a plain repo/index.html have no window.__IMG__ to fall back on and
    # need this to already exist on disk. One derivation (the walk above), two destinations:
    # this file and the inline copy below, so the two can never say something different.
    manifest_js = (
        "/* GENERATED by repo/scripts/fold_preview.py from what is actually in assets/img/.\n"
        "   Do not hand-edit — refold to regenerate:\n"
        "   python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html\n"
        "   imgSrc() in assets/js/app.js reads window.__IMG_PATHS__ before falling back to\n"
        "   guessing assets/img/photos/<file>. See imgSrc()'s own comment for why this exists. */\n"
        "window.__IMG_PATHS__ = " + json.dumps(paths, sort_keys=True) + ";\n"
    )
    manifest_path = root / "assets/js/img-manifest.js"
    if not manifest_path.exists() or manifest_path.read_text() != manifest_js:
        manifest_path.write_text(manifest_js)
    extra_js.append(("assets/js/img-manifest.js", manifest_js))
    # P1-A3 round 1, 5 August 2026. Both local stylesheet tags now carry `media="print"` and an
    # onload that hands them to the screen, because they no longer block the first paint. An
    # exact-string replace of `<link rel="stylesheet" href="assets/css/intranet.css">` therefore
    # matched NOTHING, and the strip below — which was already a pattern — would then have
    # removed the tag outright: a preview with no stylesheet at all, which still writes, still
    # reports its byte count and its 77 images, and opens as unstyled text on Nicholas's desktop.
    # Matched as a pattern with the attributes optional, and it REFUSES rather than writing a
    # preview it could not assemble.
    # The attributes are dropped rather than carried across, and that is correct rather than
    # lazy: the folded file has no network, the sheet is right there in the <style> block, and
    # `media="print"` on an inline block would hide the whole site until somebody pressed print.
    html, n_css = re.subn(
        r'<link rel="stylesheet" href="assets/css/intranet\.css"(?:\s+media="print")?'
        r"(?:\s+onload=\"this\.media='all'\")?>",
        lambda m: "<style>\n" + css + "\n</style>", html, count=1)
    if n_css != 1:
        sys.exit('fold_preview: no <link rel="stylesheet" href="assets/css/intranet.css"> tag in '
                 "index.html — refusing to write a preview with no stylesheet in it")
    # Any other local stylesheet is already inside that <style> block. Leaving its <link>
    # behind makes the folded file request a sibling file that is not there — a 404 on
    # every open, and a failed request in anyone's console. Drop the tags.
    html = re.sub(r'[ \t]*<link rel="stylesheet" href="assets/[^"]+"[^>]*>\n?', "", html)
    # P1-A3, 5 August 2026. The tags in index.html now carry `defer`, so an exact-string
    # replace of `<script src="x"></script>` matched nothing at all — and the fold would have
    # gone on to write a "preview" whose five <script src> tags point at files that are not
    # beside it: a blank page on Nicholas's desktop, a console full of 404s, and a fold that
    # still printed its byte count and its 77 images as though nothing were wrong. Matched as
    # a pattern with the attribute optional, and it now REFUSES rather than shipping a file it
    # could not assemble.
    # `defer` is dropped rather than carried across, which is correct rather than lazy: the
    # attribute has no meaning on an inline <script>, and the folded file has no network to be
    # blocked on. Execution ORDER is what matters, and it is unchanged — each block replaces
    # its own tag, in place.
    def swap(doc, name, body):
        pat = r'<script src="%s"(?: defer)?></script>' % re.escape(name)
        out2, n = re.subn(pat, lambda m: "<script>\n" + body + "\n</script>", doc, count=1)
        if n != 1:
            sys.exit('fold_preview: no <script src="%s"> tag found in index.html — refusing to '
                     "write a preview that cannot run" % name)
        return out2

    html = swap(html, "assets/js/config.js", config + "\n" + inline)
    html = swap(html, "assets/js/door.js", door)
    for name, src in extra_js:
        html = swap(html, name, src)
    html = re.sub(r'src="assets/img/([^"]+)"', lambda m: 'src="' + imgs[m.group(1)] + '"', html)
    html = html.replace(' loading="lazy"', "")
    # EDIT-SEARCH: this file has no sibling copy-text.js to load, so the same JSON rides along as a block the
    # browser does not run. edit-search.js reads it only when Admin › Search All Text opens or the plain editor asks
    # for a long string's whole wording, so the preview behaves as the published site does: the full wording is not
    # decoded until somebody asks for it.
    body_end = html.rfind("</body>")
    if body_end < 0:
        sys.exit("fold_preview: index.html has no </body> — refusing to write a preview without the "
                 "edit-mode search's full wording")
    # THE APPLICATION, AS ONE INERT JSON BLOCK, 30 November 2026: the nine scripts
    # the door runs, keyed by the addresses the door asks for, in one
    # application/json block — the copy-text block's arrangement, for the copy
    # text's reason and one more: app.js holds literal "<script" and "<!--"
    # strings, which would tangle a raw text block's own closing tag, so the
    # JSON is written with <, > and & as unicode escapes and the door's
    # JSON.parse restores the exact bytes.
    gated_map = {}
    for name in ("assets/js/ui/dom.js", "assets/js/ui/components.js",
                 "assets/js/ui/router.js", "assets/js/ui/shell.js",
                 "assets/js/track-index.js", "assets/js/app.js",
                 "assets/js/icons.js", "assets/js/module-skills.js",
                 "assets/js/key-aliases.js"):
        body = gated_src.get(name)
        if body is None:
            sys.exit("fold_preview: %s was never collected — the preview would hand the door a missing file" % name)
        gated_map[name] = body
    gated_json = json.dumps(gated_map).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    gated_blocks = '<script type="application/json" id="appjs-inline">' + gated_json + "</script>\n"
    html = (html[:body_end] + gated_blocks + '<script type="application/json" id="copy-text-inline">' +
            text_payload.replace("</", "<\\/") + "</script>\n" +
            # EDIT-SEARCH round 2: the search page's code, as text the browser does not run; app.js runs it from here
            # (textSearchLoad) when Admin › Search All Text opens, so the preview loads it when the published site does.
            '<script type="text/plain" id="edit-search-inline">' + search_js + "</script>\n" +
            # COPY-INDEX-SPAN: the copy index, as text the browser does not run; app.js runs it from here (copyIndexLoad)
            # when edit mode or the search page starts.
            '<script type="text/plain" id="copy-index-inline">' + index_js + "</script>\n" +
            # LAZY-PAGE-MODULES: the same arrangement for the two page modules and the edit layer; app.js runs
            # each from its block (lazyModLoad) when the first address or the first edit asks for it.
            '<script type="text/plain" id="pages-events-inline">' + events_js + "</script>\n" +
            '<script type="text/plain" id="pages-projects-inline">' + projects_js + "</script>\n" +
            '<script type="text/plain" id="editor-inline">' + editor_js + "</script>\n" + html[body_end:])
    out.write_text(html)
    print("wrote", out, out.stat().st_size, "bytes,", len(imgs), "images,", len(data), "data files,", len(extra_js), "extra scripts,", len(fonts_in), "fonts")
    print("wrote", manifest_path, "—", len(paths), "path manifest entries (window.__IMG_PATHS__)")
    print("wrote", index_path, "—", index_stats["entries"], "copy-index entries across",
          index_stats["routes"], "routes,", index_stats["sets"], "route sets,",
          index_stats["bytes"], "bytes (window.__COPY_INDEX__)", index_stats["kinds"])
    # SK3OCT-2: say WHICH scripts the index read, and how many keys each gave, not only the total —
    # a page script that silently stopped being read would otherwise look like a smaller site.
    print("copy index read:", "; ".join(index_stats["scripts read"]), "· where:", index_stats["where"])
    print("wrote", text_path, "—", index_stats["full"], "strings in full, of", index_stats["entries"], "—",
          index_stats["text bytes"], "bytes (window.__COPY_TEXT__, loaded only by Admin › Search All Text)")
    print("wrote", track_path, "—", len(track_js.encode()), "bytes (window.__TRACK_INDEX__, DEF-13)")
    print("carried", search_path, "—", len(search_js.encode()), "bytes inert (Admin › Search All Text, run when that page opens)")
    print("wrote", root / "modules/resources.json", "—", terms_stats["rewritten"], "of",
          terms_stats["records"], "resources had `terms` regenerated;", terms_stats["tagged"],
          "carry tags from", terms_stats["tags"], "vocabulary entries and",
          terms_stats["synonyms"], "synonyms")

if __name__ == "__main__":
    main()
