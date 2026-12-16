# Skeleton Run — make every grey loading shape match the page it stands in for

Paste this whole file into a fresh Claude Code session at the package root. It is self-contained:
it is the only project document this run reads. It lives in `_skel/` rather than at the top level
on purpose — that folder holds this run's file, its report and its log, nothing else in the repo
writes there, and the top level already carries ten documents the reading-budget check calls
undeclared.

**Read this file. Do not read `RUN.md`, `QUEUE.md`, `BUILD-STATE.md`, `MAP.md`, `SOY-*.md`,
`HANDOFF-*.md` or anything in `docs/`.** They are accurate and they are about other work, and
every one of them costs accuracy on this one. `CLAUDE.md` loads itself; its eight rules bind, and
rule 6 is why this run never pushes.

---

## Why this run exists

While a page loads, the site draws a grey stand-in of it — bars and boxes holding the space the
real thing will take. Nicholas's report, 27 August 2026: *"some of the skeleton audits aren't
loading the shapes as they would appear in actuality."*

He is right, and the measurement is now in the repo. `gates/skeleton.mjs` forces the stand-in to
paint, measures it, releases the page's own data, measures the page, and compares the two. On the
tree as it stands the gate walks 42 addresses and reports **106 findings**: 25 shapes are the wrong
height, 21 open with the wrong kind of block, 13 draw picture strips in front of pages that carry
no pictures, and 25 draw a grid of boxes in front of pages that have no grid. Eleven registry
types have no shape at all, and four pages cannot be measured until Batch 0 is done.

The root cause is one line of arithmetic. The registry carries 17 module types. **Four of them have
a loading shape of their own.** The other thirteen fall through to a shared fallback — one panel
above a three-column grid of five cards with a picture strip on each — and five of those pages are
a title, a sentence and a button.

**This is a deep task and thorough beats fast. There is no deadline; quality is the constraint.**
Nothing here reaches members until Nicholas pushes, and he does that himself.

## What Nicholas already decided — do not re-open

Asked with the evidence in front of him, 27 August 2026:

1. **Every page gets a grey stand-in of its own**, measured against the page it stands in for.
   Not one shared shape made plainer; not nothing at all. Roughly a dozen new shapes.
2. **The run works on its own new branch**, cut from whatever branch is checked out. Other
   sessions are editing this repo at the same time and nothing this run does may collide with
   them.
3. **When a fix will not prove itself, keep the attempt and carry on.** Do not revert it, do not
   stop. Mark it `UNPROVEN` in the run log with the numbers, and go to the next batch.
4. **A page taller than the screen gets a stand-in one screen tall**, not one page tall — see
   Batches 10 and 12.

## What is already true — verified in the source this session, re-check before relying on it

Every line reference below was read on 27 August 2026. Previous passes on this repo have shipped
wrong line numbers; assume some of these have moved and confirm each before you act on it.

- `repo/assets/js/app.js` · `var SKEL_SHAPE = {` — the map of shapes, keyed by the registry
  `type` a module carries. A type with no entry gets `_`.
- `skelShapeFor(page, parts)` — chooses the shape. Three names it picks by route rather than by
  type: `home`, `admin`, and `_` for any area page. Everything else is the module's own `type`.
- `skelBody(key, n)` — draws it. **The only blocks it knows how to draw are `hero`, `bar`,
  `tiles`, `notes`, `panel`, `twoUp`, `subhead`, `cards` (with `cols`, `img`, `lines`) and
  `foot2up`.** A shape that needs a block outside that list needs a new branch in `skelBody` AND
  a style rule written **immediately beside the real element's own rule** in
  `repo/assets/css/intranet.css` — that is the convention the tile and note placeholders already
  follow, and the reason is that the two cannot then drift apart unnoticed.
- `n` is the count, and each shape decides what it is counting: `skelSlot(el, "lines", 4)` is four
  lines, `skelSlot(el, "who", 3)` is three cards.
- Iron rule 8 in `repo/assets/css/intranet.css`: **a skeleton carries no state colour.** No red,
  no status token, no ownership band. A placeholder is grey.
- The stand-in waits 400 ms before it paints and stays at least 300 ms once the data lands, and it
  gives up after 12 s into an honest failure card with a retry. None of those numbers change in
  this run.
- Every module page on this site opens with the title band (`.page-head.is-band`), then usually a
  line of muted text. A module shape that does not start `bar: 1` is wrong about the block
  directly under the header.

**One thing that is NOT true and must be fixed first.** The demo half of the app cannot load a
gated module it does not already hold. In `app.js`, the Mock's `moduleContent` branch reads:

```js
return loadJSON("modules/" + mcId + ".json").then(
  function (d) { done({ ok: true, id: mcId, content: d }); },
  function () { done({ ok: true, id: mcId, content: null }); }
);
```

Both callbacks call `done(...)` and neither **returns** it, so the Mock resolves to `undefined`,
`ensureData()` reads that as a failure, and the page settles on "Unable to Load Page". The
published site never reaches that path — the server answers `moduleContent` — so this is a
Mock-only divergence of exactly the kind `CLAUDE.md` rule 2 exists for. It hides four pages
(`ai-policy`, `compliance`, `skills-guide`, `spill-ai-policy`) from this gate. Adding `return` to
both callbacks was tried on 27 August and unblocked all four.

## The rig

The laptop bridge cannot run this build. Work in the session container:

```bash
tar --exclude=node_modules --exclude=.git --exclude=public -czf /tmp/p.tgz . && \
  mkdir -p ~/w && tar -xzf /tmp/p.tgz -C ~/w && cd ~/w && npm install
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
```

The gate renders the folded preview, and **it refolds that preview itself on every run**, so a
change to `app.js` or the stylesheet is visible to it immediately. Do not skip that with
`BSI_SKEL_NO_FOLD=1` — it exists for measuring a preview you built on purpose, and it announces
itself when set.

**This is not how the other browser gates behave, and the difference cost a week.** On 27 August
`gates/render.mjs` was found to fold only when the preview file is ABSENT, so once one existed it
measured whatever bytes were on disk. It had been reporting a clean render on stale bytes for a
week; four P0 findings appeared the moment somebody refolded by hand, and those four were proved
present in the tree days earlier. If this run touches any other browser gate, refold before
trusting it.

```bash
node gates/skeleton.mjs                                   # the full walk, 42 addresses
BSI_SKEL_ROUTES='#/module/report' node gates/skeleton.mjs # one address, for a tight loop
BSI_SKEL_SOURCE_ONLY=1 node gates/skeleton.mjs            # SK1 and SK2 only, no browser
BSI_SKEL_DEBUG=1 BSI_SKEL_ROUTES='#/module/help' node gates/skeleton.mjs   # why a page failed
node gates/cal_skeleton.mjs                               # the gate's own calibration, 8/8 on 27 Aug
```

**A gate's result is its stdout, never its exit code.** Empty stdout means it did not run. The
gate also writes `_skel/report.json` — every address, both heights, both block sequences — which
is the file to work from rather than re-reading the printout.

## What the gate checks, and what it does not

| id | what it asserts |
|----|-----------------|
| SK1 | every registry type that can reach a stand-in has a shape of its own, or a written reason in `gates/skeleton-exemptions.json` |
| SK2 | every shape declared can actually be selected by something |
| SK3 | the stand-in's height is within tolerance of the page **at hand-off** — the instant the stand-in is replaced |
| SK4 | the stand-in opens with the same kind of block the page opens with |
| SK5 | the stand-in draws a picture strip only where the page carries pictures |
| SK6 | the stand-in draws a grid of boxes only where the page has a grid, and draws one where it does |

It does **not** check timing, colour, contrast or motion — `gates/ux3.mjs` owns those — and it
does not check whether a page paints at all, which is `gates/render.mjs`.

## How this run works

**Branch first, before anything else.**

```bash
git checkout -b skeleton-shapes-20260827
```

**Files this run may write.** `repo/assets/js/app.js` · `repo/assets/css/intranet.css` ·
`gates/skeleton-exemptions.json` · anything under `_skel/`. Nothing else. In
particular: **do not touch** `RUN.md`, `QUEUE.md`, `BUILD-STATE.md`, `MAP.md`, anything in `docs/`,
any `COMMIT-*.txt`, or `skill-observations/log.md` — other sessions are writing those right now
and a merge conflict there costs somebody else their evening.

**One batch, one commit, no stopping.** Work the batches below in order. For each one: make the
change, refold the preview, run the gate on the addresses that batch touches, write the result
into `_skel/RUN-LOG.md`, commit, move on. Do not ask permission between batches. Do not push —
publishing is Nicholas's, in person, and it costs credits.

Commit message format, so the branch reads as a list of what changed:

```
Skeleton: <the shape> — <what it now stands in for>

<address>  stand-in <before>px → <after>px against <page>px at hand-off
<address>  opens with <block> to match the page
SK3/SK4/SK5/SK6 on <n> addresses: <before> findings → <after>
```

**When a fix will not prove itself**, keep it, write `UNPROVEN` beside it in `_skel/RUN-LOG.md`
with both numbers and one sentence on what you think is happening, commit it with the rest of its
batch, and go to the next batch. That is Nicholas's ruling and it is not a judgement call.

**Stop only for these**: something that would spend money, change DNS, deploy, or reach members ·
a change that would delete or overwrite somebody's work outside the file list above · the gate
itself failing to start. Everything else is yours to decide, end to end.

**Do not add a second check.** `gates/skeleton.mjs` and `gates/cal_skeleton.mjs` are the harness
for this work and they are already registered in `gates/registry.mjs`. If one of them is wrong,
fix it and re-run `node gates/cal_skeleton.mjs` — a gate whose calibration drops below 8/8 is a
gate that has stopped meaning what it says.

## The batches

Take them in this order. Each says what it delivers and how you know it landed.

**Batch 0 — let the four gated pages be measured at all.**
Add `return` to both callbacks in the Mock's `moduleContent` branch in `app.js`. Nothing else in
that file changes. *Landed when:* the gate reports zero P1 SK0 findings, and `#/module/ai-policy`,
`#/module/compliance`, `#/module/skills-guide` and `#/module/spill-ai-policy` all appear in
`_skel/report.json` with real block sequences instead of a note.

**Batch 1 — the shared shape stops promising things that never arrive.**
`_` currently draws a panel above a three-column grid of three cards with a picture strip on each.
Thirteen registry types and all six area pages fall through it. Make it open the way a module page
opens and stop drawing boxes and pictures it cannot be right about. *Landed when:* SK5 reports
nothing anywhere, and SK6's first arm — "draws a grid of boxes and the page draws … instead" —
reports nothing on the pages that keep the shared shape.

**Batches 2 to 12 — one shape per page type, in this order.** Read each page's block sequence out
of `_skel/report.json` and build the shape to match it. Each is its own batch and its own commit.

| # | type | the page | what the page actually draws |
|---|------|----------|------------------------------|
| 2 | `directory` | `#/module/people` | band · text · search bar · one fold · a jump list, then the grid |
| 3 | `training` | `#/module/training` | band · one tall card holding the path |
| 4 | `report` | `#/module/report` | band · a hero card · a two-column grid · two panels · text |
| 5 | `jobaids` | `#/module/jobaids` | band · text · a list of rows · a note |
| 6 | `shoutouts` | `#/module/shoutouts` | band · text · a form card · a reserved slot |
| 7 | `links` | `#/module/links` | band · a long list of bands |
| 8 | `initiatives` | `#/module/initiatives` | band · text · a jump list · six tall cards |
| 9 | `help` | `#/module/help` | band · text · a card · a jump list · two long cards |
| 10 | `legal` | `#/module/legal` | band · text · a jump list · three very long cards |
| 11 | `notice-doc` | `#/module/ai-policy` | band · text · an agree form · a jump list · a long card |
| 12 | `design-system` | `#/module/design-system` | band, then a very long page |

**10 and 12 are settled, and it is his ruling, not yours.** The legal page settles at 18,504px and
the design system at 14,342px — about twenty screens each. Asked on 27 August with both numbers in
front of him, Nicholas chose: **the grey stand-in fills only what fits on screen, and the real page
grows past it when it lands.** Not the full height. This is the same decision the directory shape
already carries — its comment says a placeholder as tall as forty-three people is a wall of grey —
so follow that comment. Record each one in `gates/skeleton-exemptions.json` with the reason, so SK3
stays quiet honestly rather than by accident. **Do not re-open this.**

**Batch 13 — the shapes that already exist and are wrong.** `home` stands at 2,111px against
3,661px at hand-off. `finder` stands at 620px against 2,482px and draws a three-column grid where
the finder draws a list. `changelog` stands at 946px against 8,699px. `admin` stands at 344px
against 604px, and against 7,511px on `#/admin/people`. `track` stands 557px too tall. Retune each
against its own measurement. *Landed when:* SK3 reports nothing on `#/`, `#/home`, `#/resources`,
`#/module/changelog`, `#/admin`, `#/admin/section/content` and `#/module/compliance`.

**Batch 14 — the six area pages.** They all draw `_` with the card count filled in from the
registry, and every one of them opens with a header block the shared shape knows nothing about.
Give area pages their own shape in `skelShapeFor()` rather than borrowing `_`. *Landed when:* SK3
and SK4 report nothing on any `#/area/…` address.

**Batch 15 — the closing pass.** Run the full gate, then `node gates/cal_skeleton.mjs`, then
`npm run check`. Write the before-and-after finding counts into `_skel/RUN-LOG.md`. Commit.

## The three addresses that are not this run's problem

`#/links`, `#/training` and `#/people` are in `gates/routes.json` and render the site's own "Page
Not Found" card, and `#/module/wellness-practice` names a module the registry does not carry. The
gate reports them at P2 and skips them. **Do not fix them here** — that is a manifest question and
`gates/route_manifest.mjs` owns it. Note them in the run log and leave them.

## Closing ritual

Last commit of the run:

1. `_skel/RUN-LOG.md` holds one line per batch: what changed, the addresses, the finding counts
   before and after, and every `UNPROVEN` with its numbers.
2. The run log ends with the full gate's final counts beside the opening ones (106 findings across
   42 addresses on 27 August 2026), and `cal_skeleton`'s score with the date it was measured.
3. Then answer one question in the log, in one line: **did anything this run paid for — a
   reproduction recipe, a defect class, a gotcha that cost real time — belong in a skill or in
   project memory rather than only here?** Name what should change, or write "nothing".
4. Report to Nicholas in plain words, no file names in the explanation, and **at most five
   numbered things he does next**, each an action of his. Commands in a fenced block below them.
   No time estimates of any kind.

## Coverage — every ask this file answers

| his ask | where it is answered |
|---------|----------------------|
| "I want there to be a skeleton loading audit" | `gates/skeleton.mjs`, registered in `gates/registry.mjs`, calibrated by `gates/cal_skeleton.mjs` |
| "some of the skeleton audits aren't loading the shapes as they would appear in actuality" | Why this run exists · the 109 findings · Batches 1–14 |
| "the claude command should run the audit and then fix them" | The rig · The batches |
| "commit them batch by batch without stopping" | How this run works · the commit format · the narrow stop list |
| "create a separate file for claude code to read into, as other sessions are writing into the repo" | This file · the branch rule · the files-this-run-may-write list |
| one stand-in per page (his ruling) | Batches 2–12 |
| its own new branch (his ruling) | `git checkout -b skeleton-shapes-20260827` |
| keep an unproven attempt and carry on (his ruling) | How this run works |
| one screen of grey on the very long pages (his ruling) | Batches 10 and 12 |

If you were asked for something you cannot find a row for, it belongs in this table — say so
rather than working around it.
