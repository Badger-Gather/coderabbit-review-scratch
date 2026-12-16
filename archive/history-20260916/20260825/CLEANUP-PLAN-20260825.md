# Cleaning out the intranet folder — plan, 25 August 2026

**Where the space is.** The project folder holds **11 GB**. About **10.4 GB** of it is scratch,
old copies, or files a command rebuilds in seconds. Nothing that only exists there is at risk —
that was checked file by file, not assumed.

**Nothing below has been done.** Every step is a command you run. They are ordered safest first,
and each one is independently reversible or independently harmless.

---

## The finding that is not about space

**206 files, 79 MB, are sitting in the folder untracked and unignored.** One ordinary
"add everything" command puts every one of them into the project's permanent history, where they
cannot be removed without rewriting it. Most of that is 21 big preview pages at 3–9 MB each.

This same hole was written down on 18 August at 40 MB. The patterns proposed then were added —
except the one that matters most now, the one covering preview pages. **Step 1 closes it.**

---

## What was checked before calling anything safe

- **The three folder copies** — "copy", "copy 2", "before clean up". Every file in them was
  compared against the live folder and against the whole project history. Result: **695, 487 and
  693 files respectively are in the copies and not in the live folder — and every single one is
  either already in the history, or a rebuildable published-site folder.** Nothing is stranded.
- **Their newest commits** are all ancestors of what you have now, so no work is hiding on a
  branch in a copy.
- **The `_xfer` folder** is scratch by design and has never been committed.
- **`_rp-base` and `_rp-main`** are not folders — they are live, *locked* working copies of the
  repository registered inside it. Deleting them in Finder leaves the repository thinking they
  still exist. Step 8 removes them properly.

---

## The steps

| # | What it clears | Recovers | Risk |
|---|---|---|---|
| 1 | Close the accidental-commit hole | 0 | none — adds ignore rules only |
| 2 | Scratch folders inside the project (`_xfer`, `_to_delete`) | **2.7 GB** | none — never committed |
| 3 | Repository housekeeping | **~120 MB** | none — changes no history |
| 4 | Rebuilt-in-seconds outputs | **80 MB** | none — one command rebuilds them |
| 5 | Loose package archives at the top | **101 MB** | none — all are copies of the folder itself |
| 6 | Old previews and finished one-round scripts → one history folder | 0 (moves 78 MB) | none — moved, not deleted |
| 7 | The three folder copies | **7.9 GB** | none — proven above |
| 8 | The two registered working copies | **112 MB** | low — must use the repository's own command |

**Total: about 10.9 GB, leaving roughly 600 MB.**

---

## Step 6 in detail — what goes to history rather than the bin

Your 18 August ruling was that old design pictures and finished one-round scripts belong in **one
history folder inside the project**, the way the earlier archive folder works. Step 6 creates
`_history-20260825/` and moves in:

- **21 preview pages** (`*-PREVIEW*.html`, the options and layouts pages) — 65 MB
- **19 one-round build scripts** and **9 patch files** — 1.5 MB
- **27 round reports and specs**, **14 commit-message drafts**, **4 publish scripts** — 0.5 MB

Each keeps its name. An `INDEX.md` is written listing what each one was for and the date it was
made, so the folder documents itself the way the existing archive does.

---

## What is deliberately left alone

- `.git` itself, all branches, all history
- `repo/`, `netlify/`, `ops/`, `gates/`, `tools/`, `docs/`, `brand/`, `archive/`
- `where.json`, `picture-overrides.json`, `QUEUE.md`, `MAP.md`, `CLAUDE.md`, `README.md`
- `skill-observations/` — the live observation log lives here
- `.claude/` — its settings name four hooks by literal path
- `node_modules/` — rebuilt by an install, but leaving it saves you a wait
- `preview/Badger_Supports_Intranet_PREVIEW.html` — the current preview
- `public/` — the current published build
- Everything outside the project: `Admin/`, `.tracker/`, the welcome-email folder, the audit folder
