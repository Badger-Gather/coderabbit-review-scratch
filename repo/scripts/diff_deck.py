#!/usr/bin/env python3
"""Diff an extracted deck against the transcribed compliance module.

The site's compliance training is a verbatim transcription of a deck the author
revises. When a new draft arrives the question is not "is it different" but
"which sentences moved", and answering that by eye across 90 slides is how a
changed policy quietly stays wrong on the site.

Output is a report, not an edit. Nothing here writes to `repo/`. The
re-transcription is a human-checked pass; this tells it where to look.

What it reports, per module:
  ADDED     a slide with no section on the site
  REMOVED   a section with no slide in the deck (a build-owned exercise is
            labelled as such rather than reported as a loss)
  RENAMED   same body, different title
  CHANGED   matched section whose text no longer matches, line by line
  MODE      the highlight colour moved, which changes how it is delivered
  ORDER     the deck's order and the site's order disagree

Matching is by normalised title first, then by body similarity for anything left
over, so a retitled section reports as RENAMED rather than as one ADDED plus one
REMOVED.

Usage:
    python3 repo/scripts/diff_deck.py <deck.json> <compliance.json> [--full]
"""

import difflib
import html
import json
import re
import sys

# The deck's module dividers, by the slide that carries the module title. Derived
# from the deck rather than hardcoded per slide number: a divider is a slide whose
# text is exactly one of the agenda's module titles.
AGENDA_SLIDE = 4


def norm(t):
    t = html.unescape(t or "")
    t = t.replace("’", "'").replace("‘", "'")
    t = t.replace("“", '"').replace("”", '"')
    t = t.replace("–", "-").replace("—", "-").replace(" ", " ")
    t = re.sub(r"\s+", " ", t).strip()
    return t


def title_key(t):
    return norm(t).lower().rstrip(":").strip()


def html_lines(markup):
    """Section HTML back to the lines a transcription came from. Block ends become
    line breaks so a <li> compares against a bullet rather than being glued to its
    neighbour."""
    s = re.sub(r"(?i)</(p|li|h[1-6]|div|tr|td|th)>", "\n", markup or "")
    s = re.sub(r"(?i)<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    return [norm(x) for x in s.split("\n") if norm(x)]


def deck_lines(slide):
    out = []
    for sh in slide["shapes"]:
        for p in sh["paragraphs"]:
            for line in str(p["text"]).split("\n"):
                if norm(line):
                    out.append(norm(line))
    return out


def flat(lines):
    """Everything but the line boundaries. The original transcription flattened some
    nested bullets into their parent, so a line-by-line diff calls those sections
    changed when not one word moved. Comparing the flattened text separates a
    reflow from an edit — and only the edits need a person to look."""
    return re.sub(r"[\s ]+", "", " ".join(lines)).lower()


def similarity(a, b):
    """How much two bodies have in common, robust to reordering and to one side
    growing. A character-level ratio is not: "Postering Policy" against the rewritten
    "Postering Policies" scored 0.13 while sharing most of its sentences, because
    four new bullets shifted every offset. Word overlap sees that; character
    alignment does not."""
    ta = set(re.findall(r"[a-z0-9']+", " ".join(a).lower()))
    tb = set(re.findall(r"[a-z0-9']+", " ".join(b).lower()))
    if not ta or not tb:
        return 0.0
    inter = len(ta & tb)
    # Containment rather than Jaccard: a section the author expanded should still
    # match the section it grew out of.
    contain = inter / min(len(ta), len(tb))
    seq = difflib.SequenceMatcher(None, " ".join(a).lower(), " ".join(b).lower()).ratio()
    return max(contain, seq)


def pair(slides, sections):
    """Pair a module's slides to its transcribed sections, each used at most once.

    Title first, then body similarity for whatever is left, so a retitled section
    keeps its id instead of arriving as one addition and one loss. Consuming each
    side once is what makes duplicate titles safe — this deck has three sections
    called "Badger Supports Accountability Tracker" and two called "Harassment,
    Discrimination, and Conduct Concerns", and a title-keyed dict silently keeps
    only the last of each.

    Returns (pairs, how) where pairs is [(slide_index, section_index)] and how maps
    a pair to "title" or "body"."""
    pairs, how, used_s, used_c = [], {}, set(), set()
    for si, sl in enumerate(slides):
        for ci, sec in enumerate(sections):
            if ci in used_c or sec.get("kind"):
                continue
            if title_key(sl["title"]) == title_key(sec["title"]):
                pairs.append((si, ci))
                how[(si, ci)] = "title"
                used_s.add(si)
                used_c.add(ci)
                break
    for si, sl in enumerate(slides):
        if si in used_s:
            continue
        best, score, why = None, 0.0, None
        for ci, sec in enumerate(sections):
            if ci in used_c or sec.get("kind"):
                continue
            t = difflib.SequenceMatcher(None, title_key(sl["title"]), title_key(sec["title"])).ratio()
            b = similarity(deck_lines(sl), html_lines(sec.get("html", "")))
            # A near-identical title is strong evidence on its own — "Postering
            # Policy" to "Postering Policies" is a rename, not a new section.
            r, w = (t, "title~") if t >= 0.85 and t > b else (b, "body")
            if r > score:
                best, score, why = ci, r, w
        if best is not None and score >= 0.55:
            pairs.append((si, best))
            how[(si, best)] = (why, round(score, 2))
            used_s.add(si)
            used_c.add(best)
    return sorted(pairs), how


def module_ranges(deck, module_titles):
    """Slide ranges per module, found by locating each module's divider slide."""
    keys = [title_key(t) for t in module_titles]
    starts = {}
    for s in deck["slides"]:
        if s["slide"] <= AGENDA_SLIDE:
            continue
        k = title_key(s["text"])
        if k in keys and k not in starts:
            starts[k] = s["slide"]
    ordered = sorted(starts.items(), key=lambda kv: kv[1])
    ranges = {}
    last = len(deck["slides"])
    for i, (k, start) in enumerate(ordered):
        end = ordered[i + 1][1] - 1 if i + 1 < len(ordered) else last
        ranges[k] = (start, end)
    return ranges


def diff(deck, comp, full=False):
    module_titles = [m["title"] for m in comp["modules"]]
    ranges = module_ranges(deck, module_titles)
    report = []
    unmatched_slides = []

    for m in comp["modules"]:
        k = title_key(m["title"])
        rng = ranges.get(k)
        out = {"module": m["id"], "title": m["title"], "range": rng,
               "added": [], "removed": [], "renamed": [], "changed": [],
               "mode": [], "order": None, "matched": 0}
        if not rng:
            out["removed"].append({"id": "*", "title": "MODULE DIVIDER NOT FOUND IN DECK"})
            report.append(out)
            continue

        lo, hi = rng
        slides = [s for s in deck["slides"] if lo < s["slide"] <= hi and s["text"].strip()]
        sections = list(m["sections"])

        raw, how = pair(slides, sections)
        pairs = [(si, ci, how[(si, ci)]) for si, ci in raw]
        used_s = {si for si, _ in raw}
        used_c = {ci for _, ci in raw}
        for si, ci in raw:
            if how[(si, ci)] != "title":
                out["renamed"].append({"id": sections[ci]["id"], "was": sections[ci]["title"],
                                       "now": slides[si]["title"], "slide": slides[si]["slide"],
                                       "score": how[(si, ci)][1]})

        for si, sl in enumerate(slides):
            if si not in used_s:
                out["added"].append({"slide": sl["slide"], "title": sl["title"], "mode": sl["mode"],
                                     "chars": len(sl["text"]), "lines": deck_lines(sl),
                                     "placeholders": sl["placeholders"],
                                     "unknownHighlights": sl["unknownHighlights"]})
                unmatched_slides.append(sl["slide"])
        for ci, sec in enumerate(sections):
            if ci not in used_c:
                out["removed"].append({"id": sec["id"], "title": sec["title"],
                                       "buildOwned": bool(sec.get("kind"))})

        for si, ci, how in sorted(pairs):
            sl, sec = slides[si], sections[ci]
            out["matched"] += 1
            if sl["mode"] and sec.get("mode") and sl["mode"] != sec["mode"]:
                out["mode"].append({"id": sec["id"], "title": sec["title"],
                                    "was": sec["mode"], "now": sl["mode"], "slide": sl["slide"]})
            a, b = html_lines(sec.get("html", "")), deck_lines(sl)
            # The deck repeats its own title as the first line; the site holds it
            # in `title`. Dropping it stops every section reporting as changed.
            if b and title_key(b[0]) == title_key(sec["title"]):
                b = b[1:]
            if [x.lower() for x in a] != [x.lower() for x in b]:
                delta = [ln for ln in difflib.unified_diff(a, b, lineterm="", n=0)
                         if ln[:1] in "+-" and ln[:3] not in ("+++", "---")]
                out["changed"].append({"id": sec["id"], "title": sec["title"], "slide": sl["slide"],
                                       "reflowOnly": flat(a) == flat(b),
                                       "diff": delta if full else delta[:40],
                                       "truncated": (not full) and len(delta) > 40})
        site_order = [sections[ci]["id"] for _, ci, _ in sorted(pairs)]
        deck_order = [sections[ci]["id"] for _, ci, _ in sorted(pairs, key=lambda p: p[0])]
        if site_order != deck_order:
            out["order"] = {"site": [sections[ci]["id"] for ci in
                                     sorted({ci for _, ci, _ in pairs},
                                            key=lambda c: [s["id"] for s in sections].index(sections[c]["id"]))],
                            "deck": deck_order}
        report.append(out)
    return report, unmatched_slides


def render(report):
    lines = []
    tot = {"added": 0, "removed": 0, "renamed": 0, "changed": 0, "mode": 0, "matched": 0}
    for m in report:
        for k in tot:
            tot[k] += m["matched"] if k == "matched" else len(m[k])
    reflow = sum(1 for m in report for c in m["changed"] if c["reflowOnly"])
    lines.append(f"MATCHED {tot['matched']}  ADDED {tot['added']}  REMOVED {tot['removed']}  "
                 f"RENAMED {tot['renamed']}  MODE {tot['mode']}  "
                 f"CHANGED {tot['changed']} (of which {reflow} are line-boundary only, "
                 f"{tot['changed'] - reflow} are wording)")
    for m in report:
        lines.append("")
        lines.append(f"=== {m['module']} — {m['title']}  (slides {m['range']})")
        for a in m["added"]:
            flag = ""
            if a["placeholders"]:
                flag += "  ⚠ PLACEHOLDER " + "; ".join(a["placeholders"])
            if a["unknownHighlights"]:
                flag += "  ⚑ off-legend highlight " + ",".join(a["unknownHighlights"])
            lines.append(f"  ADDED    slide {a['slide']} [{a['mode'] or '-'}] {a['title']}{flag}")
            for ln in a["lines"][1:]:
                lines.append(f"             | {ln}")
        for r in m["removed"]:
            tag = " (build-owned exercise, not the author's)" if r.get("buildOwned") else ""
            lines.append(f"  REMOVED  {r['id']} — {r['title']}{tag}")
        for r in m["renamed"]:
            lines.append(f"  RENAMED  {r['id']} slide {r['slide']} ({r['score']}) “{r['was']}” -> “{r['now']}”")
        for c in m["mode"]:
            lines.append(f"  MODE     {c['id']} slide {c['slide']} {c['was']} -> {c['now']}  ({c['title']})")
        for c in m["changed"]:
            if c["reflowOnly"]:
                lines.append(f"  REFLOW   {c['id']} slide {c['slide']} — {c['title']} "
                             f"(same words; the transcription glued sub-bullets to their parent)")
                continue
            lines.append(f"  CHANGED  {c['id']} slide {c['slide']} — {c['title']}")
            for d in c["diff"]:
                lines.append(f"             {d}")
            if c.get("truncated"):
                lines.append("             … (--full for the rest)")
        if m["order"]:
            lines.append(f"  ORDER    site {m['order']['site']}")
            lines.append(f"           deck {m['order']['deck']}")
    return "\n".join(lines)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 2:
        sys.exit(__doc__)
    deck = json.load(open(args[0]))
    comp = json.load(open(args[1]))
    rep, _ = diff(deck, comp, full="--full" in sys.argv)
    print(render(rep))
