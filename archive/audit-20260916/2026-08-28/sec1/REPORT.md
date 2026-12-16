# SEC1 — a director's saved text can no longer run as code

Branch `sec1-20260831`, one commit, cut from `aeccb91`. Nothing was pushed, deployed, installed or
sent. The real package was not opened.

---

## 1. The one-line answer

The site's plain-text helper only cleaned a saved *wording edit*; the value the page handed it came
back untouched and was painted as markup. Four renderers hand it a resource name, a resource
description or a link label — all three writable by any director, none of them filtered on the way
in — so a resource saved as `Food Pantry<img src=x onerror="…">` ran script in every signed-in
member's browser. The helper is now plain on both branches, and both halves of the save refuse a
name, a description or a link label containing `<` or `>`.

## 2. What was fixed

| | |
|---|---|
| **Commit** | `60f30c6` |
| **Class** | stored cross-site scripting — the same fault as SEC-007 (directorate card links, 28 Aug), on a different store |
| **Who could do it** | any director. `adminSaveResources` and `adminSaveLinks` are both tier `admin` |
| **Who was exposed** | every signed-in member who opened Wellness & Support, Business Development, Programs or Executive |
| **Check** | `ops/p17_storedtext.mjs`, 178 assertions, listed in `ops/check.mjs`'s source pass |

**The output helper — `repo/assets/js/app.js`.** `edt()` was
`(v != null) ? String(v).replace(/<[^>]*>/g,"").trim() : text` — the strip is on the override
branch only. It is now `plainOnly()` on both, where `plainOnly()` removes whole tags **and then any
angle bracket still standing**. That second half matters on its own: `/<[^>]*>/` needs a closing
`>` to match, so a name stored as `Pantry<img src=x onerror=alert(1) ` — no `>` in it anywhere —
was untouched by a whole-tags rule and became a live `<img>` the moment the renderer's own
`</span>` supplied the bracket. Both are in the payload list.

**The input gate, both halves.** `checkResources` (`netlify/actions/content.mjs`) and its twin
`checkRes` (the Mock in `app.js`) now refuse a resource whose **name** or **description** carries
`<` or `>`, naming the row. `adminSaveLinks` does the same for a registry **label**, in both
halves. `hasMarkup()` is defined off `plainOnly()` in each file rather than as a second regex
beside it, so the save rule refuses exactly what the render rule would have had to remove and the
two cannot drift into disagreeing about what a tag is.

**Seventeen call sites that paint an element on purpose now say so.** `edt()` was also being used
to serve build-time markup through a copy key — seven copies of `<div id="area-own"></div>`, a
`<select>`'s options, the two linkify templates, the task-description formula. Those pass a third
argument, `markup`, the same shape and the same reason as `ed()`'s existing `raw`. The check reads
every literal default out of `app.js` and fails if a new one containing a tag is added without it.

## 3. The reproduction

`docs/audit/2026-08-28/sec1/logs/repro-before.txt` — the two sources exactly as `HEAD` has them,
plus nothing but the definitions of `plainOnly`/`hasMarkup` so the check can load. `edt()`,
`checkResources` and both link saves are the shipped ones. **116 passed, 62 failed.** The payload
reaching `innerHTML`, verbatim from that log:

```
data-edit="res:recognize-respond-refer:name">Pantry<img src=x onerror="alert(document.cookie)"></span>
```

`logs/repro-after.txt` — the same check on the fixed tree: **178 passed, 0 failed.** The same
payload now:

```
data-edit="res:recognize-respond-refer:name">Pantryimg src=x onerror=alert(1)</span>
```

It reads as the words somebody typed and opens no element.

**How the check decides.** Not a blocklist. Each payload is rendered through the real renderer and
compared against the *same* render with an ordinary name: the stored value must add no `<`, no `>`
and no event-handler attribute inside any tag. That invariant holds whether a future fix strips the
markup or escapes it.

## 4. The mutation test

`logs/mutation.txt` — eight single edits to the shipped fix, each run through the same check.

| The fix, broken | Assertions that go red |
|---|---:|
| the helper stops cleaning its default (exactly as it shipped) | 41 |
| the helper removes whole tags but leaves a stray bracket | 27 |
| the helper deletes everything it is given | 64 |
| a call site that needs markup stops asking for it | 1 |
| the server stops checking a resource name | 20 |
| the demo half stops checking a resource name | 10 |
| the server stops checking a link label | 1 |
| the two copies of the rule drift apart | 6 |

Each reddens under its own name. The third row is the one that keeps the rest honest: a helper that
deleted everything would pass every attack case, and it fails 64 assertions — "the card is still on
the page", "*Food & Shelter* still reads correctly", "all 1,245 ordinary defaults come back
byte-identical".

## 5. Every sink, confirmed

`edt()`/`edth()` has **1,323 call sites**. 131 are wrapped in `esc()` by the caller and were never
at risk. **1,295 defaults are literal strings** and **28 are expressions** — a value the renderer
supplies rather than a sentence written into the file. 27 of those 28 are painted raw, and two of
the 27 are this file's own prose quoting a call rather than code, so **25 sinks** are the whole
candidate set (`logs/sinks-counts.txt`).

**Reachable by a director — the four the fix exists for:**

| Sink | Screen | Value | Confirmed |
|---|---|---|---|
| `app.js:15568` `edt("res:recognize-respond-refer:name", r.name)` | Wellness — Recognize/Respond/Refer | `resources` store | inert, run |
| `app.js:15569` `edt("res:recognize-respond-refer:what", r.what)` | Wellness — same card | `resources` store | inert, run |
| `app.js:15611` `edt("res:" + r.id + ":name", r.name)` | Featured Resources — Wellness, Business Development, Programs | `resources` store | inert, run |
| `app.js:16909` `edt("area:executive:auth:…:title", d.title \|\| e.label)` | Executive — Governing Documents | `linkRegistry` store | inert, run |

"Run" means the real renderer was lifted out of `app.js` and executed over ten payloads, in
`ops/p17_storedtext.mjs` §2.

**The other 21** read `repo/modules/registry.json` (an area or module title, blurb or nav label),
`repo/modules/design-system.json`, or a table declared in `app.js` itself (`DP_BIZ_WHAT`,
`DP_BIZ_COMP`, `EXEC_APPLY`, the greeting word). **None of those is a store any action writes** —
`SITE_STORES` in `content.mjs` holds twelve names and `registry` is not one of them, and
`adminSaveArea` writes cards, tabs and the peer-support group, never a title or a blurb. They are
inert now regardless of what they hold, because the fix is in the helper rather than at the sink.

**The override branch is covered too.** The check drives `ovText()` directly, so the same payload
arriving as a saved wording edit is asserted inert at all four sinks. That branch was already
stripped on read and sanitised on save (`adminSaveOverrides` is tier `super`), and it now loses a
stray bracket as well.

## 6. Do no harm

Three measurements, all in `logs/`.

1. **Every ordinary default, byte-identical.** The check reads all **1,245** literal string defaults
   out of `app.js` — not a sample — and requires `edt(key, default) === default` for each. The
   remaining 17 are markup on purpose and must come back whole through the opt-out. Both assert.
2. **Every screen, byte-identical.** `logs/renderdiff.txt`. A throwaway copy of `repo/` with
   `git show HEAD:repo/assets/js/app.js` in place of the fixed one, folded by the same
   `fold_preview.py`, opened in the same Chromium, signed in as the demo director, walked over all
   **71 addresses** in `gates/routes.json`, comparing the painted `#view` character for character.
   **68 of 68 stable addresses are byte-identical.** Three admin log screens (`#/admin/editlog`,
   `#/admin/notice`, `#/admin/signin`) list demo rows in an order that is redrawn per load — they
   differ from *themselves* across four walks of the same build, so they are excluded from the byte
   comparison; their tag skeletons (every element, every attribute, text removed) are identical.
3. **`Food & Shelter` still reads correctly** at all four sinks, alongside `24/7 Crisis Line`,
   `The "Open Door" Project` and `Peer Support — Drop-in`, and all four still save. Asserted, not
   inspected.

Nothing shipped trips the new refusal: of the **304** resource records, **75** link entries, **26**
modules and **6** areas in `repo/modules/`, not one carries a `<` or a `>` in any field the rule
looks at (`logs/census.txt`).

## 7. The checks

`logs/check-after.txt` — `npm run check` ends **`everything passed — this is worth a deploy`**.
`gates/parity.mjs` is clean (2 P2 orphan-action findings, both pre-existing and both listed by the
runner as clean). `gates/render.mjs` clean. `gates/security.mjs` clean. `gates/coverage.mjs`
unchanged at 257 P1 — the three new server messages carry `srv:` copy keys and add no finding.

`MAP.md` was rebuilt after `git add`; its diff is the new file plus the `app.js` line numbers
moving.

## 8. Decisions

**The markup is removed, not escaped.** *Basis:* 131 call sites already write `esc(edt(…))`, so a
helper returning entities would print `&amp;lt;` on a hundred and thirty screens; removal is the
only form that is correct at an escaped sink and a raw one alike. *What it costs:* a `<` or a `>`
typed into a name or a label disappears instead of showing. Every other character survives,
including the ampersand. *To reverse:* escape in `edt()` instead and delete the `esc(` wrapper at
all 131 sites — `node docs/audit/2026-08-28/sec1/sinks.mjs . all` lists them.

**The save refuses rather than quietly cleaning.** *Basis:* a director who pastes a tag should be
told, not have their text changed behind them and find it wrong on the page later; and it matches
what `checkResources` already does for every other bad field. *To reverse:* replace the two
`hasMarkup` lines with `it.name = plainOnly(it.name)`.

**`name` and `what` are checked; the other resource fields are not.** *Basis:* those two are the
ones painted raw. Every other field reaches its sink through `esc()`. *To reverse:* widen the loop
in both halves.

**`markup` is an opt-out at the call site rather than a separate helper.** *Basis:* `ed()` and
`edb()` already carry `raw` for the same purpose, and a third argument keeps every tool that scans
`edt(` with a literal second argument working unchanged. The check requires each of the 17 to
declare itself, so a new one cannot be added silently.

**`netlify/lib/sanitize.mjs`'s `plain()` was left alone.** It has the identical stray-bracket gap —
`.replace(/<[^>]*>/g, "").trim().slice(0, max)` — and roughly sixty save paths use it (workshop
names, announcement titles, training titles, area card titles). It was **not** changed here because
it is a different helper on different stores whose values reach their sinks through `esc()`, and
because adding a bracket strip silently alters what those sixty paths store. It is one line if
Nicholas wants it: the same `.replace(/[<>]/g, "")` before the `.trim()`. Stated as a finding, not
fixed.

**The seven `target="_blank" rel="noopener"` fragment keys were left alone.** They are the only
place `edt()`'s answer lands inside a tag rather than between two (`logs/attrpos.txt` measures
this: 1,039 raw sinks are element content, 9 are attribute position, and 2 of those 9 are escaped
by their caller). Neutralising a quote there would need the quotes removed, which would strip the
apostrophe out of ordinary copy like "everybody's list". The exposure is a super admin only, the
value is already sanitised on save and stripped on read, and closing it properly means retiring the
keys — a copy-inventory change, not a security patch.

## 9. One correction to the brief, and one to the commit message

The brief says the resource name "paints into `innerHTML` on Home for every signed-in member". It
does not. Home's urgent-support strip escapes the name (`app.js:23755`, `esc(nm.slice(…))`), and no
Home renderer is in the sink census. The four sinks are on **Wellness & Support, Business
Development, Programs and Executive**. The finding is real and the severity is unchanged — it is
the second screen after sign-in rather than the first.

I did not catch this before committing, so the commit's first message named Home among the
affected screens. `--amend` was not on this session's allowlist. **Nicholas approved the reword
afterwards and it has been made: `436d1cf` became `60f30c6`, message only — both commits carry the
identical tree `aabbe8f`.**

## 10. Git

```
$ git log --oneline aeccb91..HEAD
60f30c6 A resource name a director types can no longer run as code on a member's screen

$ git status --porcelain
?? docs/audit/
?? node_modules

$ git diff --stat aeccb91 HEAD
 MAP.md                      |  73 ++++----
 netlify/actions/content.mjs |  47 ++++-
 ops/check.mjs               |  10 ++
 ops/p17_storedtext.mjs      | 408 ++++++++++++++++++++++++++++++++++++++++++++
 repo/assets/js/app.js       | 104 ++++++++---
 5 files changed, 585 insertions(+), 57 deletions(-)
```

`docs/audit/` is untracked and stayed that way. `node_modules` is the link the start script made.

**`git remote -v` could not be run.** It is not on this session's allowlist and was refused, as was
every `git config` read of the remote. What I can attest: no push, no fetch, no network call and no
live-site request was made from this session, and the branch's only commit is local.

## 11. What Nicholas does next

1. ~~Reword the commit~~ — done (§9); the message no longer names Home.
2. Push the branch for a free preview deploy and, signed in as a director, save a resource named
   `Test<img src=x onerror=alert(1)>`: the save must be refused, naming the row.
3. On the same preview, check an ordinary resource named `Food & Shelter` still reads correctly on
   Wellness & Support and on the Resource Finder.
4. Decide whether `plain()` on the server gets the same one-line bracket strip (§8), as its own
   change.
5. Publish when the preview is right.

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git push origin sec1-20260831                         # free preview deploy, nothing published
git merge --ff-only sec1-20260831                     # stop and ask if it refuses
git push origin HEAD:main                             # the paid publish — members see it
```

## 12. Two more latent findings in the same helper family (30 Aug, traced after the fix — not exploitable today)

Recorded at Nicholas's request, alongside the `plain()` finding in §8. Neither is a live hole; both are
one plausible edit from being one, and both are the same class SEC1 closed on `edt`. Fold both fixes
into the cleanup pass.

**F1 · `edf()` has `edt`'s two gaps and a third.** Its override branch strips whole tags only, exactly
as `edt`'s did before SEC1 (no stray-bracket removal). And its named variables are injected **after**
the strip and are never cleaned at all:
```
var s = (v != null) ? String(v).replace(/<[^>]*>/g, "").trim() : tpl;
return s.replace(/\{(\w+)\}/g, function (m, name) {
  return (vars && vars[name] != null) ? String(vars[name]) : m;   // <-- variable, unescaped
});
```
So `edf`'s safety rests entirely on each of its **208 call sites** escaping the result — the exact
assumption `edt` was found violating. The call sites hold **today**: 75 are `esc(edf(...))` directly,
more through a ternary; of the 26 that concatenate into an HTML string, every variable is a count, a
version number or a fingerprint **except four** — the dialog title, the map pin label, the quiz option
and the notice-version author — and all four were opened and are each `esc()`-wrapped or go through the
component library (which sets `textContent` and throws on an `html` property). So: safe by call-site
discipline, not by design. **Fix:** give `edf` the treatment `edt` got — `plainOnly` on the override
branch, and clean the injected variables unless the site opts out — so its safety stops depending on 208
call sites getting `esc()` right.

**F2 · `renderNotFound` is one edit from live, stored-free XSS.**
```
function renderNotFound(page) {
  $view.innerHTML = … "<p>" + edf("app:notfound:what", "The “{page}” page does not exist…",
                                  { page: String(page || "") }) + "</p>" …
```
`page` is `location.hash` split on `/`, painted into `innerHTML` unescaped (per F1). It is inert **today
only by accident**: the URL serializer percent-encodes `<`/`>` in a fragment (a bracket arrives as
`%3C`), **and** `parts[0]` is the one route segment that is not run through `decodeURIComponent`. Both
conditions must hold and neither was chosen for safety — the person and admin branches eleven lines
above already decode their segments, so the day someone makes `page` consistent with its neighbours this
becomes live XSS reachable by anyone who can get a member to click a link. **Fix:** `esc(page)` in
`renderNotFound` regardless — its inertness must be a decision, not a serialization accident.

**Not changed here** — SEC1 was scoped to the resource-name class and shipped alone; both ride the
cleanup pass with the six cosmetic strings and the test guards.
