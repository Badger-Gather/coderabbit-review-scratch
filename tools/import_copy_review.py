#!/usr/bin/env python3
"""import_copy_review.py — the return leg of the copy round trip.

Reads the returned `*_Rewritten.csv` files and writes their `New text` / `Delete?` decisions
back into repo/. This file is a transcription mechanism and nothing else: the only text it
puts into the repo is the text that came out of a CSV cell, byte for byte.

Three write-back families, and no others:

  1. app.js       — keys whose row `stem` is "app". The scanner (repo/scripts/scan_app_strings.mjs)
                    reports each stamped string's byte offsets and the literal exactly as
                    written; the replacement goes in at those offsets, re-quoted with the SAME
                    quote character, in descending offset order. Nothing outside the literal
                    moves.
  2. index.html   — keys whose row `stem` is "index". The five of them come from the
                    data-edit regex in export_copy.collect(); the captured text span is patched
                    by offset, descending.
  3. module JSON  — everything else. The row's `path` is navigated on the parsed file and the
                    leaf assigned; the file is re-dumped at its own detected indent.

Refusals, not guesses:
  * staleness gate — a row is applied only if the CSV's `Old text` equals the row's CURRENT
    text in the repo, byte for byte. A row whose source moved is skipped and reported.
  * protect predicate — legal/ai-policy body copy, phishing lure fields and anything
    export_copy.collect() classifies as `provided` are refused even if a CSV asks for them.
    The count prints even when it is zero: a silent zero and a check that never ran look
    identical from the outside.

    python3 tools/import_copy_review.py --repo repo --csv csv --out out            # the review: nothing written
    python3 tools/import_copy_review.py --repo repo --csv csv --out out --apply    # writes the changes reviewed

The review pack (AM4-3, 5 October 2026): tools/export_copy_review.py --pack writes a workbook and a CSV whose
"Your final wording" column comes back here — `--workbook <file.xlsx>` or `--csv <file.csv>`. A row is refused, by
its tab and row, when it drops, adds or renames a {placeholder}, puts a line break into one-line text, turns a
contact detail, colour or link into something else, or leaves HTML unclosed. A question-bank row is written into
repo/modules/compass-bank.json and the question gets a new version (BC-14, his answer of 5 October 2026, §2): the run
then calls ops/compass_stamp.mjs, which raises `v` for every question whose wording changed, and re-derives the server's
copy — so a reworded question reads draft until a super admin approves it again. A card that is a resource's catalog
name is refused: that name changes in the catalog.
"""
import argparse
import csv
import html.parser
import json
import os
import re
import subprocess
import sys
from collections import Counter, OrderedDict, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# --------------------------------------------------------------------------- the skip lists
# Deleted from the repo after the CSVs were cut. There is nothing left to write them to.
GONE = {
    "registry:home:areasText",
    "app:adminEvents:in-this-preview-nothing-is",
    "shoutouts:rules",
}
# Rewritten in the repo after the CSVs were cut. The CSV carries the superseded sentence, so
# the staleness gate is what must catch this — it is listed here only so the run can ASSERT
# that the gate caught it rather than trusting that it would.
EXPECT_STALE = {"app:adminEvents:the-daily-sweep-is-not"}

REASON_GONE = "key-no-longer-exists"
REASON_STALE = "stale-source"
REASON_CITE = "official-link-label"
REASON_PROTECTED = "protected"

PHISH_MAIL_FIELDS = {"fromName", "from", "subject", "bodyHtml", "body", "sender", "display"}
LEGAL_BODY = re.compile(r"^(terms|sections|access)\[\d+\]\.(h|html)$")
AI_POLICY_BODY = re.compile(r"^sections\[\d+\]\.(h|html)$")


# --------------------------------------------------------------------------------- plumbing
def load_export_copy(repo):
    """Import repo/scripts/export_copy.py. Not re-derived here — imported."""
    scripts = os.path.join(repo, "scripts")
    if scripts not in sys.path:
        sys.path.insert(0, scripts)
    import export_copy as ec
    return ec


def load_csv_rows(csv_dir):
    out = []
    for fn in sorted(os.listdir(csv_dir)):
        if not fn.endswith(".csv") or fn.startswith("00 INDEX"):
            continue
        with open(os.path.join(csv_dir, fn), encoding="utf-8-sig", newline="") as fh:
            for r in csv.DictReader(fh):
                r["_file"] = fn
                out.append(r)
    return out


SEG = re.compile(r"([A-Za-z_][\w-]*)|\[(\d+)\]")


def parse_path(path):
    """`aids[1].no[7]` -> ['aids', 1, 'no', 7]. Refuses anything it cannot read."""
    segs, pos = [], 0
    while pos < len(path):
        if path[pos] == ".":
            pos += 1
            continue
        m = SEG.match(path, pos)
        if not m:
            raise ValueError("unreadable path %r at %d" % (path, pos))
        segs.append(m.group(1) if m.group(1) is not None else int(m.group(2)))
        pos = m.end()
    if not segs:
        raise ValueError("empty path %r" % path)
    return segs


def nav(obj, segs):
    for s in segs:
        obj = obj[s]
    return obj


def detect_indent(raw):
    """The file's own indent, so a rewrite does not restyle it."""
    m = re.search(r"\n([ \t]+)\S", raw)
    if not m:
        return None
    ind = m.group(1)
    return "\t" if "\t" in ind else len(ind)


def js_literal(text, quote):
    """Re-encode `text` as a JS string literal in the quote the original literal used."""
    buf = [quote]
    for ch in text:
        if ch == "\\":
            buf.append("\\\\")
        elif ch == quote:
            buf.append("\\" + quote)
        elif ch == "\n":
            buf.append("\\n")
        elif ch == "\r":
            buf.append("\\r")
        elif ch == "\t":
            buf.append("\\t")
        elif ch == "\u2028":
            buf.append("\\u2028")
        elif ch == "\u2029":
            buf.append("\\u2029")
        else:
            buf.append(ch)
    buf.append(quote)
    return "".join(buf)


def html_text_escape(text):
    """index.html carries the copy as raw markup, so only the three characters that would
    change the parse are escaped. `&` first, or the escapes escape each other."""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def scan_app(repo, path=None):
    scan = os.path.join(repo, "scripts", "scan_app_strings.mjs")
    target = path or os.path.join(repo, "assets", "js", "app.js")
    raw = subprocess.run(["node", scan, target], capture_output=True, text=True,
                         check=True, cwd=ROOT).stdout
    return json.loads(raw)


DATA_EDIT = re.compile(r'data-edit="([^"]+)"[^>]*>([^<>]{2,})<')


def index_spans(html_src):
    """The same walk collect() does, plus the offsets of the stripped text inside each match."""
    spans = defaultdict(list)
    for m in DATA_EDIT.finditer(html_src):
        k, raw = m.group(1), m.group(2)
        t = raw.strip()
        if not re.search(r"[A-Za-z]{2}", t):
            continue
        lead = len(raw) - len(raw.lstrip())
        s = m.start(2) + lead
        spans["app:" + k].append({"start": s, "end": s + len(t), "text": t})
    return spans


# ------------------------------------------------------------------------ protect predicate
def protect_reason(row, provided_keys):
    stem, path, key = row["stem"], row["path"], row["key"]
    if key in provided_keys:
        return "org-authored (collect() provided)"
    if stem == "legal" and LEGAL_BODY.match(path):
        return "legal body copy"
    if stem == "ai-policy" and AI_POLICY_BODY.match(path):
        return "ai-policy body copy"
    if stem == "phishing" and ".mail." in path and path.rsplit(".", 1)[-1] in PHISH_MAIL_FIELDS:
        return "phishing lure field"
    return None


# ---------------------------------------------------------------------------- content checks
PLACEHOLDER = re.compile(r"\{[^{}]*\}")


class TagShape(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = Counter()
        self.depth = 0
        self.max_depth = 0
        self.stack = []
        self.unbalanced = False

    def handle_starttag(self, tag, attrs):
        if tag in ("br", "hr", "img", "input", "meta", "link"):
            self.tags[tag] += 1
            return
        self.tags[tag] += 1
        self.stack.append(tag)
        self.depth += 1
        self.max_depth = max(self.max_depth, self.depth)

    def handle_endtag(self, tag):
        if tag in self.stack:
            while self.stack and self.stack.pop() != tag:
                self.depth -= 1
            self.depth -= 1
        else:
            self.unbalanced = True

    def result(self):
        return {"tags": dict(self.tags), "depth": self.max_depth,
                "unclosed": list(self.stack), "stray_close": self.unbalanced}


def tag_shape(s):
    p = TagShape()
    p.feed(s)
    p.close()
    return p.result()


# ------------------------------------------------------------------- the review pack (AM4-3)
# His addendum of 4 October 2026: "the import matches his revisions back to their keys. It shows a review of the
# changes before applying them. It refuses a row that breaks a placeholder or a format limit, and says which row and
# why." The workbook and CSV that tools/export_copy_review.py --pack writes come back here; the older
# *_Rewritten.csv files (Old text / New text / Delete?) still do. Nothing is written without --apply.
REASON_PLACEHOLDER = "placeholder"
REASON_FORMAT = "format-limit"
REASON_LINEBREAK = "line-break-in-one-line-text"
REASON_HTML = "html-does-not-close"
REASON_BANK = "question-content-held"
REASON_TWICE = "two-final-wordings-for-one-key"
FORMAT_RULES = {
    "Telephone number": (re.compile(r"^[0-9+()\-.\s]{7,}(\s*(ext\.?|x)\s*\d+)?$", re.I), "a telephone number"),
    "Email address": (re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$"), "an email address"),
    "Colour value": (re.compile(r"^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$"), "a colour value, #RRGGBB"),
    "Short link": (re.compile(r"^(https?://|/|#)\S*$"), "a link"),
    "Version": (re.compile(r"^v?\d+(\.\d+)*$"), "a version number"),
}


def read_review_rows(path):
    """Rows from a review workbook (.xlsx), a review or old-format CSV, or a folder of CSVs — each with a row label
    a person can find: the tab and row number, or the file and line."""
    def norm(r, label, fname, area=""):
        if "Your final wording" in r:
            final = (r.get("Your final wording") or "")
            base = (r.get("This run's revision") or "") or (r.get("Wording now live") or "")
            return {"Key": (r.get("Key") or "").strip(), "Old text": base, "New text": final if final.strip() else "",
                    "Delete?": "", "_file": fname, "_row": label, "_area": area or r.get("Area", ""), "_fmt": "pack"}
        r = dict(r)
        r["_file"], r["_row"], r["_area"], r["_fmt"] = fname, label, area, "old"
        r.setdefault("Delete?", "")
        return r
    out = []
    if os.path.isdir(path):
        for row in load_csv_rows(path):
            out.append(norm(row, "%s" % row["_file"], row["_file"]))
        return out
    if path.lower().endswith(".xlsx"):
        from openpyxl import load_workbook
        wb = load_workbook(path, read_only=True, data_only=True)
        for ws in wb.worksheets:
            it = ws.iter_rows(values_only=True)
            head = next(it, None)
            if not head or "Key" not in head:
                continue                                    # the Read me
            head = [str(h) if h is not None else "" for h in head]
            for i, vals in enumerate(it, start=2):
                r = {h: ("" if v is None else str(v)) for h, v in zip(head, vals)}
                if not r.get("Key"):
                    continue
                out.append(norm(r, "tab “%s”, row %d" % (ws.title, i), os.path.basename(path), ws.title))
        return out
    with open(path, encoding="utf-8-sig", newline="") as fh:
        for i, r in enumerate(csv.DictReader(fh), start=2):
            # the export's guard against a spreadsheet running a cell as a formula: "'+{n} coins" was "+{n} coins"
            r = {k: (v[1:] if isinstance(v, str) and v[:1] == "'" and v[1:2] in ("=", "+", "-", "@") else v)
                 for k, v in r.items()}
            out.append(norm(r, "%s, line %d" % (os.path.basename(path), i), os.path.basename(path)))
    return out


def py_offsets(src):
    """acorn reports positions in UTF-16 code units; Python indexes code points. They part company after the first
    character outside the Basic Multilingual Plane (app.js carries ten emoji, the first near character 1.9 million), so
    every offset after it is converted before it is used — or the staleness guard refuses every string past it."""
    astral = [i for i, c in enumerate(src) if ord(c) > 0xFFFF]

    def conv(u):
        k = 0
        for j, a in enumerate(astral):
            if a + j + 2 <= u:
                k = j + 1
            else:
                break
        return u - k
    return conv


def bank_slot(q, path):
    """Where one bank row's words live inside its question: (the object holding them, the field). (None, None) when
    the question or the part is not there — the apply step refuses rather than guesses."""
    if not q:
        return None, None
    seg = path.split(".")
    if len(seg) == 1 and seg[0] in ("prompt", "help", "explain"):
        return q, seg[0]
    def pick(lst, oid):
        hit = [o for o in (lst or []) if isinstance(o, dict) and o.get("id") == oid]
        return hit[0] if len(hit) == 1 else None
    if len(seg) == 2 and seg[0] in ("options", "left", "right", "who", "steps"):
        o = pick(q.get(seg[0]), seg[1])
        return (o, "text") if o is not None else (None, None)
    if len(seg) == 3 and seg[0] == "parts" and seg[2] == "label":
        o = pick(q.get("parts"), seg[1])
        return (o, "label") if o is not None else (None, None)
    if len(seg) == 4 and seg[0] == "parts" and seg[2] == "options":
        part = pick(q.get("parts"), seg[1])
        o = pick(part.get("options") if part else None, seg[3])
        return (o, "text") if o is not None else (None, None)
    return None, None


def refusal_for(row, base_row):
    """A placeholder dropped, added or renamed; a line break where the string is one line; a contact detail, colour or
    link that is no longer one; HTML that no longer closes its own tags. None when the change may be written."""
    old, new = base_row["text"], row["New text"]
    a, b = Counter(PLACEHOLDER.findall(old)), Counter(PLACEHOLDER.findall(new))
    if a != b:
        lost, gained = sorted((a - b).elements()), sorted((b - a).elements())
        return REASON_PLACEHOLDER, "; ".join(x for x in (
            ("drops " + " ".join(lost)) if lost else "", ("adds " + " ".join(gained)) if gained else "") if x) + \
            " — the wording must keep exactly %s" % (" ".join(sorted(a.elements())) or "no placeholder")
    if "\n" in new and "\n" not in old:
        return REASON_LINEBREAK, "the current wording is one line, and this string is drawn on one line"
    rule = FORMAT_RULES.get(base_row.get("kind", ""))
    if rule and not rule[0].match(new.strip()):
        return REASON_FORMAT, "this must stay %s" % rule[1]
    if "<" in old:
        sa, sb = tag_shape(old), tag_shape(new)
        if sb["unclosed"] != sa["unclosed"] or (sb["stray_close"] and not sa["stray_close"]):
            return REASON_HTML, "the HTML no longer closes its own tags (unclosed: %s)" % (", ".join(sb["unclosed"]) or "a stray closing tag")
    return None


def skills_ui_base(repo):
    """The Skills Guide's own words as import rows: stem skills-ui, path = the name in `var UI = {…}`."""
    tools = os.path.dirname(os.path.abspath(__file__))
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import export_copy_review as ecr
    return [{"key": r["Key"], "stem": "skills-ui", "path": r["Key"][3:], "text": r["Current text"], "kind": r["Kind"]}
            for r in ecr.skills_ui_rows(repo)], ecr


def write_review(plan, skipped, rows_in, out_dir, apply_hint):
    """The review, before anything is written: exactly the rows that would change, and every refusal by row."""
    L = ["# Copy import — review", "",
         "%d change%s to write; %d row%s refused or held; %d row%s with no change asked." % (
             len(plan), "" if len(plan) == 1 else "s", len(skipped), "" if len(skipped) == 1 else "s",
             rows_in, "" if rows_in == 1 else "s"), ""]
    L.append("## Changes")
    L.append("")
    for p in plan:
        L.append("- **%s** — `%s`%s" % (p["row"], p["key"], " — one key, %d places" % p["sites"] if p.get("sites", 1) > 1 else ""))
        L.append("  - now: %s" % json.dumps(p["old_text"], ensure_ascii=False))
        L.append("  - becomes: %s" % json.dumps(p["new_text"], ensure_ascii=False))
    if not plan:
        L.append("- none")
    L.append("")
    L.append("## Refused or held")
    L.append("")
    for s in skipped:
        L.append("- **%s** — `%s` — %s%s" % (s.get("row") or s["csv_file"], s["key"], s["reason"],
                                            (": " + s["detail"]) if s.get("detail") else ""))
    if not skipped:
        L.append("- none")
    L.append("")
    L.append(apply_hint)
    md = os.path.join(out_dir, "copy-import-review.md")
    open(md, "w", encoding="utf-8").write("\n".join(L) + "\n")
    with open(os.path.join(out_dir, "copy-import-review.csv"), "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["Row", "Key", "Decision", "Reason", "Now", "Becomes"])
        for p in plan:
            w.writerow([p["row"], p["key"], "change", "", p["old_text"], p["new_text"]])
        for s in skipped:
            w.writerow([s.get("row") or s["csv_file"], s["key"], "refused" if s["reason"] != REASON_BANK else "held",
                        s["reason"] + ((": " + s["detail"]) if s.get("detail") else ""), s.get("current_text_repo") or "",
                        s.get("proposed_text") or ""])
    return md


# ------------------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=os.path.join(ROOT, "repo"))
    ap.add_argument("--csv", default=os.path.join(ROOT, "csv"),
                    help="a folder of returned CSVs, or one CSV — the review pack's or the older Old/New text shape")
    ap.add_argument("--workbook", help="the review workbook (.xlsx) from tools/export_copy_review.py --pack")
    ap.add_argument("--out", default=os.path.join(ROOT, "out"))
    ap.add_argument("--skip-cites", default=os.path.join(ROOT, "skip_cites.json"))
    ap.add_argument("--apply", action="store_true",
                    help="write the changes. Without it the import writes the review — every change and every "
                         "refusal, by row — and nothing else")
    ap.add_argument("--dry-run", action="store_true", help="the review only (the default)")
    ap.add_argument("--verify-only", action="store_true",
                    help="re-run the verification over out/_import-state.json, apply nothing")
    a = ap.parse_args()

    repo, out_dir = a.repo, a.out
    os.makedirs(out_dir, exist_ok=True)
    if a.verify_only:
        return verify_only(repo, out_dir)
    ec = load_export_copy(repo)

    rows, provided = ec.collect(repo)
    sk_rows, ecr = skills_ui_base(repo)
    rows = rows + sk_rows
    provided_keys = {k for k, _ in provided}
    by_key = defaultdict(list)
    for r in rows:
        by_key[r["key"]].append(r)
    bank_cur = {r["Key"]: r for r in ecr.bank_rows(repo)}
    bank_keys = set(bank_cur)

    # Every row's text before anything is written — the baseline for "nothing else moved".
    pre_text = {}
    for r in rows:
        pre_text[(r["stem"], r["path"])] = r["text"]

    cites = set(json.load(open(a.skip_cites, encoding="utf-8"))) if os.path.exists(a.skip_cites) else set()
    csv_rows = read_review_rows(a.workbook or a.csv)
    in_keys = {r["Key"] for r in csv_rows}

    # ------------------------------------------------------------------ decide, row by row
    plan, skipped = [], []
    deletions = []

    def skip(r, reason, detail=""):
        cur = by_key.get(r["Key"])
        skipped.append(OrderedDict([
            ("key", r["Key"]), ("reason", reason), ("detail", detail),
            ("csv_file", r["_file"]), ("row", r.get("_row") or r["_file"]),
            ("old_text_csv", r["Old text"]),
            ("current_text_repo", cur[0]["text"] if cur else None),
            ("proposed_text", r["New text"]),
            ("delete", (r["Delete?"] or "").strip().lower() == "x"),
        ]))

    # A server message lives twice: the netlify/ module that sends it and the Mock's twin in app.js (CLAUDE.md
    # rule 2). Both are read before anything is decided, so a change is refused at review when the halves differ.
    srv_sites = defaultdict(list)
    if any(r["Key"].startswith("srv:") and (r["New text"] or "").strip() for r in csv_rows):
        for f in ec.server_files(repo) + [os.path.join(repo, "assets", "js", "app.js")]:
            conv = py_offsets(open(f, encoding="utf-8").read())
            for rec in scan_app(repo, f):
                if rec.get("wrapper") == "fmt" and "text" in rec:
                    srv_sites[rec["key"]].append(dict(rec, _path=f, _s=conv(rec["tStart"]), _e=conv(rec["tEnd"])))

    finals = defaultdict(set)
    for r in csv_rows:
        if (r["New text"] or "").strip():
            finals[r["Key"]].add(r["New text"])

    # Two separate counts. `matched` proves the predicate ran against real rows; `refused`
    # is how many writes it actually stopped. Reporting only the second makes a predicate that
    # never executed indistinguishable from one that executed and found nothing.
    protect_matched, protect_refused = Counter(), Counter()
    unchanged = 0
    for r in csv_rows:
        key = r["Key"]
        new = r["New text"] or ""
        cut = (r["Delete?"] or "").strip().lower() == "x"
        want = bool(new.strip()) or cut
        if key in bank_keys:
            # BC-14 — written, and the question's version raised after the write (see the apply step below)
            if not want:
                continue
            brow = bank_cur[key]
            if cut:
                skip(r, REASON_PROTECTED, "a question's wording cannot be cut here; leave its cell blank to keep it")
                continue
            if brow.get("_note") == "a resource's catalog name":
                skip(r, REASON_PROTECTED, "a resource's catalog name changes in the catalog, not here")
                continue
            if new == brow["Current text"]:
                unchanged += 1
                continue
            if len(finals.get(key, ())) > 1:
                skip(r, REASON_TWICE, "rows for this key ask for %d different wordings" % len(finals[key]))
                continue
            if r["Old text"] != brow["Current text"]:
                skip(r, REASON_STALE, "the bank's wording moved since the export: now %s"
                     % json.dumps(brow["Current text"], ensure_ascii=False))
                continue
            ref = refusal_for(r, {"text": brow["Current text"], "kind": ""})
            if ref:
                skip(r, ref[0], ref[1])
                continue
            if not any(p["key"] == key for p in plan):
                plan.append({"key": key, "stem": "compass-bank", "path": key.split(":", 1)[1], "qid": brow["_qid"],
                             "old_text": brow["Current text"], "new_text": new, "sites": 1,
                             "csv_file": r["_file"], "row": r.get("_row") or r["_file"]})
            continue
        cur = by_key.get(key)

        if cur is None:
            if want and key in provided_keys:
                protect_matched["org-authored (collect() provided)"] += 1
                protect_refused["org-authored (collect() provided)"] += 1
                skip(r, REASON_PROTECTED, "org-provided wording: it changes at its source, not here")
            elif want:
                skip(r, REASON_GONE)
            continue
        row = cur[0]

        pr = protect_reason(row, provided_keys)
        if pr:
            protect_matched[pr] += 1
            if want:
                protect_refused[pr] += 1
                skip(r, REASON_PROTECTED, pr)
            continue
        if key in cites:
            if want:
                skip(r, REASON_CITE)
            continue
        if not want:
            unchanged += 1
            continue
        if not cut and new == row["text"]:
            unchanged += 1                               # the final wording is the wording already there
            continue
        if len(finals.get(key, ())) > 1:
            skip(r, REASON_TWICE, "rows for this key ask for %d different wordings" % len(finals[key]))
            continue
        # staleness gate — applies to every row about to be touched, including the Cut
        texts = {c["text"] for c in cur}
        if len(texts) != 1 or r["Old text"] != row["text"]:
            skip(r, REASON_STALE,
                 "%d call sites disagree" % len(texts) if len(texts) != 1 else
                 "the files' wording moved since the export: now %s" % json.dumps(row["text"], ensure_ascii=False))
            continue
        if row["stem"] == "srv":
            words = {x["text"] for x in srv_sites.get(key, [])}
            if len(words) > 1:
                skip(r, REASON_STALE, "the server and the in-browser Mock word this differently (%s), so neither is "
                     "written" % " / ".join(json.dumps(w, ensure_ascii=False) for w in sorted(words)))
                continue
        if not cut:
            ref = refusal_for(r, row)
            if ref:
                skip(r, ref[0], ref[1])
                continue
        if cut:
            if row["stem"] in ("app", "index", "skills-ui", "srv"):
                skip(r, REASON_PROTECTED, "a string in the code cannot be cut here; leave its cell blank to keep it")
                continue
            deletions.append({"key": key, "stem": row["stem"], "path": row["path"],
                              "old_text": row["text"], "csv_file": r["_file"], "row": r.get("_row")})
        else:
            if any(p["key"] == key for p in plan):
                continue                                # the same key on two rows, same wording: once
            plan.append({"key": key, "stem": row["stem"], "path": row["path"],
                         "old_text": row["text"], "new_text": new,
                         "sites": len(cur), "csv_file": r["_file"], "row": r.get("_row") or r["_file"]})

    # The two named expectations of the 2,882-row round, asserted only when that round's rows are what came back.
    skipped_by_key = {s["key"]: s for s in skipped}
    assertions = []
    for k in EXPECT_STALE:
        if k not in in_keys:
            continue
        s = skipped_by_key.get(k)
        assertions.append({
            "check": "staleness gate caught %s on its own" % k,
            "pass": bool(s and s["reason"] == REASON_STALE),
            "saw": s["reason"] if s else "NOT SKIPPED",
        })
    for k in GONE:
        if k not in in_keys:
            continue
        s = skipped_by_key.get(k)
        assertions.append({
            "check": "%s recorded as %s" % (k, REASON_GONE),
            "pass": bool(s and s["reason"] == REASON_GONE),
            "saw": s["reason"] if s else "NOT SKIPPED (no change requested)",
        })
    bad = [x for x in assertions if not x["pass"]]
    if bad:
        raise SystemExit("REFUSED — expectation failed:\n" +
                         "\n".join("  %s (saw: %s)" % (x["check"], x["saw"]) for x in bad))

    if not a.apply or a.dry_run:
        md = write_review(plan, skipped, unchanged, out_dir,
                          "Nothing was written. Run again with --apply to write these %d change%s." %
                          (len(plan), "" if len(plan) == 1 else "s"))
        print("review — %d change%s, %d deletion%s, %d refused or held, %d unchanged rows  →  %s"
              % (len(plan), "" if len(plan) == 1 else "s", len(deletions), "" if len(deletions) == 1 else "s",
                 len(skipped), unchanged, md))
        for p in plan:
            print("  change  %-58s %s → %s" % (p["row"] + "  " + p["key"], json.dumps(p["old_text"], ensure_ascii=False)[:60],
                                              json.dumps(p["new_text"], ensure_ascii=False)[:60]))
        for s in skipped:
            print("  %-7s %s  %s — %s%s" % ("held" if s["reason"] == REASON_BANK else "REFUSE", s["row"], s["key"], s["reason"],
                                           (": " + s["detail"]) if s["detail"] else ""))
        print("protect predicate: matched %d rows, refused %d writes  %s"
              % (sum(protect_matched.values()), sum(protect_refused.values()), dict(protect_matched)))
        print("nothing written — run again with --apply to write the %d change%s" % (len(plan), "" if len(plan) == 1 else "s"))
        return 0

    # ----------------------------------------------------- the code: app.js and every file the scanner reads
    app_edits, applied_app, applied_files = defaultdict(list), [], Counter()
    srcs = {}
    for rel in ec.APP_SOURCES:
        fp = os.path.join(repo, "assets", "js", *rel.split("/"))
        if not os.path.exists(fp):
            continue
        srcs[rel] = open(fp, encoding="utf-8").read()
    sites = defaultdict(list)
    for rel, src in srcs.items():
        conv = py_offsets(src)
        for rec in scan_app(repo, os.path.join(repo, "assets", "js", *rel.split("/"))):
            if rec.get("wrapper") == "fmt" or "text" not in rec:
                continue
            rec = dict(rec, _file=rel, _s=conv(rec["tStart"]), _e=conv(rec["tEnd"]))
            sites[rec["key"]].append(rec)
    for p in plan:
        if p["stem"] != "app":
            continue
        recs = sites.get(p["path"], [])
        if not recs:
            raise SystemExit("REFUSED — no call site in the code for %s" % p["key"])
        for rec in recs:
            src = srcs[rec["_file"]]
            if rec["text"] != p["old_text"] or src[rec["_s"]:rec["_e"]] != rec["raw"]:
                raise SystemExit("REFUSED — %s moved under %s" % (rec["_file"], p["key"]))
            app_edits[rec["_file"]].append((rec["_s"], rec["_e"], js_literal(p["new_text"], rec["raw"][0])))
            applied_files[rec["_file"]] += 1
        applied_app.append(p)
    app_js = os.path.join(repo, "assets", "js", "app.js")
    srv_edits, srv_src = defaultdict(list), {}
    for p in plan:
        if p["stem"] != "srv":
            continue
        got = srv_sites.get(p["path"], [])
        if not any(x["_path"] != app_js for x in got):
            raise SystemExit("REFUSED — no server module sends %s" % p["key"])
        for x in got:
            src = srcs["app.js"] if x["_path"] == app_js else srv_src.setdefault(x["_path"], open(x["_path"], encoding="utf-8").read())
            if x["text"] != p["old_text"] or src[x["_s"]:x["_e"]] != x["raw"]:
                raise SystemExit("REFUSED — %s moved under %s" % (os.path.relpath(x["_path"], ROOT), p["key"]))
            lit = js_literal(p["new_text"], x["raw"][0])
            if x["_path"] == app_js:
                app_edits["app.js"].append((x["_s"], x["_e"], lit))
                applied_files["app.js (the Mock's twin)"] += 1
            else:
                srv_edits[x["_path"]].append((x["_s"], x["_e"], lit))
                applied_files[os.path.relpath(x["_path"], ROOT)] += 1
        applied_app.append(p)
    for rel, edits in app_edits.items():
        src = srcs[rel]
        for s, e, lit in sorted(edits, key=lambda t: -t[0]):
            src = src[:s] + lit + src[e:]
        open(os.path.join(repo, "assets", "js", *rel.split("/")), "w", encoding="utf-8").write(src)
    for path, edits in srv_edits.items():
        src = srv_src[path]
        for s, e, lit in sorted(edits, key=lambda t: -t[0]):
            src = src[:s] + lit + src[e:]
        open(path, "w", encoding="utf-8").write(src)

    # ------------------------------------------------- the Skills Guide's own words: `var UI = {…}`
    sk_plan = [p for p in plan if p["stem"] == "skills-ui"]
    if sk_plan:
        fp = os.path.join(repo, "assets", "js", "module-skills.js")
        src = open(fp, encoding="utf-8").read()
        m = ecr.SKILLS_UI.search(src)
        body = m.group(1)
        for p in sk_plan:
            pat = re.compile(r'(\b%s:\s*)"((?:[^"\\]|\\.)*)"' % re.escape(p["path"]))
            hits = [h for h in pat.finditer(body) if json.loads('"' + h.group(2) + '"') == p["old_text"]]
            if len(hits) != 1:
                raise SystemExit("REFUSED — module-skills.js: %d places for %s" % (len(hits), p["key"]))
            h = hits[0]
            body = body[:h.start(2) - 1] + js_literal(p["new_text"], '"') + body[h.end(2) + 1:]
        src = src[:m.start(1)] + body + src[m.end(1):]
        open(fp, "w", encoding="utf-8").write(src)
        applied_files["module-skills.js"] += len(sk_plan)

    # ------------------------------------------------------------------------- index.html
    idx_path = os.path.join(repo, "index.html")
    idx_src = open(idx_path, encoding="utf-8").read()
    spans = index_spans(idx_src)
    idx_edits, applied_idx = [], []
    for p in plan:
        if p["stem"] != "index":
            continue
        got = spans.get(p["key"], [])
        if not got:
            raise SystemExit("REFUSED — no index.html span for %s" % p["key"])
        for sp in got:
            if sp["text"] != p["old_text"]:
                raise SystemExit("REFUSED — index.html moved under %s" % p["key"])
            idx_edits.append((sp["start"], sp["end"], html_text_escape(p["new_text"])))
        applied_idx.append(p)
    for s, e, txt in sorted(idx_edits, key=lambda t: -t[0]):
        idx_src = idx_src[:s] + txt + idx_src[e:]
    if idx_edits:
        open(idx_path, "w", encoding="utf-8").write(idx_src)

    # ------------------------------------------------------------------------ module JSON
    # ------------------------------------------ Badger Compass's question bank (BC-14, his answer of 5 October 2026)
    bank_plan = [p for p in plan if p["stem"] == "compass-bank"]
    bank_runs = {}
    if bank_plan:
        bfp = os.path.join(repo, "modules", "compass-bank.json")
        bank = json.load(open(bfp, encoding="utf-8"))
        byq = {q["id"]: q for q in bank.get("questions", [])}
        for p in bank_plan:
            holder, field = bank_slot(byq.get(p["qid"]), p["path"].split(":", 1)[1])
            if holder is None or holder.get(field) != p["old_text"]:
                raise SystemExit("REFUSED — compass-bank moved under %s" % p["key"])
            holder[field] = p["new_text"]
        open(bfp, "w", encoding="utf-8").write(json.dumps(bank, ensure_ascii=False, indent=1) + "\n")
        # A NEW VERSION for every reworded question, then the server's copy of the bank. Both scripts sit beside the
        # repo they serve, so a scratch copy of the package is stamped by its own tools.
        pkg = os.path.dirname(os.path.abspath(repo))
        for name, cmd in (("stamp", ["node", os.path.join(pkg, "ops", "compass_stamp.mjs")]),
                          ("derive", ["node", os.path.join(pkg, "netlify", "lib", "derive-builtin-compass.mjs")])):
            run = subprocess.run(cmd, cwd=pkg, capture_output=True, text=True)
            bank_runs[name] = (run.stdout or "").strip() + ((" " + run.stderr.strip()) if run.returncode else "")
            if run.returncode:
                raise SystemExit("REFUSED — %s failed after the bank was written: %s" % (name, bank_runs[name]))
        after = {q["id"]: q.get("v") for q in json.load(open(bfp, encoding="utf-8")).get("questions", [])}
        bank_runs["versions"] = {p["qid"]: after.get(p["qid"]) for p in bank_plan}
        print("bank — %d row%s written; %s" % (len(bank_plan), "" if len(bank_plan) == 1 else "s", bank_runs["stamp"]))

    per_stem = defaultdict(list)
    for p in plan:
        if p["stem"] not in ("app", "index", "skills-ui", "srv", "compass-bank"):
            per_stem[p["stem"]].append(p)
    del_per_stem = defaultdict(list)
    for d in deletions:
        if d["stem"] in ("app", "index"):
            raise SystemExit("REFUSED — cut asked on a code row: %s" % d["key"])
        del_per_stem[d["stem"]].append(d)

    applied_json, json_files = [], {}
    for stem in sorted(set(per_stem) | set(del_per_stem)):
        fp = os.path.join(repo, "modules", "%s.json" % stem)
        raw = open(fp, encoding="utf-8").read()
        before = json.loads(raw)
        data = json.loads(raw)
        touched = set()

        for p in per_stem[stem]:
            segs = parse_path(p["path"])
            parent, leaf = nav(data, segs[:-1]), segs[-1]
            if parent[leaf] != p["old_text"]:
                raise SystemExit("REFUSED — %s moved under %s" % (stem, p["key"]))
            parent[leaf] = p["new_text"]
            touched.add(tuple(segs))
            applied_json.append(p)

        # Deletions last, and descending inside a list so earlier indices stay valid.
        cut_here = sorted(del_per_stem[stem],
                          key=lambda d: parse_path(d["path"]), reverse=True)
        cut_paths = []
        for d in cut_here:
            segs = parse_path(d["path"])
            parent, leaf = nav(data, segs[:-1]), segs[-1]
            if not isinstance(parent, list):
                raise SystemExit("REFUSED — cut on a non-list: %s" % d["key"])
            if parent[leaf] != d["old_text"]:
                raise SystemExit("REFUSED — %s moved under %s" % (stem, d["key"]))
            del parent[leaf]
            cut_paths.append(tuple(segs))

        ind = detect_indent(raw)
        text = json.dumps(data, ensure_ascii=False, indent=ind)
        if raw.endswith("\n"):
            text += "\n"
        open(fp, "w", encoding="utf-8").write(text)

        # The file still parses, and the ONLY differences from the original are the leaves
        # this run meant to touch. Compared on the parsed objects, not on the text.
        after = json.loads(open(fp, encoding="utf-8").read())
        diffs = set(deep_diff(before, after))
        expect = set(touched)
        for cp in cut_paths:
            # a removal shows up as a length change at the list, plus every index at or after
            expect.add(cp[:-1])
            lst_before = nav(before, list(cp[:-1]))
            for i in range(cp[-1], len(lst_before)):
                expect.add(tuple(list(cp[:-1]) + [i]))
        stray = diffs - expect
        if stray:
            raise SystemExit("REFUSED — %s changed outside the intended leaves: %s"
                             % (stem, sorted(stray)[:8]))
        json_files[stem] = {"applied": len(per_stem[stem]), "deleted": len(cut_here),
                            "indent": ind, "diff_points": len(diffs)}

    # Everything verification needs, kept on disk so `--verify-only` re-runs the SAME checks
    # over the SAME plan without re-applying anything (the mutation test depends on that).
    state = {
        "plan": plan, "deletions": deletions, "skipped": skipped,
        "pre_text": [[k[0], k[1], v] for k, v in pre_text.items()],
        "applied_app": len(applied_app), "applied_idx": len(applied_idx), "applied_files": dict(applied_files),
        "applied_json": len(applied_json), "applied_bank": len(bank_plan), "bank_runs": bank_runs,
        "protect_matched": dict(protect_matched), "protect_refused": dict(protect_refused),
        "assertions": assertions, "json_files": json_files,
    }
    with open(os.path.join(out_dir, "_import-state.json"), "w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=1)

    report = run_verification(repo, ec, state, out_dir)
    return 0 if report["ok"] else 1


def verify_only(repo, out_dir):
    ec = load_export_copy(repo)
    state = json.load(open(os.path.join(out_dir, "_import-state.json"), encoding="utf-8"))
    report = run_verification(repo, ec, state, out_dir, write=False)
    return 0 if report["ok"] else 1


def deep_diff(a, b, path=()):
    """Every point where two parsed JSON trees differ, as tuples of segments."""
    if type(a) is not type(b):
        yield path
        return
    if isinstance(a, dict):
        for k in set(a) | set(b):
            if k not in a or k not in b:
                yield path + (k,)
            else:
                yield from deep_diff(a[k], b[k], path + (k,))
    elif isinstance(a, list):
        if len(a) != len(b):
            yield path
        for i in range(min(len(a), len(b))):
            yield from deep_diff(a[i], b[i], path + (i,))
        for i in range(min(len(a), len(b)), max(len(a), len(b))):
            yield path + (i,)
    elif a != b:
        yield path


# ------------------------------------------------------------------------------- verify
def shift_for_deletions(stem, path, deletions):
    """A cut shifts every later index in the same list down by one. Follow it rather than
    calling the shift a mismatch."""
    for d in deletions:
        if d["stem"] != stem:
            continue
        dsegs = parse_path(d["path"])
        psegs = parse_path(path)
        if len(psegs) != len(dsegs) or psegs[:-1] != dsegs[:-1]:
            continue
        if isinstance(psegs[-1], int) and isinstance(dsegs[-1], int) and psegs[-1] > dsegs[-1]:
            psegs[-1] -= 1
            return render_path(psegs)
    return path


def render_path(segs):
    out = ""
    for s in segs:
        out += ("[%d]" % s) if isinstance(s, int) else (("." + s) if out else s)
    return out


def run_verification(repo, ec, state, out_dir, write=True):
    plan, deletions, skipped = state["plan"], state["deletions"], state["skipped"]
    pre_text = {(s, p): t for s, p, t in state["pre_text"]}
    protect_matched = Counter(state["protect_matched"])
    protect_refused = Counter(state["protect_refused"])
    assertions, json_files = state["assertions"], state["json_files"]
    applied_app, applied_idx = state["applied_app"], state["applied_idx"]
    applied_json = state["applied_json"]
    res, ok = OrderedDict(), True

    # (1) preview
    prev = os.path.join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html")
    os.makedirs(os.path.dirname(prev), exist_ok=True)
    p = subprocess.run([sys.executable, os.path.join(repo, "scripts", "fold_preview.py"),
                        repo, os.path.relpath(prev, ROOT)],
                       capture_output=True, text=True, cwd=ROOT)
    res["1_fold_preview"] = {"pass": p.returncode == 0,
                             "stdout": (p.stdout or p.stderr).strip().splitlines()}

    # (2) round trip: every applied row comes back as the CSV's New text
    post_rows, _ = ec.collect(repo)
    post_rows = post_rows + skills_ui_base(repo)[0]
    post_by_key = defaultdict(list)
    post_by_path = {}
    for r in post_rows:
        post_by_key[r["key"]].append(r)
        post_by_path[(r["stem"], r["path"])] = r["text"]
    # the question bank's rows (BC-14) are read back from the bank itself, by the exporter's own reader
    for r in skills_ui_base(repo)[1].bank_rows(repo, strict=False):
        post_by_path[("compass-bank", r["Key"].split(":", 1)[1])] = r["Current text"]

    matched, mismatched = 0, []
    for pl in plan:
        want_path = shift_for_deletions(pl["stem"], pl["path"], deletions)
        got = post_by_path.get((pl["stem"], want_path))
        if got == pl["new_text"]:
            matched += 1
        else:
            mismatched.append({"key": pl["key"], "path": want_path,
                               "expected": pl["new_text"], "got": got})
    res["2_round_trip"] = {"pass": not mismatched, "matched": matched,
                           "of": len(plan), "mismatched": mismatched[:20]}

    # (3) nothing else moved
    applied_paths = {(pl["stem"], pl["path"]) for pl in plan}
    cut_paths = {(d["stem"], d["path"]) for d in deletions}
    drifted = []
    for (stem, path), txt in pre_text.items():
        if (stem, path) in applied_paths or (stem, path) in cut_paths:
            continue
        want_path = shift_for_deletions(stem, path, deletions)
        got = post_by_path.get((stem, want_path))
        if got != txt:
            drifted.append({"stem": stem, "path": path, "was": txt, "now": got})
    res["3_untouched_intact"] = {"pass": not drifted,
                                 "checked": len(pre_text) - len(applied_paths) - len(cut_paths),
                                 "drifted": drifted[:20]}

    # (4) placeholders — reported, never auto-fixed. A rewriter that drops a {name} is making
    # an editorial choice this tool has no standing to reverse; it only has to be visible.
    ph = []
    for pl in plan:
        a = Counter(PLACEHOLDER.findall(pl["old_text"]))
        b = Counter(PLACEHOLDER.findall(pl["new_text"]))
        if a != b:
            ph.append({"key": pl["key"], "old": sorted(a.elements()),
                       "new": sorted(b.elements()),
                       "old_text": pl["old_text"], "new_text": pl["new_text"]})
    res["4_placeholders"] = {"pass": not ph, "advisory": True, "checked": len(plan),
                             "differing": ph}

    # (5) html shape. Two different things, kept apart: `malformed` is the new value failing to
    # close its own tags — a defect. `reshaped` is a different NUMBER of tags, which is what a
    # rewriter merging three paragraphs into two legitimately produces.
    malformed, reshaped, hchecked = [], [], 0
    for pl in plan:
        if "<" not in pl["old_text"]:
            continue
        hchecked += 1
        a, b = tag_shape(pl["old_text"]), tag_shape(pl["new_text"])
        # Several of these strings are deliberate fragments — app.js builds one <div> across
        # two literals, so the old value already carries a dangling close. The baseline is
        # therefore the OLD value's shape, not absolute well-formedness.
        if b["unclosed"] != a["unclosed"] or (b["stray_close"] and not a["stray_close"]):
            malformed.append({"key": pl["key"], "old": a, "new": b,
                              "old_text": pl["old_text"], "new_text": pl["new_text"]})
        elif a["tags"] != b["tags"] or a["depth"] != b["depth"]:
            reshaped.append({"key": pl["key"], "old": a, "new": b})
    res["5_html_shape"] = {"pass": not malformed and not reshaped, "checked": hchecked,
                           "malformed": malformed, "reshaped": reshaped,
                           "advisory": not malformed}

    # (6) app.js still parses
    files = [os.path.join(repo, "assets", "js", *rel.split("/")) for rel in ec.APP_SOURCES] + \
            [os.path.join(repo, "assets", "js", "module-skills.js")] + ec.server_files(repo)
    files = [f for f in files if os.path.exists(f)]
    p = subprocess.run(["node", "-e",
        "const a=require('acorn');for(const f of process.argv.slice(1))a.parse(require('fs').readFileSync(f,'utf8'),"
        "f.endsWith('.mjs')?{ecmaVersion:'latest',sourceType:'module'}:{ecmaVersion:2022,sourceType:'script'})",
        *files], capture_output=True, text=True, cwd=ROOT)
    res["6_acorn_parse"] = {"pass": p.returncode == 0, "checked": len(files), "stderr": p.stderr.strip()[:400]}

    # (7) every module json parses
    bad = []
    mdir = os.path.join(repo, "modules")
    for fn in sorted(os.listdir(mdir)):
        if not fn.endswith(".json"):
            continue
        try:
            json.load(open(os.path.join(mdir, fn), encoding="utf-8"))
        except Exception as e:
            bad.append({"file": fn, "error": str(e)})
    res["7_modules_parse"] = {"pass": not bad, "checked": len(os.listdir(mdir)), "bad": bad}

    # `ok` is integrity only. Steps 4 and 5 report what the rewriter chose to do to
    # placeholders and paragraph counts; those are observations to hand back, not grounds for
    # calling the transcription wrong.
    for v in res.values():
        if not v.get("advisory"):
            ok = ok and v["pass"]

    report = OrderedDict([
        ("ok", ok),
        ("applied_total", len(plan)),
        ("applied_by_file", {
            "repo/assets/js (the code, and module-skills.js)": applied_app,
            "repo/index.html": applied_idx,
            "repo/modules/*.json": applied_json,
        }),
        ("applied_per_module", json_files),
        ("deleted", deletions),
        ("skipped_total", len(skipped)),
        ("skipped_by_reason", dict(Counter(s["reason"] for s in skipped))),
        ("skipped", skipped),
        ("protect_predicate_matched", dict(protect_matched)),
        ("protect_predicate_matched_total", sum(protect_matched.values())),
        ("protect_predicate_refused", dict(protect_refused)),
        ("protect_predicate_refused_total", sum(protect_refused.values())),
        ("expectations", assertions),
        ("verification", res),
    ])
    if write:
        with open(os.path.join(out_dir, "copy-import-report.json"), "w", encoding="utf-8") as fh:
            json.dump(report, fh, ensure_ascii=False, indent=1)
            fh.write("\n")
        write_md(report, os.path.join(out_dir, "copy-import-report.md"))

    print("applied %d  (code %d, index.html %d, modules %d, question bank %d)  deleted %d  skipped %d  — places written: %s"
          % (len(plan), applied_app, applied_idx, applied_json, state.get("applied_bank", 0),
             len(deletions), len(skipped), state.get("applied_files", {})))
    if state.get("bank_runs", {}).get("versions"):
        print("  question bank          new versions, each draft until approved again: %s"
              % ", ".join("%s v%s" % kv for kv in sorted(state["bank_runs"]["versions"].items())))
    print("  protect predicate      matched %d rows, refused %d writes  %s"
          % (sum(protect_matched.values()), sum(protect_refused.values()),
             dict(protect_matched)))
    for name, v in res.items():
        tag = "pass" if v["pass"] else ("observations" if v.get("advisory") else "FAIL")
        print("  %-22s %s" % (name, tag))
        if not v["pass"]:
            print("     " + json.dumps(v, ensure_ascii=False)[:900])
    print("  integrity: %s" % ("OK" if ok else "NOT OK"))
    return report


def write_md(rep, path):
    L = []
    L.append("# Copy import — %s" % ("clean" if rep["ok"] else "NOT CLEAN"))
    L.append("")
    L.append("Applied **%d** rows, cut **%d**, skipped **%d**."
             % (rep["applied_total"], len(rep["deleted"]), rep["skipped_total"]))
    L.append("")
    L.append("## Applied, per file")
    L.append("")
    for k, v in rep["applied_by_file"].items():
        L.append("- `%s` — %d" % (k, v))
    for stem, v in sorted(rep["applied_per_module"].items()):
        L.append("  - `repo/modules/%s.json` — %d written, %d cut (indent %r)"
                 % (stem, v["applied"], v["deleted"], v["indent"]))
    L.append("")
    L.append("## Cut")
    L.append("")
    for d in rep["deleted"]:
        L.append("- `%s` (`%s` → `%s`) — removed from the list: %r"
                 % (d["key"], d["stem"], d["path"], d["old_text"]))
    if not rep["deleted"]:
        L.append("- none")
    L.append("")
    L.append("## Protect predicate")
    L.append("")
    L.append("Writes refused by the protect predicate: **%d**. The predicate matched **%d** "
             "CSV rows in all — %s — so it demonstrably ran; none of those rows asked for a "
             "change, which is why the refusal count is zero rather than the check being "
             "absent." % (rep["protect_predicate_refused_total"],
                          rep["protect_predicate_matched_total"],
                          ", ".join("%s %d" % (k, v)
                                    for k, v in sorted(rep["protect_predicate_matched"].items()))
                          or "no categories"))
    L.append("")
    L.append("## Skipped")
    L.append("")
    for reason, n in sorted(rep["skipped_by_reason"].items()):
        L.append("### %s — %d" % (reason, n))
        L.append("")
        for s in rep["skipped"]:
            if s["reason"] != reason:
                continue
            L.append("- `%s`%s" % (s["key"], (" — " + s["detail"]) if s["detail"] else ""))
            L.append("  - old (CSV): %r" % s["old_text_csv"])
            if s["current_text_repo"] is not None and s["current_text_repo"] != s["old_text_csv"]:
                L.append("  - current (repo): %r" % s["current_text_repo"])
            L.append("  - proposed: %r%s" % (s["proposed_text"], "  [CUT]" if s["delete"] else ""))
        L.append("")
    L.append("## Verification")
    L.append("")
    for name, v in rep["verification"].items():
        tag = "pass" if v["pass"] else ("observations, not a failure" if v.get("advisory")
                                        else "FAIL")
        L.append("- **%s** — %s" % (name, tag))
    L.append("")
    ph = rep["verification"]["4_placeholders"]["differing"]
    if ph:
        L.append("### Placeholder tokens that changed (reported, not fixed)")
        L.append("")
        for x in ph:
            L.append("- `%s` — %s -> %s" % (x["key"], x["old"], x["new"]))
            L.append("  - old: %r" % x["old_text"])
            L.append("  - new: %r" % x["new_text"])
        L.append("")
    h = rep["verification"]["5_html_shape"]
    if h["malformed"]:
        L.append("### HTML that does not close its own tags (defects)")
        L.append("")
        for x in h["malformed"]:
            L.append("- `%s` — unclosed %s stray_close=%s"
                     % (x["key"], x["new"]["unclosed"], x["new"]["stray_close"]))
        L.append("")
    if h["reshaped"]:
        L.append("### HTML whose tag counts changed (well-formed, reported)")
        L.append("")
        for x in h["reshaped"]:
            L.append("- `%s` — %s (depth %d) -> %s (depth %d)"
                     % (x["key"], x["old"]["tags"], x["old"]["depth"],
                        x["new"]["tags"], x["new"]["depth"]))
        L.append("")
    open(path, "w", encoding="utf-8").write("\n".join(L) + "\n")


if __name__ == "__main__":
    sys.exit(main())
