#!/usr/bin/env python3
"""Extract the compliance training deck to structured JSON.

The site's compliance module is a transcription of a PowerPoint the Director of
Business Development writes. When she revises the deck the site is re-transcribed,
so the extraction has to be re-runnable and identical each time — a hand pass over
90 slides is how a section quietly goes missing.

What it captures, and why each one is load-bearing:

  * text, run by run, so a highlight that covers only part of a paragraph is not
    smeared over the whole of it;
  * the highlight colour, because the colours ARE her delivery legend (slide 2):
    purple asynchronous-only, blue mostly-asynchronous, green both, orange in
    person ONLY. Orange decides what the site may mark completable;
  * hyperlinks, because a URL that lives only in the link text is lost otherwise;
  * bullet depth, so a nested list transcribes as a nested list;
  * speaker notes, which are hers and are not published — they are extracted so a
    diff can see whether she moved something from a slide into the notes.

Ligature repair (fi fl ff ffi ffl st) is transcription repair, not editing: the
glyphs are an artefact of the font, and a member searching for "staff" should find
"staff". Nothing else is normalised — her punctuation, capitalisation, spelling and
typos are transcribed as written.

Usage:
    python3 repo/scripts/extract_deck.py <deck.pptx> [out.json]
"""

import json
import re
import sys
from pptx import Presentation
from pptx.oxml.ns import qn

# Slide 2 of the deck is the author's own legend. These are the four colours it
# names; the mapping is hers, not ours.
LEGEND = {
    "D9D2E9": ("purple", "asynchronous only"),
    "CFE2F3": ("blue", "mostly asynchronous, quick in-person review / activity"),
    "D9EAD3": ("green", "full info asynchronous & in person"),
    "FCE5CD": ("orange", "in person ONLY"),
}

# White reads as "highlighted" in the XML but is the deck's way of clearing a
# highlight on a dark title band. It carries no delivery meaning.
NEUTRAL = {"FFFFFF"}

LIGATURES = {
    "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl",
    "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "st", "ﬆ": "st",
}

# Wording an author leaves behind for herself. A survivor holds its section out of
# the build and goes to Nicholas with the slide and the surrounding text (Rule 3).
PLACEHOLDER_RE = re.compile(
    r"\[[^\]]{0,80}\]"                                  # [like this]
    r"|\bTBD\b|\bTBA\b|\bT\.B\.D\b"
    r"|\bXX+\b|\bYY+\b"
    r"|\bplaceholder\b|\bfill in\b|\bfill-in\b"
    r"|\bto be (?:added|written|determined|confirmed|filled)\b"
    r"|\binsert\b|\bcoming soon\b|\bdraft(?:ing)? note\b"
    r"|\bnote to self\b|\bask (?:Lucy|Josie|Lilly|Nicholas)\b"
    r"|\?\?\?+",
    re.IGNORECASE,
)


def demangle(s):
    for bad, good in LIGATURES.items():
        s = s.replace(bad, good)
    return s


def run_highlight(run):
    """Return the run's highlight as an uppercase hex string, or None."""
    rPr = run._r.find(qn("a:rPr"))
    if rPr is None:
        return None
    hl = rPr.find(qn("a:highlight"))
    if hl is None:
        return None
    srgb = hl.find(qn("a:srgbClr"))
    if srgb is not None:
        return (srgb.get("val") or "").upper()
    # A theme colour used as a highlight. Recorded by name rather than guessed at.
    for child in hl:
        return "scheme:" + (child.get("val") or child.tag.split("}")[-1])
    return None


def para_bullet(para):
    """True when the paragraph carries a bullet. The transcription needs this to
    decide between <p> and <li>: guessing from length turns a two-sentence bullet
    into a paragraph and a short heading into a list item."""
    pPr = para._p.find(qn("a:pPr"))
    if pPr is None:
        return None
    if pPr.find(qn("a:buNone")) is not None:
        return False
    if pPr.find(qn("a:buChar")) is not None or pPr.find(qn("a:buAutoNum")) is not None:
        return True
    return None


def run_link(run):
    try:
        if run.hyperlink is not None and run.hyperlink.address:
            return run.hyperlink.address
    except Exception:
        pass
    return None


def shape_sort_key(shape):
    """Reading order: top to bottom, then left to right. Shapes with no position
    (rare, but they exist in Google Slides exports) sort last rather than crashing."""
    top = shape.top if shape.top is not None else 10 ** 9
    left = shape.left if shape.left is not None else 10 ** 9
    return (top, left)


def extract_table(shape):
    """A table is content, not decoration. The Accountability Tracker's action-word
    and program lists live in one, and an extractor that only walks text frames
    reports that slide as an empty title — which is how a whole reference table
    silently stops being transcribed.

    The cell's own paragraphs are kept as paragraphs, each with its runs. Flattening
    a cell to one string throws away which line was the heading, and the transcriber
    then has nothing to rebuild a table out of: two columns arrive on the site as one
    stack of sentences with the headings' bold gone."""
    paras = []
    for r, row in enumerate(shape.table.rows):
        cells = []
        for cell in row.cells:
            runs, lines, cell_paras = [], [], []
            for para in cell.text_frame.paragraphs:
                bits, para_runs = [], []
                for run in para.runs:
                    t = demangle(run.text)
                    if not t:
                        continue
                    bits.append(t)
                    rec = {
                        "text": t,
                        "highlight": run_highlight(run),
                        "mode": LEGEND.get(run_highlight(run) or "", (None, None))[0],
                        "bold": bool(run.font.bold),
                        "italic": bool(run.font.italic),
                        "link": run_link(run),
                    }
                    para_runs.append(rec)
                    runs.append(rec)
                # A cell's paragraphs are separate lines. Gluing them produces
                # "FacilitatedPreparedManaged" and a diff that can never match the
                # transcription that got them right.
                if bits:
                    line = "".join(bits)
                    lines.append(line)
                    cell_paras.append({
                        "text": line,
                        "level": para.level,
                        "bullet": para_bullet(para),
                        "runs": para_runs,
                    })
            cells.append(("\n".join(lines), runs, cell_paras))
        text = "\n".join(c[0] for c in cells if c[0].strip())
        if text.strip():
            paras.append({
                "text": text,
                "level": 0,
                "cells": [c[0] for c in cells],
                "cellParas": [c[2] for c in cells],
                "row": r,
                "runs": [x for c in cells for x in c[1]],
            })
    return paras


def extract_shape(shape):
    paras = []
    for para in shape.text_frame.paragraphs:
        runs = []
        for r in para.runs:
            text = demangle(r.text)
            if text == "":
                continue
            hl = run_highlight(r)
            runs.append({
                "text": text,
                "highlight": hl,
                "mode": LEGEND.get(hl, (None, None))[0] if hl else None,
                "bold": bool(r.font.bold),
                "italic": bool(r.font.italic),
                "link": run_link(r),
            })
        text = "".join(x["text"] for x in runs)
        if text.strip() == "":
            continue
        paras.append({
            "text": text,
            "level": para.level,
            "bullet": para_bullet(para),
            "runs": runs,
        })
    return paras


def slide_mode(paras):
    """The delivery mode for a slide: the legend colour that covers the most
    characters on it. Derived, never hardcoded per slide — she recolours sections
    between drafts and a hardcoded list would go quietly stale."""
    weight = {}
    for p in paras:
        for r in p["runs"]:
            hl = r["highlight"]
            if hl in LEGEND:
                weight[hl] = weight.get(hl, 0) + len(r["text"])
    if not weight:
        return None, None, {}
    best = max(weight, key=weight.get)
    name, label = LEGEND[best]
    return name, label, weight


def extract(path):
    prs = Presentation(path)
    slides = []
    for idx, s in enumerate(list(prs.slides), 1):
        shapes = []
        for sh in sorted(s.shapes, key=shape_sort_key):
            if getattr(sh, "has_table", False):
                paras = extract_table(sh)
                if paras:
                    shapes.append({"name": sh.name, "kind": "table", "paragraphs": paras})
                continue
            if not sh.has_text_frame:
                continue
            paras = extract_shape(sh)
            if paras:
                shapes.append({"name": sh.name, "kind": "text", "paragraphs": paras})
        flat = [p for sh in shapes for p in sh["paragraphs"]]
        mode, label, weight = slide_mode(flat)
        notes = ""
        if s.has_notes_slide:
            notes = demangle(s.notes_slide.notes_text_frame.text).strip()
        text = "\n".join(p["text"] for p in flat)
        slides.append({
            "slide": idx,
            "title": flat[0]["text"] if flat else "",
            "mode": mode,
            "modeLabel": label,
            "highlightWeights": weight,
            "unknownHighlights": sorted({
                r["highlight"] for p in flat for r in p["runs"]
                if r["highlight"] and r["highlight"] not in LEGEND
                and r["highlight"] not in NEUTRAL
            }),
            "shapes": shapes,
            "text": text,
            "notes": notes,
            "placeholders": sorted(set(PLACEHOLDER_RE.findall(text + "\n" + notes))),
        })
    return {"source": path.split("/")[-1], "slideCount": len(slides), "slides": slides}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    data = extract(sys.argv[1])
    out = sys.argv[2] if len(sys.argv) > 2 else None
    text = json.dumps(data, indent=1, ensure_ascii=False)
    if out:
        with open(out, "w") as f:
            f.write(text + "\n")
        unknown = sorted({h for s in data["slides"] for h in s["unknownHighlights"]})
        holders = [(s["slide"], s["placeholders"]) for s in data["slides"] if s["placeholders"]]
        print(f"{data['slideCount']} slides -> {out}")
        print(f"highlight colours outside the legend: {unknown or 'none'}")
        print(f"slides carrying a possible author placeholder: {len(holders)}")
        for n, ph in holders:
            print(f"  slide {n}: {ph}")
    else:
        print(text)
