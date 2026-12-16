# Run log — refresh-and-shapes-20260827

The run file is `_run/THREE-JOBS-20260827.md`. One line per batch below: what changed, the checks
before and after, and every `UNPROVEN` with its numbers. The push lines Nicholas runs are in one
block at the end. **The run pushes nothing.**

## How this run is set up (27 August 2026)

- **Branch `refresh-and-shapes-20260827`, cut from `86aebd0` (the tip of `loading-states-20260819`,
  which is what `origin/main` points at).** The branch lives in its own git worktree under the
  session scratchpad rather than in the shared folder, because a session committed into that
  folder at 10:09 this morning and left files changing after that. Same `.git`, separate working
  root — the other session's tree is untouched and its commits cannot land on this branch.
- **This machine runs the build directly.** The "laptop bridge" caveats in the run file are about
  the cloud-session container; this is the laptop itself, with node 24, python 3.9, and playwright
  1.62 with chromium in place. No tarball copy was made, so the pre-commit hook stays armed.
- **Screenshot comparison is `_run/shots.mjs` + `_run/shotdiff.py`** — every address in
  `gates/routes.json` at 1280 and 390, a full-page PNG plus a per-element dump of rectangle and
  computed properties. Calibrated below by running it twice on one tree.

## Batches

### Job 0 — commit what was on disk · `2d4de0b`
`repo/assets/js/app.js` alone: the module-title split (`:title` keeps the page heading, `:nav` at the
four render sites, the Lead label's colon outside the stamped element). `node gates/render.mjs`
before committing: 71 of 71 addresses paint, 0 console errors, 116 primary controls measured,
2,143 keys and none carrying two texts — no findings. The pre-commit hook (norevert + leak check)
ran and passed.

### Job 1 · Phase A — pin the baseline
- **Screenshot rig calibrated.** Two runs on the identical tree (`A1`, `A2`): 142 address-widths,
  140 byte-identical PNGs, 2 with 30 and 66 differing pixels (0.003 % and 0.000 %) and **zero
  computed-style differences**. Both were cropped and looked at: anti-aliasing flicker on the
  curved left edge of a pill (the header's account pill; the legal page's jump list). So the
  standard for "pixel-identical" in phases B and C is: **no computed-style difference on any
  element, and no pixel difference beyond that pill-edge flicker class** (≤ ~70 px, on a curve,
  eyeballed each time).
- **The four known deviations, so nobody discovers them mid-port:**
  1. *The Skills Guide island* — `skills-guide.css` keeps its own token set on `#skills-root`
     (its own `--red`, `--cream`, `--line #E2D8C6`, `--r:16px`, …), 111 raw hex uses, 29 hand-typed
     radii, 59 hand-typed font sizes, and id-based selectors throughout. Excluded from phase C;
     phase G's.
  2. *Duplicate base declarations* — `.card` three times (`components.css:86`, `intranet.css:544`,
     `intranet.css:2485`); `.btn` twice, both in `components.css` (161 and 1791, the second with
     the Events port). Phase B's.
  3. *The border-name clash* — `--border` is a colour in `intranet.css:340` (`var(--line)`) and a
     full border in `tokens.css:330` (`1px solid var(--line)`). tokens.css loads later and wins;
     both of the older sheet's `var(--border)` uses were written against the August meaning.
     Phase B's.
  4. *Sub-floor text sizes* — hand-typed `11px` on `.you-ini` (`components.css:1350`) and `12.5px`
     ×5 in `components.css`; `--fs-1` (11.5px), `--fs-2` (12.5px) and `--fs-3` (13.4px) are still
     read across the older sheet. Not this run's to change silently; listed for Nicholas with the
     phase C refusals.
- **Measured, not quoted:** intranet.css's six `:root` blocks hold 169 declarations — 66 the same
  as tokens.css (dropped in C), 1 clash (`--border`), 102 sole-authority (moved in C). Hand-typed
  values in rule bodies across the five August-world sheets plus intranet.css: 474 sites; 87 have
  an exactly-equal token in their own role family and snap in C; the rest refuse and are listed.
- **Two things the plan assumed that are not so:** `.findbar` already reads `var(--radius)` (the
  preview's "hard-codes 99px" note predates the 21 August button rebuild), and no check in `gates/`
  or `ops/` asserts the header height or a spacing rhythm in px (the plan's risk 7) — `grep -rnE
  '67px|header-h|118px' gates/*.mjs ops/check.mjs` is empty, and there is no `spacing.mjs`.
- **The worktree has no `preview/` directory until something creates it** — `fold_preview.py`
  does not `mkdir`, so the first fold in a fresh checkout fails with "No such file or directory"
  and every browser gate would report NO-PREVIEW. One `mkdir -p preview` fixes it; noted for the
  skill question at the end.
- **`node ops/check.mjs` on the baseline tree (Job 0 committed):** every arm green — source
  checks, the publishing build (4414 KB → 2445 KB), the finder's 48 judgments, the reading
  budget (6.0 KB of 16), queue integrity, parity clean, portready and security clean, render
  clean, 14 backend suites on fresh databases all passing — **except the code map**, which reports
  34 stale lines. The map records file sizes and this run's first commit changed one, so it is
  stale by construction until the run's last commit regenerates it (the pre-push hook refuses a
  stale map, so it cannot ship that way). Non-blocking P1 counts carried as the baseline:
  coverage 257 (against the 234 baseline of 31 July), drift 16, inplace 6, placeholders 2.

### Job 1 · Phase B — the two pre-port clean-ups · (commit below)
`_run/phaseB.py` ×2 (9 edits, then 0). `.btn` is one declaration (the later block's five winning
values folded into the first: gap `--s1`, padding `0 --s4`, weight medium, `--border` edge, white
ground; `.btn-primary` keeps bold, `.btn-quiet` ink `--ink-strong`, `.btn-compact` padding `0 --s3`);
`.card` is one declaration (`margin:0` added to the August rule, the two older rules gone); the
older sheet's colour-meaning `--border` is gone.
- **Comparison `A2 → B`, 142 address-widths: 135 identical, 1 pill-edge flicker (the known
  `module/legal/a11y` sliver, 66 px, 0 style changes), 6 style-only — every PNG byte-identical.**
- **The style-only changes are 25 elements, and every one is a modifier the deleted second
  `.btn` block had been defeating** (it sat later in the file than the modifiers, so its
  `background:white; border:--border; color:--ink; padding:0 --s4` beat them):
  - 24 × `.btn.btn-danger.btn-compact` on `#/admin/contacts` (6) and `#/admin/links` (18), both
    widths: white ground with charcoal text → the designed `--status-danger` fill with white
    text. They sit inside closed `<details>` panes, which is why no pixel moved. The design
    skill's rule is explicit — a destructive control references `--status-danger` — and the
    first block declares exactly that; the second block had turned every one of them into a
    plain white button.
  - 1 × `.btn.btn-primary.btn-large.rc-cta` on `#/module/report`: padding-top/bottom 0 → 10px
    (`.btn-large`'s own `--s2` back); its 54px min-height and flex centring kept the pixels.
- **Judged: the old state was the defect, the merge is the repair the file's own comment asked
  for ("The real repair is one .btn").** Not re-created to keep the count at zero. Named for
  Nicholas as the one judgment call in this phase; reverting it is one rule if he disagrees.

### Job 1 · Phase C, part 1 — one token world · (commit below)
`_run/phaseC1.py --apply` ×2 (applied, then "already applied"). intranet.css's six `:root` blocks are
gone: 169 declarations — 66 dropped as duplicates of tokens.css (that sheet loads later and had
been winning), the `--border` clash already gone in B, and 102 moved verbatim into a new
**section 13** of tokens.css grouped by the family they came from (admin tiles, training states,
permission tiers, sticky tints, finder topic tones, the done/ok channel and the role layer; the
spacing alias; the paper texture; the Home banner; the finder bar). tokens.css now declares 297
names; intranet.css keeps 61, every one scoped to a component, none on `:root`.
- **The first painted frame.** `ops/build_public.mjs` lifts CRITICAL-SHELL regions into an inline
  block in `index.html`, and until now read only intranet.css — whose first region was the
  `:root` that just left. The extractor now lifts from intranet.css and then tokens.css, in load
  order. The shell's own rules read exactly nine tokens (`--red --charcoal --cream --white`,
  `--font-display --font-body`, `--s2 --s3`, `--radius-btn`), so the markers in tokens.css cover
  only the sections those live in — 1 brand, 5 spacing, 6 type, 7 shape — plus the closing brace;
  the extractor joins the regions into one valid `:root`. Measured with the real build: **7
  regions, 3,538 bytes after comment stripping, one `:root`, braces balanced, all nine present,
  none of the section-13 or texture tokens present.** Before this run the block was 5,359 bytes
  (the old region carried tile, state, tier and tint tokens the shell never read); lifting the
  whole new `:root` would have been 12,484 bytes in a 28.7 KB `index.html`, which is why it is
  not done that way.
- The moved declarations keep their same-line comments; the long block comments (measurements,
  rulings, process) stay in git history at `86aebd0`, and the ones that still bind are restated in
  the section headers (`--warning-ink` PINNED at 4.54:1; `--info` replacing a failing #0479A8;
  `--done-green` sharing `--status-ok`'s hex under its own name).
- **Comparison `B → C1`, 142 address-widths: 141 identical, 1 the known 30-px pill-edge flicker
  on `#/admin/section/events` at 1280 with zero style changes. Invisible, as built.**
- **The adversarial review of phase B (three lenses, read-only) confirmed the `.btn-danger` and
  `.btn-large` repairs and found two more the screenshots could not reach:** (1) the armed
  two-step delete state (`[data-armed="1"]`, the second press that deletes) had also been
  defeated by the second `.btn` block and now paints the designed `--status-danger` with white
  bold text — a state only a click reaches; (2) **the Sign In button** (`#btn-signin`, `.btn-large`)
  and the notice acknowledgement button had been 44px / 14.4px / `0 18px` since the Events port
  landed on 19 August and are back to Wave G's 54px / 16.8px / `10px 24px`. That one is visible
  on the first screen every member sees; it is the design record's own size and is shown to
  Nicholas as a before/after in the phase I pictures. (3) One genuine regression from B:
  `.init-card{margin:0 0 var(--s4)}` in intranet.css used to beat the older sheet's `.card{margin:0}`
  by order and now loses to components.css's; the module is `hidden:true` in the registry so
  nothing renders it today, and it is repaired in the next commit at (0,2,0).
- **Correction from the review's second lens (property values), read after the follow-up commit
  `7101524`:** initiative cards are direct children of `#view`, where `#view > *{margin-bottom:0}`
  (1,0,0) beats every class rule both before and after — so `.init-card`'s margin never rendered
  and the `(0,2,0)` follow-up is belt and braces, not a repair; kept, because it names the pairing.
  And nothing writes `data-armed` on a `.btn` today (the one writer is on `.qed-mini.qed-del`), so
  the armed-state change is a cascade fact, not a rendered one.

### Job 1 · Phase C, part 2 — the exact snaps · (commit below)
`_run/phaseC2.py --apply` ×2 (90 replacements, then 0). Every hand-typed value that has a token
holding EXACTLY its value in the same role family now reads the token: 40 pills and rings
(`99px` → `--radius-pill`), 3 spill pills, 8 circles, 8 inner corners, 2 control corners, the
banded head's and the two attached cards' `14px` corners → `--radius`; 4 ownership markers in
components.css and the training dot → `--radius-marker`; 7 × `1.05rem` → `--fs-6` / `--fs-lead`;
5 × `1.25rem` → `--fs-h3`; the three date-block edge lines' `11px` → `--fs-dateedge` (and the one
`.09em` on a date edge → `--track-caps`); the map dot's `#5C5755` → `--ink-muted`, the sort-pick
fallback `#B60000` → `var(--red)`, the crop overlay's `rgba(57,55,55,.62)` → `--scrim`, the
initials' `#fff` → `--white`.
- **Comparison `C1 → C2`, 142 address-widths: every PNG byte-identical** (one carries the known
  pill-edge flicker). The exhaustive property comparison over every element on every address:
  4,656 changes and every one is a corner radius `99px → 999px` (1,164 pill elements × 4
  corners); 0 rectangle changes, 0 elements added or removed, no other property moved. That is the
  one stated exception, and the pixels prove it draws the same curve.
- **The refusals — `_run/phaseC-refusals.md`, regenerated on the snapped tree: 217 distinct values
  at 370 sites** with no exactly-equal token in their family, each with the nearest token and its
  distance. Not changed; the list is Nicholas's decision meeting. The largest groups: `1rem` ×16
  (nearest `--fs-5`, 0.64px away), `.05em`/`.06em`/`.04em` letter-spacing (26 sites, no token but
  `--track-caps`), `1.15rem` ×7, `12.5px` ×5 in the Events sheet (0.02px from `--fs-2`, and under
  the 14px floor), the 74 raw hex colours in the older sheet (mostly the compliance training's own
  quiz/mail palette), 69 rgba overlays and shadows.
- **What the snaps change downstream, by design:** the elements that now read `--radius`,
  `--radius-sm`, `--radius-btn` follow phase D's 14/10/8 → 10/8/6 where the preview he ruled on had
  left them hand-typed — the crop stage and frame, the icon boxes, the pencil, the picker button,
  the band-attached card corners. That is the port's premise (risk 5 in the plan).
- **Review, C-phase (critical shell lens):** refuted the literal claim that the first frame's
  variable set is unchanged — it is 82 names now against 142 before (108 that no shell rule reads
  went out with section 13; 48 from sections 5–7 came in) — and confirmed the substance: all nine
  names the shell rules read are present with identical values, no name is declared in both
  sheets' regions so the lift order cannot change a cascade, the comment stripper passes the two
  SVG data URIs byte-identical, and the block is 3,538 B against 5,314 B before (−33 %). My note
  in intranet.css had said the frame carries "nothing it does not"; it now says what is true.

### Job 1 · Phase D — turn the look on · (commit below)
`_run/phaseD.py`. The values are transcribed from the CSS the preview applied under "Chosen look"
(the `pick` entry in `bsi-refresh-preview.html`), which is the artefact he ruled on; the table in
`4-TOKENS-AND-CONSOLIDATION.md` lists option 2's values first and the chosen ones in brackets, and
the two agree. tokens.css: `--cream #F2EBE1 → #FAF7F2`, `--cream-deep #EAE0D0 → #F0EAE0`, `--line
#E6DDD0 → #E8E0D4`, `--surface-shelf → #FCFAF6`, `--surface-foot → #FBF9F6`, `--surface-page-evening
→ #F3EDE4`, radii `14/10/8 → 10/8/6`, `--shadow` and `--shadow-lift` quieter (`.05/.05`, `.08/.09`).
intranet.css: the banded head's tinted gradient becomes a plain card surface (`--surface-card`).
base.css: **the wash** — one rule over `body[data-page]` for resources, links, events, people and
training: `linear-gradient(180deg, color-mix(in srgb, var(--page-tint) 30%, var(--cream)) 0,
var(--cream) 430px) fixed`, placed beside `body.is-evening` because the page ground lives in
base.css and tokens.css is the one `:root` and nothing else. The paper grain is `body::before`
and is untouched. `--surface-quiet` is what the preview set and what the file already held.
- **An idempotency slip, caught by the rule that every edit script runs twice:** the wash edit's
  anchor (`body.is-evening {…}`) is also the first line of its replacement, so the second run
  appended the wash rule a second time. The duplicate was removed, `edit()` in phaseD.py and
  phaseE.py now checks for the result before the anchor, and a third run wrote nothing.
- Not in D: `--track-caps` and the find bar's corner (phase E), so the loud change is judged on
  today's type before two changes stack.
- **Review, C-phase (token-move semantics): not refuted, certain.** A cascade model over all seven
  sheets at eight widths reports the same winner for all 318 custom-property names before and
  after; the media-scoped `--sticky-h:64px` was dead before (tokens.css's 118px came later) and is
  dead after, and app.js overrides it inline at runtime anyway; every moved line ends with `;`,
  22 comment openers and 22 closers, no name declared twice. One documentation error: the six
  blocks held **168** declarations at that point, not 169 — the `--border` clash had already gone
  in phase B. Corrected in tokens.css's section-13 header, intranet.css's note and the script.
- **Review, C-phase (the snaps): not refuted, likely** — no snap's resolved value differs from its
  literal at the site's root, and no live `99px` box is both taller and wider than 198px (the one
  that could be, `.find-modes`, is a dead rule with no markup). Two role-family misses, taken:
  `.mod-head .kicker` inherits the Caveat note face, so its `1.25rem` is not an h3 size; and
  `.pw-toggle` is a button, so its `10px` is not an inner corner. **Both are back to their literals
  and on the refusals list (now 219 values, 372 sites).** Noted, not changed: `11px → --fs-dateedge`
  is exact only at a 16px root — the token scales with a reader's default text size where the
  literal did not, which is the token's own behaviour on the date block already.
- **Comparison `C2 → D` (first run, the shorthand wash): all 142 address-widths differ, as they
  must. The exhaustive property comparison: 66,974 changes across only 39 distinct
  (property, before, after) kinds, and every kind is an intended token** — corners `14→10`,
  `10→8`, `8→6` (and a derived `13→9`); the hairline `#E6DDD0→#E8E0D4` on borders, rings, outlines
  and one ground; the paper `#F2EBE1→#FAF7F2` on grounds, fills and two inks; the sunken
  `#EAE0D0→#F0EAE0`; the foot and shelf tints; the two shadows; the banded head's gradient → none
  with a white ground (42 = 21 banded addresses × 2 widths); one progress ring's conic gradient
  reading the new sunken. **Zero rectangle changes, zero elements added or removed** — nothing
  moved or resized.
- **The People screen by eye (1280 and 390):** the purple wash is a faint ground behind white
  cards; the band is white under its purple cap; the ownership rules on the cards stay legible.
  Purple wash over purple ownership is fine.
- **One thing the full-page pictures found that a screen cannot show:** the wash was transcribed
  as the shorthand the preview used, and a `background` shorthand resets `background-color` to
  transparent; a `fixed` tile is one viewport tall, so below 900px the page ground in a full-page
  capture was white. On a screen the tile always covers the viewport, so members would never see
  it — but the captures are the evidence Nicholas reads, so the rule is written as longhands
  (`background-image / -attachment / -repeat: no-repeat`) and base.css's cream stays underneath.
  Identical on screen; D's screenshots were re-taken (`D2`) so the record is the truthful one.
- **Comparison `C2 → D2` (the re-take, wash as longhands): 66,950 property changes across the same
  39 intended kinds, zero rectangle changes, zero missing; the page ground on the People page
  samples cream (250,247,242) at 1,200px and 2,500px where the first run showed white.**
  Committed as `ff94da3`.

### Job 1 · Phase E — the type pass · (commit below)
`_run/phaseE.py` ×2 (3 edits, then 0): `--track-caps .09em → .11em` (every uppercase kicker on the
site reads it — 30 rules across components, pages, training and base, plus the two date-edge
sites phase C snapped onto it); `--radius-findbar:12px` declared beside `--radius-marker`, and
`.findbar` reads it instead of the card corner (the preview's "hard-coded 99px" note was stale —
the bar had read `var(--radius)` since the 21 August button rebuild, so under D it had gone to
10px; the ruling puts it at 12). Nothing else: the headline face was offered and not taken.
- **Comparison `D2 → E`: 1,053 property changes across 52 kinds, and 1,592 rectangle changes.**
  The property changes are the tracking — `1.296px → 1.584px` (.09 → .11em at 14.4px, 380
  elements) and `0.99 → 1.21px` (at the 11px date edges, 152) — the find bar's corner, and the
  widths that follow: uppercase labels grow a few pixels wider when their tracking widens, and the
  boxes that hold them (chips, column heads, a table 751 → 756px) grow with them. That is the
  ruling's own consequence, not a defect; no element wrapped or overflowed in the pictures.

### THE PUSH — 27 August 2026, by Nicholas, mid-run
He pasted `git push origin ff94da3:main` after phase D. Before running it: `git fetch`, then
`origin/main..ff94da3` listed exactly this run's eight commits (Job 0, A, B, B follow-up, C1, C2,
C2 follow-up, D), a fast-forward with nothing foreign on `origin/main`; the publishing build ran
clean (leak audit over 135 files, the critical shell 3,560 B). The pre-push hook regenerates the
code map and refuses a stale one, and `ff94da3`'s map was stale since Job 0, so the map was
regenerated on that exact tree (E's three uncommitted edits set aside for the moment) and
committed as `b175e8d` — a root file that is not published and not a paid-build path — and the
push was `b175e8d:main`: **`86aebd0..b175e8d`**. Phase E is NOT in what went out. `make_map.py`
reports one P1: the tracked `_run/` directory has no line in its `PURPOSE` table — added in the
closing commit.
- **Live, verified against the site itself** (the connector's deploy record was unreachable — its
  proxy answered 502 twice): `home.badgersupports.org` serves asset build `vf0e6c44580c7`; the
  inline first-frame block carries `--cream:#FAF7F2`; the served `tokens.css` reads
  `--cream:#FAF7F2` and `--radius:10px`. The build shipped within the first minute of the push.
- **The sign-in page, before and after, captured from Phase A's tree and from now** (`_run/shots`
  are not committed; the pair was sent to Nicholas): `#btn-signin` 44px / 14.4px / `0 18px` /
  radius 8px on paper `#F2EBE1` → 54px / 16.8px / `10px 24px` / radius 6px on `#FAF7F2`, both
  widths. The button size is Wave G's design, lost when the Events port's second `.btn` landed
  on 19 August; phase B's merge is what restored it.

### Job 1 · Phase G — the Skills Guide comes off its island · (commit below)
`_run/phaseG.py` ×2 (469 replacements, then 0), one screen, alone. **The fence:** the root div
gains `class="skills-root"` (the id stays for the module script), 395 `#skills-root` selectors
become `.skills-root`, and the three inner ids the script reads (`#sSearch`, `#ovSearch`, `#sgLb`)
keep their ids and gain classes for the sheet. **The map:** the root no longer re-declares
`--red`, `--cream`, `--ink` and `--line` with values of its own; `--redD --creamD --paper --r --rs
--display --okgreen` read the shared tokens. **The new look in:** its hand-typed corners (20, 16,
14, 12, 9px) and warm `rgba(80,60,20,…)` shadows take `--radius`, `--radius-sm`, `--radius-btn`,
`--radius-pill`, `--radius-round`, `--shadow`, `--shadow-lift`; 17 white grounds and 12 white inks
read `--white`. Its px type scale has no exact tokens and stays (listed with the refusals).
- **Comparison `E → G` (first run): 138 of 142 address-widths identical; two the known header
  flicker; the guide differs at both widths, as it must** — 71 change kinds, every one the token
  reach (hairline `#E2D8C6 → #E8E0D4`, paper, sunken, six corner sizes → 10/8, the two shadows,
  the display face by its site name) — **except one cascade casualty**: the guide's `.seg`
  progress notches took `padding:5px` from the site's segmented-control rule and doubled in
  height (7 → 17px, 8 per page), because the guide's reset `.skills-root *{padding:0}` is (0,1,0)
  like that rule and earlier in load order, where the old `#skills-root *` was (1,0,0). Fixed by
  naming `padding:0` on `.skills-root .seg` itself; re-shot, the page is back to its E height at
  both widths. The one other non-token delta: a hidden 1px element takes the site's standard
  visually-hidden `margin:-1px` — invisible by construction.
- **Pre-existing and left alone, found on the way:** the site's `.seg{background:--surface-sunken;
  border-radius:--radius-pill}` has always reached the guide's notch bar (the guide never set
  those), and `.lb`'s collision with the events month marker was fixed on 19 August by the id
  the fence now replaces with `.sg-lb`.
- **The deploy record, read once the connector recovered:** deploy `6a90757d1a3e62000815a88d`,
  state ready, `commit_ref b175e8d`, branch main, published 2026-08-27 17:36:18 Z, 20 s, no
  error, 8 files uploaded (index.html and 7 assets), 1 function, no migrations, secret scan 444
  files and 0 matches.

## Job 2 — the cleanup

### The package root · (commit below)
`_run/job2_sort.py --apply` against the main folder (the pile lives there, not in this worktree);
every path is named in the script, nothing is matched by pattern, and `_run/job2-moves.txt` is the
list of what moved. One step outside the "only document" rule, on purpose: `CLEANUP-PLAN-20260825.md`
and `clean-folder.sh` were read first, because they are the record of what the pile is and carry
his 18 August ruling (finished one-round scripts and old previews belong in one history folder
inside the project).
- **78 records → `docs/history/20260825/`** in the main folder: the nine round documents
  (CLEANUP-PLAN, CONSOLIDATION, GATE-AUDIT, HANDOFF, MASTER-PROMPT, the four SOY files), two
  implementer reports from `ops/sdd/`, 28 one-round build scripts, 8 verify scripts, two shell
  scripts, the six directorate design previews under `tools/`, 20 one-off probes and reproductions
  from `ops/`, the editability rig's `scripts/`, the events port's working folder, and the
  compliance-email project. **Not tracked:** the run file's three bins track only what is still
  used, and the repository's own archive rule (`archive/INDEX.md`, 18 August) keeps history in
  git rather than in folders — but that rule assumed git already held everything, and this pile
  was never committed, so whether the ~1 MB of text records should enter git once is put to
  Nicholas. `_history-20260825/` (107 files, 70 MB, ignored) is the same kind of folder from the
  25 August plan and could join it; also his call.
- **42 scratch → `_to_delete/`:** the 38 commit-message drafts (every one landed — 36 under the
  same first line, SOY-1 and SOY-2 together as `e4ee755`), `events-port.zip` (a zip of the folder
  beside it), the empty `skill-ledger.md`, a root `area-spill.png` byte-identical to the tracked
  photo, and the regenerated `_skel/cal-report.json`.
- **6 still used → tracked on this branch:** the five directorate design records under
  `docs/directorates/` (cited by `docs/DECISIONS.md`, `intranet.css` and `app.js`; the folder is one
  `docs_budget.py` declares as source) and `tools/make_map_viz.py` (`.gitignore` names it as the
  tool that rebuilds `MAP-VIZ.html`).
- **The reading-budget check:** it reads `git ls-files`, so it was green before this job in git
  mode and named the ten undeclared documents only on its disk fallback (the container's mode).
  After the sort: **0 P1 in both modes.**
- **The dead copies → `_to_delete/dead-copies-20260827/`:** the five `public.stale-*` folders,
  `_quiz.tgz`, and the regenerated `shots/` and `out/`. `_to_delete/` is his to empty. Left where
  they are, each for a reason: `_xfer/` (the commit-scope tool's working folder), `_dbclean/`
  (database backups with real records — rule 4), `_history-20260825/` (his 18 August folder),
  `MAP.html` and the two SOY preview pages (ignored, regenerable).
- `tools/make_map.py`'s `PURPOSE` table gains a `_run` line, which clears the P1 the map tool
  printed at the push.
- **His three answers, asked as tappable questions at the end of the run:** publish the rest
  (he runs the push); keep all three repairs the comparisons surfaced (the Hide buttons, the Sign
  In button, the Programs add-pencil); **track the records once** — done as `c9c91f1`: 151 text
  files, 2.2 MB, into git; the email project's two GIFs and its kit zip and the zip inside the
  events port folder stay out (binaries that are not the site's).

### Job 1 · Phase I — accessibility and function
`_run/handchecks.mjs` (38 pictures, `_run/shots/handchecks`, not committed) — the four things
automation is weakest at, captured for a person to look at, and looked at:
- **Focus visibility on the new surfaces:** 26 Tab stops across Home, People, Resources, an admin
  pane and Events; every focused control reports `outline: solid 3px rgb(182,0,0)` — the brand
  ring — with the finder's three icon buttons carrying their designed inset ring (`offset -2px`)
  and the topic chips `offset 1px`. One stop on Home lands on `body` after the Edit control (the
  demo banner is not focusable, so focus wraps to the document) — a tab-order fact, not a ring
  fault, and unchanged by this run.
- **The editor overlay under the new look:** edit mode opens on Home (8 pencils), Resources (19)
  and People (0 — no pictures there); the dashed editable outlines, the formatting toolbar and the
  bottom bar all paint over the new paper and corners; a stamped string opens for editing.
- **Print:** Home, the legal page (18,504 px of it), the Skills Guide and Events under print
  emulation — white ground, chrome gone, headings in red, nothing clipped.
- **The evening tint:** the sign-in page at 14:00 reads `Good Afternoon.` on `#FAF7F2`
  (`body.is-evening=false`); at 20:00 `Good Evening.` on `#F3EDE4` (`body.is-evening=true`) — the
  new evening value, the same step down from the new paper that the old one was from the old.
- The full tier-1 suite runs once more on the finished tree at the end of Job 2 (phase J's
  deletions change the same sheets), so it is run once and reported there.

### Job 2 · Phase J — the declarations phases B–G left empty · (commit below)
`_run/phaseJ.py`. The plan's two proofs were written for file removals ("the built site is
byte-identical, every import resolves"); a deleted rule changes the built stylesheet's bytes by
definition, so for rules the two proofs are: **the rendered site is identical** on every address
at both widths (the rig, exhaustively), and **every reference still resolves** — the script
refuses to run if any source that mints markup (JS, HTML, module JSON, python, the function)
carries a deleted class or any sheet or script reads a deleted token. Gates select, they do not
mint: `gates/editable.mjs:427` still lists `.ev-desc` among its leaf selectors and its own comment
at 331 records that `eventCard()` and `.ev-card` went in wave F — a stale selector that matched
nothing before and matches nothing after.
- J1 the legacy event-card rules in intranet.css (28 class names, 26 rules, and one `@media
  (max-width:760px)` emptied) — the card the 11 August Events port replaced, still styled, no
  longer rendered.
- J2 the ten role-layer tokens of 9 August in tokens.css section 13 (`--surface --surface-raised
  --text --text-muted --text-on-accent --accent --accent-hover --danger --danger-hover
  --success-hover`) — aliases for a future rebrand that nothing ever read. `--success` (9 readers),
  `--info`, `--warning-ink`, `--text-muted-strong` stay.
- J3 `.btn.btn-icon` — the (0,2,0) re-assertion of 19 August against the second `.btn` block phase
  B merged away; the plain `.btn-icon` above it now follows the one `.btn`.
- J4 `.btn:disabled` — restated `.btn[disabled]` (same four properties, same specificity); the
  earlier rule is the fuller one.
- J5 `.find-modes` — six rules (and an emptied `@media (max-width:400px)`) for a control app.js
  removed on 15 August; no markup carries the class.
- J6 `@media(max-width:700px){:root{--sticky-h:64px}}` — dead since tokens.css declared
  `--sticky-h` later at equal specificity, and app.js republishes the real height inline.
- **Proof 2, references:** the script refused to run until every candidate was unreferenced; the
  only mentions found were two comments and one stale leaf selector in `gates/`, which select and
  never mint. `events.js` mints `ev-chips` and `ev-sw-hue`, longer names the deleted `.ev-chip`
  and `.ev-sw` never matched.
- **Proof 1, rendering — comparison `G3 → J`, 142 address-widths: 140 identical, 0 missing, 0
  rectangle changes; 6 elements changed on one page at both widths.** They are one control: the
  round "add" pencil on the Programs area page (`.btn.btn-icon.btn-pencil.dp-add`), muted grey →
  Workshops blue, with a zero-width border's colour following. Its own rule says what it means —
  `.dp-area .dp-add { … color: var(--acc-ink) }` (0,2,0), the directorate's ink — and the deleted
  `.btn.btn-icon` (0,2,0), loading later, had been painting it grey. The same defect class phase
  B's merge exposed for `.btn-danger`; the deletion is the repair. Named for Nicholas.
- phaseJ.py's second run is a no-op, proven after the first apply tripped its own assertion.

### The full tier-1 suite on the finished Job 1 + Job 2 tree (`node ops/check.mjs`)
Every arm green — source checks, the publishing build (4396 KB → 2441 KB), the finder's 48
judgments, the reading budget, queue integrity, parity clean, coverage 257 P1 / placeholders 2 /
inplace 6 (the same non-blocking counts as the baseline), portready and security clean, render
clean, all 14 backend suites passing — **except two:** the code map (stale by design until the
closing commit) and **`drift`, one P0: the token-drift ratchet grew from its baseline of 6 to 31.**
Read before touching: the ratchet counts raw colour and font literals outside the token blocks
after three named carve-outs, and the third carve-out is the Skills Guide's scoped block —
matched by the literal text `#skills-root`, the very name phase G fenced to `.skills-root`. The
guide's own content palette (kept by design) had simply stopped being carved out. A subject that
moved, not a threshold to loosen: the carve-out now matches `.skills-root` (and the old id), the
count is **5** — below the baseline, C2 having snapped one of the six — with 0 P0 and the same 16
informational P1s as the baseline, and `gates/cal_drift.mjs` still confirms 5 of 5 cases.

## Job 3 — the loading shapes

The plan is `_skel/SKELETON-RUN.md`, worked batch by batch; this log carries the fresh baseline
(the plan's 106 findings were measured against the old look) and one line per batch. Files this
job writes: `repo/assets/js/app.js`, `repo/assets/css/intranet.css`, `gates/skeleton-exemptions.json`,
`gates/skeleton.mjs` only if the gate itself is wrong (and then `cal_skeleton` must stay 8/8), and
this log.
- **Fresh baseline, measured on the refreshed tree (`node gates/skeleton.mjs`, 42 addresses):
  106 findings — 0 P0, 99 P1, 7 P2: SK1 11, SK3 25, SK4 21, SK5 13, SK6 25, SK0 11.** The plan's
  counts hold; the refresh moved heights by tens of pixels only (People 3,433 → 3,409; Links
  1,200 → 1,223; the finder 2,482 → 2,459; the legal page and the design system unchanged at
  18,504 and 14,342). Four addresses still cannot be measured (SK0: `ai-policy`, `compliance`,
  `skills-guide`, `spill-ai-policy`) until batch 0.
- **Batch 0 — the four gated pages can be measured.** Both callbacks in the Mock's `moduleContent`
  branch return `done(...)` instead of dropping it. Gate on the four: no SK0; they now read
  `ai-policy` bar · text · block(notice-act) · jump · panel at 1,842px, `spill-ai-policy` the same
  shape at 1,793px, `compliance` hero · panel · block(tr-path) · panel at 2,159px with 9 pictures,
  `skills-guide` bar at 1,287px (its own DOM is not classified past the band). 24 P1 on the four,
  all SK1/SK3–6, each a later batch's.
- **Batch 1 — the shared shape stops promising things that never arrive.** `_` is one panel of
  twenty lines: no grid, no picture strip. Full gate: **106 → 79 findings** (0 P0, 71 P1, 8 P2);
  **SK5 reports nothing anywhere**, and SK6's first arm reports nothing on any page that keeps
  the shared shape (its four remaining hits are `changelog`, `compliance`, `skills-guide` and the
  finder, each of which has a shape of its own to retune in batch 13). The 7 SK0 are P2 by
  design: the four addresses that are not routes and the three `soon` modules.
- **Batch 2 — the directory.** `directory: { seq: ["bar","text:1","bar","panel:3","text:1","panels:2x2"] }`:
  the band, a line, the search bar, the closed fold, the jump list, then rows — one screen of the
  forty-three-person list, by his ruling. `#/module/people`: stand-in 826px against 800px (the
  page is 3,469px, named `tall` in `gates/skeleton-exemptions.json`), opens with the bar as the
  page does; SK1 for "directory" gone. **Three pieces of shared machinery landed with it:** a
  shape may declare its blocks in sequence (`seq`, drawn as written, so a page that opens with a
  plain block or alternates panels and lines can be matched); a plain block `.sk-blk` (beside
  `.sk-bar` in the stylesheet) whose height the shape names, for a header or a flow wrapper no
  shared rule knows; and the gate's `tall` exemption, which judges SK3 against one screen (800px)
  and says so in the row. **`gates/cal_skeleton.mjs` had dropped to 4 of 8** — its deliberate
  breaks were anchored on the old `_` line batch 1 rewrote, and its grid case used a page the
  clean tree now already reports — re-anchored on the new text and repointed at Home, with every
  grid taken off in that break: **8 of 8**, the tree restored after it.

- **Batch 3 — the training path.** `training: { seq: ["bar","panel:36"] }` — the band, then one tall card holding the path.
    · #/module/training  stand-in 988px against 1030px at hand-off (gap -42, tolerance ±258) · opens with bar / page bar · stand-in [bar panel] · page [bar panel]

- **Batch 4 — Reporting a Concern.** `report: { seq: ["bar","hero","cards:2x4","panel:3","panel:3","text:1"] }` — the band, the hero card, the two-column grid the page draws, two panels, a line.
    · #/module/report  stand-in 1049px against 1129px at hand-off (gap -80, tolerance ±282) · opens with bar / page bar · stand-in [bar hero cards:2x4 panel panel text] · page [bar hero cards:2x2 panel panel text]

- **Batch 6 — Shoutouts.** `shoutouts: { seq: ["bar","text:1","panel:20"] }` — the band, a line, one card the height of the form and its reserved slot.
    · #/module/shoutouts  stand-in 647px against 718px at hand-off (gap -71, tolerance ±180) · opens with bar / page bar · stand-in [bar text panel] · page [bar text panel]

- **Batch 7 — Links.** `links: { seq: ["bar","bar","panels:6x5"] }` — the band, the search bar, then six bands standing in for the list.
    · #/module/links  stand-in 1366px against 1223px at hand-off (gap 143, tolerance ±306) · opens with bar / page bar · stand-in [bar bar panel panel panel panel panel panel] · page [bar bar]

- **Batch 8 — Initiatives.** `initiatives: { seq: ["bar","text:1","text:1","panels:2x12"] }` — the band, a line, the jump list, then two of the six tall cards: one screen, by his ruling (`tall`).
    · #/module/initiatives  stand-in 844px against 800px at hand-off (gap 44, tolerance ±200; judged against one screen (800px) by ruling; the page is 4257px) · opens with bar / page bar · stand-in [bar text panel panel] · page [bar text jump panel panel panel panel panel panel text]

- **Batch 9 — Help.** `help: { seq: ["bar","text:1","panel:6","text:1","panels:2x8"] }` — the band, a line, a card, the jump list, the two long cards cut to one screen (`tall`).
    · #/module/help  stand-in 876px against 800px at hand-off (gap 76, tolerance ±200; judged against one screen (800px) by ruling; the page is 3431px) · opens with bar / page bar · stand-in [bar text panel text panel panel] · page [bar text panel jump panel panel]

- **Batch 10 — Privacy and Terms.** `legal: { seq: ["bar","text:1","text:1","panels:2x12"] }` — the band, a line, the jump list, then one screen of the three very long cards, by his ruling (`tall`, 18,504px).
    · #/module/legal  stand-in 844px against 800px at hand-off (gap 44, tolerance ±200; judged against one screen (800px) by ruling; the page is 18504px) · opens with bar / page bar · stand-in [bar text panel panel] · page [bar text jump panel panel panel]

- **Batch 5 — Job Aids.** `jobaids: { seq: ["bar","text:1","panels:3x1","text:1"] }` — the band, a line, three rows standing in for the five (a panel is 184px at the least, so five would be a screen and a half), a note.
    · #/module/jobaids  stand-in 730px against 702px at hand-off (gap 28, tolerance ±176) · opens with bar / page bar · stand-in [bar text panel panel panel text] · page [bar text rows:5 text]

- **Batch 11 — the notice documents (AI policy, SPILL AI policy).** `notice-doc: { seq: ["bar","text:1","blk:120","text:1","panel:16"] }` — the band, a line, the agree form as a plain block, the jump list, one screen of the long card (`tall`).
    · #/module/ai-policy  stand-in 716px against 800px at hand-off (gap -84, tolerance ±200; judged against one screen (800px) by ruling; the page is 1842px) · opens with bar / page bar · stand-in [bar text block text panel] · page [bar text block(notice-act) jump panel]
    · #/module/spill-ai-policy  stand-in 716px against 800px at hand-off (gap -84, tolerance ±200; judged against one screen (800px) by ruling; the page is 1793px) · opens with bar / page bar · stand-in [bar text block text panel] · page [bar text block(notice-act) jump panel]

- **Batch 12 — the Design System page.** `design-system: { seq: ["bar","text:1","text:1","panels:2x12"] }` — the band, a line, the jump list, one screen of the nine long cards, by his ruling (`tall`, 14,342px).
    · #/module/design-system  stand-in 844px against 800px at hand-off (gap 44, tolerance ±200; judged against one screen (800px) by ruling; the page is 14342px) · opens with bar / page bar · stand-in [bar text panel panel] · page [bar text jump panel panel panel panel panel panel panel panel panel]

- **Batch 13 — the shapes that already existed and were wrong.** Home is one screen of itself (hero, two-up, section head, one row of cards, the two-up foot); the finder draws the band, the search bar, a plain map strip, three rows and a line instead of a three-column grid; the changelog and the compliance track and the Skills Guide are one screen each; every admin pane is the band and one long panel. Each named `tall` where the page is taller than the screen.
    · #/  stand-in 704px against 800px at hand-off (gap -96, tolerance ±200; judged against one screen (800px) by ruling; the page is 3661px) · opens with hero / page hero · stand-in [hero cards:2x2 text cards:3x3 cards:2x2] · page [hero block(mantel) block(home-find) cards:2x2 block(section-head) cards:3x6 cards:2x2 panel block(ig-viewer) block(home-arrange-foot)]
    · #/home  stand-in 704px against 800px at hand-off (gap -96, tolerance ±200; judged against one screen (800px) by ruling; the page is 3661px) · opens with hero / page hero · stand-in [hero cards:2x2 text cards:3x3 cards:2x2] · page [hero block(mantel) block(home-find) cards:2x2 block(section-head) cards:3x6 cards:2x2 panel block(ig-viewer) block(home-arrange-foot)]
    · #/resources  stand-in 873px against 800px at hand-off (gap 73, tolerance ±200; judged against one screen (800px) by ruling; the page is 2459px) · opens with bar / page bar · stand-in [bar bar block panel panel panel text] · page [bar bar block(rs-foot) rows:13 block(btn) text]
    · #/module/changelog  stand-in 876px against 800px at hand-off (gap 76, tolerance ±200; judged against one screen (800px) by ruling; the page is 8699px) · opens with bar / page bar · stand-in [bar text panel text panel panel] · page [bar text panel jump panel panel panel panel panel panel panel panel]
    · #/admin  stand-in 712px against 604px at hand-off (gap 108, tolerance ±160) · opens with bar / page bar · stand-in [bar panel] · page [bar]
    · #/admin/people  stand-in 712px against 800px at hand-off (gap -88, tolerance ±200; judged against one screen (800px) by ruling; the page is 7511px) · opens with bar / page bar · stand-in [bar panel] · page [bar]
    · #/admin/section/content  stand-in 712px against 604px at hand-off (gap 108, tolerance ±160) · opens with bar / page bar · stand-in [bar panel] · page [bar]
    · #/module/compliance  stand-in 910px against 800px at hand-off (gap 110, tolerance ±200; judged against one screen (800px) by ruling; the page is 2159px) · opens with hero / page hero · stand-in [hero panel block panel] · page [hero panel block(tr-path) panel]
    · #/module/skills-guide  stand-in 804px against 800px at hand-off (gap 4, tolerance ±200; judged against one screen (800px) by ruling; the page is 1263px) · opens with bar / page bar · stand-in [bar panel] · page [bar]

- **Batch 14 — the six area pages.** `area: { seq: ["blk:150","panel:4","panels:2x8"] }`, chosen by route in `skelShapeFor()` instead of borrowing `_`: the directorate head as a plain block, a section panel, then the two columns — one screen (`tall`).
    · #/area/business  stand-in 872px against 800px at hand-off (gap 72, tolerance ±200; judged against one screen (800px) by ruling; the page is 1857px) · opens with block / page block(dp-head) · stand-in [block panel panel panel] · page [block(dp-head) block(dp-sec) block(dp-cols)]
    · #/area/engagement  stand-in 872px against 800px at hand-off (gap 72, tolerance ±200; judged against one screen (800px) by ruling; the page is 2102px) · opens with block / page block(dp-head) · stand-in [block panel panel panel] · page [block(dp-head) block(dp-sec) notes:8]
    · #/area/executive  stand-in 872px against 800px at hand-off (gap 72, tolerance ±200; judged against one screen (800px) by ruling; the page is 1912px) · opens with block / page block(dp-head) · stand-in [block panel panel panel] · page [block(dp-head) block(dp-sec) block(dp-sec) block(dp-cols)]
    · #/area/programs  stand-in 872px against 800px at hand-off (gap 72, tolerance ±200; judged against one screen (800px) by ruling; the page is 2106px) · opens with block / page block(dp-head) · stand-in [block panel panel panel] · page [block(dp-head) block(dp-sec) block(dp-cols)]
    · #/area/spill  stand-in 872px against 800px at hand-off (gap 72, tolerance ±200; judged against one screen (800px) by ruling; the page is 1702px) · opens with block / page block(dp-head) · stand-in [block panel panel panel] · page [block(dp-head) block(dp-sec) block(dp-cols)]
    · #/area/wellness  stand-in 872px against 800px at hand-off (gap 72, tolerance ±200; judged against one screen (800px) by ruling; the page is 1798px) · opens with block / page block(dp-head) · stand-in [block panel panel panel] · page [block(dp-head) tiles:6 block(dp-cols)]

- **The pages with no registry type — not a batch in the plan, added because the landing criterion (no SK4) needs them:** Events opens with a plain block then panels (its whole list is one flow wrapper); Account and a person's page are panels; Announcements is the band, a line and a panel; the notice is one panel. Chosen by route in `skelShapeFor()`.
    · #/events  stand-in 744px against 800px at hand-off (gap -56, tolerance ±200; judged against one screen (800px) by ruling; the page is 1172px) · opens with block / page block(flow) · stand-in [block panel panel] · page [block(flow)]
    · #/events/evseed1  stand-in 744px against 800px at hand-off (gap -56, tolerance ±200; judged against one screen (800px) by ruling; the page is 1172px) · opens with block / page block(flow) · stand-in [block panel panel] · page [block(flow)]
    · #/events/past  stand-in 744px against 615px at hand-off (gap 129, tolerance ±160) · opens with block / page block(flow) · stand-in [block panel panel] · page [block(flow)]
    · #/account  stand-in 846px against 800px at hand-off (gap 46, tolerance ±200; judged against one screen (800px) by ruling; the page is 1153px) · opens with block / page block · stand-in [block panel panel panel] · page [block panel panel panel panel]
    · #/person/<demo member>  stand-in 772px against 800px at hand-off (gap -28, tolerance ±200; judged against one screen (800px) by ruling; the page is 1153px) · opens with panel / page panel · stand-in [panel panel panel] · page [panel]
    · #/announcements  stand-in 555px against 604px at hand-off (gap -49, tolerance ±160) · opens with bar / page bar · stand-in [bar text panel] · page [bar text panel]
    · #/notice  stand-in 662px against 700px at hand-off (gap -38, tolerance ±175) · opens with panel / page panel · stand-in [panel] · page [panel]

- **Batch 15 — the closing pass.** The full gate after batch 14: 15 findings — SK3, SK4, SK5, SK6
  all nothing; 2 P1 SK1 and 6 P2 SK2 that were the gate's *static reader*, not the shapes: it did
  not parse a quoted key (`"notice-doc"`, `"design-system"` — registry types that are not
  identifiers) and it kept a hand list of three route names, so it could not see the six route
  shapes `skelShapeFor()` now chooses. The reader accepts quoted keys and reads the route names
  off the function's own `key: "…"` literals (the router names each one literally now). Then:
  **`node gates/skeleton.mjs`: 7 findings, 0 P0, 0 P1, 7 P2 — all SK0, the seven addresses that
  are not this run's problem. SK1 0 · SK2 0 · SK3 0 · SK4 0 · SK5 0 · SK6 0.** `cal_skeleton`
  **8 of 8**, measured 27 August 2026. `npm run check`: green on every arm but the map.
- **Opening → closing:** 106 findings across 42 addresses (0 P0, 99 P1, 7 P2) on 27 August 2026 →
  **7 (0 P0, 0 P1, 7 P2)**. Eleven registry types got shapes of their own; the six area pages and
  five untyped pages (Events, Account, a person, Announcements, the notice) choose theirs by
  route; the five shapes that existed and were wrong were retuned; twenty-two addresses taller
  than a screen are named `tall` and judged against one screen, by his ruling.
- **UNPROVEN: none.** Every batch's addresses measured inside tolerance before its commit.
- **One judgment call in this job, named:** Home's stand-in went from a page-tall structure
  (2,111px against 3,661px) to one screen of itself (704px against 800px) — the ruling says a
  page taller than the screen gets one screen, and Home is; if he wants the fuller Home structure
  back, it is the `home` line in `SKEL_SHAPE` and the `tall` entries for `#/` and `#/home`.

## Closing

### The three addresses that are not this run's problem
`#/links`, `#/training` and `#/people` are in `gates/routes.json` and render the site's own "Page
Not Found" card, and `#/module/wellness-practice` names a module the registry does not carry; the
three `soon` modules (`bizdev`, `governance`, `programs-playbook`) render the same card by design.
The gate reports all seven at P2 (SK0) and skips them. Left alone: `gates/route_manifest.mjs`
owns the manifest question.

### Did anything this run paid for belong in a skill or in project memory rather than only here?
Yes — three things, written to project memory in the same session:
1. **How to prove a stylesheet change invisible** — the rig (`_run/shots.mjs` + `shotdiff.py`):
   a full-page picture *and* a per-element computed-style dump, calibrated by two runs on one
   tree, diffed exhaustively; and the rule that a change found in an "invisible" phase may be a
   prior defect — read the rule that names the intent before calling it a regression. Phases B
   and J both paid for that one.
2. **A renamed scope breaks the gates that anchor on the literal** — drift's `#skills-root`
   carve-out (a P0 for nothing), `cal_skeleton`'s `editApp` lines (4 of 8 for nothing),
   `editable.mjs`'s stale `.ev-desc`. Grep `gates/ ops/ tools/` for the literal before renaming.
3. **A fresh worktree has no `preview/`** and needs `node_modules` linked; the push must run from
   the worktree because the pre-push hook regenerates the map where it runs.
`badger-intranet-framework` should carry (1) and (2) in `references/cases.md`; that edit is the
next session's, with the observation logged here.

### What Nicholas runs (the run pushed nothing after his own mid-run push of `b175e8d`)
Everything from phase E onward is on the branch and not published. The pre-push hook regenerates
`MAP.md` in whichever tree the push runs from and refuses a stale one, and the main folder's tree
is still on `loading-states-20260819` with an uncommitted copy of Job 0's `app.js` change — so the
push runs from the worktree, or the branch is merged into the main folder first (the durable way).

```bash
# A — from the worktree (works today; the worktree lives under the session scratchpad)
cd "/private/tmp/claude-501/-Users-nicholassinn/d8dcabf5-5692-4d08-a80f-4418f3c6fbb0/scratchpad/wt"
git log --oneline origin/main..HEAD            # name every commit that will go out
git push origin refresh-and-shapes-20260827:main

# B — the durable way: bring the branch into the main folder, then push from there
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git stash push -- repo/assets/js/app.js        # the same change Job 0 committed; the merge carries it
git merge --ff-only refresh-and-shapes-20260827
git stash drop
git log --oneline origin/main..HEAD
git push origin HEAD:main
```
A push to `main` publishes to members and costs credits; every commit touches `repo/`, so it is a
paid build either way.

---

# Run log — apple-design-stage0-closeout-20260911

The run file was Nicholas's close-out brief of 11 September 2026, steps A to H and a four-part
VERIFY, run in one session natively in this folder. One entry per step below: what changed, the
checks before and after, and anything unproven. The push lines Nicholas runs are in one block at
the end. **The run pushes nothing.**

## How this run is set up (11 September 2026)

- **Natively, on branch `apple-design-stage0`, never through a mounted copy.** One stranded
  `.git/index.lock` (0 bytes, 14:12, held open only by the VM's XPC reader, no git process) was
  renamed to `.git/index.lock.stale-20260911-145651` before the run began; none appeared during it.
- **The baseline was taken before any change** and is the comparison at VERIFY: `npm run check` on
  `911582f`, everything passed, nineteen database suites ok, `EXIT=0`.
- **The run stopped once, at step B, as the brief required,** and went on only on his ruling.

## Steps

### A — the baseline · no commit
`npm run check` on `911582f`: every source check, the build, the finder, the three document checks,
the eight tier-1 gates (drift 15 P1, coverage 285 P1, placeholders 2 P1, none blocking) and the
nineteen database suites ok; "everything passed — this is worth a deploy". No lock files.

### B — the unread verdicts · no commit, one stop
Session `75da9f9a` ended at a model limit as its workflow `wf_61eb5393-874` ("Refute the claims
behind the gate, the record and the rebuilt snapshot") finished; its result was on disk and unread.
Four verdicts: **gate-correctness REFUTED** (high), calibration-and-registry, record-accuracy and
snapshot-rewrite-2 held. The refuted clauses were claims `7d8e8f6` makes: the gate read property
names, units and token prefixes in lower case only and skipped vendor prefixes, so `TRANSITION:`,
`202MS`, `1.5S`, `-webkit-transition:` and `var(--DUR-1)` passed silently, and a `var()` fallback
literal drew advice to use the token already there. Reproduced on a scratch copy of the sheets before
stopping. The critic listed sixteen gaps, eight before Stage 1. **His ruling:** fold the gate fix into
step E, and also close three of the other gaps here — the calibration's own registry row, the plan's
replaced sentences, the two stale CHECKS.md lines.

### C — preserved first · no commit
The 151 files copied, with their paths, to `../_preserve-stage0-closeout-20260911/files/` beside the
repository, with `SHA256SUMS.txt` (151 lines, every original `OK` against it) and `PATHS.txt`.
`git branch backup/stage0-closeout-pre` → `911582f5620335dd0a8e3fb37ec2de1f00d686bb`.

### D — 151 paths out of the snapshot, 152 not · `ab36dd5`, `1cdf170`
The brief's sequence exactly: `git checkout --detach 0585538`, `git rm --cached` the 151 by path (the
staged set compared equal to the list), `git commit --amend --no-edit`, `git rebase --onto ab36dd5
0585538 apple-design-stage0`. **Before:** 247 files changed, 78,351 insertions, 1,450 files in the
tree. **After:** 96 files changed, 34,474 insertions, 1,299 files. Five of five rebased with no
conflict, and `git range-diff` marks every pair `=`. `season-wiring.patch` stays tracked, and so does
`repo/assets/img/flamingo-red.png`, the fifth binary. `.gitignore` gains five anchored patterns,
each under a dated reason. `git ls-files -z | git check-ignore --stdin -z --no-index -v` prints only
`ADMIN-CARDS-PREVIEW.html` and `ADMIN-PREVIEW.html`; the same command over the 151 matches all 151
(87 + 54 + 6 + 2 + 2); `season-wiring.patch` and `repo/assets/email/*.gif` match nothing. All 151 on
disk and byte-identical to the step C sums, after the rewrite and again after every later history
write. **The patterns for `docs/history/20260825/` go by extension:** 151 files in that folder are
tracked on main. They are folder-and-extension wide, not the 151 names: a new `.patch` saved beside
the 4 September reports, or a GIF or zip anywhere under the 25 August folder, would be ignored too.

### E — the gate reads the longhand · `1a674ea`
`gates/motion_tokens.mjs` matches `transition-duration:` as well as `transition:` and exempts the
longhand only inside `@media (prefers-reduced-motion: reduce)`, found by brace depth; the shorthand is
checked everywhere. With the refuted clauses fixed: any letter case, any vendor prefix, wrong-case and
mistyped tokens, fallback literals as `literal-fallback`, negative delays. Comment stripping, the
negative lookbehind and the file-wide undefined-token scan kept. On this tree: 73 shorthands (22
inside reduce blocks), 5 longhands, all 5 exempt — `base.css:291, components.css:2248,
intranet.css:2013, intranet.css:2016, skills-guide.css:624` — 31 reduce blocks, **0 findings**.
`node gates/cal_motion_tokens.mjs`: **17/17** (15 caught with the named code, 2 deliberately silent),
anchors required to occur exactly once. The same calibration against `7d8e8f6`'s gate: **6/17**.
Three mutants of the new gate each fail exactly their own case — a flat pattern for the reduce block
(which also reports `intranet.css:2016` on the clean tree), the bare feature name, the shorthand
exempted inside reduce. `node ops/audit.mjs --id=motion_tokens` ok, 0 findings; `--id=cal_motion_tokens`
ok. The registry gains `cal_motion_tokens` (41 checks); `docs/CHECKS.md` names `motion_tokens` in the
layout row and counts 21 honesty rows. `gates/honest.mjs`: the same 46 finding lines before and after.
**Its first version of the message said "four" no-preference blocks,** the brief's number; there are
three `@media` blocks, the fourth hit being prose at `components.css:1950`. Reworded before anything
else was built on it (`5556496` → `1a674ea`, tree unchanged).

### The close-out verified by five refuters and a critic · `3332183`, `b58dde9`
Workflow `wf_e809033e-5eb`, read-only, experiments in scratch copies. **Held:** the ignore patterns
(every clause); the history rewrite (patch-ids, messages and trees; the one false clause was this
run's own "eleven" commits, counted before they existed); the calibration and registry — but the
audit read a calibration that missed cases as `ok`, because its first P0 figure is the clean
baseline. **Refuted, the gate:** a comma list `(prefers-reduced-motion: reduce), (min-width: 1px)`,
which applies to everybody, was exempt, against the ruling; the finding for a non-motion `var()`
called a valid declaration invalid; `linear()`, a non-ASCII token suffix, a token redefined in a
component sheet and a `.transition:` selector were mishandled. All fixed in `3332183`: 0 findings on
the tree, the same five exempt; the calibration 23/23, 7/23 against `7d8e8f6`'s gate and 17/23 against
`1a674ea`'s, four mutants each failing exactly its own case, and a missed case now ends on a FAIL line
— proved through `node ops/audit.mjs --id=cal_motion_tokens` with `7d8e8f6`'s gate in place: `FAIL
cal_motion_tokens … 16 of 23 cases missed`. Still unread by the gate, named in its header, none in the
tree: CSS escapes, a `/*` inside a quoted string or url(), a `transition:` inside a string or an
@supports condition. **Refuted, the record:** four sentences of the DECISIONS entry — the gate's
exemption, "two" scripts (four need the dropped patches), "five" skill files found nowhere else (all
have byte-identical copies, the five newest in the Claude desktop app's skill cache; only the eight
`.skill` packages are unique), "seven" citing documents (seven others). Corrected in `b58dde9`, with a
section in `archive/INDEX.md` for what left history.

### F — the Motion Bench · `e1951a8`
`docs/APPLE-DESIGN-MOTION-BENCH.html`, 115,623 bytes, committed as it was, numbers of 8 September
untouched; a README row, the docs/ line in `tools/make_map.py`, one line in the plan naming it by
path. Not in `AUTHORITATIVE`. `docs_budget --strict`: 0 P1, the one standing P2 (DBGIT-2).

### G — the rulings on record · `ce8f1bc`
`docs/DECISIONS.md` 2026-09-11 covers all of the day's rulings, and the plan's status line, its two
replaced Stage 0 sentences and its Landed block say what happened.

### H — the map, last · the commit that carries this entry
`python3 tools/make_map.py --html` after everything else: MAP OK, **1,302 tracked files** (1,452 − 151 +
the bench), 41 registered checks. MAP.html refreshed and still ignored.

## Verify

1. **The gate:** 0 findings. **The calibration:** 23/23, both of the brief's cases included (a literal
   `transition-duration` on a live rule is reported; one in a sibling rule inside a reduce block is not).
2. **`npm run check` against the baseline,** on `ce8f1bc` with the regenerated map: identical on every
   line but two — the reading budget 6.9 → 7.0 KB (the README row) and the map 1,452 → 1,302 files.
   Nineteen database suites ok, the same tallies, `EXIT=0`, `img-manifest.js` untouched. Tier 1 does not
   run `motion_tokens`, so `3332183` and `b58dde9` could not move it; it is run again on this commit:
   everything passed on `124f3bf`, `EXIT=0`, nineteen database suites included, with the same two lines
   as its only difference from the baseline. Amending that commit to record this sentence is the only
   change to the tree since it was checked. Checked once more on `537f943`, the commit carrying his
   ruling on the three folders: everything passed, `EXIT=0`, nineteen database suites, the same two lines.
3. **`git status`:** empty. It listed the three held folders until his ruling ignored them, two
   commits later.
4. **The 151:** 151 on disk; `git log --oneline apple-design-stage0 -- <path>` empty for all 151;
   `backup/stage0-closeout-pre` still carries them.

## Closing

### Still open before Stage 1
From step B's critic, not touched here: `docs/WORK.md`'s STATE block (7 September, nothing of Stage 0
or AD-1); AD-1's five criteria not baselined in `tools/queue_integrity.py`; AD-1's `cal_press.mjs` has
no check to calibrate; `badger-intranet-design` carries none of the 10 September ruling and sits at
499 of 500 lines; `e68944e`'s "proved three ways" scripts live only in a session scratchpad. Notes:
the seasonal sheets are outside the gate's scan; two commands in `HALLOWEEN-THEME-NOTE.md` (:84, :380)
name the old theme path; `tokens.css:469-470` and `gates/registry.mjs:10` say things no longer true;
AD-1's `:active` count is a text count; PRIORITY 12 sits below QUEUE.md's retired banner.
New from this run and its verification:
- Four tracked scripts need patches a fresh clone no longer has (the two `land-*.sh`, the two batches'
  `apply.sh`), and the records that name the dropped paths (`DISPOSITION-external-audit-20260904.md`,
  `MORNING-20260906.md`, `PATCHES.md`, files under `_run/`) are not annotated.
- `docs/audit/2026-09-04/fix-calibration-and-dead-evadm.patch.tmp`, a seventh fix file, stays
  tracked; the ruling did not name it.
- Replayed unchanged by the brief, the intermediate commits' maps no longer match their trees:
  `a0281f5` says 1,450 files over 1,299, and its message says the map matches. `ab36dd5` keeps
  `0585538`'s message by the brief's `--no-edit`, which still says "Rewritten twice".
- Five other calibrations end on a bare score the audit reads as `ok` when cases miss:
  `cal_route_manifest`, `cal_skeleton`, `cal_inplace`, `cal_rules`, and `cal_drift`, whose exit 1 is
  not read. `ops/audit.mjs:423` still says sixteen of thirty-five.
- QUEUE.md PRIORITY 12's header names only the 2026-09-10 rulings; README.md says "Six documents"
  over twelve rows; `HALLOWEEN-THEME-NOTE.md:140, :185-186` name `_xfer/` and `git add season-tools`.
- Whether branch deploys are switched on for the site is not visible to the Netlify reader.

### The three held folders
`_review_materials_codex_2026-09-04/` (13 files), `_skills-20260906/` (64 files; only its eight
`.skill` packages exist nowhere else, and their contents do), `season-tools/` (7 files). The commit
guard refuses five files in them, all for the fictional demo accounts. **Ruled 11 September 2026,
all three the same way: ignored where they sit, each under a dated sentence.** They stay on this
machine; nothing tracked runs them, committing them would put demo addresses past the guard, and
deleting would lose the outside review and the 45-assertion seasonal verification. The commit guard
refused the first version of that `.gitignore` change, because its comment quoted one of the demo
addresses and `.gitignore` is not allowlisted; the comment names the accounts instead.

### What Nicholas runs
```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline origin/main..apple-design-stage0    # name all fifteen before anything goes out
git push -u origin apple-design-stage0                # a free branch preview
git push origin apple-design-stage0:main              # publishing: a paid production build
```
Four of the fifteen commits touch paid-build paths — `ab36dd5` (24 paths under `repo/`), `b52208c`
(four stylesheets), `4c1b350` (23 theme files) and `a0281f5` (`repo/assets/js/img-manifest.js`) — so
pushing this branch to main is a paid production build, not a free preview. Push the named branch
only, never `--all` or `--mirror`: `backup/stage0-closeout-pre` still carries the 151 files.

---

# Run log — apple-design-stages-20260912

Branch `apple-design-stage1`, cut from `main` at `ac3b8fa`. Six stages of
`docs/APPLE-DESIGN-PORT-PLAN-20260908.md`, one commit each, in the plan's own order:
1 → 2, then 4, then 5 → 6, then 7. **Stage 3 is stopped, not deferred. Stage 8 stays struck.**

| Stage | Commit | Gate | Calibration |
|---|---|---|---|
| 1 · the press | `8cbc573` | `press` 0 findings | `cal_press` 4/4 |
| 2 · motion.js | `ddd8918` | `p21_motion` 24 passed, 0 failed | control case + injection |
| 3 · the pop-up gestures | `b25cbb3` | `popup` 0 findings, 9 assertions | `cal_popup` 4/4 |
| 4 · tracking and spacing | `96f41c5` | `type_floor` ratchet at 1,144 | `cal_type_floor` 3/3 |
| 5 · the two settings | `73ed10e` | `prefs` 0 findings | `cal_prefs` 4/4 |
| 6 · glass | `a2ccedd` | `glass` 0 findings | `cal_glass` 5/5 |
| 7 · the four kinds | `2f8abe6` | before/after computed styles | — |

### Stage 3, and his ruling on it
The plan's centrepiece for it — the quick slider gaining grab-offset tracking, rubber-banding past
both ends and notch selection from a projected resting point — describes a control this site does
not have. `components.quickSlider()` builds a two-state checkbox and `events.js sw()` builds a
two-state button; between them they carry zero pointer handlers. `intranet.css:6777` records that
the draggable `.qs/.qs-track/.qs-knob` was considered and deliberately not ported. Put to him on
12 September 2026: **strike the slider half, build the pop-up half.** Done. The pop-up now carries
§2, §3, §5, §6 and §9 on its own, in `components.dialog()`, which is the single factory behind
every `C.dialog` call site; `app.js`'s two hand-rolled dialogs are untouched.

### Four checks were found passing defects
`motion.js` shipped two-thirds missing — a closing script tag in its own header truncated it in the
fold — and `node --check`, the fold itself and a 23-of-23 source check all reported success.
`gates/glass.mjs` compared page coordinates against viewport coordinates and called an opaque bar
see-through. `gates/prefs.mjs` measured a focus ring on an element that was never focused.
`gates/type_floor.mjs` compared against a 12.5px floor that computes to 12.48px and reported 496
elements sitting exactly ON it as breaking it. Each is fixed, and each fix is a case in a
calibration that was proved able to fail.

### What Nicholas runs
```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline origin/main..apple-design-stage1   # name all ten before anything goes out
git push -u origin apple-design-stage1               # a free branch preview
```
Seven of the commits touch `repo/`, so pushing this branch to `main` would be a paid production
build, not a free preview. **He asked for the free branch preview first, and that is what the
command above does.** Note that branch deploys are off on this site, so the branch push publishes
nothing by itself — it puts the work on GitHub where it can be read and, if he wants a rendered
preview, deployed deliberately. Stage 6 is the one part of this port a member would notice without
touching anything. Push the named branch only, never `--all` or `--mirror`.

---

# Run log — glass-hint-baseline-20260913

Branch `apple-design-stage1`, three edits asked for, **two committed and one refused on its own
guard**. Nothing pushed. (His rulings are dated 13 September; the machine clock read 2026-09-12
01:39 throughout, and every measurement is stamped with the clock.)

| Edit | Commit | Outcome |
|---|---|---|
| B · raise the glass transparency | — | **NOT COMMITTED.** 62% measures 4.09:1 against a 4.5:1 floor |
| C · the announcement hint leaves the frame | `4bad03a` | done, measured at 1280 / 390 / 320 |
| D · re-cut the type-floor baseline | `af971c0` | 1144 → 1120, attributed |

### Why B was refused
The guard was not optional and the guard fired. 72% and 88% were contrast-measured when they
landed; 62% and 72% came off a preview. Measured over the worst content that can scroll under the
bar, the header's worst string falls to **4.09:1** at 62% on `#/area/wellness`, where the bar
crosses the hero photograph — under the 4.5:1 AA floor this site holds. 66% is the lowest tested
value that clears, at 4.52:1, a margin of 0.02; 68% is the first with real margin. The difference
was not split. The pop-up half would have been safe on its own — 5.44:1 at 88% over its scrim.

Two further numbers he should have: only a PHOTOGRAPH drives it down, with a dark date number and
a coloured kind line both above 9:1 at every value; and the header's bottom rule measures ~1.45:1
at every value **including the 72% already shipped**, which nothing here caused.

### What the measurement rig got wrong first, twice
It reported a flat 7.03:1 at every alpha — the nav count bubbles, white on their own red pill,
which the glass never touches. And every border reading was blank because `color-mix()` computes
to `color(srgb r g b / a)` and the parser only knew `rgb()`. Both fixed before any number was
believed. A contrast figure that is wrong is worse than no figure, because it gets quoted.

### Verification
`motion_tokens` 0 findings · `glass` 0 findings · `cal_glass` 5/5 · `cal_type_floor` 3/3 ·
`type_floor` 1120 against a recorded 1120, 0 P0 · no `.calbak` markers · `git status` empty.

### What Nicholas runs
```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline origin/apple-design-stage1..HEAD   # the three, before anything goes out
npm run dev                                          # the bar over the wellness hero, at 62% and 72%
```
**The glass question is still open and it is his.** 66% clears by two hundredths, which is not a
margin; 68% is the first honest one. Nothing about the bar changed in this run.
