# PEOPLE, A PERSON'S PAGE AND THE DIRECTORATE RAILS — port plan, 15 September 2026

What is already BUILT AND VERIFIED in `repo/`, what is still only in the preview, and the exact
order to land the rest. Its review copy is `CARDS-AND-BIO-PREVIEW-20260915.html` at the package root — the real folded
site with a scaffolding layer appended before `</body>`. The layer's source and how to re-run it
are in `_xfer/preview-layer-20260915/` (gitignored, with its own README).

---

## 1 · Grounding — filled from the source on 15 September 2026

| Question | Answer |
|---|---|
| Which actions already return this data | `directory` (read) · `adminSavePerson` (write) · `trainingPlan` · `areaContent` |
| What changed in the payload | `bio` and `majors` added to `directory`, **both halves in one edit** — `netlify/actions/content.mjs` and the Mock in `repo/assets/js/app.js` |
| Tier | `adminSavePerson` is director-or-above, unchanged. **One new action, `saveMyBio`, tier `user`** — his ruling of 15 September: a member writes their own biography. It takes no `username`: the row is `session.u`, which is the whole of the guard. Both halves in one edit |
| Where the biography is stored | `people.profile` jsonb. **No migration**: measured on the live database, 50 rows, `profile` already holds 19 keys |
| Class of the whole round | **Adapter**, plus one **New capability** (`saveMyBio`), except the field registry entry, which is **Direct** — `ops/p2_registry.mjs` proves a new field reaches the template, the parser, both forms and the account page with no other edit |
| Components reused | `.rf-pop-host` `.rf-icbtn` `.rf-pop` `.rf-scrim` `.rf-panel` `.rf-opt` `.rf-chip` (the Resources finder) · `.details.card.fold` + `.fold-h` (People's Who to Contact) · `.ip` in-place editor · `.page-ctl` |
| Routes | none new |
| Edit keys added | `app:directory:filter` `:filter-2` `:ax-group` `:ax-dir` `:ax-type` `:ax-spill` `:ax-spill-in` `:ax-spill-ss` `:ax-spill-in-2` `:ax-spill-ss-2` `:chips-lead` `:clear-all` `:clear-all-2` `:close` `:everyone` `:no-matches-filter` · `app:person:biography` `:biography-2` `:bio-class` `:bio-studying` `:pronouns-2` `:role-student-supporter` `:not-in-spill` `:directors-only` `:directors-only-2` · `app:ip:other` |

---

## 2 · Built, green and on disk — nine files, uncommitted

1. **People groups merged.** The standalone Student Supporters group is gone; Volunteers is now
   `Volunteers & Student Supporters` and its predicate is the OLD volunteer test OR the old
   student-supporter test. Nobody is claimed twice: the SPILL leadership group already said
   `!isStudentSupporter` out loud.
2. **The filter is a pop-up.** A filter icon in `.page-ctl-side`, a floating `.rf-pop` with four
   axes — Part of the Roster, Directorate, Member Type, Badger SPILL — a count badge on the
   button, and a removable chip row under the search box. Axes are ANDed, values inside an axis
   are ORed. Escape and an outside click close it.
3. **Roster Status Role is a dropdown**, built from every value already on the roster plus
   `Student Supporter`, with `Something Else…` as the way out of the list. Directorate, Role
   level and SPILL role are dropdowns too; SPILL is the one genuinely closed list.
4. **The biography exists end to end** — registry field `bio`, both halves of `directory`, the
   `.person-bio` section above Roster Status, the margin layout with the rule in the person's
   rank hue, a textarea editor and the round pencil top right.
5. **Roster Status and Training are folds**, closed by default, each carrying a shield.
6. **Programs is orange.** `renderAreaPrograms` declared `own-workshops` against its own registry
   accent of `#A85207`. New class `.own-programs` in both `own-*` blocks in `components.css`.
7. **Every `.dp-sech` head is an `<h2>`** and takes the divider-tab treatment; the centred head
   (Peer Support Groups) takes a short underline instead. Six `edbh()` rail heads plus
   `Your Executive Team`, `Governing Documents` and `Join the Team` were spans.
8. **The People group headings are coloured tabs** — red Executive, blue Staff, SPILL ink,
   green Volunteers & Student Supporters, purple Advisors — each anchored on a 3px rule.
9. **Links' control row is fixed.** `topRow()` never closed `.page-ctl-main`; the field is now
   capped at `min(560px, 100% - 175px)` with the toggle held at the right edge.
10. **Wellness & Support has three contacts** — `c17` Professional Development (Advancement) and
    `c18` Skill Building and In-Service Training (Development) joined `c8`.
11. **The three PSG helper sentences are gone.**
12. **`.rk-word` is 14.4px**, off the 11.5px legacy token.
13. **A member writes their own biography** — `saveMyBio`, tier `user`, both halves. Reachable
    from their own page and from My Account, where the biography has its own card with the same
    in-place editor rather than a cell in the key/value grid.
14. **The People filter panel does not scroll**, and Member Type carries no counts — "Staff 27"
    sat beside "Staff 12" in the same pop-up.

**Live roster, written the same day:** 35 biographies seeded from the public Our Team pages,
12 titles stripped of `(V)`, zero left.

---

## 3 · NOT ported — still only in the preview layer

| Thing | Where it lives | What porting costs |
|---|---|---|
| Real photos on demo cards | `_xfer/preview-layer-20260915/layer.js`, `PHOTOS` | preview only, never ported — the demo roster stays fictional |

**The card treatment is PORTED.** He chose option H on 15 September: the rank word on a marker
stripe in the team's tint, the name heavy in the team's hue, a 1px hue hairline inside a soft
tint ring on the photo, and no bar and no filled date block anywhere. `personCard()` and the
person head now emit `data-dir` from `p.area` — the stored assignment, never a parsed label —
and the CSS is at the foot of `intranet.css`. The seven rejected options were deleted from the
layer rather than left behind a class.

**Nothing is left to pick.** The SPILL mark stays after the rank word and the pill was tightened
— 61x25 to 54x21, all of it out of the box and none out of the type, because `--fs-4` IS the
14.4px floor. The three rejected placements were deleted from the layer rather than left behind a
class: a mechanical transcription pass can ship a rejected option.

---

## 4 · The order

1. ~~His ruling on the SPILL placement.~~ Settled 15 September: after the rank word, smaller.
2. ~~Port the winning block.~~ Done — the change was to `.spill-pill` itself.
3. `npm run check` — expect the three environmental failures below and nothing else.
4. Browser gates in the cloud container against the folded preview.
5. ~~`git add -A && git commit`~~ — done, `c2714ef` and `541faed` on `madison-measure-20260913`.
6. **His push, by hand.** `ops/push_watch.sh` and the `.push-request` marker are GONE — the
   18 August tidy-up removed them, so any note describing that mechanism is stale. `device_bash`
   has no git credentials either. Measured 15 September: `origin/main` is 0 ahead and 2 behind
   HEAD, so `git push origin HEAD:main` is a clean fast-forward, and `repo` and `netlify` are
   both in the diff, so it is a PAID build that reaches members.

## 5 · What this batch will break, named in advance

- **`gates/editable.mjs`** lists `.jump-list` and `.filter-row` among the classes it ignores.
  The People jump list is gone and the chip row is now `.rf-chips`; if a gate counts either by
  name on People it will report a change. Check it, do not silence it.
- **`gates/skeleton.mjs`** classifies a `.jump-list` as `jump`. People's skeleton shape is
  `{cols:3, cards:9}` with no bar, so removing the jump list moves the rendered tokens CLOSER to
  the stand-in, not further away.
- **`ops/p22_levelparity.mjs`** asserts every band lands inside exactly one directory group. The
  merge changes the groups; re-read its expectations before believing a pass.

## 6 · Three failures that are the environment, not the code

| Check | Why | Where it does pass |
|---|---|---|
| `the published output, built and audited` | `rename public -> public.stale-N` is ENOTEMPTY — the mounted folder cannot delete | `cp -R` the tree to `$HOME/bld` on the laptop VM: **leak audit clean over 136 published files** |
| `render` | no Chromium on the laptop VM | the cloud container, `/opt/pw-browsers/chromium-1194/chrome-linux/chrome` |
| `every written judgment, top three by id` | same, `suite_search.mjs` drives a browser | as above |


---

## 7 · Handoff — what a session opening this next needs to know

**Read this file and nothing else from the round.** The narrative is in
`skill-observations/log.md`, observations 314 to 322.

1. **The two commits are `c2714ef` and `541faed` on `madison-measure-20260913`.** Whether they
   reached `main` is not knowable from this machine without a fetch — the push was his to run by
   hand. `git fetch origin && git log --oneline -1 origin/main` answers it in one line.
2. **The push mechanism in the old notes does not exist.** `ops/push_watch.sh` and the
   `.push-request` marker were removed by the 18 August tidy-up, and `device_bash` has no git
   credentials. Do not write a `.push-request`; nothing reads it.
3. **Three checks fail on the laptop VM and are not defects.** The build cannot rename `public/`
   because the mount refuses `unlink`; `render` and `suite_search` cannot start a browser. Copy
   the tree to `$HOME/bld` for the build; the cloud container has Chromium at
   `/opt/pw-browsers/chromium-1194/chrome-linux/chrome` for the gates.
4. **Git leaves locks it cannot remove in this folder.** `mv .git/index.lock` and
   `.git/HEAD.lock` into `_to_delete/gitlocks/` after every git write, or the next one is blocked
   with `Unable to create '.git/index.lock': File exists`.
5. **The live roster carries 35 biographies and no `(V)`.** Both were written on 15 September
   with his approval. Do not re-run either; check before assuming.
6. **What is genuinely still open**, and none of it belongs to this round:
   - ~~the gate consequences named in section 5 above have not been re-run with a browser~~
     **CLOSED 15 September, round two.** Run in the cloud container with Chromium: `render` clean
     over the whole manifest, `ops/p22_levelparity.mjs` 34/34, `gates/skeleton.mjs` inside the
     `contract`/`content` block clean. Section 5 predicted three consequences and none of them
     materialised — `.jump-list` and `.filter-row` are named in `gates/editable.mjs` as classes it
     ignores, and a class it ignores that no longer exists costs nothing, which is the opposite of
     the `.grp-n` case below, where the row was an EXEMPTION and therefore had to go.
   - a member's own biography is the site's first member-writable roster field; nothing else has
     followed it, and nothing should without him asking
   - 13 roster rows have no biography because they are not on the public Our Team page

### 7b · Four things round one shipped broken, found by finally running the suite

`npm run check` was never run to completion on round one's tip — section 6 above explains why it
could not be, on the laptop VM. Run in the cloud container on 15 September it reported **four
failures, every one of them already on disk at `73a8317` and none of them introduced by round
two**. Proved by extracting a pristine copy of the tarball beside the working one and running the
same three suites against it: same four, same wording. Do not re-derive this; it is closed.

| What failed | The cause | Closed by |
|---|---|---|
| `p5_editlog` — "every label is identical to the backend's, word for word", 70 here 69 there | `saveMyBio` landed in the action, the Mock and the client's `EDIT_LABELS` and **not** in `netlify/lib/editlog.mjs`. The edit log printed the raw action name for every biography anybody wrote. CLAUDE.md rule 2, one week after LOG-006 was raised for the same class. | the missing label, same words |
| `p13_rosterexport` — "every field comes back out carrying the value that went in", `bio: "" not "undefined"` | the field registry gained `bio`; the gate's `SEED` table did not, so it sent `undefined`, the cell went out empty and the comparison read a literal `"undefined"`. The gate was right: a registry field it has never exercised is a field the round trip does not cover. | a real sentence in `SEED`, commas and all, which also measures the "a paragraph fits in one quoted cell" claim in `fields.mjs` |
| `suite_psg` — "they are two different people" | `/@[\w.]+/` starts matching AT the at-sign, so both panels answered `@wisc.edu`. Jamie Ashford and Hollis Yarborough were reported as one person. It had only ever passed while one panel carried no address at all. | `/[\w.+-]+@[\w.]+/` — the local part is what distinguishes them |
| `suite_psg` — "the panel says which rule chose the name it shows" | it demanded one of four sentences and **three were cut on his instruction the same day**. A check that demands a removed feature is a check arguing with a ruling, and "repairing" it means putting the helper text back. | re-anchored to what is still true: the surviving note appears when and only when one person holds both slots, and no retired sentence is back |

**The lesson, and it is the one worth carrying: a round that cannot run its own suite has not been
checked, and "three environmental failures" in section 6 was a description of the environment, not
a verdict on the code.** The container is where this repo gets checked. Everything in the table
above sat green on the laptop VM because the suite never reached the end.

---

## 8 · ROUND TWO — the events colour, the SPILL tint and eight more, 15 September 2026

His ten asks, sent the same evening. Four questions went back before any code was written and all
four took the recommendation; the answers are inside the entries below, not in a separate list.

### 8.1 · What changed, and the one-line reason for each

| # | His ask | What was done | Where |
|---|---|---|---|
| 1 | "bring back the color on the events tab sort of like how it is in the coming up, keep everything the same" | the two `.evr-card` overrides written on round one are **withdrawn**, so components.css's own 5px accent edge and filled `--acc-tint` date block apply again — which is exactly what `.home-ev` wears. No new values: writing them here would be a second copy of the hue table. | `intranet.css` |
| 2 | "fix the contrast issue for the volunteer SPILL highlight, maybe it should be like a gray" | ONE token caused it. `--own-spill-tint` is `#7AAAC6`, a MID blue — it is the panel the white SPILL pill sits on. Every other directorate's `-tint` is a pale wash. The person card now takes `--own-spill-wash` (`#E7F0F6`), which already existed. | `intranet.css` |
| 3 | "get rid of the tab for SPILL Coordinators & Leadership, fold everyone into Volunteer & Student Supporters" | the GROUPS entry is gone and **its test moved into Volunteers** rather than being deleted — deleting alone would have dropped an Associate Director of SPILL off the page, because they rank above 60 and no later group claims a spill-only person. Its two CSS rules and its copy key went with it (`copy-index.js` 2181 → 2180 entries). | `app.js`, `intranet.css` |
| 4 | "the spill color halo doesn't fit the transparency requirements of everyone else" | same token as #2. One change closed both, which is why they are one line in the diff and two rows here. | `intranet.css` |
| 5a | "Lauren is in Wellness & Support so why is her bio blue it should be green" | `.person-bio` read `--rk-hue` (Director = blue) while the card and head beside it had taken the DIRECTORATE's hue since that morning — one page, two colours for one person. The section now carries `data-dir` and `--pdir-hue` leads, with `--rk-hue` as the fallback for the five roster rows that have no directorate. | `app.js`, `intranet.css` |
| 5b | "test a bigger profile photo size" | `.avatar-lg` 96px → 128px. Used on the person page and nowhere else. The `width`/`height` attributes stay 96 on purpose: they reserve the aspect ratio before the file lands, and 96×96 and 128×128 are the same ratio. | `intranet.css` |
| 6 | "have a bio for Nicholas here: \<the public advisor page\>" | **he already had one**, written that morning, and it repeated its closing paragraph twice in different words. Rewritten to the public page's own four paragraphs and `expectedGrad: "Spring 2026"` added, so the margin says Class of. Written to the live database, not to `repo/` (rule 4). | live `people` row |
| 7 | "have the highlight word be smaller, and maybe have it be to the right of the title instead of on top" | the stand-out badge was `--fs-h3` (20px) against a 19px title, so the mark was louder than the thing it marks. Now `--fs-4` on a wrapping title row, on the title's baseline; the halo came in 6px→3px so it does not push the title. | `events.js`, `components.css` |
| 8 | "make Make it stand out not be hidden by default, also give an option to add stand outs in the director controls" | `advanced()` has taken a third argument since it was written and had no caller; the About step now passes `true`. **The full form already carries "Highlight word" as an ordinary visible row** — checked, not assumed — so nothing was owed there. | `events.js` |
| 9 | "get rid of the count next to the tabs on the staff, volunteer area" | the `<span class="grp-n">` is gone. It had ONE writer, so both its CSS rules went with it — **and so did its row in `gates/editable.mjs`**, where OWNED is an exemption list and a row matching nothing exempts nothing. The counts a director actually wants are still in the filter pop-up. | `app.js`, `intranet.css`, `gates/editable.mjs` |

**Row 1's 5px accent edge is superseded** by his ruling of 10 October 2026 that decorative colour bars go
(`docs/EVENTS-DECISIONS.md`, addendum H). The colour he asked back stays, in the date block.

### 8.2 · Measured, not assumed

Every screen below was rendered in Chromium in the cloud container against the refolded preview
and **looked at**, because a passing gate is not the judgment on visual work.

- **the events list** — the date block is filled in the team's tint and the 5px edge is back; a
  SPILL event's block is `#7AAAC6`, the same blue Coming Up already paints.
- **a SPILL person's card** — halo and marker stripe now sit at the same weight as the Wellness
  card beside it. Ink on the stripe went from 4.73:1 to about 11:1.
- **a person's page** — the Biography heading computes `rgb(44, 110, 78)`, which is `--own-ws`;
  the avatar computes 128×128.
- **a highlighted event card** — the badge sits on the title's baseline, to its right, smaller
  than the title.
- **the About step of an edit** — `Make it stand out` reports `open: true` with the Highlight
  word box visible.

### 8.3 · Tier 1, run to the end

`node ops/check.mjs` in the cloud container with `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`:
**every suite green**, including the four from §7b. The published build ran here too
(5011 KB → 2623 KB), which is the check section 6 says the mounted folder cannot do.

One P2 remains and does not block: `queue item DBGIT-2 is 11.4 KB`, over the 10 KB per-item
budget. It predates this round.

**A container copy of the tree omits `archive/`, and `docs_budget.py --strict` then reports
`declared and missing: archive/INDEX.md` as a P1.** That is the tarball, not the repo — proved by
staging the one file and re-running: `0 P1, 1 P2`, exit 0. Do not chase it.

### 8.4 · What round two deliberately did NOT do

- **The events card's own `.evr-kind` stripe still fills from `--acc-tint`**, so on a SPILL event
  it is the mid blue. Left alone on purpose: it sits beside a date block filled from the same
  token, and changing one would put two different blues on one card. His ask #2 named the PERSON
  card and that is what moved.
- **Option H is not reversed.** It is now scoped to People — the surface he was judging when he
  chose it. The person card keeps its marker stripe, directorate-coloured name and hairline ring.
- **Nicholas's card is still grey.** He has no `area` on the roster, so `data-dir="other"`, while
  the Advisors tab above him is purple. Five roster rows are in that state. Pre-existing, not
  asked for, and not a thing to fix quietly — the fix is a roster value, not a rule.
- **The full form's row is still labelled "Highlight word", not "Stand-out".** A rename is copy
  on this surface, which `bss-intranet-copy` controls, and he asked for a control rather than a
  word.

### 8.6 · The closing round — three answers, none of them the recommendation

| His answer | What was done |
|---|---|
| **Rename the merged band** rather than re-sort it or leave it | "Volunteers & Student Supporters" → **"Volunteers, Student Supporters & SPILL"**. The band sorts by rank like every other band, so an Associate Director of SPILL and four SPILL Coordinators sit above the volunteers; the sort is not the thing to bend. |
| **A card with no directorate takes its band's colour** | Read off the RANK, not off the heading — `rankTone()` is what decides the band and is already printed as `rk-<tone>`, so the four GROUPS predicates are written once as CSS and resolve identically on the list, the head and the biography. The Alumni Advisor's card is now purple under a purple Advisors tab. |
| **Give the description a small rich editor** | The site's existing one, published on the host bridge as `richText()` and composed by both event forms. Not a third implementation: the announcement pane, the announcement wizard and the privacy notice have used `.rt-toolbar` over `.rt-editor` since 20 August. |

**Renaming a group exposed a hole the round-one code had.** The CSS class, the `#grp-…` anchor and
the `people:group:…` edit key were all `slug(g[0])` — the slug of the printed WORDS, every one of
which is editable through the copy layer. A director renaming a group changed its CSS class, the
rule stopped matching, and the tab fell silently to the charcoal fallback. `GROUPS` entries are now
`[key, label, predicate]`, and the keys are deliberately the slugs the old labels produced, so this
rename breaks no rule, no anchor and no stored override. Measured after the rename: the tab is
still `rgb(44, 110, 78)` and so is its anchor rule.

**The rich editor's first build was refused by `ops/build_public.mjs`, by name**, for borrowing six
`app:adminNotice:*` keys — they are inside the ADMIN-TEXT region the published bundle strips, and
this editor is reached from the events form, which is outside it. It would have shipped a toolbar
with four blank buttons. Same refusal `app:addperson:not-in-spill` earned in round one. Six keys of
the component's own now.

### 8.5 · The defect that was seen, asked about, and then fixed

The event edit form's **"What is it" box showed raw HTML** — `<p>The weekly group. Two
facilitators…</p>` — because the description is stored as HTML and drawn with `innerHTML` on the
card, while the box was a plain textarea. Seen on screen on 15 September, put to him as a closing
question, and closed the same evening by §8.6's third row. The full form was worse: it held the
same field in a one-line `<input>`.

Both now compose the site's own editor, and both **fall back to exactly what they had** when the
host is absent — which is how the standalone preview loads `pages/events.js`.
