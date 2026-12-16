# Disposition — the verification of the reply, worked through

**Verification reviewed:** `docs/audit/2026-09-04/VERIFICATION-of-reply-20260905.md`
**Reply under verification:** `docs/audit/2026-09-04/REPLY-to-external-review-20260905.md` (tracked, unmodified)
**Worked:** 5 September 2026 · **Repository at start and finish:** `eb78487`, working tree clean of
tracked modifications · nothing in `repo/`, `netlify/`, `ops/` or `gates/` was changed by this pass.

**Counts — 7 CONFIRMED · 1 NOT REPRODUCED · 1 FOLDED · 1 OPEN · 2 further defects found here.**

## The environment every number below was driven in

| | |
|---|---|
| Machine | the device shell, Linux `arm64`, node `v22.23.2` |
| Playwright | `1.62.1` |
| Chromium | `151.0.7922.34`, `~/.cache/ms-playwright/chromium-1234/chrome-linux/chrome` |
| Missing library | `libXdamage.so.1`, obtained without root: `apt-get download libxdamage1`, `dpkg -x`, `LD_LIBRARY_PATH=$HOME/xdlib`, `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1` |
| Control trees | `git archive 304b270` and `git archive c9cab4b` into two roots outside the repository, `node_modules` symlinked, each folded with its own `repo/scripts/fold_preview.py` |
| Preview sizes | `304b270` 10,217,538 bytes · `c9cab4b` 10,239,886 bytes |

The verification says it drove Playwright 1.62.1 and Chromium 151. This pass drove the same two
version numbers, so where a result differs below, the difference is not the browser build.

---

## CONFIRMED — reproduced here

### 1 · M-14: 610 is the disclosures-OPEN count. The reply has it exactly backwards.

A probe following `gates/render.mjs`'s idioms — resolved chromium, `file://` on the folded preview,
its sign-in as `director@wisc.edu`, its `#spot-skip` dismissal, 1280px — counted tab stops three
ways on each screen: **painted** (focusable, visible, not inside a closed `<details>`, one stop per
radio group, a `<summary>` judged by its ancestor fold and not its own), **lifted** (the same rule
with the closed-`<details>` exclusion removed) and **opened** (every `<details>` under `#view`
forced open, then the painted rule re-run).

| screen | `304b270` painted / open | `c9cab4b` painted / open | nodes `304b270` → `c9cab4b` |
|---|---|---|---|
| `#/admin/links` | **85** / **610** | **36** / **211** | 2,328 → 831 |
| `#/admin/people` | 211 / 211 | 116 / 116 | 1,211 → 1,229 |
| `#/admin/notice` | 63 / 153 | 48 / 104 | 1,008 → 770 |
| `#/admin/contacts` | 22 / 153 | 22 / 22 | 740 → 140 |
| `#/module/skills-guide` | 14 / 14 | 14 / 14 | 3,426 unchanged |

Every one of those ten figures matches `docs/audit/2026-09-04/MEASURE-batch6.md`, which was written
in this repository before the reply and already stated it in words: `#/admin/links` is "85 stops as
it paints and **610** with its seventy-five rows opened", and "the review's '567 focus stops' is of
that second order, not the first."

**So the review's attribution was right and the reply's counter is wrong.** The reply's §4 table is
headed "signed in, every disclosure closed" and gives 610 for `304b270`; 610 is the open figure and
85 is the closed one.

The reply's surviving point is its Skills Guide one: 3,426 nodes, fourteen tab stops, both
revisions, both counting rules. That holds.

### 2 · M-14: the reply's other two rows do not match any measurement

Beyond the mislabelled header, two rows are wrong under both rules. `#/admin/notice` is given as
113 → 80; measured, it is 63 → 48 painted and 153 → 104 open. `#/admin/contacts` is given as
155 → 22; measured, it is 22 → 22 painted and 153 → 22 open. The table needs replacing, not
relabelling. *(Found here, not in the verification.)*

### 3 · H-10: a pristine `c9cab4b` tree reports five findings, not four

`node gates/roundtrip.mjs`, run in each control tree:

- `304b270` — **8/12 flows round-tripped · 4 findings**
- `c9cab4b` — **7/12 flows round-tripped · 5 findings**

The fifth is `P0 [roundtrip] editing a contact row did not survive a reload — no .ct-need field in
#ct-rows`, the contact-row disclosure drift that `0c34d60` later repaired. The four event and
announcement findings reproduce at both revisions, so the reply's explanation of the entry path
stands; only its count does not.

### 4 · The stated live revision was already stale when the reply was written

`git reflog show origin/main --date=iso`, read on the tree rather than from the narrative:

| commit | pushed (CDT) | = UTC |
|---|---|---|
| `304b270` | 4 Sep 12:01:30 | 17:01 |
| `c9cab4b` | 4 Sep 17:57:44 | 22:57 |
| `1ebeaa7` | 4 Sep 19:04:28 | 5 Sep 00:04 |
| `29c2482` | 4 Sep 19:32:22 | 5 Sep 00:32 |
| `eb78487` | 4 Sep 21:38:03 | 5 Sep 02:38 |

Three pushes separate `c9cab4b` from the reply's own date, and the reply itself reports the H-07 fix
shipping as `1ebeaa7`. `c9cab4b` is the comparison revision, not the live one.

### 5 · C-01: the training half does delete override keys on a director's save

`netlify/actions/training.mjs:557` defines `dropReqNoteOverrides(ids)`, whose body is
`delete text[k]` for each `req:<id>:note` followed by `kvSet("overrides", ov)`. It is called at
`:1030` from the director save. The file's own header at `:404` says so: "adminSaveTrainingPlan
drops that one override key — see dropReqNoteOverrides()".

The reply's quoted sentence — "Nothing is written and nothing is removed here" — is scoped in the
source to the **read fold**, and the reply presents it as a property of the whole file. Zero
`kvDel(` in `training.mjs` is literally true and does not cover a property delete on a map that is
then written back.

### 6 · C-01: eleven matches, ten call sites

`grep -rn 'kvDel(' netlify/` returns **11** lines. One is `netlify/lib/store.mjs:30`, the definition
`export async function kvDel(key)`. **Ten** are call sites. The reply's substantive claim survives —
none of the ten touches a legacy whole-list key; they are photo removal (2), announcement and
shoutout deletion (2), `ovimg:`, resource-version pruning (2), event deletion, `evimg:` and
remembered-token rotation. The reply's own category list omits event deletion.

### 7 · M-11 is a dated update, not a supersession

| revision | bytes | lines |
|---|---|---|
| `304b270` | 2,447,922 | 38,858 |
| `c9cab4b` | 2,470,270 | 39,181 |
| `eb78487` | 2,471,336 | 39,194 |

The audit's figures are exact for the audit's own anchor. The module **grew** 22,348 bytes between
the anchor and the reply, which strengthens M-11's maintainability point rather than superseding it.
M-12 and M-13 are separate and were resolved after the anchor; grouping all three under one heading
is what produced the error.

### 8 · Administrative: the reply challenges eight IDs, not six

Sections 1–7 challenge or ask amendment on **C-01, H-08, H-10, M-14, M-11, M-12, M-13, H-03** —
eight IDs across six challenge sections. The Purpose paragraph says six findings.

---

## NOT REPRODUCED — with what was driven

### 9 · H-08: the 72-passed / 5-failed control did not reproduce here

`node gates/editing.mjs`, three runs:

| tree | binary | result |
|---|---|---|
| `304b270` | full Chromium 151.0.7922.34 | **77 passed, 0 failed** |
| `c9cab4b` | full Chromium 151.0.7922.34 | **77 passed, 0 failed** |
| `c9cab4b` | Playwright's own default (headless shell) | **77 passed, 0 failed** |

Four of the five cases the review reported failing are present by name in the passing output:
"copy and paste round-trip inside a field", "cut empties the field", "undo gives back what was
there", "rich formatting reaches the page".

Four measurements now exist across three environments: 72/5 (external review), 77/0 (the reply),
72/5 (the verification), 77/0 (here). **That is a two-two split, and it is itself the finding:** the
gate's result depends on something neither side has named. Nobody's severity claim is settled by it.

---

## FOLDED

### 10 · H-08: "severity reduction is not established"

Quoting the reply, verbatim: "We do not claim the editor is proven for a person: neither run used a
headed browser with clipboard permissions, so that remains open on both sides." The verification
asks for a sentence the reply already contains.

---

## OPEN

### 11 · H-03: the runs behind 76, 77, 75 and 62 are still unidentified

`gates/ux3.mjs` could not be driven to completion in this environment. The device shell's per-call
ceiling stopped it at 105 seconds, 144 lines into the route walk, with no total printed. The
verification's point stands unanswered on the evidence available here: the reply asks the reviewer
to name the run behind 77 while citing four of its own figures without naming theirs.

---

## Two further defects found here, in the reply's anchors

- **`events.js:1549` is off by two.** `if (o.full) { openFullForm(WIZ.st); return; }` is at
  **`repo/assets/js/pages/events.js:1551`** at `c9cab4b`; line 1549 is a comment. The reply also
  omits `events.js:1605`, a second place the string is built.
- **The quoted label differs from the source in one of the two places cited.**
  `repo/index.html:379` reads "Use **the** Full Form"; `components.js:988` reads "Use **The** Full
  Form". The reply quotes the second capitalisation for both.

---

## How to re-drive any of this

```bash
mkdir -p ~/ctrl/304b270 ~/ctrl/c9cab4b
git archive 304b270 | tar -x -C ~/ctrl/304b270
git archive c9cab4b | tar -x -C ~/ctrl/c9cab4b
for r in 304b270 c9cab4b; do ln -s "$PWD/node_modules" ~/ctrl/$r/node_modules; \
  (cd ~/ctrl/$r && python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html); done
export LD_LIBRARY_PATH=$HOME/xdlib PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
export BSI_CHROMIUM=$(ls -d ~/.cache/ms-playwright/chromium-*/chrome-linux/chrome | head -1)
(cd ~/ctrl/304b270 && node gates/roundtrip.mjs | tail -1)   # 8/12 · 4 findings
(cd ~/ctrl/c9cab4b && node gates/roundtrip.mjs | tail -1)   # 7/12 · 5 findings
(cd ~/ctrl/304b270 && node gates/editing.mjs   | tail -2)   # 77 passed, 0 failed
PROBE_REV=304b270 PROBE_PREVIEW=~/ctrl/304b270/preview/Badger_Supports_Intranet_PREVIEW.html \
  node docs/audit/2026-09-05/tabstops.mjs   # 85 / 610 on #/admin/links; repeat with c9cab4b for 36 / 211
```
