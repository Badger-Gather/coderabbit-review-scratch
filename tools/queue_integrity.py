#!/usr/bin/env python3
"""
queue_integrity.py — prove a rewrite of QUEUE.md did not quietly lose an acceptance criterion.

RE-BASELINED 2026-08-14. Read this before trusting either number it prints.

WHAT IT USED TO DO, AND WHY IT STOPPED BEING TRUE
-------------------------------------------------
It compared `archive/history-20260916/RUN-presplit-20260802.md` — a snapshot of RUN.md taken 2026-08-02 at
03:31, before that day's split — against RUN.md + QUEUE.md + DEFECTS.md + QUEUE-DONE, and demanded
every acceptance line survive BYTE-IDENTICAL. That is the right check for a SPLIT, which is a
mechanical move. Three things happened to it since:

  1. QUEUE.md was REWRITTEN on 2026-08-11 — its own first lines say "Rebuilt 11 August 2026 from
     fourteen planning documents, the repo and the git history. Replaces the QUEUE.md cut 2 August
     2026." A byte-identity check across an authored rewrite is red forever by construction.
  2. The rewrite also changed the FORMAT. The old shape was a quoted bullet `- "…"` with a
     `<sub>A113 · RUN.md:586-587</sub>` provenance line under it. The new shape is a plain bullet
     under a `### Accept` heading. Measured 2026-08-14: the old parser finds **0** lines of any
     recognised shape in the current QUEUE.md and 62 `### Accept` sections it cannot see. Its
     entire "after" corpus was `archive/history-20260916/QUEUE-DONE-20260802.md`, a history file.
  3. RUN.md and DEFECTS.md moved to `_archive-20260814/` on 2026-08-14, so two of the four "after"
     paths read as empty files.

The "261 lost, 0 invented — FAIL" was therefore a STALE BASELINE, not lost criteria. Evidence, all
re-measured on 2026-08-14 before this rewrite:

    reference mtime                                   2026-08-02 03:31:29
    as configured (root paths)      before=313 after= 52   lost=261
    with the archive paths restored before=313 after=109   lost=204
    of the 204: 96 are <sub> provenance lines citing RUN.md line numbers, 14 are `**Accept`
    section markers, and 94 are criterion bullets — every one of them tagged A113…A180, the
    2026-07-31 asks that WORK.md records as deliberately written off, with the live half of their
    substance carried into WORK.md's batch 0 and QUEUE.md's three `orphan` clauses.

Nothing was lost. A line-number citation into a file that has been rewritten twice is not a
requirement; it is a stale pointer, and the check was reporting stale pointers as data loss.

WHAT IT DOES NOW
----------------
It parses acceptance criteria in the CURRENT shape — bullets under `### Accept`, per `## ID` item,
whitespace-normalised — and compares each item against BASELINE below, taken from QUEUE.md on
2026-08-14 and stored per item as (criteria count, digest). A dropped or reworded criterion changes
its item's count or digest and is reported UNDER THAT ITEM'S ID, which is the thing a session can
act on. A NEW item is reported as new, not as a failure: adding work is not losing work.

THE BASELINE IS A CHOICE, NOT A MEASUREMENT OF CORRECTNESS. It records what QUEUE.md said on
2026-08-14. It does not say those criteria are right. When you deliberately rewrite an item, run
--rebaseline, read the diff it prints, and paste the block in — in a commit that says why.

RE-STRUCK 2026-11-11 (Session 13), under Nicholas's pointer-only ruling of the same day: the 43
retired baseline items whose criteria stood verbatim in QUEUE.md's Retired section became pointers
to Admin/_archive/QUEUE-before-reduction-2026-11-11.md (and git 48bcc07), where every criterion was
verified verbatim before the conversion. Their entries leave the baseline because the guard's charge
is the file as it stands; the criteria themselves are preserved in the archive, and the conversion
commit records the ruling.

RE-STRUCK 2026-11-13 (the overnight records cleanup Nicholas directed the same day): the 11
baseline items WM-1, PSG-1, PSG-2, PSG-3, PSG-4, WIZ-3, WIZ-4, DEF-2, DEF-6, DEF-9 and DEF-13 —
each closed in Sessions 12–14 on 11 November 2026, its build commit an ancestor of published
main — left QUEUE.md's open sections for a one-line evidence table in its Retired section.
Their full entries, criteria verbatim, stand in Admin/_archive/QUEUE-before-cleanup-2026-11-13.md
(verified byte-identical to the pre-cleanup QUEUE.md) and in git at 00b4699. GOAL-GRACE and
PSG-5 moved with them; neither was in the baseline. The rebaseline printed 0 lost, 0 reworded
among the items that remain.

RE-STRUCK 2026-11-15 (the held-specs rulings pass Nicholas directed the same day): Nicholas
accepted every recommendation of the held-specs evidence pass on the Decisions Dashboard —
104 specs ruled Retire, 55 Keep, 0 waiting — and the 104 left the open sections of QUEUE.md
for one-line pointer rows in its Retired section. Thirty of them were baseline items (AD2-4,
ALUMNI-IMPORT, BC-09, BK-SHEET, C-12, C-5, CAPTCHA-GATE, CONNECT-EMAIL, CONNECT-NOTIFICATION,
CONNECT-SAFETY, DEF-A607, ENG-EMAIL, ESBUILD-025, EVENTS-FILE, EVENTS-REVIEW, EXPLORE-X,
HIRING-DEFAULT, PROJECT-DASHBOARD, PUBLIC-EXPORT, Q36, SIGNIN-DOOR, SITE-3, SWP-17, SWP-22,
SWP-23, SWP-26, SWP-28, SWP-30, SWP-31, SWP-36 — the truncated ids the guard prints). Their
full entries, criteria verbatim, stand in Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md
(verified byte-identical to the pre-pass QUEUE.md) and in git at 9481476. The rebaseline
printed 0 lost, 0 reworded, 0 new among the items that remain.

THE RESULT IS ITS STDOUT. --strict exits 1 on a real loss.

    python3 tools/queue_integrity.py
    python3 tools/queue_integrity.py --calibrate    # prove the check can still fail
    python3 tools/queue_integrity.py --rebaseline   # print a fresh BASELINE block
"""
import hashlib, pathlib, re, sys

QUEUE = "QUEUE.md"
BASELINE_TAKEN = "2026-08-14, re-struck 2026-11-11, re-struck 2026-11-13, re-struck 2026-11-15"
RETIRED_REFERENCE = "archive/history-20260916/RUN-presplit-20260802.md"   # kept as history; no longer compared

ITEM = re.compile(r"^#{1,2} ((?:[A-Z][A-Z0-9]*-[A-Z0-9]+[a-z]?)|Q\d+[a-z]?)\b")
ACCEPT = re.compile(r"^(#{3,4}\s*Accept\b|\*\*Accept)")
BULLET = re.compile(r"^\s*[-*] ")


def criteria(text):
    """{item id: [criterion, …]} — one entry per bullet under an Accept heading.

    Continuation lines are folded in and whitespace is normalised, so a re-wrap of the same
    sentence is NOT a change. A re-wrap is formatting; this check is about content, and a check
    that fires on formatting gets switched off.
    """
    out, cur, inside, buf = {}, None, False, None

    def flush():
        nonlocal buf
        if buf is not None and cur:
            s = re.sub(r"\s+", " ", buf).strip()
            if s:
                out.setdefault(cur, []).append(s)
        buf = None

    for ln in text.split("\n"):
        if ln.startswith("#") or ln.startswith("**Accept"):
            flush()
            m = ITEM.match(ln)
            if m:
                cur = m.group(1)
            inside = bool(ACCEPT.match(ln))
            continue
        if not inside or not cur:
            continue
        if BULLET.match(ln):
            flush()
            buf = ln.strip()[2:].strip()
        elif ln.strip() and buf is not None:
            buf += " " + ln.strip()
        elif not ln.strip():
            flush()
    flush()
    return out


def digest(lst):
    return hashlib.sha1("\n".join(lst).encode()).hexdigest()[:10]


# ---- BASELINE, taken from QUEUE.md on 2026-08-14 ------------------------------------------------
# item id -> (how many acceptance criteria it carried, digest of them in order)
BASELINE = {
    "ADMIN-CLARITY": (2, "62016ce9b3"),
    "AM8-6": (1, "77b401ab7d"),
    "AUDIT-AFTER": (1, "f016f38781"),
    "CONNECT-VERSION": (5, "49920a8176"),
    "EXPLORE-C": (3, "a8cbcd9ade"),
    "EXPLORE-D": (4, "dba985c11d"),
    "EXPLORE-E": (2, "e93ed6eba2"),
    "MAIL-REDESIGN": (2, "27f5c147fb"),
    "NL3OCT-3": (1, "3db618837a"),
    "OWED-5a": (2, "332e7cacb6"),
    "PUB-1": (3, "6095fccdd7"),
    "SESSION3-AFTER": (3, "dfc4413847"),
    "SITE-1": (6, "0e4c456141"),
    "SK3OCT-4": (3, "558a618f1c"),
    "SK3OCT-6": (3, "6215cb58e4"),
    "SPILL-COMPANION": (2, "bcc98da01c"),
    "SWP-24": (1, "3446b1385b"),
    "SWP-27": (1, "3433b6c369"),
    "SWP-29": (1, "e50cc7dbbf"),
    "SWP-34": (1, "2804b8adbf"),
    "SWP-35": (1, "e50cc7dbbf"),
    "SWP-54": (1, "e50cc7dbbf"),
    "SWP-55": (1, "67c7057b6a"),
    "SWP-56": (1, "e493d294c1"),
    "SWP-57": (1, "0db50becd9"),
}


def report(found):
    """Returns (lost, changed, new, gone) against BASELINE."""
    lost, changed, new, gone = [], [], [], []
    for ident, (n, d) in sorted(BASELINE.items()):
        if ident not in found:
            gone.append((ident, n))
            continue
        cur = found[ident]
        if len(cur) < n:
            lost.append((ident, n, len(cur)))
        elif digest(cur) != d:
            changed.append((ident, n, len(cur)))
    for ident in sorted(found):
        if ident not in BASELINE:
            new.append((ident, len(found[ident])))
    return lost, changed, new, gone


def main():
    root = pathlib.Path(".")
    if not (root / QUEUE).exists():
        print("Run this from the package root (the folder holding repo/, gates/, QUEUE.md).")
        return 0
    found = criteria((root / QUEUE).read_text(encoding="utf-8", errors="replace"))
    total = sum(len(v) for v in found.values())
    base_total = sum(n for n, _ in BASELINE.values())
    print(f"queue_integrity: baseline {BASELINE_TAKEN} — {base_total} criteria across "
          f"{len(BASELINE)} items; {QUEUE} now has {total} across {len(found)}")
    print(f"  the pre-split reference {RETIRED_REFERENCE} is RETIRED as a comparison — it predates "
          f"the 2026-08-11 rewrite and the format change; see this file's header for the numbers")

    lost, changed, new, gone = report(found)
    for ident, was, now in lost:
        print(f"  LOST     {ident}: {was} acceptance criteria at baseline, {now} now")
    for ident, _, _ in changed:
        print(f"  REWORDED {ident}: same count, different text — deliberate, or a criterion "
              f"replaced by a weaker one? Read the item.")
    for ident, was in gone:
        print(f"  GONE     {ident}: the whole item is no longer in {QUEUE} ({was} criteria)")
    for ident, n in new:
        print(f"  NEW      {ident}: {n} criteria, not at baseline — adding work is not losing work")

    hard = len(lost) + len(gone)
    if hard:
        print(f"queue_integrity: {hard} item(s) lost criteria — FAIL")
        return 1
    if changed:
        print(f"queue_integrity: {len(changed)} item(s) reworded, none lost — REVIEW, not a failure")
        return 0
    print("queue_integrity: every item still carries the acceptance criteria it was baselined "
          "with  OK")
    return 0


def calibrate():
    """Break it three ways and require each to be caught, then require the clean run to be clean.

    The old calibration mutated a `- "` line, a shape that no longer exists anywhere in QUEUE.md,
    so it asserted on a corpus of zero — WORK.md's open list records it as unable to prove itself.
    These mutate the real current shape.
    """
    text = (pathlib.Path(".") / QUEUE).read_text(encoding="utf-8", errors="replace")
    found = criteria(text)
    # The victim is the first baselined item with two or more criteria whose first
    # criterion's bullet line occurs exactly once in the file. A criterion repeated
    # verbatim under two items (ADMIN-CLARITY's "Each numbered line is built, or
    # carries a written ruling, in this item." is one) cannot prove a loss: mutating
    # one copy leaves the item's parsed criteria untouched, and the calibration
    # reported itself blind after the 2026-11-11 re-strike changed the first victim.
    all_lines = text.split("\n")
    def bullet_line(crit):
        hits = [l for l in all_lines
                if l.strip().startswith("- ") and crit[:40] in re.sub(r"\s+", " ", l)]
        return hits[0] if len(hits) == 1 else None
    victim = line = None
    for ident in sorted(BASELINE):
        if len(found.get(ident, [])) >= 2:
            cand = bullet_line(found[ident][0])
            if cand is not None:
                victim, line = ident, cand
                break
    if victim is None:
        print("  calibration found no unambiguous criterion to mutate — it cannot prove itself")
        return 1
    ok = True

    def check(label, mutated):
        nonlocal ok
        assert mutated != text, f"calibration for '{label}' was a no-op — it proves nothing"
        lost, changed, new, gone = report(criteria(mutated))
        named = [i for i, *_ in lost] + [i for i, *_ in gone] + [i for i, *_ in changed]
        caught = victim in named
        print(f"  {label:<26} -> {'DETECTED, names ' + victim if caught else 'NOT DETECTED — the check is blind'}")
        ok &= caught

    # 1. drop a whole criterion line
    check("drop one criterion", text.replace(line + "\n", "", 1))
    # 2. weaken one in place, same count
    check("weaken one in place", text.replace(line, line.rstrip() + " (or thereabouts)", 1))
    # 3. delete the item's whole Accept section by renaming its heading
    body = text.split("\n## " + victim, 1)
    check("rename the Accept heading",
          body[0] + "\n## " + victim + body[1].replace("### Accept", "### Notes", 1))

    lost, changed, new, gone = report(criteria(text))
    clean = not (lost or changed or gone)
    print(f"  {'unmodified':<26} -> {'clean' if clean else 'FALSE POSITIVE'}")
    return 0 if (ok and clean) else 1


def rebaseline():
    found = criteria((pathlib.Path(".") / QUEUE).read_text(encoding="utf-8", errors="replace"))
    lost, changed, new, gone = report(found)
    print(f"# would change: {len(lost)} lost, {len(changed)} reworded, {len(new)} new, {len(gone)} gone")
    print("BASELINE = {")
    for ident in sorted(found):
        print(f'    "{ident}": ({len(found[ident])}, "{digest(found[ident])}"),')
    print("}")
    return 0


if __name__ == "__main__":
    if "--calibrate" in sys.argv:
        sys.exit(calibrate())
    if "--rebaseline" in sys.argv:
        sys.exit(rebaseline())
    rc = main()
    sys.exit(rc if "--strict" in sys.argv else 0)
