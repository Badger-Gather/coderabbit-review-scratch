#!/usr/bin/env python3
"""training_sheet.py — a training track as one read-only sheet, showing what members SEE.

    python3 tools/training_sheet.py --repo repo --track compliance \
        --overrides "$HOME/ph/live-overrides.json" --out "Compliance training text.csv"

One row per string a member can read on the track, in reading order. Four columns:
    Where · Part · Text · Edited on the site
"Edited on the site" is "yes" where a director's live edit (the kv `overrides` text bucket, or a
`quizov` quiz) replaced the shipped text, so the row shows the LIVE wording and the file's wording
is not what members see. The shipped file is the floor; the override is the fact.

--overrides is a JSON dump {"text": {key: html}, "quizov": {"<track>:<module>": [...]}} taken from
the production database (see the intranet-shipped-file-vs-live-override memory for the one-liner).
Without it the sheet is the shipped file, and the column stays blank — say so when delivering.

Not in the sheet, on purpose: fields the site no longer renders (`minutes`, `outcome`, `standard`,
`standardTitle`, `sittingsNote`, `modsTitle`, `modsText`, `quizTitle`, `ackNote`, `inPersonNote`,
`inPersonCount`), a figure's `brief` (edit mode only), colours, photos, ids, modes, `unfinished`.

THIS FILE HAS ITS OWN HTML-TO-READING-TEXT CONVERTER, a second copy of the idea in
tools/phishing_sheet.py. Deliberate: the phishing sheet already delivered to Nicholas pins that
converter's exact output (its importer refuses a row whose Current text no longer matches), so it
cannot change; this one is a parser that also handles nested lists, tables and links without an
href, which the compliance deck needs. Fold the two the day the phishing sheet is back and applied.
"""
import argparse
import csv
import json
import os
import re
import sys
from html.parser import HTMLParser

COLUMNS = ["Where", "Part", "Text", "Edited on the site"]
LETTERS = "ABCDEFGH"
UNRENDERED = {"minutes", "outcome", "standard", "standardTitle", "sittingsNote", "modsTitle",
              "modsText", "quizTitle", "ackNote", "inPersonNote", "inPersonCount"}

# ------------------------------------------------------------------ app.js fieldSlug(), ported
def field_slug(text):
    t = "" if text is None else str(text)
    s = re.sub(r"<[^>]*>", " ", t).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    s = re.sub(r"^-+|-+$", "", s)[:32]
    s = re.sub(r"-+$", "", s)
    h = 5381
    for ch in t:
        h = (((h * 33) & 0xFFFFFFFF) ^ ord(ch)) & 0xFFFFFFFF
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    b = ""
    n = h
    while n:
        b = digits[n % 36] + b
        n //= 36
    return (s or "x") + "-" + (b or "0")[:4]

def row_slug(row):
    if isinstance(row, dict) and row.get("id") not in (None, ""):
        return str(row["id"])
    return field_slug(row if isinstance(row, str) else (row.get("text") or row.get("label") or row.get("q") or ""))

# ------------------------------------------------------------------ HTML -> reading text
class _Reader(HTMLParser):
    """Blocks come out as a list; the caller joins them. Lists nest with two-space indents,
    a quote prefixes "> ", a table with one header row and one body row reads column by column."""
    BLOCK = {"p", "h1", "h2", "h3", "h4", "li", "div"}
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []      # (text, kind)  kind: "p" | "li" | "quote"
        self.buf = ""
        self.depth = 0        # list nesting
        self.quote = 0
        self.href = None
        self.a_text = ""
        self.table = None     # {"rows": [[cell_blocks...]], "cell": None, "row": None, "head": bool}
    # -- helpers
    def flush(self, kind="p"):
        t = self.buf.strip("\n")
        t = re.sub(r"[ \t]+\n", "\n", t).strip()
        self.buf = ""
        if not t:
            return
        if self.table is not None and self.table["cell"] is not None:
            self.table["cell"].append(t)
            return
        if kind == "li":
            t = "  " * (max(self.depth, 1) - 1) + "- " + t
        if self.quote:
            t = "\n".join(("> " + ln) if ln.strip() else ">" for ln in t.split("\n"))
        self.blocks.append((t, kind))
    # -- tags
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "br":
            self.buf += "\n"
        elif tag == "a":
            self.href = a.get("href")
            self.a_text = ""
        elif tag in ("ul", "ol"):
            self.flush("li" if self.depth > 0 else "p")   # a list opening inside an item ends that item's own words
            self.depth += 1
        elif tag == "li":
            self.flush()
        elif tag == "blockquote":
            self.flush()
            self.quote += 1
        elif tag == "table":
            self.flush()
            self.table = {"rows": [], "row": None, "cell": None, "heads": []}
        elif tag == "tr":
            self.table["row"] = []
            self.table["heads"].append(False)
        elif tag in ("td", "th"):
            self.table["cell"] = []
            if tag == "th":
                self.table["heads"][-1] = True
        elif tag in self.BLOCK:
            self.flush()
    def handle_endtag(self, tag):
        if tag == "a":
            text = self.a_text
            if self.href and not (self.href.lower().startswith("mailto:") and self.href[7:] == text.strip()) \
               and text.strip() != self.href:
                self.buf += " (" + self.href + ")"
            self.href = None
        elif tag in ("ul", "ol"):
            self.flush("li")
            self.depth -= 1
        elif tag == "li":
            self.flush("li")
        elif tag == "blockquote":
            self.flush()
            self.quote -= 1
        elif tag in ("td", "th"):
            self.flush()
            self.table["row"].append(self.table["cell"])
            self.table["cell"] = None
        elif tag == "tr":
            self.table["rows"].append(self.table["row"])
            self.table["row"] = None
        elif tag == "table":
            t = self.table
            self.table = None
            rows = t["rows"]
            if len(rows) == 2 and t["heads"][0] and not t["heads"][1] and len(rows[0]) == len(rows[1]):
                for head, body in zip(rows[0], rows[1]):
                    self.blocks.append((" — ".join(head), "p"))
                    self.blocks.append(("\n".join("- " + x for x in body), "li"))
            else:
                for r in rows:
                    self.blocks.append((" | ".join(" / ".join(c) for c in r), "p"))
        elif tag in self.BLOCK:
            self.flush("li" if (tag == "li") else "p")
    def handle_data(self, data):
        data = data.replace("\r", "")
        if self.href is not None:
            self.a_text += data
        self.buf += data

def html_to_text(h):
    r = _Reader()
    r.feed(h)
    r.close()
    r.flush()
    out = ""
    prev = None
    for text, kind in r.blocks:
        if out == "":
            out = text
        elif kind == "li" and prev == "li":
            out += "\n" + text
        else:
            out += "\n\n" + text
        prev = kind
    return out

def words_of_html(h):
    s = re.sub(r"<a\s[^>]*href=\"([^\"]*)\"[^>]*>(.*?)</a>",
               lambda m: m.group(2) if (m.group(1).lower().startswith("mailto:") and m.group(1)[7:] == re.sub(r"<[^>]+>", "", m.group(2)).strip()) or re.sub(r"<[^>]+>", "", m.group(2)).strip() == m.group(1) else m.group(2) + " (" + m.group(1) + ")",
               h, flags=re.I | re.S)
    s = re.sub(r"</?(strong|b|em|i|code|span|a)(\s[^>]*)?>", "", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    import html as htmlmod
    return re.sub(r"\s+", " ", htmlmod.unescape(s)).strip()

def words_of_text(t):
    t = re.sub(r"(?m)^\s*> ?", "", t)
    t = re.sub(r"(?m)^\s*- ", "", t)
    t = t.replace(" — ", " ").replace(" | ", " ").replace(" / ", " ")
    return re.sub(r"\s+", " ", t).strip()

def words_equal(h, t):
    a, b = words_of_html(h), words_of_text(t)
    # the table renderer joins header paragraphs with " — " which words_of_text drops; compare on tokens
    if a.split() == b.split() or re.sub(r"[—|/]", "", a).split() == re.sub(r"[—|/]", "", b).split():
        return True
    # a table is read column by column, so its words change ORDER and nothing else
    return "<table" in h and sorted(re.sub(r"[—|/]", "", a).split()) == sorted(re.sub(r"[—|/]", "", b).split())

# ------------------------------------------------------------------ the walk
def load(repo, track):
    with open(os.path.join(repo, "modules", track + ".json"), encoding="utf-8") as f:
        return json.load(f)

def build_rows(d, track, ov):
    """Rows in reading order with the live text applied. Returns (rows, applied_keys, unresolved)."""
    text_ov = (ov or {}).get("text", {}) or {}
    quiz_ov = (ov or {}).get("quizov", {}) or {}
    used = set()
    unresolved = []
    R = []
    def add(where, part, val, kind="text", key=None):
        """key = the site's edit key for this string, so a live edit can land on it."""
        live = val
        edited = ""
        if key and key in text_ov:
            live = text_ov[key]
            used.add(key)
            edited = "yes"
        shown = html_to_text(live) if (kind == "html" or (edited and "<" in str(live))) else live
        if kind == "html" and not words_equal(live, shown):
            raise SystemExit("reading form lost words on " + (key or part))
        R.append([where, part, shown, edited])
    T = "track:" + track + ":"
    page = "Training page"
    add(page, "Title", d.get("title", ""), key=T + "title")
    add(page, "Subtitle", d.get("subtitle", ""), key=T + "subtitle")
    add(page, "Purpose card heading", d.get("purposeTitle", ""), key=T + "purposeTitle")
    add(page, "Purpose card text", d.get("purposeHtml", ""), "html", key=T + "purposeHtml")
    if d.get("source"):
        add(page, "Source line under the purpose card", d.get("source", ""), key=T + "source")
    add("Every module's Quick Check", "Note under the heading", d.get("quizNote", ""), key=T + "quizNote")
    add("Every module's Quick Check", "Message when all answers are right", d.get("quizPassNote", ""), key=T + "quizPassNote")
    add("Every module's Quick Check", "Message when an answer is wrong", d.get("quizRetry", ""), key=T + "quizRetry")
    add("Acknowledgement card", "Heading", d.get("ackTitle", ""), key=T + "ackTitle")
    add("Acknowledgement card", "Text", d.get("ackHtml", ""), "html", key=T + "ackHtml")
    add("Acknowledgement card", "Button", d.get("ackButton", ""), key=T + "ackButton")
    for mi, mod in enumerate(d.get("modules", [])):
        mw = f"Module {mi + 1} · {mod.get('title', '')}"
        MK = "track:mod:" + mod["id"] + ":"
        add(mw, "Module title", mod.get("title", ""), key=MK + "title")
        add(mw, "Module blurb (on its card)", mod.get("blurb", ""), key=MK + "blurb")
        sections = mod.get("sections", [])
        for si, sec in enumerate(sections):
            sw = f"Module {mi + 1} · Step {si + 1} · {sec.get('title', '')}"
            SK = "track:sec:" + mod["id"] + ":" + sec["id"] + ":"
            add(sw, "Step title", sec.get("title", ""), key=SK + "title")
            kind = sec.get("kind")
            if kind == "sort":
                add(sw, "Instruction line", sec.get("intro", ""), key=SK + "intro")
                buckets = sec.get("buckets", []) or []
                labels = {}
                for bi, b in enumerate(buckets):
                    labels[b["id"]] = b.get("label", "").rstrip(":")
                    add(sw, f"Category {bi + 1}", b.get("label", "").rstrip(":"), key=SK + "bucket:" + row_slug(b) + ":label")
                for pi, p in enumerate(sec.get("pairs", []) or []):
                    add(sw, f"Item {pi + 1}", p.get("text", ""), key=SK + "pair:" + row_slug(p) + ":text")
                    add(sw, f"Item {pi + 1} belongs under", labels.get(p.get("bucket"), p.get("bucket", "")))
                add(sw, "Source note", sec.get("sourceNote", ""), key=SK + "sourceNote")
            elif kind == "mail":
                mm = sec.get("mail", {})
                add(sw, "Line above the message", sec.get("intro", ""), key=SK + "intro")
                for part, fld in (("Folder", "folder"), ("Sent", "when"), ("From (name shown)", "fromName"),
                                  ("From (address behind the name)", "fromAddress"), ("Reply-to", "replyTo"),
                                  ("To", "to"), ("Cc", "cc"), ("Subject", "subject"), ("Thread note", "threadNote")):
                    add(sw, part, mm.get(fld, ""), key=SK + fld)
                add(sw, "Message body", mm.get("bodyHtml", ""), "html", key=SK + "body")
                for li, l in enumerate(mm.get("links", []) or []):
                    add(sw, f"Link {li + 1} words", l.get("text", ""))
                    add(sw, f"Link {li + 1} goes to", l.get("target", ""))
                    add(sw, f"Link {li + 1} note (shown when pressed)", l.get("note", ""))
                for part, fld in (("Button that opens the sender details", "expandLabel"),
                                  ("Button that closes the sender details", "collapseLabel"),
                                  ("Note before the details are opened", "lockNote"),
                                  ("Note after the details are opened", "lookedNote"), ("Question", "question")):
                    add(sw, part, sec.get(fld, ""), key=SK + fld)
                opts = sec.get("options", []) or []
                for oi, o in enumerate(opts):
                    add(sw, f"Option {LETTERS[oi]}", o, key=SK + "option:" + field_slug(o))
                add(sw, "Correct answer", LETTERS[int(sec.get("answer", 0))])
                add(sw, "Why the correct answer is right", sec.get("why", ""), key=SK + "why")
                ww = sec.get("whyWrong", []) or []
                if isinstance(ww, str):
                    add(sw, "Feedback for any wrong answer", ww, key=SK + "whyWrong")
                else:
                    for oi in range(len(opts)):
                        if oi < len(ww) and ww[oi]:
                            add(sw, f"Why {LETTERS[oi]} is wrong", ww[oi], key=SK + "whyWrong:" + field_slug(opts[oi]))
                add(sw, "Source note under the feedback", sec.get("src", ""), key=SK + "src")
            else:
                add(sw, "Body", sec.get("html", ""), "html", key=SK + "html")
                fig = sec.get("fig")
                if isinstance(fig, dict) and fig.get("src"):
                    add(sw, "Picture caption", fig.get("caption", ""), key=SK + "fig:cap")
                    add(sw, "Picture description (read aloud by a screen reader)", fig.get("alt", ""))
            for ci, c in enumerate(sec.get("cites", []) or []):
                add(sw, f"Source link {ci + 1} words", c.get("label", ""))
                add(sw, f"Source link {ci + 1} address", c.get("url", ""))
        # the quick check: a director's saved quiz replaces the file's, whole
        qkey = track + ":" + mod["id"]
        quiz = mod.get("quiz", []) or []
        quiz_edited = ""
        if quiz_ov.get(qkey):
            quiz = quiz_ov[qkey]
            quiz_edited = "yes"
            used.add("quizov:" + qkey)
        QK = "track:sec:" + mod["id"] + ":quiz:"
        shipped = {q.get("id"): q for q in (mod.get("quiz", []) or [])}
        for qi, q in enumerate(quiz):
            qw = f"Module {mi + 1} · Quick Check · Question {qi + 1}"
            qs = QK + "q:" + field_slug(q.get("q", "")) + ":"
            base = shipped.get(q.get("id"), {})
            def addq(part, val, key=None, cmp=None):
                before = len(R)
                add(qw, part, val, key=key)
                if quiz_edited and R[-1][3] == "" and (cmp is None or cmp != val):
                    R[-1][3] = "yes"
            addq("Question", q.get("q", ""), key=qs + "q", cmp=base.get("q"))
            opts = q.get("options", []) or []
            bopts = base.get("options", []) or []
            for oi, o in enumerate(opts):
                addq(f"Option {LETTERS[oi]}", o, key=qs + "option:" + field_slug(o), cmp=(bopts[oi] if oi < len(bopts) else None))
            addq("Correct answer", LETTERS[int(q.get("answer", 0))], cmp=(LETTERS[int(base.get("answer", 0))] if base else None))
            addq("Why the correct answer is right", q.get("why", ""), key=qs + "why", cmp=base.get("why"))
            ww = q.get("whyWrong", []) or []
            bww = base.get("whyWrong", []) or []
            if isinstance(ww, str):
                addq("Feedback for any wrong answer", ww, key=qs + "whyWrong", cmp=(bww if isinstance(bww, str) else None))
            else:
                for oi in range(len(opts)):
                    if oi < len(ww) and ww[oi]:
                        addq(f"Why {LETTERS[oi]} is wrong", ww[oi], key=qs + "whyWrong:" + field_slug(opts[oi]),
                             cmp=(bww[oi] if (isinstance(bww, list) and oi < len(bww)) else None))
            addq("Source note under the feedback", q.get("src", ""), key=qs + "src", cmp=base.get("src"))
        for ri, r in enumerate(mod.get("related", []) or []):
            add(f"Module {mi + 1} · Related and policies", f"Link {ri + 1} words", r[1])
        for ci, c in enumerate(mod.get("cites", []) or []):
            add(f"Module {mi + 1} · Sources", f"Source link {ci + 1} words", c.get("label", ""))
            add(f"Module {mi + 1} · Sources", f"Source link {ci + 1} address", c.get("url", ""))
    # live edits that name this track but landed on no row
    mod_ids = {m["id"] for m in d.get("modules", [])}
    for k in text_ov:
        if k in used:
            continue
        m = re.match(r"^track:(sec|mod):([^:]+):", k)
        if (m and m.group(2) in mod_ids) or k.startswith(T) or ("/" + track + "/" in k):
            unresolved.append((k, text_ov[k]))
    return R, sorted(used), unresolved

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="repo")
    ap.add_argument("--track", required=True)
    ap.add_argument("--overrides", default=None, help="JSON dump of the live kv text overrides and quizov")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    d = load(a.repo, a.track)
    ov = None
    if a.overrides:
        with open(a.overrides, encoding="utf-8") as f:
            ov = json.load(f)
    rows, used, unresolved = build_rows(d, a.track, ov)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        w.writerows(rows)
    print(f"wrote {a.out} — {len(rows)} rows, {sum(1 for r in rows if r[3])} showing a live edit")
    print("live edits applied:", len(used))
    for k in used:
        print("  ", k)
    print("live edits naming this track that landed on NO row:", len(unresolved))
    for k, v in unresolved:
        print("  ", k, "=>", str(v)[:100].replace("\n", " "))

if __name__ == "__main__":
    main()
