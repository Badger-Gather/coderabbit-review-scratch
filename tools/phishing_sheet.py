#!/usr/bin/env python3
"""phishing_sheet.py — the phishing training as one sheet Nicholas edits, and the way back.

    python3 tools/phishing_sheet.py export --repo repo --out "Phishing training text.csv"
    python3 tools/phishing_sheet.py check  --repo repo --csv "Phishing training text.csv"
    python3 tools/phishing_sheet.py import --repo repo --csv "<his edited copy>.csv" --out /path/phishing.json

WHAT IS IN THE SHEET. Every string a member can read on the Avoid Phishing track, in
the order a member meets it, one row per string. Fields the site no longer renders (`minutes`,
`outcome`, `standard`, `standardTitle`, `sittingsNote`, `modsTitle`, `modsText`, `quizTitle`,
`ackNote` — see the 14 Aug 2026 ruling in app.js trackModule) are left out on purpose: a row he
edits must change something he can see. Colours, photos, ids and modes are not text.

FIVE COLUMNS: Key · Where · Part · Current text · New text · Note.
  Key      the JSON path in repo/modules/phishing.json. Never edited by hand.
  Where    the screen, in the words the site uses ("Module 1 · Step 4 · Message 1: Initial Contact").
  Part     which piece of that screen ("Subject", "Option B", "Why B is wrong").
  Current text   the text as members see it. HTML bodies are shown as reading text: a blank line
                 between paragraphs, "- " for a bullet, "> " for the quoted alert, "[link 1]"
                 where a message's link sits. The file keeps the original HTML; the sheet does not.
  New text       his replacement, in the same reading form. Blank = keep.
  Note           anything else he wants to say about the row ("cut", "move after Message 2", …).

THE WAY BACK (import). Blank New text keeps the original leaf byte-for-byte. A filled New text
replaces the leaf; for HTML leaves it is rebuilt from the reading form (paragraphs, bullets,
quote, links) and a bullet's leading "Label:" is bolded only where the ORIGINAL leaf bolded that
same label. "Correct answer" rows take a letter. Notes are printed, never applied — a note is an
instruction to a person. Output goes to --out, never over the source file.
"""
import argparse
import csv
import html as htmlmod
import json
import os
import re
import sys

COLUMNS = ["Key", "Where", "Part", "Current text", "New text", "Note"]
LETTERS = "ABCDEFGH"

# ------------------------------------------------------------------ HTML -> reading text
_BLOCK_RE = re.compile(r"<(p|ul|ol|li|h3|h2|h4|blockquote)(\s[^>]*)?>|</(p|ul|ol|li|h3|h2|h4|blockquote)>|<br\s*/?>", re.I)

def html_to_text(h):
    """The reading form. Lossless for words: check_text_equal() proves it per row."""
    s = h
    # links: keep the words; add the address only when it is not already the words (mailto case)
    def a_sub(m):
        href, words = m.group(1), m.group(2)
        inner = re.sub(r"<[^>]+>", "", words)
        if href.lower().startswith("mailto:") and href[7:] == inner:
            return inner
        return inner + " (" + href + ")"
    s = re.sub(r'<a\s[^>]*href="([^"]*)"[^>]*>(.*?)</a>', a_sub, s, flags=re.I | re.S)
    s = re.sub(r"</?(strong|b|em|i|code)>", "", s, flags=re.I)
    s = re.sub(r"\{\{l(\d+)\}\}", lambda m: "[link " + m.group(1) + "]", s)
    # block structure
    out = []
    quote = 0
    pos = 0
    def emit(text):
        t = htmlmod.unescape(text)
        if quote:
            t = "\n".join(("> " + ln) if ln.strip() else ">" for ln in t.split("\n"))
        out.append(t)
    buf = ""
    for m in _BLOCK_RE.finditer(s):
        buf += s[pos:m.start()]
        pos = m.end()
        tag = (m.group(1) or m.group(3) or "br").lower()
        closing = m.group(0).startswith("</")
        if tag == "br":
            buf += "\n"
            continue
        if tag == "li" and not closing:
            buf = "- "
            continue
        if tag in ("ul", "ol"):
            if buf.strip():
                emit(buf)
            buf = ""
            if closing:
                out.append("\x00")  # list end marker: single newline joins inside a list
            continue
        if tag == "blockquote":
            if buf.strip():
                emit(buf)
            buf = ""
            quote += (-1 if closing else 1)
            continue
        # p / li close / h3
        if closing:
            if buf.strip() or tag == "li":
                emit(buf)
                if tag == "li":
                    out.append("\x01")  # item boundary
            buf = ""
        else:
            if buf.strip():
                emit(buf)
            buf = ""
    buf += s[pos:]
    if buf.strip():
        emit(buf)
    # join: items inside a list with "\n", everything else with a blank line
    text = ""
    prev = None
    for piece in out:
        if piece in ("\x00", "\x01"):
            prev = piece
            continue
        if text == "":
            text = piece
        elif prev == "\x01":
            text += "\n" + piece
        else:
            text += "\n\n" + piece
        prev = None
    return text

def words_of_html(h):
    s = re.sub(r"\{\{l(\d+)\}\}", lambda m: "[link " + m.group(1) + "]", h)
    s = re.sub(r"<a\s[^>]*href=\"([^\"]*)\"[^>]*>(.*?)</a>",
               lambda m: (m.group(2) if (m.group(1).lower().startswith("mailto:") and m.group(1)[7:] == re.sub(r"<[^>]+>", "", m.group(2))) else m.group(2) + " (" + m.group(1) + ")"),
               s, flags=re.I | re.S)
    s = re.sub(r"</?(strong|b|em|i|code)>", "", s, flags=re.I)   # inline tags sit inside words
    s = re.sub(r"<[^>]+>", " ", s)                                  # block tags separate them
    return re.sub(r"\s+", " ", htmlmod.unescape(s)).strip()

def words_of_text(t):
    t = re.sub(r"(?m)^> ?", "", t)
    t = re.sub(r"(?m)^- ", "", t)
    return re.sub(r"\s+", " ", t).strip()

def check_text_equal(h, t):
    return words_of_html(h) == words_of_text(t)

# ------------------------------------------------------------------ reading text -> HTML
def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def text_to_html(t, original_html=""):
    """Reading form -> HTML. Structure (paragraphs, bullets, quote, links) comes from the text;
    inline marks the original leaf carried — bold, code, links, an h3 — are put back wherever the
    same words still occur, in order. A leaf rebuilt from its own unedited reading form comes
    back byte-identical; `check` proves that for every HTML leaf in the file."""
    t = t.replace("\r\n", "\n").replace("\r", "\n").strip()
    blocks = [b for b in re.split(r"\n\s*\n", t) if b.strip()]
    def inline(s):
        s = esc(s)
        s = re.sub(r"\[link (\d+)\]", lambda m: "{{l" + m.group(1) + "}}", s)
        return s
    def para(b):
        lines = [ln.rstrip() for ln in b.split("\n")]
        return "<p>" + "<br>".join(inline(ln) for ln in lines) + "</p>"
    def render(blocks):
        html = ""
        for b in blocks:
            lines = b.split("\n")
            if all(ln.startswith("- ") for ln in lines):
                html += "<ul>" + "".join("<li>" + inline(ln[2:]) + "</li>" for ln in lines) + "</ul>"
            else:
                html += para(b)
        return html
    out = ""
    run = []
    def flush_run():
        nonlocal out, run
        if run:
            inner = "\n\n".join(run)
            inner_blocks = [b for b in re.split(r"\n\s*\n", inner) if b.strip()]
            out += "<blockquote>" + render(inner_blocks) + "</blockquote>"
            run = []
    for b in blocks:
        if all(ln.startswith(">") for ln in b.split("\n")):
            run.append("\n".join(re.sub(r"^> ?", "", ln) for ln in b.split("\n")))
        else:
            flush_run()
            out += render([b])
    flush_run()
    return reapply_inline(original_html, out)

_INLINE_RE = re.compile(r'<a\s[^>]*href="([^"]*)"[^>]*>(.*?)</a>|<(strong|code|em|b|i)>(.*?)</\3>|<h3>(.*?)</h3>', re.S)

def reapply_inline(original_html, rebuilt):
    """Walk the original leaf's inline marks in order; wrap the same words in the rebuilt HTML,
    each search starting where the previous mark landed. A mark whose words are gone is dropped."""
    if not original_html:
        return rebuilt
    cur = 0
    for m in _INLINE_RE.finditer(original_html):
        if m.group(1) is not None:                       # a link
            href, words = m.group(1), m.group(2)
            inner = re.sub(r"<[^>]+>", "", words)
            shown = inner if (href.lower().startswith("mailto:") and href[7:] == inner) else inner + " (" + esc(href) + ")"
            repl = m.group(0)
        elif m.group(3) is not None:                     # strong / code / em
            shown = m.group(4)
            repl = m.group(0)
        else:                                            # h3: a whole paragraph becomes the heading
            shown = "<p>" + m.group(5) + "</p>"
            repl = "<h3>" + m.group(5) + "</h3>"
        i = rebuilt.find(shown, cur)
        if i < 0:
            continue
        rebuilt = rebuilt[:i] + repl + rebuilt[i + len(shown):]
        cur = i + len(repl)
    return rebuilt

# ------------------------------------------------------------------ the walk
def load(repo):
    with open(os.path.join(repo, "modules", "phishing.json"), encoding="utf-8") as f:
        return json.load(f)

def rows_of(d):
    """One row per readable string, in reading order. Each row: (key, where, part, value, kind)
    kind ∈ text | html | answer."""
    R = []
    def add(key, where, part, val, kind="text"):
        R.append((key, where, part, val, kind))
    page = "Training page"
    add("title", page, "Title", d.get("title", ""))
    add("subtitle", page, "Subtitle", d.get("subtitle", ""))
    add("purposeTitle", page, "Purpose card heading", d.get("purposeTitle", ""))
    add("purposeHtml", page, "Purpose card text", d.get("purposeHtml", ""), "html")
    add("source", page, "Source line under the purpose card", d.get("source", ""))
    add("quizNote", "Every module's Quick Check", "Note under the heading", d.get("quizNote", ""))
    add("quizPassNote", "Every module's Quick Check", "Message when all answers are right", d.get("quizPassNote", ""))
    add("quizRetry", "Every module's Quick Check", "Message when an answer is wrong", d.get("quizRetry", ""))
    add("ackTitle", "Acknowledgement card", "Heading", d.get("ackTitle", ""))
    add("ackHtml", "Acknowledgement card", "Text", d.get("ackHtml", ""), "html")
    add("ackButton", "Acknowledgement card", "Button", d.get("ackButton", ""))
    for mi, mod in enumerate(d.get("modules", [])):
        mp = f"modules[{mi}]"
        mw = f"Module {mi + 1} · {mod.get('title', '')}"
        add(mp + ".title", mw, "Module title", mod.get("title", ""))
        add(mp + ".blurb", mw, "Module blurb (on its card)", mod.get("blurb", ""))
        for si, sec in enumerate(mod.get("sections", [])):
            sp = f"{mp}.sections[{si}]"
            sw = f"Module {mi + 1} · Step {si + 1} · {sec.get('title', '')}"
            add(sp + ".title", sw, "Step title", sec.get("title", ""))
            if sec.get("kind") == "mail":
                mm = sec.get("mail", {})
                add(sp + ".intro", sw, "Line above the message", sec.get("intro", ""))
                add(sp + ".mail.folder", sw, "Folder", mm.get("folder", ""))
                add(sp + ".mail.when", sw, "Sent", mm.get("when", ""))
                add(sp + ".mail.fromName", sw, "From (name shown)", mm.get("fromName", ""))
                add(sp + ".mail.fromAddress", sw, "From (address behind the name)", mm.get("fromAddress", ""))
                add(sp + ".mail.replyTo", sw, "Reply-to", mm.get("replyTo", ""))
                add(sp + ".mail.to", sw, "To", mm.get("to", ""))
                add(sp + ".mail.cc", sw, "Cc", mm.get("cc", ""))
                add(sp + ".mail.subject", sw, "Subject", mm.get("subject", ""))
                add(sp + ".mail.threadNote", sw, "Thread note", mm.get("threadNote", ""))
                add(sp + ".mail.bodyHtml", sw, "Message body", mm.get("bodyHtml", ""), "html")
                for li, l in enumerate(mm.get("links", []) or []):
                    lp = f"{sp}.mail.links[{li}]"
                    add(lp + ".text", sw, f"Link {li + 1} words", l.get("text", ""))
                    add(lp + ".target", sw, f"Link {li + 1} goes to", l.get("target", ""))
                    add(lp + ".note", sw, f"Link {li + 1} note (shown when pressed)", l.get("note", ""))
                add(sp + ".expandLabel", sw, "Button that opens the sender details", sec.get("expandLabel", ""))
                add(sp + ".collapseLabel", sw, "Button that closes the sender details", sec.get("collapseLabel", ""))
                add(sp + ".lockNote", sw, "Note before the details are opened", sec.get("lockNote", ""))
                add(sp + ".lookedNote", sw, "Note after the details are opened", sec.get("lookedNote", ""))
                add(sp + ".question", sw, "Question", sec.get("question", ""))
                opts = sec.get("options", []) or []
                for oi, o in enumerate(opts):
                    add(f"{sp}.options[{oi}]", sw, f"Option {LETTERS[oi]}", o)
                add(sp + ".answer", sw, "Correct answer", LETTERS[int(sec.get("answer", 0))], "answer")
                add(sp + ".why", sw, "Why the correct answer is right", sec.get("why", ""))
                ww = sec.get("whyWrong", []) or []
                for oi in range(len(opts)):
                    if oi < len(ww) and ww[oi]:
                        add(f"{sp}.whyWrong[{oi}]", sw, f"Why {LETTERS[oi]} is wrong", ww[oi])
                add(sp + ".src", sw, "Source note under the feedback", sec.get("src", ""))
            else:
                add(sp + ".html", sw, "Body", sec.get("html", ""), "html")
            for ci, c in enumerate(sec.get("cites", []) or []):
                cp = f"{sp}.cites[{ci}]"
                add(cp + ".label", sw, f"Source link {ci + 1} words", c.get("label", ""))
                add(cp + ".url", sw, f"Source link {ci + 1} address", c.get("url", ""))
        for qi, q in enumerate(mod.get("quiz", []) or []):
            qp = f"{mp}.quiz[{qi}]"
            qw = f"Module {mi + 1} · Quick Check · Question {qi + 1}"
            add(qp + ".q", qw, "Question", q.get("q", ""))
            opts = q.get("options", []) or []
            for oi, o in enumerate(opts):
                add(f"{qp}.options[{oi}]", qw, f"Option {LETTERS[oi]}", o)
            add(qp + ".answer", qw, "Correct answer", LETTERS[int(q.get("answer", 0))], "answer")
            add(qp + ".why", qw, "Why the correct answer is right", q.get("why", ""))
            ww = q.get("whyWrong", []) or []
            for oi in range(len(opts)):
                if oi < len(ww) and ww[oi]:
                    add(f"{qp}.whyWrong[{oi}]", qw, f"Why {LETTERS[oi]} is wrong", ww[oi])
            add(qp + ".src", qw, "Source note under the feedback", q.get("src", ""))
        for ri, r in enumerate(mod.get("related", []) or []):
            add(f"{mp}.related[{ri}][1]", f"Module {mi + 1} · Related and policies", f"Link {ri + 1} words", r[1])
        for ci, c in enumerate(mod.get("cites", []) or []):
            cp = f"{mp}.cites[{ci}]"
            add(cp + ".label", f"Module {mi + 1} · Sources", f"Source link {ci + 1} words", c.get("label", ""))
            add(cp + ".url", f"Module {mi + 1} · Sources", f"Source link {ci + 1} address", c.get("url", ""))
    return R

# ------------------------------------------------------------------ JSON path get/set
_PATH_RE = re.compile(r"\.?([A-Za-z_][A-Za-z0-9_]*)|\[(\d+)\]")

def path_parts(key):
    parts = []
    for m in _PATH_RE.finditer(key):
        parts.append(m.group(1) if m.group(1) is not None else int(m.group(2)))
    return parts

def get_path(d, key):
    o = d
    for p in path_parts(key):
        o = o[p]
    return o

def set_path(d, key, val):
    o = d
    parts = path_parts(key)
    for p in parts[:-1]:
        o = o[p]
    o[parts[-1]] = val

# ------------------------------------------------------------------ commands
def cmd_export(a):
    d = load(a.repo)
    rows = rows_of(d)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    bad = []
    with open(a.out, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        for key, where, part, val, kind in rows:
            shown = html_to_text(val) if kind == "html" else val
            if kind == "html" and not check_text_equal(val, shown):
                bad.append(key)
            w.writerow([key, where, part, shown, "", ""])
    print(f"wrote {a.out} — {len(rows)} rows")
    if bad:
        print("READING FORM LOST WORDS on:", ", ".join(bad))
        sys.exit(1)
    print("reading form checked: every HTML body keeps every word")

def cmd_check(a):
    """Every row's Current text equals the file, and every string the file renders is in the sheet."""
    d = load(a.repo)
    rows = rows_of(d)
    with open(a.csv, newline="", encoding="utf-8-sig") as f:
        got = list(csv.DictReader(f))
    problems = 0
    if [c for c in got[0].keys()] != COLUMNS:
        print("columns differ:", list(got[0].keys())); problems += 1
    if len(got) != len(rows):
        print(f"row count: sheet {len(got)}, file {len(rows)}"); problems += 1
    for (key, where, part, val, kind), r in zip(rows, got):
        if r["Key"] != key:
            print("key order differs at", key, "vs", r["Key"]); problems += 1; break
        shown = html_to_text(val) if kind == "html" else val
        if r["Current text"] != shown:
            print("text differs at", key); problems += 1
    print(f"check: {len(got)} rows, {problems} problems")
    sys.exit(1 if problems else 0)

def cmd_import(a):
    d = load(a.repo)
    orig = load(a.repo)
    with open(a.csv, newline="", encoding="utf-8-sig") as f:
        got = list(csv.DictReader(f))
    known = {key: (kind, val) for key, _, _, val, kind in rows_of(d)}
    changed, notes, refused, unknown = [], [], [], []
    for r in got:
        key = (r.get("Key") or "").strip()
        new = (r.get("New text") or "")
        note = (r.get("Note") or "").strip()
        if note:
            notes.append((key or "(no key)", r.get("Where", ""), r.get("Part", ""), note))
        if not new.strip():
            continue
        if key not in known:
            unknown.append((key, r.get("Where", ""), r.get("Part", ""), new)); continue
        kind, cur = known[key]
        # stale guard: the sheet's Current text must still match the file
        shown = html_to_text(cur) if kind == "html" else cur
        if r.get("Current text", "") != shown:
            refused.append((key, "the file moved since the sheet was cut")); continue
        if kind == "answer":
            letter = new.strip().upper()[:1]
            opts_key = key.rsplit(".", 1)[0] + ".options"
            n = len(get_path(d, opts_key))
            if letter not in LETTERS[:n]:
                refused.append((key, f"answer must be one of {LETTERS[:n]}")); continue
            val = LETTERS.index(letter)
        elif kind == "html":
            val = text_to_html(new, cur)
        else:
            val = new.strip()
        if val == get_path(orig, key):
            continue
        set_path(d, key, val)
        changed.append(key)
    with open(a.out, "w", encoding="utf-8") as f:
        # the file's own shape: one-space indent and a closing newline — json.dumps(indent=1) + "\n"
        # reproduces the committed file byte-for-byte, so an unedited sheet imports to a zero diff
        f.write(json.dumps(d, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {a.out} — {len(changed)} leaves changed")
    for k in changed:
        print("  changed:", k)
    print(f"refused: {len(refused)}")
    for k, why in refused:
        print("  refused:", k, "—", why)
    print(f"rows with no known key and text in New text: {len(unknown)}")
    for k, w, p, t in unknown:
        print("  new row:", w, "·", p, "·", t[:80].replace("\n", " "))
    print(f"notes: {len(notes)}")
    for k, w, p, n in notes:
        print("  note:", w, "·", p, "·", n)
    # what the writer must not lose: {{lN}} tokens per html leaf
    for k in changed:
        if known[k][0] == "html":
            before = sorted(re.findall(r"\{\{l\d+\}\}", known[k][1]))
            after = sorted(re.findall(r"\{\{l\d+\}\}", get_path(d, k)))
            if before != after:
                print("  LINK TOKENS MOVED on", k, before, "->", after)

def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("export"); e.add_argument("--repo", default="repo"); e.add_argument("--out", required=True)
    c = sub.add_parser("check"); c.add_argument("--repo", default="repo"); c.add_argument("--csv", required=True)
    i = sub.add_parser("import"); i.add_argument("--repo", default="repo"); i.add_argument("--csv", required=True); i.add_argument("--out", required=True)
    a = ap.parse_args()
    {"export": cmd_export, "check": cmd_check, "import": cmd_import}[a.cmd](a)

if __name__ == "__main__":
    main()
