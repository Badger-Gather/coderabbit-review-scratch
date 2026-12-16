#!/usr/bin/env python3
"""
docs_budget.py — the guard against documentation re-growing.

WHAT WENT WRONG, TWICE. In July 2026 the set of documents a session had to read before writing
code reached ~320 KB, one fact lived in four files and they drifted, and superseded documents kept
being followed because nothing at the top of them said they were dead. That was cut to six
documents on 14 August. By 18 August the tree carried six root documents, five archive folders, a
`archive/history-20260916/` of 35 superseded prompts, and two more inventories that had gone stale — because
nothing stopped a new document being added, only a rule saying not to.

A rule in a document is advisory. This is not.

Run it from the package root. LIKE EVERY OTHER CHECK HERE, THE RESULT IS ITS STDOUT, not its exit
code: it prints findings and exits 0 unless you pass --strict.

    python3 tools/docs_budget.py
    python3 tools/docs_budget.py --strict     # exit 1 if any P1
    python3 tools/docs_budget.py --calibrate  # prove each check can fail

Adjust a budget deliberately, in a commit that says why. Raising a budget to make a warning go
away is the exact move this file exists to make visible.
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---- 1. the bootstrap ------------------------------------------------------------------------
# Everything a session reads before it writes a line of code. README.md is the document map and
# CLAUDE.md is loaded automatically; between them they are the whole session-start cost.
# The budget is 17 KB, and the script prints the current size on every run. Headroom for one document
# to grow is the point, and a budget set far above the real cost is a decoration.
#
# RAISED FROM 16 KB ON 30 NOVEMBER 2026, deliberately and on the record: the stylised README of
# 29 November 2026 is 1.1 KB larger than the one it replaced, and section 2 below requires README
# to name every governing document — with all 31 named, the two files no longer fit in 16 KB with
# any headroom at all. The alternative was cutting owner-approved README copy to fit a number;
# the number moved instead, here, where the move is visible.
BOOTSTRAP = ["CLAUDE.md", "README.md"]
BOOTSTRAP_BUDGET_KB = 17

# ---- 2. the authoritative set ----------------------------------------------------------------
# THE CHECK THAT REPLACES THE SUPERSESSION-BANNER CHECK. The old one verified that ten named files
# in archive/history-20260916/ each carried a banner saying they were dead. That is a check on the tidiness of
# a graveyard. This one asserts something that matters: the documents that govern are EXACTLY the
# ones README.md names, so a seventh cannot appear without somebody deciding it in this file.
#
# AND UNTIL 16 SEPTEMBER 2026 IT DID NOT DO THAT. The sentence above had been here since August
# while the code compared the tree against this Python set alone and read README.md only for its
# byte size. So the two halves of "EXACTLY the ones README.md names" were never compared with
# each other: five entries in this set — ADMIN-DASHBOARD, HOME-RECOVERY, RUNBOOK-backend,
# CHANGELOG-HANDOFF, PORT-SAFETY-PROMPT — were in no part of README at all, and the check that
# was supposed to notice was structurally blind to it (CONT-2). `declared_by_readme()` below now
# reads them out of README and `main()` asserts the equality both ways.
#
# Anything else under docs/ must be source material or a runbook, and those live in the two
# folders named below. A loose .md at docs/ top level that is not in AUTHORITATIVE is a finding.
AUTHORITATIVE = {
    "README.md",
    "CONTRIBUTING.md",
    "AGENTS.md",
    "CLAUDE.md",
    "WORDING-RULES.md",
    "MAP.md",
    "docs/ARCHITECTURE.md",
    "docs/BUILD-AND-DEPLOY.md",
    "docs/CHECKS.md",
    "docs/DEVELOPMENT.md",
    "docs/PREVIEW-STANDARD.md",
    "docs/DECISIONS.md",
    "docs/WORK.md",
    # data and records, named so they are not mistaken for governing documents
    "docs/EVENTS-DECISIONS.md",
    "docs/ADMIN-DASHBOARD.md",
    "docs/HOME-RECOVERY.md",
    "docs/RUNBOOK-backend.md",
    "docs/CHANGELOG-HANDOFF.md",
    "docs/PORT-SAFETY-PROMPT.md",
    # the feature-switch register (owner ruling, 28 November 2026, GitHub practices item 7)
    "docs/FEATURE-SWITCHES.md",
    "archive/INDEX.md",
    "QUEUE.md",
    # the publish record, kept by the publish step (the versioning build, 28 November 2026)
    "PUBLISHES.md",
    # the apple-design motion port, the continuity, header and glass port, the landmark set and the
    # seasonal layer, September 2026
    "docs/APPLE-DESIGN-PORT-PLAN-20260908.md",
    "docs/CONTINUITY-HEADERS-GLASS-PORT-PLAN-20260913.md",
    "docs/PEOPLE-PORT-PLAN-20260915.md",
    "docs/GOALS-PORT-PLAN-20261002.md",
    "docs/MADISON-LANDMARKS.md",
    # the org chart, 5 October 2026 (ORG-8): how it is maintained after its builders have left
    "docs/ORG-CHART.md",
    "HALLOWEEN-THEME-NOTE.md",
    # volunteer sign-ups on Connect, 20 October 2026: how directors run them; the directors sender and the backup workbook
    "docs/VOLUNTEER-SIGNUPS.md",
}
SOURCE_DIRS = ("docs/sources/", "docs/signin-rebuild/", "docs/directorates/", "repo/")

# ---- 3. the queue --------------------------------------------------------------------------
# QUEUE.md holds every open item's acceptance criteria. It is not in BOOTSTRAP because a session
# opens ONE item, never the file — and that is only honest while an item stays small enough to
# open on its own.
QUEUE_FILE = "QUEUE.md"
QUEUE_ITEM_BUDGET_KB = 10


def _scan_docs():
    """Every .md at the root, in docs/ and in archive/, minus the source folders.

    Returns (paths, source). `source` is "git" when git answered and "the disk" when it could
    not — a copy made without history legitimately sees a different file set, and the line says
    so rather than reporting a difference it cannot explain. Same fallback as tools/make_map.py.
    """
    files, source = [], "git"
    try:
        r = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True)
        files = [l for l in r.stdout.splitlines() if l.strip()]
    except (OSError, ValueError):
        files = []
    if not files:
        source = "the disk"
        files = [str(p.relative_to(ROOT))
                 for p in list(ROOT.glob("*.md")) + list((ROOT / "docs").glob("*.md"))
                 + list((ROOT / "archive").glob("*.md"))]
    out = set()
    for rel in files:
        if not rel.endswith(".md"):
            continue
        if rel.startswith(SOURCE_DIRS):
            continue
        head = rel.rsplit("/", 1)[0] if "/" in rel else ""
        if head not in ("", "docs", "archive"):
            continue
        out.add(rel)
    return out, source


# Set by calibrate() to test the README half against text that is not on disk. Never set in a
# real run — a check that reads a substitute corpus in production is not reading the corpus.
_README_OVERRIDE = None


def declared_by_readme(text=None):
    """The governing set as README.md itself names it.

    Every backticked path ending in `.md` counts, wherever in README it appears — the table of
    questions, the paragraph naming the records that are not in the table, and the line naming
    `archive/INDEX.md`. All three are README declaring a document, and reading only the table
    would call the other eight undeclared.

    SCOPE IS THE SAME RULE `_scan_docs()` USES: the repository root, `docs/` top level and
    `archive/` top level. That is what keeps `seasonal-themes/README.md` — which README names,
    and which is a different set with its own queue — out of this one, by the same test that
    keeps it out of the scan it is compared against.

    A bare filename resolves the way a reader resolves it: to the root if a file of that name is
    there, otherwise to `docs/`. README writes `RUNBOOK-backend.md` and `MAP.md` in the same
    sentence shape and they live in different places.

    README.md itself is added by name. The map is part of the set it declares, and it cannot
    name itself in its own table without reading as a loop.
    """
    src = _README_OVERRIDE if _README_OVERRIDE is not None else (read("README.md") or "")
    out = {"README.md"}
    for raw in re.findall(r"`([^`\n]+\.md)`", src):
        rel = raw.strip().lstrip("./")
        if "/" not in rel:
            rel = rel if (ROOT / rel).exists() else (
                f"docs/{rel}" if (ROOT / "docs" / rel).exists() else rel)
        head = rel.rsplit("/", 1)[0] if "/" in rel else ""
        if head not in ("", "docs", "archive"):
            continue
        out.add(rel)
    return out


def kb(n):
    return f"{n / 1024:.1f} KB"


def read(rel):
    p = ROOT / rel
    return p.read_text(encoding="utf8", errors="replace") if p.exists() else None


def main():
    strict = "--strict" in sys.argv
    findings = []

    # 1. bootstrap size
    total = 0
    missing = []
    for f in BOOTSTRAP:
        t = read(f)
        if t is None:
            missing.append(f)
        else:
            total += len(t.encode("utf8"))
    if missing:
        findings.append(("P1", f"the bootstrap names {', '.join(missing)}, which does not exist"))
    budget = BOOTSTRAP_BUDGET_KB * 1024
    verdict = "OK" if total <= budget else "OVER"
    print(f"  session-start cost: {kb(total)} of {BOOTSTRAP_BUDGET_KB} KB budget  {verdict}")
    if total > budget:
        findings.append(("P1", f"the session-start read is {kb(total)}, over the "
                               f"{BOOTSTRAP_BUDGET_KB} KB budget. Move material into a document "
                               f"a session opens on demand, or retire one."))

    # 2. the authoritative set is exactly what README names
    #
    # READ FROM GIT, NOT FROM THE DISK. A document only governs if it arrives in a clone, and a
    # working folder is not a clone: this one carried 81 untracked files at its root on 20 August,
    # twelve of them .md notes belonging to sessions still running. Globbing the disk reported all
    # twelve as undeclared governing documents and turned `npm run check` red for scratch paper —
    # and a gate that is wrong in the folder people work in is a gate they turn off. Nothing is
    # weakened: a document that is committed is still caught, which is the case the guard is for.
    # tools/make_map.py and tools/precommit_check.py already read git; this makes it three.
    scanned, source = _scan_docs()
    extra = sorted(scanned - AUTHORITATIVE)
    gone = sorted(f for f in AUTHORITATIVE if not (ROOT / f).exists())
    print(f"  the authoritative set: {len(AUTHORITATIVE) - len(gone)} of {len(AUTHORITATIVE)} present, "
          f"{len(extra)} unaccounted for  {'OK' if not extra and not gone else 'CHECK'}"
          f"{'' if source == 'git' else '  (read from the disk — no git here)'}")
    if extra:
        findings.append(("P1", "document(s) at the top level that nothing declares: "
                               + ", ".join(extra)
                               + ". Either add it to AUTHORITATIVE in tools/docs_budget.py and to "
                                 "README.md's table, or move it under docs/sources/, or delete it. "
                                 "A document nobody declared is how the last two pile-ups started."))
    if gone:
        findings.append(("P1", "declared and missing: " + ", ".join(gone)))

    # 2b. README and the governing set name the same documents — the assertion the comment at the
    # top of AUTHORITATIVE has always claimed and this file did not make until 16 September 2026.
    # BOTH WAYS, because the two failures are different failures. A document in README and not in
    # AUTHORITATIVE is a governing document nobody decided on. A document in AUTHORITATIVE and not
    # in README is the CONT-2 case: it governs, the check counts it, and the reader who is told to
    # open one document is never told it exists.
    named = declared_by_readme()
    only_readme = sorted(named - AUTHORITATIVE)
    only_set = sorted(AUTHORITATIVE - named)
    diff = ["+" + f for f in only_readme] + ["-" + f for f in only_set]
    print(f"  {len(named)} declared in README, {len(AUTHORITATIVE)} in the governing set, "
          f"symmetric difference: {', '.join(diff) if diff else 'none'}  "
          f"{'OK' if not diff else 'CHECK'}")
    if only_readme:
        findings.append(("P1", "README.md names " + ", ".join(only_readme)
                               + ", which AUTHORITATIVE in tools/docs_budget.py does not. A "
                                 "document is added to the set in this file and to README's "
                                 "table in the same commit, or it is not added."))
    if only_set:
        findings.append(("P1", "AUTHORITATIVE names " + ", ".join(only_set)
                               + ", which README.md does not. A document that governs and that "
                                 "the document map never mentions is a document nobody will "
                                 "open — that is how docs/RUNBOOK-backend.md sat unreachable "
                                 "until 16 September 2026."))

    # 3. no queue item bigger than a session should have to read
    q = read(QUEUE_FILE)
    if q is None:
        print(f"  queue: {QUEUE_FILE} is absent — nothing to check")
    else:
        parts = re.split(r"^### ", q, flags=re.M)[1:]
        over = []
        for part in parts:
            name = part.split("\n", 1)[0].split()[0] if part.strip() else "?"
            size = len(part.encode("utf8"))
            if size > QUEUE_ITEM_BUDGET_KB * 1024:
                over.append((name, size))
        print(f"  queue: {len(parts)} items, largest "
              f"{kb(max((len(p.encode('utf8')) for p in parts), default=0))}, "
              f"{len(over)} over the {QUEUE_ITEM_BUDGET_KB} KB per-item budget  "
              f"{'OK' if not over else 'CHECK'}")
        for name, size in over:
            findings.append(("P2", f"queue item {name} is {kb(size)} — an item a session must read "
                                   f"in full is session-start cost by another name"))

    p1 = [f for f in findings if f[0] == "P1"]
    p2 = [f for f in findings if f[0] == "P2"]
    if findings:
        print()
        for level, msg in findings:
            print(f"{level}  {msg}")
    print()
    print(f"docs_budget: {len(p1)} P1, {len(p2)} P2")
    return 1 if (strict and p1) else 0


def calibrate():
    """Prove each check can fail. A guard nobody has broken on purpose is a guard nobody tested."""
    import io, contextlib
    global BOOTSTRAP_BUDGET_KB, AUTHORITATIVE, _README_OVERRIDE
    results = []

    def run():
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            main()
        return buf.getvalue()

    real_budget = BOOTSTRAP_BUDGET_KB
    BOOTSTRAP_BUDGET_KB = 0
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        main()
    results.append(("bootstrap budget", "over the" in buf.getvalue()))
    BOOTSTRAP_BUDGET_KB = real_budget

    real_set = set(AUTHORITATIVE)
    AUTHORITATIVE = {x for x in AUTHORITATIVE if x != "README.md"}
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        main()
    results.append(("undeclared document", "nothing declares" in buf.getvalue()))
    AUTHORITATIVE = real_set

    AUTHORITATIVE = real_set | {"docs/DOES-NOT-EXIST.md"}
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        main()
    results.append(("declared and missing", "declared and missing" in buf.getvalue()))
    AUTHORITATIVE = real_set

    # The two directions of the README comparison, broken one at a time against a substitute
    # README rather than the real one — the real file is what the run under test is asserting
    # about, and editing it to prove the check works is the break that ships.
    real_readme = read("README.md") or ""

    _README_OVERRIDE = real_readme + "\n| A question nobody asked | **`docs/BOGUS-PLAN.md`** |\n"
    out = run()
    results.append(("a row in README that nothing declares",
                    "README.md names docs/BOGUS-PLAN.md" in out))

    _README_OVERRIDE = real_readme.replace("**`docs/CHECKS.md`**", "the checks document")
    out = run()
    results.append(("a governing document README stopped naming",
                    "AUTHORITATIVE names docs/CHECKS.md" in out))
    _README_OVERRIDE = None

    ok = all(r[1] for r in results)
    for name, passed in results:
        print(f"  {'ok  ' if passed else 'FAIL'} {name} — the check fires when it should")
    print(f"docs_budget calibrate: {'OK' if ok else 'FAIL'} — {sum(r[1] for r in results)}/{len(results)}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(calibrate() if "--calibrate" in sys.argv else main())
