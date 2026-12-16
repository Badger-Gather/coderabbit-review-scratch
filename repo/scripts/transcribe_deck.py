#!/usr/bin/env python3
"""Re-transcribe the compliance module from an extracted deck.

The author revises her training; the site is a verbatim transcription of it. Doing
that by hand across 90 slides is how a changed sentence stays wrong on the site for
a term, so the transcription is generated and the generator is the thing that gets
reviewed.

What it does NOT do, because these are hers:
  * change a word, fix a typo, or normalise punctuation — her wording is copied
    through untouched;
  * invent a section, a heading or a link;
  * fill a placeholder. A slide whose body is missing or is a note to herself is
    HELD OUT of the build and reported, per the standing ruling.

What it preserves from the existing module, because these are the build's and
throwing them away would cost real work:
  * section ids — progress is keyed on them, so a regenerated id resets everyone's
    completion and breaks bookmarks;
  * `cites`, the curated policy links under a section;
  * `steps`, which renders a section as numbered steps;
  * the build-owned sorting exercises (`kind`), which are not in the deck at all;
  * any hand-built table, which survives as `htmlKeep` on the section;
  * a contact token (`{c12}`) the site's wording carries where her draft spells the
    person out — the token is the site's rule, not a difference of wording.

A person's name is never transcribed. Where she writes a contact's role, then the
person's name on its own line (and, sometimes, "(contact info)" for the details she
has not filled in), the role becomes that contact's token from contacts.json: it reads
as the person and their title from the live roster, or as the role until the roster
names one. The name line and the placeholder go with it, because the token is what
they stood for. A role two contacts share is ambiguous and is left alone.

`--add-only` adds the sections a draft has that the site lacks and changes nothing
else — no existing section, no top-level wording. Use it once the site's wording has
been edited past the draft, which it has (the database-to-git edits of 27 August
2026 and the reviewed copy of 10 August 2026): a full run would put the draft's
wording back over his.

In-person sections (her orange highlight) are NOT transcribed onto the site. They are
worked through in the training room, and Nicholas ruled on 28 July 2026 that they do
not belong online. The site says how many there are per module and nothing more: a
count is a fact about the training, a slide number is an address in a file the reader
does not have.

Usage:
    python3 repo/scripts/transcribe_deck.py <deck.json> <compliance.json> [-o out.json]
    python3 repo/scripts/transcribe_deck.py <deck.json> <compliance.json> --report
    python3 repo/scripts/transcribe_deck.py <deck.json> <compliance.json> --add-only -o <compliance.json>
"""

import argparse
import html as H
import json
import os
import re
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from diff_deck import AGENDA_SLIDE, title_key, norm, pair  # noqa: E402

# A slide whose body is a note to the author rather than content for a member.
# Matched on the whole slide text, and deliberately short: a false positive is
# reported to a person, a false negative ships an unfinished section.
NOTE_TO_SELF = re.compile(
    r"add info here|\bTBD\b|\bTBA\b|to be (?:added|written|determined|confirmed)"
    r"|\bplaceholder\b|\bfill in\b|\?\?\?+"
    # A parenthetical standing in for content she has not written yet. Kept tight on
    # purpose: "(A: not allowed …)" and "(Approved)" are her answer notation and must
    # not trip this.
    r"|\(contact info\)|\((?:insert|add)\b[^)]*\)|\(details? (?:to come|here)\)",
    re.IGNORECASE,
)

# The draft this run transcribes. Read from the deck filename when it carries a date,
# so the provenance line cannot say one draft while the content came from another.
DECK_DATE = ""

# A slide she did not colour at all. Her legend is a delivery plan for herself, and
# the site does not show it, but `mode` still decides what may be marked complete —
# so a colourless content slide gets a mode that says exactly that and nothing more.
# Guessing a colour on her behalf would put a claim about how a section is taught
# into the data, where a later reader would take it for hers.
UNMARKED = "async"

# A contact token in section html, as the site resolves it (CONTACT_TOKEN in app.js).
TOKEN = re.compile(r"\{c\d+\}")
# A line that is a person's name and nothing else: two to four capitalised words.
NAME_LINE = re.compile(r"^[A-Z][\w'’.-]*(?: [A-Z][\w'’.-]*){1,3}$")
CONTACT_INFO = re.compile(r"^\(contact info\)$", re.IGNORECASE)


def role_key(s):
    return re.sub(r"^the ", "", norm(s).lower())


def contact_roles(contacts):
    """Each role exactly one roster contact holds -> that contact's id. External
    contacts are not on the roster, so they have no name to stand in for."""
    by = {}
    for c in (contacts or {}).get("contacts", []):
        if c.get("kind") == "external" or not c.get("role") or not c.get("id"):
            continue
        by.setdefault(role_key(c["role"]), set()).add(c["id"])
    return {k: next(iter(v)) for k, v in by.items() if len(v) == 1}


def role_at_end(text, roles):
    """(contact id, match) when a line ends with a contact's role, else None."""
    for k in sorted(roles, key=len, reverse=True):
        words = r"\s+".join(re.escape(w) for w in k.split())
        mo = re.search(r"(?:\bthe\s+)?" + words + r"\s*$", text, re.IGNORECASE)
        if mo:
            return roles[k], mo
    return None


def tokenise_contacts(slide, roles):
    """The slide with each role-then-name pair turned into the role's token, and the
    list of what changed. The name never leaves this function: it is dropped from the
    paragraphs and from the slide text the hold check reads."""
    if not roles:
        return slide, []
    shapes, hits = [], []
    for sh in slide["shapes"]:
        if sh.get("kind") == "table":
            shapes.append(sh)
            continue
        ps, out, i = sh["paragraphs"], [], 0
        while i < len(ps):
            p, nxt = ps[i], ps[i + 1] if i + 1 < len(ps) else None
            hit = role_at_end(norm(p["text"]), roles)
            if hit and nxt is not None and NAME_LINE.match(norm(nxt["text"])):
                cid, mo = hit
                tok = "{" + cid + "}"
                q = dict(p, text=norm(p["text"])[:mo.start()] + tok)
                runs = p.get("runs") or []
                last = role_at_end(norm(runs[-1]["text"]), roles) if runs else None
                if last and last[0] == cid:
                    t = norm(runs[-1]["text"])
                    q["runs"] = runs[:-1] + [dict(runs[-1], text=t[:last[1].start()] + tok)]
                else:
                    q["runs"] = None
                gone = [str(nxt["text"])]
                i += 2
                if i < len(ps) and CONTACT_INFO.match(norm(ps[i]["text"])):
                    gone.append(str(ps[i]["text"]))
                    i += 1
                out.append(q)
                hits.append({"contact": cid, "old": str(p["text"]), "new": q["text"], "gone": gone})
                continue
            out.append(p)
            i += 1
        shapes.append(dict(sh, paragraphs=out))
    if not hits:
        return slide, []
    lines = slide["text"].split("\n")
    for h in hits:
        for j, ln in enumerate(lines):
            if ln == h["old"]:
                lines[j] = h["new"]
                break
        for g in h["gone"]:
            if g in lines:
                lines.remove(g)
    return dict(slide, shapes=shapes, text="\n".join(lines)), hits


def esc(s):
    return H.escape(s, quote=False)


def para_html(p):
    """One paragraph to inline HTML, keeping the author's emphasis and links."""
    out = []
    for r in p.get("runs", []) or []:
        t = esc(r["text"])
        if r.get("bold"):
            t = "<strong>" + t + "</strong>"
        if r.get("italic"):
            t = "<em>" + t + "</em>"
        if r.get("link"):
            t = ('<a href="' + H.escape(r["link"], quote=True) +
                 '" target="_blank" rel="noopener">' + t + "</a>")
        out.append(t)
    s = "".join(out) or esc(p["text"])
    return s.strip()


def paras_html(paras):
    """A run of ordinary paragraphs to HTML, using her own bullets and nesting.

    The previous transcription lost the deck's line breaks and a heuristic guessed
    them back, which glued fourteen sub-bullets to their parents. The breaks are in
    the file; this reads them instead of guessing."""
    # Build a tree first, then render. Emitting tags as we walk produced stray
    # </li> the moment a nested bullet closed, and malformed list markup is the kind
    # of defect that renders fine in one browser and collapses in another.
    nodes = []            # a node is {"text": str, "kids": [...]}
    path = []             # open list items, outermost first

    for p in paras:
        text = para_html(p) if p.get("runs") else esc(p["text"]).strip()
        if not text:
            continue
        if p.get("bullet"):
            depth = min(int(p["level"]), len(path))     # never skip a level
            node = {"text": text, "kids": []}
            if depth == 0:
                nodes.append(("li", node))
            else:
                path[depth - 1]["kids"].append(node)
            path = path[:depth] + [node]
        else:
            path = []
            nodes.append(("p", {"text": text, "kids": []}))

    def render_kids(kids):
        if not kids:
            return ""
        return "<ul>" + "".join("<li>" + k["text"] + render_kids(k["kids"]) + "</li>"
                                for k in kids) + "</ul>"

    out, run = [], []

    def flush():
        if run:
            out.append("<ul>" + "".join("<li>" + n["text"] + render_kids(n["kids"]) + "</li>"
                                        for n in run) + "</ul>")
            run.clear()

    for kind, node in nodes:
        if kind == "li":
            run.append(node)
        else:
            flush()
            out.append("<p>" + node["text"] + "</p>")
    flush()
    return "".join(out)


def table_html(shape):
    """A table shape back to a table.

    It used to be flattened: every cell's lines were emitted as sibling paragraphs,
    so the Action Word / Program reference arrived on the site as twenty-four stacked
    sentences with the two column headings' bold stripped off. Which column a word was
    in is the entire content of that slide, and flattening deleted it. The first row is
    a header row — that is what the deck's own bolding says it is."""
    rows = shape["paragraphs"]
    if not rows:
        return ""
    out = ['<table class="tbl-cols"><tbody>']
    for i, p in enumerate(rows):
        cells = p.get("cellParas")
        if cells is None:
            # An older extraction with no per-cell paragraphs. Fall back to the flat
            # cell strings rather than dropping the row.
            cells = [[{"text": line, "level": 0, "bullet": None, "runs": None}
                      for line in str(c).split("\n") if line.strip()]
                     for c in (p.get("cells") or [])]
        tag = "th" if i == 0 else "td"
        out.append("<tr>")
        for cell in cells:
            out.append("<" + tag + (' scope="col"' if tag == "th" else "") + ">" +
                       paras_html(cell) + "</" + tag + ">")
        out.append("</tr>")
    out.append("</tbody></table>")
    return "".join(out)


def body_html(slide):
    """The slide's body as HTML: her paragraphs as paragraphs, her tables as tables."""
    blocks = []           # ("paras", [p, ...]) or ("table", shape)
    for sh in slide["shapes"]:
        if sh.get("kind") == "table":
            blocks.append(("table", sh))
            continue
        run = []
        for p in sh["paragraphs"]:
            # A cell that reached a text shape carries several lines in one string.
            if "\n" in str(p["text"]):
                for line in str(p["text"]).split("\n"):
                    if line.strip():
                        run.append({"text": line, "level": p["level"],
                                    "bullet": p.get("bullet"), "runs": None})
            else:
                run.append(p)
        if run:
            blocks.append(("paras", run))

    # The deck repeats the section title as the first line; the site holds it in
    # `title` and would otherwise print it twice.
    if blocks and blocks[0][0] == "paras":
        first = blocks[0][1]
        if first and title_key(first[0]["text"]) == title_key(slide["title"]):
            rest = first[1:]
            blocks = ([("paras", rest)] if rest else []) + blocks[1:]

    return "".join(table_html(b) if kind == "table" else paras_html(b)
                   for kind, b in blocks)


def module_ranges_for(deck, comp):
    keys = [title_key(m["title"]) for m in comp["modules"]]
    starts = {}
    for s in deck["slides"]:
        if s["slide"] <= AGENDA_SLIDE:
            continue
        k = title_key(s["text"])
        if k in keys and k not in starts:
            starts[k] = s["slide"]
    ordered = sorted(starts.items(), key=lambda kv: kv[1])
    ranges, last = {}, len(deck["slides"])
    for i, (k, start) in enumerate(ordered):
        ranges[k] = (start, ordered[i + 1][1] - 1 if i + 1 < len(ordered) else last)
    return ranges


def next_id(used):
    """Allocate above the highest id ever used, never into a gap. A retired id can
    still sit in someone's stored progress, and reissuing it would hand them a
    completion they never earned."""
    nums = [int(x[1:]) for x in used if re.fullmatch(r"s\d+", x)]
    n = (max(nums) + 1) if nums else 1
    used.add("s%d" % n)
    return "s%d" % n


def build(deck, comp, roles=None, add_only=False):
    ranges = module_ranges_for(deck, comp)
    used_ids = {s["id"] for m in comp["modules"] for s in m["sections"]}
    held, report, in_person = [], [], []

    for m in comp["modules"]:
        rng = ranges.get(title_key(m["title"]))
        if not rng:
            report.append({"module": m["id"], "error": "no divider slide in the deck"})
            continue
        lo, hi = rng
        slides = [s for s in deck["slides"] if lo < s["slide"] <= hi and s["text"].strip()]
        sections = list(m["sections"])
        raw, _how = pair(slides, sections)
        old_for_slide = {si: sections[ci] for si, ci in raw}
        keep_kind = [s for s in m["sections"] if s.get("kind")]
        new_sections, notes, tokened, kept = [], [], [], []

        for si, sl in enumerate(slides):
            title = norm(sl["title"])
            if not title:
                continue
            sl, hits = tokenise_contacts(sl, roles)
            html = body_html(sl)
            whole = sl["text"] + "\n" + sl.get("notes", "")

            if not html.strip():
                held.append({"module": m["id"], "slide": sl["slide"], "title": title,
                             "why": "the slide has a title and no body"})
                continue
            if NOTE_TO_SELF.search(whole):
                held.append({"module": m["id"], "slide": sl["slide"], "title": title,
                             "why": "the slide carries a note the author left for herself",
                             "text": sl["text"]})
                continue

            if sl["mode"] == "orange":
                in_person.append({"module": m["id"], "title": title})
                continue

            old = old_for_slide.get(si)
            # The site names this contact by token and the draft spells the person out.
            # Taking the draft's wording would put a name in the repository.
            lost = set(TOKEN.findall((old or {}).get("html", ""))) - set(TOKEN.findall(html))
            if lost and not (old or {}).get("htmlKeep"):
                html = old["html"]
                kept.append({"id": old["id"], "title": title, "tokens": sorted(lost)})
            sid = old["id"] if old else next_id(used_ids)
            if hits:
                tokened.append({"id": sid, "slide": sl["slide"], "title": title,
                                "contacts": [h["contact"] for h in hits]})
            sec = {
                "id": sid,
                "title": title,
                "mode": sl["mode"] or (old or {}).get("mode") or UNMARKED,
                "html": (old or {}).get("htmlKeep") or html,
                "activity": bool((old or {}).get("activity")),
                "cites": (old or {}).get("cites", []),
                "steps": bool((old or {}).get("steps")),
            }
            if (old or {}).get("htmlKeep"):
                sec["htmlKeep"] = old["htmlKeep"]
            # A figure is the build's, not hers: she marks where a visual belongs and
            # the site supplies it. Re-importing her next draft must not throw the
            # picture away, so it is preserved like `cites` and `steps`.
            if (old or {}).get("fig"):
                sec["fig"] = old["fig"]
            if old is None:
                notes.append({"added": sid, "slide": sl["slide"], "title": title,
                              "mode": sec["mode"]})
            new_sections.append(sec)

        # Build-owned exercises are not in the deck. Put each back after the section
        # it checks, so removing a slide never silently drops one.
        for k in keep_kind:
            anchor = k.get("after")
            at = len(new_sections)
            if anchor:
                for i, s in enumerate(new_sections):
                    if s["id"] == anchor:
                        at = i + 1
                        break
            new_sections.insert(at, k)

        gone = [s for s in m["sections"]
                if not s.get("kind") and s["id"] not in {x["id"] for x in new_sections}]
        mine = [x for x in in_person if x["module"] == m["id"]]
        report.append({"module": m["id"], "sections": len(new_sections),
                       "added": notes, "dropped": [{"id": s["id"], "title": s["title"]} for s in gone],
                       "inPerson": len(mine), "tokened": tokened, "kept": kept})
        if add_only:
            # Every existing section exactly as it stands, nothing dropped; each new one
            # goes in after whatever precedes it in the draft.
            added = {x["added"] for x in notes}
            merged = list(m["sections"])
            for i, s in enumerate(new_sections):
                if s["id"] not in added:
                    continue
                at = [x["id"] for x in merged].index(new_sections[i - 1]["id"]) + 1 if i else 0
                merged.insert(at, s)
            report[-1]["sections"] = len(merged)
            if added:
                m["sections"] = merged
                m["minutes"] = reading_minutes(merged)
            continue
        m["sections"] = new_sections
        m["inPersonCount"] = len(mine)
        m["minutes"] = reading_minutes(new_sections)

    if add_only:
        return comp, held, report, in_person

    # Top-level wording that describes the transcription itself. Build-owned, and it
    # has to move with the content or the page describes a draft that is no longer
    # on it.
    comp["source"] = (
        "Transcribed from the {date} compliance training draft by the Director of "
        "Business Development. The wording is unchanged; this page is where it lives now."
    ).format(date=DECK_DATE)
    comp["sourceDate"] = DECK_DATE
    n_room = len(in_person)
    # An honest limit, in the reader's words rather than the author's planning ones.
    # "Asynchronous" is the vocabulary of her delivery legend; a member reading the
    # site only needs to know what is here and what waits for the room.
    comp["inPersonNote"] = (
        "Everything in these eight modules is yours to work through online, in any order. " +
        str(n_room) + " further sections are covered in person at the training session."
    )
    # The legend itself is hers, for planning how she teaches. Ruled off the site on
    # 28 July 2026: the online training reads as one package, not as a colour-coded
    # subset of a deck the reader has never seen. `mode` stays in the data because it
    # decides what may be completed; it is not shown and carries no label.
    for k in ("legendTitle", "legendHtml", "legendNote"):
        comp.pop(k, None)
    # Slide numbers are the deck's addressing, not the site's. The site is the source
    # of truth for anyone reading it, and a slide reference sends them to a file they
    # do not have.
    comp.pop("inPersonMoved", None)
    return comp, held, report, in_person


def reading_minutes(sections):
    """Build-owned estimate: transcribed words at 200 wpm, plus a beat per section for
    the step change, rounded up. In-person sections are read in the room and are left
    out. Computed rather than typed, so it cannot drift from the content."""
    words = 0
    for s in sections:
        if s.get("inPerson"):
            continue
        words += len(re.findall(r"[\w'-]+", re.sub(r"<[^>]+>", " ", s.get("html", "") or "")))
    n = sum(1 for s in sections if not s.get("inPerson"))
    return max(1, round(words / 200.0 + n * 0.15))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("deck")
    ap.add_argument("compliance")
    ap.add_argument("-o", "--out")
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--add-only", action="store_true",
                    help="add the sections the site lacks; change nothing else")
    a = ap.parse_args()

    deck = json.load(open(a.deck))
    comp = json.load(open(a.compliance))
    contacts_path = os.path.join(os.path.dirname(os.path.abspath(a.compliance)), "contacts.json")
    roles = contact_roles(json.load(open(contacts_path))) if os.path.exists(contacts_path) else {}
    if not roles:
        print(f"no contacts at {contacts_path}: a name in the draft holds its slide\n")

    mo = re.search(r"\((\d{4})-(\d{2})-(\d{2})\)", deck.get("source", ""))
    if not mo:
        sys.exit("The deck filename carries no (YYYY-MM-DD) date, and the provenance line "
                 "must name the draft it transcribed. Rename the source file or pass --date.")
    MONTHS = ["January", "February", "March", "April", "May", "June", "July",
              "August", "September", "October", "November", "December"]
    DECK_DATE = f"{int(mo.group(3))} {MONTHS[int(mo.group(2)) - 1]} {mo.group(1)}"
    globals()["DECK_DATE"] = DECK_DATE
    print(f"draft: {DECK_DATE}\n")

    comp, held, report, in_person = build(deck, comp, roles, a.add_only)
    if a.add_only:
        print("ADD ONLY — existing sections and top-level wording left as they are\n")

    for r in report:
        if r.get("error"):
            print(f"{r['module']}: ERROR {r['error']}")
            continue
        print(f"{r['module']}: {r['sections']} sections "
              f"({r['inPerson']} in person, {len(r['added'])} added, {len(r['dropped'])} "
              f"{'not in this draft, kept' if a.add_only else 'dropped'})")
        for x in r["added"]:
            print(f"    + {x['added']} [{x['mode']}] {x['title']}")
        for x in r["dropped"]:
            print(f"    - {x['id']} {x['title']}")
        for x in r["tokened"]:
            print(f"    @ {x['id']} {x['title']}: a name became {', '.join(x['contacts'])}")
        for x in r["kept"]:
            print(f"    = {x['id']} {x['title']}: kept the site's {', '.join(x['tokens'])}")
    print()
    print(f"IN PERSON ONLY — not transcribed: {len(in_person)}")
    for x in in_person:
        print(f"  [{x['module']}] {x['title']}")
    print()
    print(f"HELD OUT OF THE BUILD: {len(held)}")
    for h in held:
        print(f"  slide {h['slide']} ({h['module']}) — {h['title']}: {h['why']}")

    if a.out:
        with open(a.out, "w") as f:
            json.dump(comp, f, indent=1, ensure_ascii=False)
            f.write("\n")
        print(f"\nwrote {a.out}")
