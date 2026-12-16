# PREVIEW STANDARD

How a design gets from a picture into the product without being rebuilt on the way.

The complaint this answers, in Nicholas's words: *"previews are often designed without enough
regard for the existing application architecture, which creates substantial rework when the
approved design needs to be ported into the production intranet."*

The evidence that he is right is in the package. The events prototype he approved was ported by
reading a written **description** of it rather than the prototype itself, and the shipped card
lost four blocks — 524 px of design became 222 px — producing a 30-item conformance backlog in
front of otherwise-correct, otherwise-tested code. Separately, two previews built three weeks apart
both define a token called `--ok` and give it two different colours, and both define `--fs-*` with
two different scales. Load them on one page and one silently wins.

---

## Rule 1 — a preview is grounded before it is drawn

**Before building any preview, inspect the application and write down what you found.** Not a
summary of the architecture — the specific answers this screen depends on:

- which **actions** already return the data on the screen, by name
- what **shape** each returns, and which fields the server actually knows versus passes through
- the **tier** each action requires
- which **components** already exist that this screen could use
- where the screen's state would be **stored**, and its size ceiling
- what **ids** the screen references, and who mints them
- the **edit keys** on the strings the screen replaces
- the **routes** involved, and whether they are on the new router or the legacy one

That block goes at the top of the preview's spec. It is ten minutes of grepping and it is the
difference between a port and a rescue.

**A preview may propose architectural change. It may not propose it silently.** Every substantial
decision in a preview is classified, in the spec, as one of:

| Class | Meaning | Cost |
|---|---|---|
| **Direct** | an existing action returns exactly this | none |
| **Adapter** | existing data, reshaped in the client | hours |
| **Refactor** | an action or its response has to change | a day, both halves |
| **Migration** | stored data has to move | its own batch, with a written rollback |
| **New capability** | the backend cannot do this at all | specify before the preview is approved |

Two live examples of what happens when this is skipped. Per-person card rearranging looked free and
was not: `savePref` caps at 120 characters and the layout needs about 4 KB, so a new
`savePrefObject` contract had to be designed mid-port, blocking four other rows. Admin-editable
training icons looked ready because the hook `edIcon()` exists — it has **zero call sites**, and
its icon names do not match the sprite's ids, so even wired it would have offered names the page
cannot render.

**Never ship a polished preview whose interaction model would require rebuilding the application,
unless rebuilding it is the recommendation.** Say which one you are doing.

---

## Rule 2 — the preview reads the real tokens

Do not copy the token block into the preview. **Import it.**

```html
<link rel="stylesheet" href="../repo/assets/css/tokens.css">
```

A copied token block is a fork with a delay fuse: it is correct on the day it is copied and wrong
the first time anything moves. Every token divergence found in this package — `--ok` at two values,
`--fs-*` at two scales, an `--own-*` hue system retired before it was ever used — came from copying.

Three consequences:

- **A preview may add a token. It may never redefine one.** New tokens are namespaced to the
  screen (`--home-rail-w`), listed in the spec, and promoted into `tokens.css` at port time.
- **A component may not read a custom property it does not declare or inherit from a named
  ancestor.** This has already shipped a bug: the training step-dot rail went invisible inside a
  dialog because `--acc-ink` is set by a module header and a dialog has none. When lifting a
  component into a dialog, overlay or portal, list every custom property its rules read and confirm
  each is declared at or above the new mount point.
- **Only what genuinely cannot survive the port gets embedded** — fonts, because
  `fonts.googleapis.com` is unreachable from the sandbox, and images as data URLs. Mark each with a
  comment saying it is preview-only. Note that `document.fonts.check()` answers about the CSS match,
  not the network, so it returns `true` while everything renders in a fallback face — verify with
  `[...document.fonts].map(f => f.status)`, and an empty array means nothing loaded.

---

## Rule 3 — the approved preview is the source, not a description of it

**Capture markup mechanically from the preview. Never re-type it from a written extraction.** This
is the single rule that would have prevented the events conformance backlog.

The sign-in port is the worked example of doing it right, and it is the only preview in this
package that reached production without rework. What it did:

- named the tokens as copied from `intranet.css` **by file**, and said which parts were disposable
- carried a build-order checklist naming the CSS file, the JS function and **the call chain not to
  touch** — *"keep the existing submit handler untouched; do not disturb the post-sign-in chain"*
- carried an explicit **"not in scope"** list naming every rejected variant, so a builder
  transcribing the file knew which still-present CSS to ignore
- named the one gate it would break, and demanded a mutation test in the same sentence

That last habit is worth generalising: **name the check your design will break, before you build
it.**

**Delete rejected variants from the approved file rather than hiding them behind a toggle class.**
The approved sign-in preview still ships working CSS for the heartbeat, the eleven-icon strip and
the second handwritten line — all explicitly rejected. A mechanical transcription pass can ship a
rejected feature. Strip the controls for anything he has decided; a settled choice left adjustable
invites re-opening it and stops the toolbar showing what is actually still open.

---

## Rule 4 — build the preview so the port is transcription

Structure the preview the way the product is structured.

- **One section of the preview = one component in `pages/` or `ui/components.js`.** Mark each with
  `<!-- component: HomeComingUp -->` so the port has a boundary to cut on.
- **Class names are the ones the product will use**, scoped by two classes as the production CSS
  rule requires. A preview that names things `.card2` produces a port that renames everything.
- **Every string that will be editable carries its real `data-edit` key in the preview**, under the
  `screen:section:field` convention. Getting keys right in the preview is nearly free; getting them
  right afterwards is the migration in `ARCHITECTURE.md` §7.
- **Every list that will be reorderable carries `data-block` on its children and `data-block-list`
  on its container.** The edit layer refuses to save order without the container key, and it fails
  at edit time rather than at build time.
- **Ids are namespaced** (`id="signin-user"`, not `id="u"`). The current previews use `id="u"`,
  `id="p"` and two elements both called `msg`, into an app with 23,700 lines of its own id space.
- **Fictional demo content is obviously fictional and flagged for scrubbing.** Named demo people
  have already had to be chased out of a fixture.

---

## Rule 5 — how to show it to him

Four rounds, about an hour, is what actually settled seventy design rulings.

- **One standalone HTML file, real tokens, a toolbar that switches between options and between
  widths.** He rules faster on a thing he can click than on a description of it, and a wrong option
  is cheap when it is a button.
- **Offer the next batch of ideas, not a finished answer.** Three rounds of six. The hit rate looks
  poor and is not — the rejections are what define the page, and recording them stops anyone
  proposing them again.
- **Check 320 px, not just phone width.** Check the reduced-motion state as its own case.
- **When a new instruction contradicts a ruling of his, quote the ruling and ask.** Every sign-in
  option contradicted his own closed-panel ruling; quoting it back produced a better answer than
  either side had.

---

## The preview kit

`tools/preview_kit/` holds the harness. Copy `preview-shell.html` next to `repo/`, rename it for
the screen, and fill in the marked regions. It gives you, already wired:

- the **real** `tokens.css`, `base.css` and `components.css` by relative link — nothing copied
- a toolbar with width switching (320 / 390 / 768 / 1280), an option switcher, and a
  reduced-motion toggle
- a `GROUNDING` block at the top of the file that will not let you forget Rule 1
- `tools/preview_check.py`, which reads a preview file and reports: tokens redefined rather than
  added, custom properties read but never declared, `data-edit` keys that collide with existing
  keys, un-namespaced ids, duplicate ids, and any hex literal that duplicates a token's value

Run `python3 tools/preview_check.py <file>` before showing him anything. It takes a second and it
is the whole of this document that can be mechanised.

---

## The port checklist

Copy this into the batch's brief and tick it.

1. The grounding block is filled in and every decision is classified Direct / Adapter / Refactor /
   Migration / New capability.
2. `preview_check.py` is clean, or each finding has a written reason.
3. Rejected variants are deleted from the approved file.
4. The markup is transcribed from the file, not from a description of it. Diff the shipped screen
   against the preview at 390 px and at 1280 px and put both in the report.
5. Every `data-edit` key in the shipped screen matches the preview, and the count matches.
6. Every route the screen introduces is in the route manifest (`CHECKS.md`).
7. The call chains the spec named as untouchable are untouched — grep for them and say so.
8. Tier 1 checks pass; anything the tier-1 pass cannot prove is named as unproven.
9. Edit mode entered on the new screen: what should light up lights up, nothing is occluded, and
   anything edit-mode-only is proven **absent** for a member as well as present for an editor.
10. The batch leaves the site working on its own.
