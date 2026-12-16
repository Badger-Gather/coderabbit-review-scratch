#!/usr/bin/env python3
"""
make_map.py — writes MAP.md: where every file is and what it does.

WHY THIS IS GENERATED AND NOT TYPED. This package has paid for hand-maintained inventories
four times. `repo/CLAUDE.md`'s "What the pieces are" table, `ARCHITECTURE.md` section 2, the
archived `TRANSFER.md` and `MANIFEST.txt` all listed files, and all four drifted: MANIFEST.txt
describes a directory structure that no longer exists, and TRANSFER.md gives a colour the code
contradicts. The rule this package already holds — "never write a figure into prose, write the
command that produces it" — applies to a file listing exactly as it applies to a gate count.
So every number, name, tier, route and module id below is read out of the tree at run time.

The ONE hand-written part is PURPOSE. What a folder is *for* cannot be derived from its
contents, so the `PURPOSE` table near the top of this file carries one line each, and a
directory that appears in the tree with no entry there is REPORTED, not silently skipped.
That is the whole maintenance surface: add a folder, add a line.

    python3 tools/make_map.py                # write MAP.md (and MAP.html with --html)
    python3 tools/make_map.py --check        # print findings if MAP.md is stale or git and the disk disagree; never writes
    python3 tools/make_map.py --check --strict   # exit 1 as well

LIKE EVERY OTHER CHECK HERE, THE RESULT IS ITS STDOUT, NOT ITS EXIT CODE. --check prints a
verdict line beginning `MAP OK` or `MAP P1`, so an empty stdout means it did not run.
"""

import fnmatch
import json
import os
import re
import subprocess
import sys
import unicodedata
from datetime import date
from pathlib import Path

# BSI_ROOT is the package-root override every gate here already honours. It exists so the map
# can be generated against a PRISTINE extracted copy and diffed against this one — a diff of
# listings names the file that moved, where a diff of totals only says a number did.
ROOT = Path(os.environ.get("BSI_ROOT") or Path(__file__).resolve().parent.parent).resolve()
OUT_MD = ROOT / "MAP.md"
OUT_HTML = ROOT / "MAP.html"
# True only when git is unavailable; tracked() sets it, and listed() then globs as this file always did.
GLOB_TABLES = False

# --------------------------------------------------------------------------------------
# The one hand-written table: what a directory is FOR. Everything else is read from disk.
# A directory holding tracked files and missing from here is reported as a finding, so this
# table cannot quietly fall behind the tree.
# --------------------------------------------------------------------------------------
PURPOSE = {
    "assets":      ("The repository README's artwork: the header and trail pictures, and the brand lockups under brand/ that the header carries. Added 29 November 2026 with the stylised README.", "reference"),
    "centre":      ("The centre console: its own site, its own database, its own migrations — the registry of instances and the signed channel's sending half. It holds no member content, is never connected to GitHub, and is deployed only on the owner's command. Added 2 December 2026 (multi-organisation Phase 5); centre/README.md is its manual.", "edit with care"),
    "org":         ("One config file per organisation running an instance of this software: its names, domains, sign-in facts, operator account, taxonomy and door pairings. Public facts only — secrets live in the environment. Added 29 November 2026 (multi-organisation Phase 1); org/README.md says what may never go in one.", "EDIT THIS"),
    "repo":        ("The site itself. The only directory whose contents reach members.", "EDIT THIS"),
    "netlify":     ("The backend: one function, its actions, its libraries, its migrations.", "EDIT THIS"),
    "ops":         ("Build, runners, one-off probes and the brief/report ledger.", "edit with care"),
    "previews":    ("The scan reports the accessibility runs write: the axe sweep's a11y-report.json and the second-engine cross-check's a11y-crosscheck-report.json. Added 6 December 2026 with the cross-check.", "reference"),
    ".github":     ("GitHub Actions. checks.yml runs tier 1 on every push and pull request and reports; it never deploys, never pushes and holds only contents:read. Added 16 September 2026 — before it this repository had no CI at all, and the only workflow file sat under repo/ where GitHub never reads it.", "build"),
    "gates":       ("The checks. Each prints findings and exits 0.", "edit with care"),
    "assets":      ("The repository README artwork: the brand lockups and the header and trail pictures the stylised README renders. Added 29 November 2026 with the stylised README.", "reference"),
    "evidence":    ("Verification evidence for a build — rendered screenshots and measured runs, kept with the branch that produced them. Added 12 November 2026 for the Project Dashboard width pass.", "reference"),
    "seasonal-themes": ("The seasonal layer: its documents, one instruction file per theme, and since 10 September 2026 the engine and theme folders themselves under assets-themes/, kept out of the shipped assets until the theme is wired.", "edit with care"),
    "season-tools": ("The seasonal layer's tooling: the preview builder, the isolation check, the art sheet and the two browser verifications. What they write is ignored by git and stays on the machine that ran them. Nothing here ships.", "edit with care"),
    "_skel":       ("The skeleton audit's written run. Its report.json and full-run.txt are regenerated every run and are ignored.", "reference"),
    "_run":        ("The 27 August refresh run: its run file, its log, the screenshot rig and the phase scripts. The pictures it takes are not committed.", "reference"),
    "_decisions":  ("Settled owner decisions, one document per round. The decision and its why, not the work.", "reference"),
    "tools":       ("Python utilities: exports, guards, budgets, this map.", "edit with care"),
    "apps-script": ("Google Apps Script projects bound to the organization's workbooks. form-sync/ is the form sync's automated half: it reads the EXEC workbook's form tabs and pushes dated events to Connect. Source only — a project is installed by pasting its files into the workbook's own Apps Script project (SETUP.md in each).", "edit with care"),
    "docs":        ("The authoritative documents, plus the source material a shipped page was written from. One is a page to open rather than read: APPLE-DESIGN-MOTION-BENCH.html, the apple-design port's Motion Bench, its token values as of 8 September 2026.", "reference"),
    "doc":         ("Architecture decision records (doc/adr/): short immutable records of the standing decisions, one per file, each citing its source. Added 7 December 2026 (Workstream 5). docs/DECISIONS.md stays the full dated record.", "reference"),
    "archive":     ("An index of what was removed and the commit it can be recovered from, and from 13 September 2026 dated folders of what was retired on purpose and kept on disk (madison-landmarks-20260913/).", "history"),
    "evidence":    ("Screenshots captured as proof by build runs, kept with the work that produced them.", "reference"),
    "brand":       ("Brand originals. The site copies live under repo/assets/img.", "reference"),
    "assets":      ("Artwork for the repository README: the header and trail pictures in light and dark, and the brand lockups under brand/ they were built from. Added 29 November 2026 with the stylised README. The site's own pictures live under repo/assets/.", "reference"),
    "style-guide": ("The Brand & Style Guide's own source — the standalone site the guide was, kept as the archival original after the 23 November 2026 merge moved it into Connect as a module. The module's live copy is repo/modules/style-guide.json, converted from it.", "reference"),
    "preview":     ("GENERATED. The folded single-file preview. Never hand-edit.", "GENERATED"),
    "public":      ("GENERATED by ops/build_public.mjs. The published bundle.", "GENERATED"),
    "out":         ("GENERATED copy-review exports. Rebuilt in one command.", "GENERATED"),
    "shots":       ("GENERATED screenshots from probe runs.", "GENERATED"),
    "_xfer":       ("Transfer scratch. Never committed.", "scratch"),
    "node_modules": ("Installed dependencies.", "GENERATED"),
    ".claude":     ("This project's own commands, hooks and rules for a coding session.", "edit with care"),
    ".githooks":   ("The commit and push hooks. The only things here that refuse instead of reporting.", "edit with care"),
    ".netlify":    ("Netlify CLI state.", "GENERATED"),
    "skill-observations": ("The skill-improvement log. Not part of the site.", "reference"),
}

# Files at the root that are load-bearing, and why. Same rule: a tracked root file missing
# from here is reported.
ROOT_FILES = {
    "README.md":        "Start here. What this is, and which of the six documents answers your question.",
    "CONTRIBUTING.md":  "The route a change takes: branch, checks, gathered set, and the owner's push to main.",
    "AGENTS.md":        "Repository instructions for agents: rules, commands and action boundaries.",
    "CLAUDE.md":        "Loaded automatically at the start of every session. The rules and the commands.",
    "WORDING-RULES.md": "Existing website wording preferences, carried with the repository.",
    "MAP.md":           "GENERATED by tools/make_map.py. Where every file is and what it does.",
    "QUEUE.md":         "Acceptance criteria. Data — open one item, never the file.",
    "PUBLISHES.md":     "One line per publish: date, version, commit, Netlify deploy and migration level. Appended by the publish step.",
    "feature_list.json": "The hardening set's feature list (Q-1236): each feature with the runnable check that proves it and its recorded pass evidence.",
    "netlify.toml":     "Netlify configuration: build command, headers, cache rules, redirects.",
    "package.json":     "Dependencies and the three scripts: build, dev, check.",
    "package-lock.json": "Locked dependency versions.",
    ".gitignore":       "What never gets committed, each pattern with the reason it exists.",
    ".editorconfig":    "Indent, charset, line endings and trailing whitespace. The repository has no linter, formatter or type-checker, so this is the whole of the consistency control and every editor honours it with nothing installed.",
    "HALLOWEEN-THEME-NOTE.md": "The Halloween seasonal layer as built on 6 September 2026: what was drawn, what was rejected and why, how it is verified. Preview only; nothing is wired.",
    "season-wiring.patch": "The unapplied wiring of the seasonal layer: one script line in index.html and one config value. Applying it is a ruling.",
    ".mcp.json":        "MCP server configuration for a coding session.",
    "where.json":       "The where-used index, read by repo/scripts/resolve_where.mjs.",
    "picture-overrides.json": "Profile-photo overrides, read by repo/scripts and the picture tooling.",
}

TIER_MEANING = {
    "public": "anyone, signed out",
    "user":   "any signed-in member",
    "admin":  "any director",
    "area":   "a director, scoped to their own directorate",
    "super":  "super admin only",
}


def git_z(*args):
    """A git listing as a list of paths, or None if git could not run.

    NUL-separated on purpose. Without -z git C-quotes every path holding a byte outside ASCII, and
    a quoted path names no file on disk, so disk_vs_git() would report it twice: once as tracked
    and absent, once as on disk and unexplained."""
    try:
        r = subprocess.run(["git", *args, "-z"], cwd=ROOT, capture_output=True)
    except (OSError, ValueError):
        return None
    if r.returncode != 0:
        return None
    return [os.fsdecode(p) for p in r.stdout.split(b"\0") if p]


def git_flag(name):
    """A boolean git setting of ROOT's repository; False when unset or when git cannot say."""
    try:
        return subprocess.run(["git", "config", "--bool", name], cwd=ROOT, capture_output=True,
                              text=True).stdout.strip() == "true"
    except (OSError, ValueError):
        return False


def listed(files, folder, pattern, deep=False):
    """What `(ROOT / folder).glob(pattern)` would list, or `.rglob(pattern)` with deep=True, read
    from the one file list build() gathered instead of from the disk.

    ADM-251, 13 September 2026. The headline counted `git ls-files` while seven listings in this
    file globbed the disk, so the map said "1317 tracked files (git)" above rows git had never
    seen. Measured in a clone: of six untracked files planted across the tree, the four in globbed
    folders reached twelve lines of MAP.md (front-end rows, a library row, a migration and its
    count, import edges and importer counts, two diagram nodes, and a route-table P1 that blamed
    the parser), and the two in folders already read from git reached none. An ignored Finder
    .DS_Store in repo/assets/js became a table row the same way. A tracked path the disk has lost
    is left out here, as a glob would leave it, and disk_vs_git() names it.

    Without git there is no tracked list, only the walk, and the walk cannot stand in for a glob:
    it keeps regular files and drops everything under a node_modules. So in that mode this globs
    exactly as the generator always did."""
    if GLOB_TABLES:
        here = ROOT / folder
        if not here.exists():
            return []
        return sorted(here.rglob(pattern) if deep else here.glob(pattern))
    base = folder.rstrip("/") + "/"
    depth = pattern.count("/")
    out = []
    for f in files:
        if not f.startswith(base):
            continue
        rest = f[len(base):]
        name = rest.rsplit("/", 1)[-1] if deep else rest
        if (deep or rest.count("/") == depth) and fnmatch.fnmatchcase(name, pattern):
            p = ROOT / f
            # What a glob yields: a file, or a link whether or not it resolves. Never a directory
            # git records as one entry, which is a submodule.
            if os.path.islink(p) or os.path.isfile(p):
                out.append(p)
    return sorted(out)


def disk_entries(untracked, gitlinks, failed):
    """Every entry under ROOT in git's own terms, as a set of paths.

    A file is one entry, and so is a symbolic link, which is never followed. A directory is one
    entry, never entered, only where git makes it one: a submodule (a gitlink in the index,
    initialised or still empty), or another repository git lists whole as untracked ("dir/").
    Walked file by file, a worktree under .claude/worktrees/ came back as 1,315 paths git could not
    account for; collapsed wherever any .git stood, a folder where someone had run `git init` over
    tracked files hid them from the walk. .git itself is skipped, and where git folds case so
    is .GIT, as git does. Names are precomposed when git precomposes them, or a decomposed name
    here never equals the name git holds; a submodule folder renamed only by case is still the
    submodule. A directory that cannot be read is appended to `failed`, never walked past in
    silence."""
    nfc, folds = git_flag("core.precomposeunicode"), git_flag("core.ignorecase")
    norm = (lambda s: unicodedata.normalize("NFC", s)) if nfc else (lambda s: s)
    key = (lambda s: s.casefold()) if folds else (lambda s: s)
    dotgit = (lambda n: n.casefold() == ".git") if folds else (lambda n: n == ".git")
    linked = {g.casefold() for g in gitlinks} if folds else set(gitlinks)
    out = set()
    for top, dirs, names in os.walk(ROOT, onerror=lambda e: failed.append(e.filename)):
        rel = os.path.relpath(top, ROOT)
        base = "" if rel == "." else norm(rel) + "/"
        descend = []
        for n in dirs:
            p, here = os.path.join(top, n), base + norm(n)
            if dotgit(n):
                continue
            if os.path.islink(p) or key(here) in linked:
                out.add(here)
            elif here + "/" in untracked:
                out.add(here + "/")
            else:
                descend.append(n)
        dirs[:] = descend
        out.update(base + norm(n) for n in names if not dotgit(n))
    return out


def disk_vs_git(files, source):
    """What git tracks beside what this disk holds, or None without git, when there is one list.

    Every tracked path must be on the disk, unless git itself keeps it off (a sparse checkout).
    Every entry on the disk beyond the tracked set is ignored (preview/, public/, node_modules/,
    .DS_Store: counted, never a finding, or every machine would carry a P1), untracked (a P1:
    `git add -A` would take it, and no table lists it), or neither, which means the two readings
    disagree and is a P1 of its own. Every sort comes from one of git's own listings (untracked,
    ignored, deleted, skip-worktree, gitlinks), matched on the entry or on a directory git lists
    whole; none of git's rules is re-implemented here. The first version asked `git check-ignore`
    path by path, and one path inside a submodule made git refuse the whole batch. The second
    decided for itself what counted as another repository, and a folder holding tracked files
    under a stray .git came out as two false P1s."""
    if source != "git":
        return None
    in_git = set(files)
    listings = [git_z("ls-files", *a) for a in (("--others", "--exclude-standard"),
                                                ("--others", "--ignored", "--exclude-standard", "--directory"),
                                                ("--deleted",), ("-t",), ("-s",))]
    if any(x is None for x in listings):
        return {"failed": True}
    others, ignored, deleted, tagged, staged = listings
    unt, ign, gone = set(others), set(ignored), set(deleted)
    sparse = {e[2:] for e in tagged if e[:2] == "S "}
    gitlinks = {e.split("\t", 1)[1] for e in staged if e.startswith("160000 ") and "\t" in e}
    failed = []
    disk = disk_entries(unt, gitlinks, failed)

    def within(p, listing):
        parts = p.rstrip("/").split("/")
        return p in listing or any("/".join(parts[:i]) + "/" in listing for i in range(1, len(parts)))

    # A folder that cannot be opened hides nothing when git ignores it whole and tracks nothing in
    # it: a locked folder left in public/ or shots/ is not a finding, as git status says nothing.
    unread_dirs = sorted({os.path.relpath(p, ROOT) for p in failed})
    held = [u for u in unread_dirs if within(u + "/", ign) and not any(f.startswith(u + "/") for f in in_git)]
    unreadable = [u for u in unread_dirs if u not in held]
    # A folder that can be listed but not entered: its names are walked, nothing in it opens, and
    # git calls its tracked files deleted. The walk alone would call that tree matched.
    for p in sorted((disk & in_git) & gone):
        try:
            os.lstat(ROOT / p)
        except PermissionError:
            if os.path.dirname(p) not in unreadable:
                unreadable.append(os.path.dirname(p))
        except OSError:
            pass
    unreadable.sort()

    def unread(p):
        return any(p == u or p.startswith(u + "/") for u in unreadable)

    beyond = sorted(disk - in_git)
    untracked = [p for p in beyond if within(p, unt)]
    ignored_here = [p for p in beyond if not within(p, unt) and within(p, ign)]
    unexplained = [p for p in beyond if not within(p, unt) and not within(p, ign)]
    absent = sorted(p for p in in_git - disk if not unread(p))
    missing = [p for p in absent if p in gone and p not in sparse]
    outside = [p for p in absent if p in sparse]
    elsewhere = [p for p in absent if p not in gone and p not in sparse]
    # On a case-insensitive disk a name renamed by case outside git, or held in git in another
    # Unicode form, is found under the tracked name and walked under the other. Name the pair once
    # rather than as two riddles, and never tell the reader to commit the second spelling.
    fold = lambda s: unicodedata.normalize("NFC", s).casefold()
    by_fold = {fold(p): p for p in elsewhere}
    pairs = []
    for u in unexplained + untracked:
        t = by_fold.get(fold(u))
        if t is not None and all(t != x for x, _ in pairs):
            pairs.append((t, u))
    pairs.sort()
    paired_t, paired_u = {t for t, _ in pairs}, {u for _, u in pairs}
    return {
        "disk": len(disk), "present": len(disk & in_git),
        "untracked": len([p for p in untracked if p not in paired_u]), "ignored": len(ignored_here),
        "others": sorted(p for p in unt if p not in paired_u), "beyond": beyond,
        "missing": missing, "sparse": len(outside), "case": pairs,
        "unreached": [p for p in elsewhere if p not in paired_t],
        "unexplained": [p for p in unexplained if p not in paired_u],
        "unreadable": unreadable,
    }


def disk_findings(d):
    """One P1 per path that git and the disk do not agree on, each naming the path."""
    k = d.get("disk")
    if not k:
        return []
    if k.get("failed"):
        return ["git listed the tracked files but not its other listings, so the disk was not compared"]
    out = [f"untracked, and MAP.md lists only tracked files: `{p}` — commit it, ignore it, or move it out of the tree"
           for p in k["others"]]
    out += [f"could not read `{u}/`, so nothing under it was compared — fix its permissions and run again"
            for u in k["unreadable"]]
    out += [f"tracked but not on disk, so in no table of MAP.md: `{p}` — restore it or commit its deletion"
            for p in k["missing"]]
    for t, u in k["case"]:
        if t.casefold() == u.casefold():
            out.append(f"tracked as `{t}` but on disk as `{u}` — the names differ only in case, which this disk ignores and Linux does not")
        else:
            out.append(f"tracked as `{t}` but on disk as `{u}` — the same name in another Unicode form; "
                       "rename it in git (git mv) rather than committing the other spelling")
    out += [f"tracked as `{p}`, and on disk only under another spelling or as another kind of entry"
            for p in k["unreached"]]
    out += [f"on disk and not tracked, yet git lists it neither as untracked nor as ignored: `{p}`"
            for p in k["unexplained"]]
    for name, path in sorted((d.get("action_untracked") or {}).items()):
        out.append(f"action `{name}` is served by the code but declared only in `{path}`, which git does not track — "
                   "its row in MAP.md names no file")
    return out


def counted(d):
    """The file count and where it came from, in the words every summary line shares."""
    k = d.get("disk")
    if k is None:
        return f"{len(d['files'])} files (walked, not git)"
    if k.get("failed"):
        return f"{len(d['files'])} tracked files, disk not compared"
    odd = len(k["unexplained"]) + len(k["case"])
    return (f"{len(d['files'])} tracked files"
            + (f" ({k['sparse']} outside the sparse checkout)" if k["sparse"] else "")
            + f", {k['disk']} on disk ({k['present']} tracked, {k['untracked']} untracked, {k['ignored']} ignored"
            + (f", {odd} unexplained" if odd else "") + ")")


def tracked():
    """Every file git tracks. Falls back to a walk when git is unavailable, and SAYS SO."""
    global GLOB_TABLES
    # An unmerged path is listed once per index stage, so mid-merge a table would repeat its row.
    files = list(dict.fromkeys(git_z("ls-files") or []))
    if files:
        return files, "git"
    GLOB_TABLES = True
    walked = []
    for p in ROOT.rglob("*"):
        if p.is_file() and ".git" not in p.parts and "node_modules" not in p.parts:
            walked.append(str(p.relative_to(ROOT)))
    return sorted(walked), "filesystem walk (git unavailable — this list is NOT what would be committed)"


def first_line_comment(path):
    """The first sentence of a file's leading comment. Empty when it has none.

    Deliberately shallow: it reads the top of the file and stops. A file whose first comment
    does not say what the file is for gets a blank cell here, and a blank cell is the signal
    to go and write one — not something for this script to invent.
    """
    try:
        text = path.read_text(encoding="utf8", errors="replace")[:4000]
    except OSError:
        return ""
    text = text.lstrip()
    body = ""
    if text.startswith('"""') or text.startswith("'''"):
        q = text[:3]
        end = text.find(q, 3)
        body = text[3:end if end > 0 else 400]
    elif text.startswith("/*"):
        end = text.find("*/")
        body = text[2:end if end > 0 else 400]
    elif text.startswith("//") or text.startswith("#!") or text.startswith("#"):
        lines = []
        for l in text.splitlines():
            s = l.strip()
            if s.startswith("#!"):
                continue
            if s.startswith("//") or s.startswith("#"):
                lines.append(s.lstrip("/# ").strip())
            elif lines:
                break
            elif s:
                break
        body = " ".join(lines)
    if not body:
        return ""
    body = re.sub(r"^\s*\*+\s?", "", body, flags=re.M)
    # Decorative rules — `===...`, `---...` — are a box, not a sentence. They used to land in
    # the table cell and push the real first line out of it.
    body = re.sub(r"[=~_]{4,}|-{6,}", " ", body)
    body = re.sub(r"\s+", " ", body).strip()
    # Stop at the first sentence end, so a long rationale does not land in a table cell.
    # Take sentences until there is enough to be useful. "GENERATED." on its own tells a
    # reader nothing they could act on; the sentence after it is the one that does.
    line = ""
    for m in re.finditer(r".+?(?:[.:](?=\s|$)|$)", body):
        line = body[:m.end()].strip()
        if len(line) >= 45:
            break
    if len(line) > 190:
        line = line[:187].rstrip() + "…"
    # A leading "name.py — " prefix repeats the column beside it.
    line = re.sub(r"^[\w./-]+\s+[—-]\s+", "", line)
    return line.replace("|", "\\|")


# EDIT-3/EDIT-4, 16 September 2026 — A STATIC SCAN THAT READS DOCUMENTATION AS CODE FAILS ON THE
# BEST-DOCUMENTED FILE, which is the same finding ops/p5_editlog.mjs's LOG-002 block records and
# fixes the same way. netlify/actions/people.mjs's adminResetPassword paragraph contains the words
# `tier: "super"` inside a comment; actions_by_regex() below searched every line for a tier and
# then walked UP for the nearest `name: {` to own it, so that sentence was attributed to whatever
# key-shaped line happened to sit above it — nothing at all before 16 September 2026 (counted as
# `unresolved`), and a `_log: {` afterwards, which the route table then reported as a 126th action
# the code does not have. Comments are blanked to spaces first, newlines kept so every line number
# and every indent still means what it meant. Block comments and whole-line `//` comments only:
# a trailing `//` is not stripped, because `https://` inside a string is not a comment and
# removing the rest of that line could take a real declaration with it.
_BLOCK_COMMENT_RE = re.compile(r"/\*[\s\S]*?\*/")
_LINE_COMMENT_RE = re.compile(r"^[ \t]*//.*$", re.M)


def blank_comments(text):
    """Every comment replaced by spaces, with newlines kept so line numbers do not move."""
    blank = lambda m: re.sub(r"[^\n]", " ", m.group(0))
    return _LINE_COMMENT_RE.sub(blank, _BLOCK_COMMENT_RE.sub(blank, text))


def actions_by_regex(files):
    """Actions and tiers read out of the source text. THE FALLBACK, not the answer.

    Kept because it needs nothing installed and runs anywhere. Its limits are known and were
    measured on 18 August 2026: it found 95 of 104, missing every action declared on ONE line
    (`contacts: { tier: "user", async run() { ... } },`) because it only ever looked for a key
    on a line of its own. That is why it is not the primary source any more — and why it is
    still here, as the second opinion that would have caught the gap on the day it opened.
    """
    found, unresolved = [], 0
    key_re = re.compile(r'^(\s*)([A-Za-z_$][\w$]*)\s*:\s*\{')
    # A dotted action name is not a legal unquoted key, so the route table quotes it:
    # `"me.focusOutline.set": {`. The unquoted pattern above can never see that line, which
    # is why the two readings disagreed 498 to 497 on 3 December 2026 — the code serves the
    # action and the text reading did not. A quoted key is the same declaration in the other
    # legal spelling, so it is read too.
    quoted_key_re = re.compile(r'^(\s*)["\']([A-Za-z_$][\w$.]*)["\']\s*:\s*\{')
    tier_re = re.compile(r'\btier\s*:\s*"([a-z]+)"')

    def key_name(line):
        k = key_re.match(line) or quoted_key_re.match(line)
        return k.group(2) if k else None

    for f in route_files(files):
        lines = blank_comments(f.read_text(encoding="utf8", errors="replace")).splitlines()
        for i, l in enumerate(lines):
            m = tier_re.search(l)
            if not m:
                continue
            here = key_name(l)
            if here:
                found.append((here, m.group(1), str(f.relative_to(ROOT))))
                continue
            # A `tier:` with code before it on its line is a value being read or written —
            # a ternary (`body.tier : "super"`), a payload object (`{ tier: "member" }`) —
            # not a declaration, and four of those were counted `unresolved` on 3 December
            # 2026. A declaration's tier stands at the start of its line, under its key.
            if l[:m.start()].strip():
                continue
            # tier on its own line: the nearest key above it owns it.
            name = None
            for j in range(i - 1, max(-1, i - 40), -1):
                name = key_name(lines[j])
                if name:
                    break
            if name:
                found.append((name, m.group(1), str(f.relative_to(ROOT))))
            else:
                unresolved += 1
    # A `tier:` inside a returned payload is not a route. De-duplicate and keep the first.
    seen, out = set(), []
    for n, t, f in found:
        if n not in seen:
            seen.add(n)
            out.append((n, t, f))
    out.sort()
    return out, unresolved


def route_files(files):
    src = listed(files, "netlify/functions", "api.mjs") + listed(files, "netlify/actions", "*.mjs")
    return [f for f in src if f.exists()]


def declaring_file(name, files):
    """Which route file declares `name`. Exact: the key at the start of a line — quoted
    when the name is dotted (`"me.focusOutline.set": {`), the only legal way to write such
    a key, so the quotes are part of the spelling, not decoration."""
    pat = re.compile(r'^\s*["\']?' + re.escape(name) + r'["\']?\s*:\s*\{')
    for f in route_files(files):
        for l in f.read_text(encoding="utf8", errors="replace").splitlines():
            if pat.match(l):
                return str(f.relative_to(ROOT))
    return ""


def actions(files, not_tracked=()):
    """Every backend action and its tier.

    PRIMARY SOURCE IS THE CODE ITSELF: node imports `ROUTES` from the function and reports what
    the router will actually dispatch. That is not a convenience — a map of who may call what is
    a security-shaped claim, and reading it out of source text means guessing at a shape that
    can legally be written four different ways.

    THE REGEX RUNS TOO, AND A DISAGREEMENT IS A FINDING. Two independent readings that agree
    are worth having; one reading that cannot be wrong does not exist. On 18 August 2026 they
    disagreed 104 to 95 on the first run, which is exactly the day this check earned its place.

    Returns (rows, unresolved, source, mismatch, loose), the last mapping each action the code
    serves from a file git does not track to that file.
    """
    rx_rows, unresolved = actions_by_regex(files)
    node_rows = None
    try:
        r = subprocess.run(
            ["node", "--input-type=module", "-e",
             'import { ROUTES } from "./netlify/functions/api.mjs";'
             'console.log(JSON.stringify(Object.keys(ROUTES).map(k => [k, ROUTES[k] && ROUTES[k].tier])));'],
            cwd=ROOT, capture_output=True, text=True, timeout=90)
        if r.returncode == 0 and r.stdout.strip():
            node_rows = json.loads(r.stdout.strip().splitlines()[-1])
    except (OSError, ValueError, subprocess.SubprocessError):
        node_rows = None

    if node_rows is None:
        return rx_rows, unresolved, ("source text only — node could not import the function, so "
                                     "this list is the regex reading and may under-report"), "", {}

    rows = sorted((str(k), str(t or "MISSING"), declaring_file(str(k), files)) for k, t in node_rows)
    rx_names = {n for n, _, _ in rx_rows}
    node_names = {n for n, _, _ in rows}
    missing = sorted(node_names - rx_names)
    extra = sorted(rx_names - node_names)
    # ADM-251. Node imports from the working tree, so an action declared in a file git does not
    # track (untracked or ignored) is served by the code and invisible to a reading of tracked
    # files. That is not the two readings disagreeing, and "fix the parser" would send the reader
    # to the wrong file. Without git there is no such file to look for.
    loose = {n: declaring_file(n, not_tracked) for n in missing} if not_tracked else {}
    loose = {n: f for n, f in loose.items() if f}
    missing = [n for n in missing if n not in loose]
    mismatch = ""
    if missing or extra:
        mismatch = (f"the two readings of the route table disagree — "
                    f"{len(node_names)} from the code, {len(rx_names)} from the source text"
                    + (f"; only in the code: {', '.join('`' + m + '`' for m in missing[:12])}" if missing else "")
                    + (f"; only in the text: {', '.join('`' + e + '`' for e in extra[:12])}" if extra else ""))
    return rows, unresolved, "imported from netlify/functions/api.mjs", mismatch, loose


def imports_graph(files):
    """Which backend file imports which. Module-level imports only, inside netlify/."""
    edges = set()
    for f in listed(files, "netlify", "*.mjs", deep=True):
        rel = str(f.relative_to(ROOT))
        try:
            text = f.read_text(encoding="utf8", errors="replace")
        except OSError:
            continue
        for spec in re.findall(r'^\s*import\s+[^;]*?from\s+["\'](\.[^"\']+)["\']', text, flags=re.M):
            target = os.path.normpath(os.path.join(os.path.dirname(rel), spec))
            edges.add((rel, target))
    return sorted(edges)


def registry():
    """The content modules, from repo/modules/registry.json — the map of the site."""
    p = ROOT / "repo" / "modules" / "registry.json"
    if not p.exists():
        return [], []
    d = json.loads(p.read_text(encoding="utf8"))
    return d.get("areas", []), d.get("modules", [])


def routes():
    p = ROOT / "gates" / "routes.json"
    if not p.exists():
        return []
    return json.loads(p.read_text(encoding="utf8")).get("routes", [])


def tables(files):
    """Database tables, from the migration files that create them."""
    out = []
    for mig in listed(files, "netlify/database/migrations", "*/migration.sql"):
        if not mig.is_file():
            continue
        text = mig.read_text(encoding="utf8", errors="replace")
        names = re.findall(r'create\s+table\s+(?:if\s+not\s+exists\s+)?["\']?(\w+)', text, flags=re.I)
        alters = re.findall(r'alter\s+table\s+["\']?(\w+)', text, flags=re.I)
        out.append((mig.parent.name, sorted(set(names)), sorted(set(alters) - set(names))))
    return out


def figures():
    """Counts that prose used to carry and got wrong — read from the files that own them.
    Added 3 Sep 2026: docs/CHECKS.md said 33 checks (37), ARCHITECTURE.md said app.js was
    23,700 lines (34,215), three documents gave three action counts. Numbers live here now."""
    def text(rel):
        p = ROOT / rel
        return p.read_text(encoding="utf8", errors="replace") if p.exists() else ""
    reg = text("gates/registry.mjs")
    chk = text("ops/check.mjs")
    fld = text("netlify/lib/fields.mjs")
    app = text("repo/assets/js/app.js")
    ev = text("repo/assets/js/pages/events.js")
    rows = re.findall(r'^\s*\{\s*id:\s*"[^"]+".*$', reg, flags=re.M)
    return {
        "checks": len(rows),
        "tier1": sum(1 for r in rows if re.search(r'tier:\s*1\b', r)),
        "broken": sum(1 for r in rows if not re.search(r'broken:\s*false', r)),
        "suites": len(_runner_array(chk, "SUITES")),
        "source_checks": len(_runner_array(chk, "SOURCE_CHECKS")),
        "fields": len(re.findall(r'^\s+\{\s*key:\s*"', fld, flags=re.M)),
        "app_lines": app.count("\n"),
        "events_lines": ev.count("\n"),
    }


def _runner_array(chk, name):
    """The .mjs files named inside ONE of ops/check.mjs's own arrays.

    GATES-12B, 16 September 2026. These two counts used to be a regex over the WHOLE of
    ops/check.mjs, comments included, so MAP.md printed "8 backend suites and 25 source
    checks" while the runner ran 19 and 14. Both were wrong, in opposite directions: the 8
    counted suite_search.mjs, which is not in SUITES at all (it runs on its own further down
    the file), and the 25 counted twelve backend suites as source checks because their
    filenames match /p\d+_/. docs/CHECKS.md sends the reader to MAP.md for exactly these two
    numbers, and the MAP gate could not catch the error because the check and the claim were
    the same expression.

    The fix is to parse the array rather than grep the file, so the number is a measurement.
    The totals happened to agree — 8 + 25 = 19 + 14 = 33 — which is the coincidence that kept
    it invisible.
    """
    at = chk.find("const %s = [" % name)
    if at < 0:
        return []
    depth, end = 0, -1
    for i in range(chk.index("[", at), len(chk)):
        if chk[i] == "[":
            depth += 1
        elif chk[i] == "]":
            depth -= 1
            if depth == 0:
                end = i
                break
    if end < 0:
        return []
    body = chk[chk.index("[", at):end]
    # strip comments so a filename mentioned in prose inside the array is not counted
    body = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
    body = re.sub(r"//[^\n]*", "", body)
    return sorted(set(re.findall(r'"([A-Za-z0-9_]+\.mjs)"', body)))


def group_counts(files):
    """Tracked-file count per top-level entry, plus the root files as their own bucket."""
    counts, roots = {}, []
    for f in files:
        if "/" in f:
            counts[f.split("/")[0]] = counts.get(f.split("/")[0], 0) + 1
        else:
            roots.append(f)
    return counts, sorted(roots)


def size_kb(rel):
    # MAP.md's OWN size is deliberately not printed. It appeared in this table once, and because
    # writing the table changes the file's size, the next run produced a different table, which
    # changed the size again: --check reported the map as one line stale in perpetuity and no
    # amount of regenerating fixed it. A generated document may not measure itself.
    if rel in ("MAP.md", "MAP.html"):
        return "—"
    p = ROOT / rel
    try:
        return f"{p.stat().st_size / 1024:.0f} KB"
    except OSError:
        return ""



def screens():
    """Which function in app.js paints which screen, and on what line.

    WHY THIS EXISTS. 26 August 2026, on Nicholas's question: "the goal of MAP.md is to help you
    save tokens in not having the session scan every single file again, is it doing what it is
    supposed to be doing?" Measured against one night's real use, half of it was: the netlify/,
    gates/ and tools/ sections answer "which file does X" for areas that are many small files,
    which is a question grep answers slowly.

    The front end is not that shape. `repo/assets/js/app.js` is 2,048 KB of the 2,644 KB of
    front-end JavaScript — 77% of it, 33,440 lines, 844 functions — and the map's whole entry for
    it was ONE TABLE ROW saying it is the whole application. So for three quarters of the code the
    map's answer was "it is in app.js", which is the one thing anybody already knows. Every lookup
    that night was "where IN app.js", and every one of them was a grep.

    This is that index, and it is DERIVED from the two dispatch tables rather than written down:
    route() for the pages and adminPane() for the panes. A hand-written list would be wrong within
    a week, and a wrong map costs more than no map."""
    src = (ROOT / "repo" / "assets" / "js" / "app.js").read_text(encoding="utf8", errors="replace")
    lines = src.split("\n")

    # every function's declaration line, first wins
    at = {}
    for i, ln in enumerate(lines, 1):
        m = re.match(r"\s*function ([A-Za-z_$][\w$]*)\s*\(", ln)
        if m and m.group(1) not in at:
            at[m.group(1)] = i

    found = []
    # The page dispatch, and it is read LINE BY LINE on purpose. A looser pattern over the whole
    # file matched `if (page === "admin" && parts[1] === "resources")` in a prefetch block and
    # `else if (page === "admin") {` in setDocTitle(), and booked #/admin as painted by
    # wireAdminChrome() — a wrong row, which costs more than a missing one. Three conditions
    # together make it the dispatch and not a guard: the line starts the statement, the string is
    # closed by its own bracket rather than continuing into `&&` or `||`, and the painter is named
    # on the SAME line.
    for ln in lines:
        m = re.match(r'\s*(?:\} )?(?:else )?if \(page === "([\w-]+)"\)', ln)
        if not m:
            continue
        calls = re.findall(r'\b((?:render|admin|paint)[A-Za-z_$][\w$]*)\s*\(', ln)
        if calls:
            found.append(("#/" + m.group(1), calls[0]))
    # the admin pane dispatch:  if (p.id === "people") return adminPeople(p);
    for m in re.finditer(r'\bp\.id === "([\w-]+)"[^\n]*?\breturn ([A-Za-z_$][\w$]*)\s*\(', src):
        found.append(("#/admin/" + m.group(1), m.group(2)))

    seen, rows = set(), []
    for addr, fn in found:
        if addr in seen or fn not in at:
            continue
        seen.add(addr)
        rows.append((addr, fn, at[fn]))
    rows.sort(key=lambda r: r[0])

    # the regions of app.js that are a fact about the FILE rather than about a screen
    regions = []
    for i, ln in enumerate(lines, 1):
        if "ADMIN-TEXT:BEGIN" in ln:
            regions.append((i, "ADMIN-TEXT:BEGIN — a built-in default below this line is stripped from the published bundle and served by the function"))
        elif "ADMIN-TEXT:END" in ln:
            regions.append((i, "ADMIN-TEXT:END"))
    return {"rows": rows, "regions": regions, "lines": len(lines), "functions": len(at)}


def build():
    """Everything the map needs, gathered once, so --check and the writer cannot disagree."""
    files, source = tracked()
    counts, roots = group_counts(files)
    disk = disk_vs_git(files, source)
    acts, unresolved, act_source, act_mismatch, act_loose = actions(files, (disk or {}).get("beyond", []))
    areas, mods = registry()
    return {
        "files": files, "source": source, "counts": counts, "roots": roots, "disk": disk,
        "actions": acts, "unresolved": unresolved,
        "action_source": act_source, "action_mismatch": act_mismatch, "action_untracked": act_loose,
        "areas": areas, "modules": mods, "routes": routes(),
        "edges": imports_graph(files), "tables": tables(files),
        "screens": screens(),
        "figures": figures(),
    }


def render(d):
    """MAP.md, in full.

    CARRIES NO CLOCK. A generated file with today\'s date in it differs from itself on the next
    day, so --check would report drift every morning and be switched off within a week. The date
    that matters is the commit date, and git already holds it.
    """
    L = []
    a = L.append
    tier_counts = {}
    for _, t, _ in d["actions"]:
        tier_counts[t] = tier_counts.get(t, 0) + 1

    a("# MAP — where everything is")
    a("")
    a("<!-- GENERATED BY tools/make_map.py. DO NOT HAND-EDIT: the next run overwrites it, silently,")
    a("     exactly the way a hand-edit to a folded preview is wiped. Change the tree, or change the")
    a("     PURPOSE table in the generator, then run:  python3 tools/make_map.py  -->")
    a("")
    a("The Badger Supports intranet. Static front end, one serverless function, one Postgres")
    a("database. This file answers *where is it and what does it do*. It does not answer *why* —")
    a("that is `DECISIONS.md` — or *how the seams work* — that is `ARCHITECTURE.md`.")
    a("")
    a(f"Measured from **{len(d['files'])} tracked files** ({d['source']}), "
      f"**{len(d['actions'])} backend actions**, **{len(d['modules'])} content modules**, "
      f"**{len(d['routes'])} routes**, **{len(d['tables'])} migrations**.")
    fg = d.get("figures") or {}
    if fg:
        a("")
        a(f"Also measured: **{fg['checks']} registered checks** in `gates/registry.mjs` "
          f"({fg['tier1']} at tier 1, {fg['broken']} marked broken), "
          f"**{fg['suites']} backend suites and {fg['source_checks']} source checks** named by `ops/check.mjs`, "
          f"**{fg['fields']} roster fields** in `netlify/lib/fields.mjs`, "
          f"**`app.js` {fg['app_lines']:,} lines**, **`pages/events.js` {fg['events_lines']:,} lines**. "
          "Prose in `docs/` refers here for every count instead of carrying one.")
    if d.get("action_mismatch"):
        a("")
        a(f"> **P1 — {d['action_mismatch']}.** One of the two readings is wrong. Fix the parser in "
          "`tools/make_map.py`, never this file.")
    # Only a finding when the source-text reading IS the answer. When node imported the route
    # table, a stray `tier: "…"` that belongs to a payload rather than a route is expected and
    # reporting it would train a reader to ignore this line — which is how a real P1 gets missed.
    if d["unresolved"] and "source text only" in d.get("action_source", ""):
        a("")
        a(f"> **P1 — {d['unresolved']} tier declaration(s) could not be matched to an action name, "
          "and node could not import the route table to settle it.** The action list below may be "
          "incomplete. Run `node ops/check.mjs` first; if that works, this will too.")
    a("")
    a("---")
    a("")

    # ---- 1. the one-minute picture -----------------------------------------------------
    a("## 1. The whole thing in one picture")
    a("")
    a("```mermaid")
    a("flowchart LR")
    a('  subgraph AUTHOR["What you edit"]')
    a('    REPO["repo/<br/>index.html · assets/js · assets/css · modules/*.json"]')
    a('    NETL["netlify/<br/>functions · actions · lib · database"]')
    a("  end")
    a('  subgraph BUILT["Generated — never hand-edited"]')
    a('    PREV["preview/…PREVIEW.html<br/>one folded file, demo data"]')
    a('    PUB["public/<br/>the published bundle"]')
    a("  end")
    a('  subgraph LIVE["home.badgersupports.org"]')
    a('    CDN["Netlify CDN<br/>static files"]')
    a('    FN["POST /api<br/>one function"]')
    a('    DB[("Postgres<br/>Neon")]')
    a("  end")
    a('  REPO -->|"repo/scripts/fold_preview.py"| PREV')
    a('  REPO -->|"ops/build_public.mjs"| PUB')
    a('  NETL --> FN')
    a('  PUB -->|"git push main"| CDN')
    a('  CDN --> FN')
    a('  FN --> DB')
    a('  PREV -.->|"read by every browser check"| GATES["gates/ · ops/"]')
    a("```")
    a("")
    a("**The trap this picture exists to show.** Every browser check reads the folded preview, and")
    a("the folded preview runs the Mock inside `repo/assets/js/app.js` — not the function. A green")
    a("check proves the Mock. `ops/dev.mjs` is the only local rig that drives the published path.")
    a("")

    # ---- 2. where things live ----------------------------------------------------------
    a("## 2. Where things live")
    a("")
    a("| Path | Tracked files | What it is | Do you edit it? |")
    a("|---|---:|---|---|")
    for name in sorted(d["counts"], key=lambda n: (-d["counts"][n], n.lower())):
        why, edit = PURPOSE.get(name, ("**not described — add a line to PURPOSE in tools/make_map.py**", "?"))
        a(f"| `{name}/` | {d['counts'][name]} | {why} | {edit} |")
    a("")
    missing = [n for n in d["counts"] if n not in PURPOSE]
    if missing:
        a(f"> **P1 — {len(missing)} tracked director(y/ies) with no description**: "
          + ", ".join(f"`{m}/`" for m in sorted(missing))
          + ". Add a line to `PURPOSE` in `tools/make_map.py`.")
        a("")
    a("### Files at the root")
    a("")
    a("| File | Size | What it is |")
    a("|---|---:|---|")
    for f in d["roots"]:
        a(f"| `{f}` | {size_kb(f)} | {ROOT_FILES.get(f, '**not described — add a line to ROOT_FILES in tools/make_map.py**')} |")
    a("")
    unnamed = [f for f in d["roots"] if f not in ROOT_FILES]
    if unnamed:
        a(f"> **P1 — {len(unnamed)} tracked root file(s) with no description**: "
          + ", ".join(f"`{m}`" for m in unnamed) + ".")
        a("")

    # ---- 3. front end ------------------------------------------------------------------
    a("## 3. The front end — `repo/`")
    a("")
    # CORRECTED 12 September 2026. This sentence named five files and index.html loads
    # fourteen; it had been wrong by eight since the ui/ wave landed, and it is generated, so
    # regenerating MAP.md could never fix it. The order below is repo/index.html's own.
    a("**Script load order is fixed and part of the cascade:** "
      "`config.js` → `img-manifest.js` → `motion.js` → `icon-motion.js` → `ui/dom.js` → `ui/components.js` → "
      "`ui/router.js` → `ui/shell.js` → `pages/events.js` → `app.js` → `icons.js` → "
      "`module-skills.js` → `key-aliases.js` → `editor.js`. `copy-index.js` is loaded by app.js only when "
      "edit mode or Admin › Search All Text starts (COPY-INDEX-SPAN).")
    a("")
    a("| File | Size | What it is |")
    a("|---|---:|---|")
    for sub in ("js", "css"):
        for f in listed(d["files"], f"repo/assets/{sub}", "*.*"):
            rel = str(f.relative_to(ROOT))
            a(f"| `{rel}` | {size_kb(rel)} | {first_line_comment(f)} |")
    a("")
    a("### Content modules — from `repo/modules/registry.json`")
    a("")
    if d["areas"]:
        a("Areas: " + " · ".join(f"**{x.get('title', x.get('id'))}** (`{x.get('id')}`)" for x in d["areas"]))
        a("")
    a("| Module | Area | Type | Data file | Hidden |")
    a("|---|---|---|---|---|")
    for m in sorted(d["modules"], key=lambda x: (str(x.get("area", "")), str(x.get("id", "")))):
        a(f"| `{m.get('id','')}` — {m.get('title','')} | {m.get('area','')} | `{m.get('type','')}` | "
          f"`{m.get('data','')}` | {'yes' if m.get('hidden') else ''} |")
    a("")
    a(f"**Routes checked by the browser gates: {len(d['routes'])}**, listed in `gates/routes.json`. "
      "Adding a route means adding it there in the same edit, or the gates never visit it.")
    a("")

    # ---- 3a. inside app.js -------------------------------------------------------------
    sc = d["screens"]
    a("### Inside `app.js` — which function paints which screen")
    a("")
    a(f"`repo/assets/js/app.js` is {sc['lines']:,} lines and {sc['functions']:,} functions — 77% of the "
      "front end in one file. The row above tells you it is the whole application, which is the one "
      "thing you already knew. **This table is the part worth reading: go straight to the line rather "
      "than grepping for the screen.** Derived from `route()` and the admin pane dispatch, never "
      "hand-written.")
    a("")
    a("| Screen | Painted by | `app.js` line |")
    a("|---|---|---:|")
    for addr, fn, ln in sc["rows"]:
        a(f"| `{addr}` | `{fn}()` | {ln} |")
    a("")
    if sc["regions"]:
        a("**Regions of the file that are not a screen:**")
        a("")
        for ln, what in sc["regions"]:
            a(f"- line {ln} — {what}")
        a("")

    # ---- 4. back end -------------------------------------------------------------------
    a("## 4. The back end — `netlify/`")
    a("")
    a(f"*Actions below: {d.get('action_source','')}, and cross-read from the source text — "
      "two independent readings, because a table of who may call what is a security claim.*")
    a("")
    a("One function answers `POST /api`. The body is `{ action, ...payload }`; the reply is")
    a("`{ ok: true, ... }` or `{ ok: false, error, auth? }`. **Every action declares a tier, and")
    a("`assertTiers()` refuses to let the backend start if one is missing or misspelt.**")
    a("")
    a("| Tier | Who may call it | Actions |")
    a("|---|---|---:|")
    for t in ("public", "user", "admin", "area", "super"):
        if t in tier_counts:
            a(f"| `{t}` | {TIER_MEANING.get(t,'')} | {tier_counts[t]} |")
    for t in sorted(set(tier_counts) - set(TIER_MEANING)):
        a(f"| `{t}` | **unknown tier — not one of the five** | {tier_counts[t]} |")
    a(f"| | **total** | **{len(d['actions'])}** |")
    a("")
    a("<details><summary>Every action, its tier and the file that declares it</summary>")
    a("")
    a("| Action | Tier | Declared in |")
    a("|---|---|---|")
    for name, tier, f in d["actions"]:
        a(f"| `{name}` | `{tier}` | `{f}` |")
    a("")
    a("</details>")
    a("")
    a("### The libraries, and what imports what")
    a("")
    a("| File | What it is |")
    a("|---|---|")
    for f in listed(d["files"], "netlify", "*.mjs", deep=True):
        rel = str(f.relative_to(ROOT))
        a(f"| `{rel}` | {first_line_comment(f)} |")
    a("")
    # WHY THIS IS NOT AN EDGE-FOR-EDGE GRAPH. It was, for one draft. Rendered, 74 edges over 33
    # files came out as a single flat band of crossing lines about four screens wide, in which no
    # individual dependency could be traced — a picture that is technically complete and answers
    # no question anybody has. What a reader actually asks is "which layer calls which" and "what
    # does everything depend on". The first is a five-box diagram; the second is a fan-in count.
    # The complete edge list is still here, as a table, where it is greppable and exact.
    fan = {}
    for src, dst in d["edges"]:
        fan.setdefault(dst, set()).add(src)
    a("```mermaid")
    a("flowchart LR")
    a('  BROWSER["the page<br/>repo/assets/js/app.js"]')
    a('  ROUTER["functions/api.mjs<br/>refuses an unknown or untiered action"]')
    a('  subgraph ACT["actions/ — one file per subject"]')
    for f in listed(d["files"], "netlify/actions", "*.mjs"):
        stem = f.stem
        a(f'    A_{stem}["{stem}.mjs"]')
    a("  end")
    a('  subgraph LIB["lib/ — shared rules, one fact each"]')
    top = sorted(fan.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:6]
    for path, callers in top:
        # The node id is built outside the f-string: this Python cannot take a backslash inside one.
        node_id = "L_" + re.sub(r"\W", "_", path)
        leaf = path.split("/")[-1]
        a(f'    {node_id}["{leaf}<br/>{len(callers)} importers"]')
    a(f'    LREST["… and {max(0, len(fan) - len(top))} more, in the table below"]')
    a("  end")
    a('  DB[("Postgres")]')
    a('  BROWSER -->|"POST /api"| ROUTER')
    for f in listed(d["files"], "netlify/actions", "*.mjs"):
        a(f"  ROUTER --> A_{f.stem}")
    a("  ACT --> LIB")
    a("  ROUTER --> LIB")
    a("  LIB --> DB")
    a("```")
    a("")
    a("**The most-imported libraries.** A change to one of these reaches everything below it, so "
      "these are the files where the one-copy-of-any-fact rule is doing the most work.")
    a("")
    a("| Library | Imported by |")
    a("|---|---:|")
    for path, callers in sorted(fan.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:10]:
        a(f"| `{path}` | {len(callers)} |")
    a("")
    a("<details><summary>Every import inside <code>netlify/</code> — "
      f"{len(d['edges'])} edges across {len({e[0] for e in d['edges']})} files</summary>")
    a("")
    a("| File | Imports |")
    a("|---|---|")
    bysrc = {}
    for src, dst in d["edges"]:
        bysrc.setdefault(src, []).append(dst)
    for src in sorted(bysrc):
        a(f"| `{src}` | " + ", ".join(f"`{t.replace('netlify/', '')}`" for t in sorted(bysrc[src])) + " |")
    a("")
    a("</details>")
    a("")
    a("### The database")
    a("")
    a("| Migration | Creates | Alters |")
    a("|---|---|---|")
    for name, creates, alters in d["tables"]:
        a(f"| `{name}` | {', '.join(f'`{c}`' for c in creates) or '—'} | {', '.join(f'`{x}`' for x in alters) or '—'} |")
    a("")

    # ---- 5. checks and tools -----------------------------------------------------------
    a("## 5. Checks, tools and one-off probes")
    a("")
    a("**A gate's result is its stdout, never its exit code.** They print findings and exit 0, so")
    a("an empty stdout means *did not run*, never *found nothing*.")
    a("")
    # The map describes the REPOSITORY, not whoever's disk ran the tool: every name below comes
    # from the tracked set gathered once in build(), never from a filesystem glob. A glob here
    # counted two untracked scratch probes into MAP.md on 22 Aug 2026 and made the map differ on
    # every other machine, the deploy included. Since 13 Sep 2026 every other FILE listing in
    # this file reads the same set, through listed() (ADM-251). The action list does not: it is
    # whatever node imports from the working tree. actions() matches an action no tracked route
    # file declares to a route file on disk that git does not track, and disk_findings() names
    # both. Without git there is no tracked set: listed() globs as the generator always did, so a
    # walk-mode table can name a file the walked count leaves out (anything under node_modules).
    tracked_set = set(d["files"])
    for label, folder in (("`gates/` — the checks", "gates"),
                          ("`tools/` — the Python utilities", "tools"),
                          ("`ops/` — build and runners", "ops")):
        a(f"### {label}")
        a("")
        a("| File | What it is |")
        a("|---|---|")
        entries = []
        for f in listed(d["files"], folder, "*.*"):
            if f.suffix not in (".mjs", ".py", ".sh"):
                continue
            rel = str(f.relative_to(ROOT))
            if rel not in tracked_set:
                continue
            if rel.startswith("ops/_probe_"):
                continue
            entries.append((rel, first_line_comment(f)))
        for rel, what in entries:
            a(f"| `{rel}` | {what} |")
        a("")
    probes = sorted(r for r in tracked_set
                    if r.startswith("ops/_probe_") and r.endswith(".mjs"))
    a(f"**`ops/_probe_*.mjs` — {len(probes)} one-off probes.** Each was written for one round and "
      "is kept as the evidence behind a report in `ops/sdd/`. They are not part of any runner.")
    a("")

    # ---- 6. what is generated ----------------------------------------------------------
    a("## 6. Generated — never edit, never commit")
    a("")
    a("| Path | Written by | Rebuild it with |")
    a("|---|---|---|")
    a("| `preview/…PREVIEW.html` | `repo/scripts/fold_preview.py` | "
      "`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html` |")
    a("| `public/` | `ops/build_public.mjs` | `node ops/build_public.mjs` |")
    a("| `out/` | `tools/export_copy_review.py` | `python3 tools/export_copy_review.py` |")
    a("| `MAP.md`, `MAP.html` | `tools/make_map.py` | `python3 tools/make_map.py --html` |")
    a("| `shots/`, `ops/_stage/` | browser probes | re-run the probe |")
    a("")
    a("---")
    a("")
    a("*Generated by `tools/make_map.py`. Every count above was read from the tree at run time; "
      "no figure here was typed. If a number looks wrong, re-run it — do not correct the file.*")
    return "\n".join(L) + "\n"


# --------------------------------------------------------------------------------------
# MAP.html — the same map with the diagrams drawn, for opening from a downloads folder.
#
# The markdown is converted here rather than by a library on purpose: this package's preview
# standard says a delivered file must open with nothing to resolve, and the one dependency
# that cannot be inlined — the diagram renderer — DEGRADES TO ITS OWN SOURCE rather than to a
# blank box, so an offline reader still gets a readable page instead of a broken one.
# --------------------------------------------------------------------------------------
def md_to_html(md):
    html, i, lines = [], 0, md.split("\n")
    def inline(s):
        s = (s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
        s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
        s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
        s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", s)
        s = s.replace("\\|", "|")
        return s
    while i < len(lines):
        l = lines[i]
        if l.startswith("<!--"):
            while i < len(lines) and "-->" not in lines[i]:
                i += 1
            i += 1
            continue
        if l.startswith("```mermaid"):
            i += 1
            block = []
            while i < len(lines) and not lines[i].startswith("```"):
                block.append(lines[i]); i += 1
            i += 1
            body = "\n".join(block).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            html.append(f'<pre class="mermaid">{body}</pre>')
            continue
        if l.startswith("```"):
            i += 1
            block = []
            while i < len(lines) and not lines[i].startswith("```"):
                block.append(lines[i]); i += 1
            i += 1
            body = "\n".join(block).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            html.append(f"<pre><code>{body}</code></pre>")
            continue
        if l.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[-: |]+\|$", lines[i + 1]):
            head = [c.strip() for c in l.strip().strip("|").split("|")]
            i += 2
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")]); i += 1
            html.append("<table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in head)
                        + "</tr></thead><tbody>"
                        + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in rows)
                        + "</tbody></table>")
            continue
        m = re.match(r"^(#{1,4})\s+(.*)$", l)
        if m:
            n = len(m.group(1))
            html.append(f"<h{n}>{inline(m.group(2))}</h{n}>"); i += 1; continue
        if l.startswith("> "):
            html.append(f'<blockquote>{inline(l[2:])}</blockquote>'); i += 1; continue
        if l.strip() == "---":
            html.append("<hr>"); i += 1; continue
        if l.strip().startswith("<details") or l.strip().startswith("</details") or l.strip().startswith("<summary"):
            html.append(l); i += 1; continue
        if l.strip():
            para = [l]
            i += 1
            while i < len(lines) and lines[i].strip() and not lines[i].startswith(("|", "#", "`", ">", "<")):
                para.append(lines[i]); i += 1
            html.append(f"<p>{inline(' '.join(para))}</p>")
            continue
        i += 1
    return "\n".join(html)


HTML_SHELL = """<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MAP — Badger Supports intranet</title>
<style>
 :root{--ink:#393737;--muted:#5C5755;--rule:#E6DDD0;--cream:#F2EBE1;--red:#B60000}
 *{box-sizing:border-box}
 body{margin:0;padding:2.2rem 1.2rem 5rem;font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;color:var(--ink);background:#fff}
 main{max-width:60rem;margin:0 auto}
 h1{font-size:1.9rem;margin:0 0 .4rem;color:var(--red)}
 h2{font-size:1.35rem;margin:2.6rem 0 .6rem;padding-top:1.2rem;border-top:2px solid var(--rule)}
 h3{font-size:1.08rem;margin:1.8rem 0 .4rem}
 h4{font-size:.98rem;margin:1.2rem 0 .3rem;color:var(--muted)}
 p{margin:.6rem 0}
 code{background:var(--cream);padding:.08em .35em;border-radius:5px;font-size:.88em;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
 pre{background:#faf7f2;border:1px solid var(--rule);border-radius:10px;padding:1rem;overflow:auto}
 pre code{background:none;padding:0}
 table{border-collapse:collapse;width:100%;margin:.9rem 0;font-size:.9rem;display:block;overflow-x:auto}
 th,td{border:1px solid var(--rule);padding:.4rem .55rem;text-align:left;vertical-align:top}
 th{background:var(--cream);font-weight:600;white-space:nowrap}
 blockquote{margin:.9rem 0;padding:.7rem .9rem;border-left:4px solid var(--red);background:#fbecec;border-radius:0 8px 8px 0}
 hr{border:0;border-top:1px solid var(--rule);margin:2rem 0}
 details{margin:.8rem 0}summary{cursor:pointer;font-weight:600;padding:.4rem 0}
 .mermaid{background:#faf7f2;border:1px solid var(--rule);border-radius:10px;padding:1rem;overflow:auto;font-family:ui-monospace,Menlo,monospace;font-size:.82rem;white-space:pre}
 .offline{font-size:.85rem;color:var(--muted);margin:.4rem 0 1rem}
 @media print{.offline{display:none}}
</style></head><body><main>
__BODY__
</main>
<p class="offline" id="dgm">Diagrams draw when this page can reach the internet. Offline, the boxes and arrows below are shown as text, which says the same thing.</p>
<script src="https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js"></script>
<script>
 if (window.mermaid) {
   mermaid.initialize({ startOnLoad: true, theme: "base", themeVariables: {
     primaryColor:"#F2EBE1", primaryTextColor:"#393737", primaryBorderColor:"#B60000",
     lineColor:"#5C5755", fontFamily:"-apple-system,Segoe UI,Helvetica,Arial,sans-serif" } });
   var n = document.getElementById("dgm"); if (n) n.remove();
 }
</script>
</body></html>
"""


def verdict(d, current):
    """--check. Compares what the tree says now against what MAP.md holds.

    It reports THREE things separately, because they are three different failures: the file is
    missing, the file has drifted, or the map itself is reporting a P1 it found in the tree.
    A drifted map and an absent one both read as "no map" to a session that opens it.
    """
    findings = []
    fresh = render(d)

    # WITHOUT GIT, --check CANNOT JUDGE STALENESS, AND MUST NOT PRETEND TO.
    # The documented way to work here is to copy the package into a container EXCLUDING .git
    # (START-HERE.md's one-line tar command does exactly that). In such a copy `git ls-files`
    # returns nothing, the walk falls back to the filesystem, and the file list legitimately
    # differs — measured 18 Aug 2026 on a real extraction: 1,307 walked against 872 tracked.
    # Reported as staleness, that is a gate going red in precisely the place the work happens,
    # which is how a gate gets switched off. It reports what it can prove and passes.
    if "filesystem walk" in d.get("source", ""):
        print("INFO  no git here, so the tracked-file list cannot be reconstructed — "
              "staleness not judged. Re-run where .git exists.")
        return findings

    if not OUT_MD.exists():
        findings.append("MAP.md does not exist. Run: python3 tools/make_map.py")
    elif OUT_MD.read_text(encoding="utf8") != fresh:
        old = OUT_MD.read_text(encoding="utf8").split("\n")
        new = fresh.split("\n")
        diff = sum(1 for i in range(max(len(old), len(new)))
                   if (old[i] if i < len(old) else None) != (new[i] if i < len(new) else None))
        findings.append(f"MAP.md is stale — {diff} line(s) differ from the tree. "
                        "Run: python3 tools/make_map.py")
    for line in fresh.split("\n"):
        if line.startswith("> **P1"):
            findings.append(line[2:].replace("**", "").strip())
    return findings


def main():
    args = set(sys.argv[1:])
    d = build()

    if "--check" in args:
        findings = verdict(d, None) + disk_findings(d)
        for f in findings:
            print(f"P1  {f}")
        verdict_line = (f"MAP OK — {counted(d)}, {len(d['actions'])} actions, {len(d['modules'])} modules"
                        + ("" if d["disk"] is None else ", matches the tree"))
        print(verdict_line if not findings else f"MAP P1 — {len(findings)} finding(s) — {counted(d)}")
        return 1 if (findings and "--strict" in args) else 0

    md = render(d)
    OUT_MD.write_text(md, encoding="utf8")
    written = [str(OUT_MD.relative_to(ROOT))]
    if "--html" in args:
        OUT_HTML.write_text(HTML_SHELL.replace("__BODY__", md_to_html(md)), encoding="utf8")
        written.append(str(OUT_HTML.relative_to(ROOT)))
    print(f"MAP OK — wrote {', '.join(written)}: {counted(d)}, "
          f"{len(d['actions'])} actions, {len(d['modules'])} modules, {len(d['routes'])} routes, "
          f"{len(d['edges'])} import edges")
    for line in md.split("\n"):
        if line.startswith("> **P1"):
            print("P1  " + line[2:].replace("**", "").strip())
    for f in disk_findings(d):
        print(f"P1  {f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
