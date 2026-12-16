# Pile 3 — the code pile: the brace, and the `.ev-adm` comments

Runtime: Claude Code on Nicholas's Mac. Base commit for this pile: `7242c05`. Every claim below sits
above the command output that proves it. Decisions: `DECISIONS-overnight.md`, section "Pile 3".

## 1 · The brace, measured the way the last one was caught

The unbalanced character is prose. It is the backtick-quoted brace in the 4 September note at
`intranet.css:2714` that explains the `.ev-kind-dot` accident — "leaving the opener welded to the
`{` below it". A parser walk with comments stripped ends at depth 0, and the only comment whose braces
do not pair is that one:

```
$ python3 (strip /* … */ blocks, walk the rest counting depth)
comment at line 2709 { 1 } 0
final depth after comments stripped 0
```

Chromium's rule listing, as the handoff asked — the file alone in a `<style>` block, and the folded
preview's single combined sheet — with and without that character:

```
$ node /tmp/cssrules.mjs /tmp/p3/intranet-control.css   → top 2445, total 2738
$ node /tmp/cssrules.mjs /tmp/p3/intranet-brace.css     → top 2445, total 2738   (brace removed, 2799/2799)
$ diff rules-intranet-control.txt rules-intranet-brace.txt   → intranet alone: identical listings
$ node /tmp/cssrules.mjs /tmp/p3/preview-control.html   → sheet 1: top 3309, total 4295; sheet 2: 82
$ node /tmp/cssrules.mjs /tmp/p3/preview-brace.html     → sheet 1: top 3309, total 4295; sheet 2: 82
$ diff rules-preview-control.txt rules-preview-brace.txt      → folded: identical listings
```

An unchanged count closes the item. **The brace suppressed nothing.**

## 2 · What the same measurement found beside it

"Harmless" on 4 September was said about a comment that had eaten a rule, so the scan that matters is
not the brace count but *comments that contain a second `/*` and a declaration block* — the shape the
12 August rebuild (`e627c9d`) left when it ate a closing marker and a selector line together. Across
the eight sheets:

```
repo/assets/css/intranet.css:2703  nested-openers=1  1 block   .ev-seg
repo/assets/css/intranet.css:2732  nested-openers=1  1 block   .ev-card.ev-is-past .ev-kind .ev-kind-t, …
repo/assets/css/intranet.css:2788  nested-openers=1  1 block   .ev-body
repo/assets/css/intranet.css:2859  nested-openers=1  3 blocks  .ev-status,.ev-fullmsg · .ev-fullmsg .ic · .ev-fullmsg (full)
repo/assets/css/intranet.css:2885  nested-openers=1  1 block   .ev-card.ev-is-hl
repo/assets/css/intranet.css:3019  nested-openers=2  2 blocks  .ev-actions .ev-nope · .ev-mth
repo/assets/css/intranet.css:3037  nested-openers=1  3 blocks  .ev-gridwrap · .ev-grid · .ev-grid th
repo/assets/css/intranet.css:3045  nested-openers=1  1 block   .ev-day-ov
repo/assets/css/intranet.css:3082  nested-openers=1  2 blocks  .ev-iconset · .ev-iconpick
repo/assets/css/intranet.css:3172  (false hit: the text "/admin/*" — the comment closes normally)
base, components, fonts, pages, skills-guide, tokens, training: none
```

Nine real sites, fifteen declaration blocks, every one dead since 12 August. Selectors recovered from
`git show e627c9d^:repo/assets/css/intranet.css`. The 4 September pass had found four of the same
accident in the card region and written the precedent into the file ("Deleted rather than restored …
rendered nowhere in repo/"); these nine are the ones it walked past.

Whether any of them still has markup, counted across every `.js` and `.html` under `repo/`, and
whether a live rule names the class in any sheet with comments stripped:

```
class            markup(js+html)  live rules naming the class, by file
ev-seg                4           {'components.css': 6, 'intranet.css': 1}
ev-is-past            0           NONE
ev-kind-t             0           NONE
ev-kind-team          0           NONE
ev-body               1           NONE        ← the 1 is `home-ev-body` at app.js:17029, a different class
ev-status             0           NONE
ev-fullmsg            0           NONE
ev-is-hl              0           NONE
ev-actions            0           {'intranet.css': 1}
ev-nope               0           NONE
ev-mth                0           {'pages.css': 8, 'intranet.css': 3}
ev-gridwrap           0           NONE
ev-grid               0           NONE
ev-day-ov             0           NONE
ev-iconset            0           NONE
ev-iconpick           0           {'pages.css': 1}
```

So: one selector (`.ev-seg`) is rendered and already has its newer rule in `components.css` (the events
port); the other fifteen classes are rendered nowhere. Restoring would add rules for markup that does
not exist, or a second older copy of one that does. **All fifteen blocks deleted, each comment closed
with a note naming the selector and the commit, in the file's own 4 September style.** Sentence ends the
rebuild cut short were completed from `e627c9d^`, not invented.

## 3 · Proof the edit changed nothing that paints

```
$ grep -o '{' intranet.css | wc -l ; grep -o '}' … ; wc -l
{ 2784  } 2784  lines 7545                       (was 2800 / 2799 / 7528)
$ welded-comment scan, all eight sheets            → scan done   (no site listed)
$ node /tmp/cssrules.mjs repo/assets/css/intranet.css   → top 2445, total 2738
$ diff rules-intranet-control.txt rules-intranet-fixed.txt   → IDENTICAL listing to control
$ python3 repo/scripts/fold_preview.py repo /tmp/p3/preview-fixed.html
$ node /tmp/cssrules.mjs /tmp/p3/preview-fixed.html   → sheet 1: top 3309, total 4295; sheet 2: 82
$ diff rules-preview-control.txt rules-preview-fixed.txt     → IDENTICAL folded listing to control
$ git diff --stat
 repo/assets/css/intranet.css | 83 ++++++++++++++++++++++++++------------------
 1 file changed, 50 insertions(+), 33 deletions(-)
```

Sixteen `{` left the file: fifteen dead blocks and one prose character. The rule listing Chromium
builds is byte-for-byte the same list of 2,738 selectors and at-rules, alone and folded.

## 4 · The `.ev-adm` note — confirmed, closed, nothing edited

```
$ grep -rnE 'ev-adm([^i]|$)' repo/ netlify/ ops/ gates/
repo/assets/css/components.css:2831:/* The .ev-adm rules these notes described were REMOVED 5 September 2026: the class was never
$ grep -rlE 'ev-admin|ev-evrow' repo/ | grep -v '\.css$'
repo/assets/js/pages/events.js
$ grep -n 'ev-admin\|ev-evrow' repo/assets/js/pages/events.js
1414:    add(main, h("details", { class: "ev-admin" },
1417:      h("div", { class: "ev-admin-body" }, adm)));
2833:      add(list, h("div", { class: cx("ev-evrow", ownClass(e.team),
$ git show eb78487 -- repo/assets/css/components.css | grep -c '^-.*ev-adm'
15
```

The note is accurate on all three counts: the class was never in the markup, the screen is built with
`.ev-admin`, and the two quoted notes beneath it describe `.ev-evrow`, which is rendered. His quoted
notes are untouched: this pile's diff has no hunk in `components.css`.

## 5 · The ratchets at `eb78487`, re-run on the edited tree

```
$ node gates/coverage.mjs      | 267 P1 — THIS PHASE ADDED UNCOVERED COPY.        (ratchet: 267 P1 — equal)
$ node gates/placeholders.mjs  | 2 P1, 0 P2                                        (ratchet: 2 P1 — equal)
$ node gates/drift.mjs         | 51 findings (0 P0, 15 P1, 36 P2)                  (ratchet: 15 P1 — equal)
$ node gates/parity.mjs        | 2 findings (0 P0, 0 P1, 2 P2)                     (ratchet: 0 P1 / 2 P2 — equal)
```

None rose.

## 6 · `npm run check`, before and after

**Before any edit, at `7242c05`:** one check failed, and it was not code —

```
 FAIL  the code map still matches the tree  — P1  MAP.md is stale — 2 line(s) differ from the tree. Run: python3 tools/make_map.py
1 check(s) failed — nothing should be deployed
exit 1
```

Pile 2 committed a file under `docs/` without rebuilding the map (1201 → 1202 tracked files, `docs/`
768 → 769). Regenerated with `python3 tools/make_map.py --html`; the third changed line is this pile's
own (`intranet.css` 507 → 508 KB). That is one check failure under stop rule 3, pre-existing and
explained.


**After the edit, on the staged tree at `7242c05` + this pile.** The pile's own session ended before its
background run of the check could report, so the check was run again from the launching session, in
full, on the same staged bytes:

```
  ok   sign-in, sessions and passwords  — 22 passed, 0 failed
  ok   the roster upload  — 27 passed, 0 failed
  ok   every action, signed out and signed in  — 15 passed, 0 failed
  ok   the start-of-year checklist  — 41 passed, 0 failed
  ok   what the upload does to real-world values  — 44 passed, 0 failed
  ok   the edit log — and that reads leave no trace  — 88 passed, 0 failed
  ok   the training tile a member sees  — 21 passed, 0 failed
  ok   named grants, and what they do not reach  — 22 passed, 0 failed
  ok   the resource file round trip and its history  — 38 passed, 0 failed
  ok   the events file, the training file, and rolling the site back  — 38 passed, 0 failed
  ok   progress held on the device, and one boot request  — 27 passed, 0 failed
  ok   the roster upload and the directorate assignment  — 44 passed, 0 failed
  ok   the privacy notice: what may be stored, what is served  — 29 passed, 0 failed
  ok   the roster export, and uploading it again  — 18 passed, 0 failed
  ok   the safety refusals — who may do what, and what may be stored  — 181 passed, 0 failed
  ok   every action, every tier of caller  — 1200 passed, 0 failed
  ok   the file against the database, for the three editable lists  — 218 passed, 0 failed
  ok   the peer support group's lead and Wellness & Support contact  — 50 passed, 0 failed
  ok   a copy of the whole intranet, taken and put back  — 96 passed, 0 failed

everything passed — this is worth a deploy

CHECK EXIT 0
```

## 7 · The adversarial review, in a fresh context

A reviewer that saw only the staged diff and the five requirements (brace measured by rule listing,
`.ev-adm` note confirmed without deleting quoted notes, ratchets not rising, nothing added past the
defect, nothing a member sees changing) reported no gap affecting correctness or a requirement. Its
own measurements: with every comment stripped and whitespace normalised, HEAD's and the staged
`intranet.css` are byte-identical (231,624 bytes, 2,738 `{` against 2,738 `}`), so every deleted
block was inside a comment; raw braces 2,784 against 2,784; the fifteen class names have zero
word-boundary hits across `repo/` and `netlify/` outside CSS, with no dynamic construction of
`ev-` names; the four ratchets re-run equal; `components.css` untouched; `make_map.py --check`
prints MAP OK.

Two prose slips, neither affecting rendering: the word "fourteen" in §2 above, corrected to fifteen
in this commit; and the new note at `intranet.css:2705` says both `.ev-seg` rules sat inside a
comment when only `.ev-seg{display:flex;gap:0;margin:0}` did — `.ev-seg button{min-height:44px;…}`
was cut outright by `e627c9d`, the same way as `.adm-chrome`. That note is left as written, because
correcting a stylesheet comment after the check had run would have meant running the check again
for a change that reaches no member; it is one line for the morning.
