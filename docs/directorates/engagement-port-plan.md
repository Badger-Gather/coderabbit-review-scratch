# Engagement — how to port it

15 August 2026. **An investigation, not a port.** Nothing under `repo/`, `preview/`, `netlify/`
or `gates/` was written for this document. Every claim below was checked against the source in the
package as it stands after the Business Development port; re-derive rather than quote.

---

## The headline: this page costs almost nothing except the wall

Six blocks. **Five are Direct or a reuse of something that already exists.** One is a New
capability and it is blocked on you.

| Block | Class | Why |
|---|---|---|
| The photograph card | **Direct** | one link-registry entry, one photo already in the repo, new CSS |
| Photo Library strip | **Direct — and it is a content rescue, see below** | the six photos are already shipped |
| In Engagement | **Direct** | `dpModuleList()` already does it |
| Who to Ask | **Direct** | `paintAreaPeopleWellness()` already does it; two stored reasons |
| Forms and Tools | **Direct** | `dpLinkList()` already does it |
| Instagram | **Adapter** | Home's viewer, moved into a shared function |
| **Wall of Support** | **New capability** | an outside source, a fallback path, and a moderation gap |

---

## 1 · The class names in the preview are not the class names to port

The preview says `bd-`. **It is a copy of the Business Development harness and those names are
provisional.** The shared directorate shell already exists in the code as `.dp-*` and `dp*()`,
shipped with Wellness & Support and extended by Business Development. Porting `bd-` would put a
second copy of a shell on the site.

**Reuse, unchanged:** `.dp-area` `.dp-head` `.dp-sec` `.dp-sech` `.dp-sech-more` `.dp-cols`
`.dp-main` `.dp-rail` `.dp-mods` `.dp-mod` `.dp-list` `.dp-who` `.dp-whoc`, and `.own-eng`, which
is what declares the ownership hue for everything inside.

**New, and only these:** `.dp-lead` (the photograph card) · `.dp-strip` / `.dp-shot` (the photo
library) · `.dp-note` and the wall's two fallback states · `.dp-ig` · and the arrival motion.

## 2 · The six photographs are already in the repo and are drawn on no page at all

`g1.jpg` … `g6.jpg` sit in `repo/assets/img/photos/`, they are in the generated image manifest, and
**`registry.json` carries `galleryTitle: "Photos"` and `galleryText` for them.** Nothing renders
any of it — grep the app for `galleryTitle` and it returns nothing.

So the Photo Library strip is **the same class of win as the five stranded modules**: content that
already ships, paid for, appearing nowhere. Porting it is markup, not infrastructure. The strip
should read those six from the manifest and the two strings from the registry rather than naming
files, so adding a seventh photo stays a content change.

**Check before building:** whether those six are the photographs this team would choose. They are
the ones somebody put in the repo; that is not the same as the ones the Engagement team would put
on their own page. **This is the one content question in the port.**

## 3 · The Instagram feed does not collide with Home's, and here is why that needed checking

Home renders `id="ig-viewer"` and `id="ig-embed-slot"`, and `wireIgViewer()` finds them by id.
A second page rendering the same ids sounds like a duplicate-id defect and **is not**: the router
replaces `#view` wholesale, so the two pages are never on screen together.

Two real things do follow:

- **`igSettledHTML()` and `wireIgViewer()` must be called from the area page too**, not copied. A
  second implementation of a lazily-created embed is exactly the fork this build keeps paying for.
- **`HOME_BLOCK_SEL` maps the block `home-ig` to the selector `#ig-viewer`.** That map is Home's
  card arrangement. With the same id on a second page, confirm the map is only consulted on Home
  before shipping — if it is not, the arrangement feature starts matching an element on a page it
  knows nothing about.

## 4 · The counts row is gone, so the shared painter must be allowed to do nothing

`paintDpMeta()` was made to take its leading count during the Business Development port. Engagement
has **no counts row at all** by his ruling, so the page must simply not call it — and `#dp-head-meta`
should not be emitted, rather than emitted empty. An empty element with a stamped id is a thing the
edit layer will offer a director as editable copy that renders as nothing.

## 5 · The Wall of Support is the whole cost, and it is blocked

Everything else can ship without it. It needs, in order:

1. **The widget's address.** Owed by him. No address and no credential goes in `repo/` — the
   preview asserts that about itself and the port should keep the assertion.
2. **A decision on who may remove a note.** Today deletion is limited to the author or a super
   admin, so a director cannot take down a hurtful note. **With the notes in a spreadsheet the site
   cannot reach, no director can reach them at all.** This is a safeguarding decision, not a design
   one, and it is the one thing that should stop the wall shipping if it goes unanswered.
3. **Three states, all three built.** Notes load · source down with something kept · source down
   with nothing kept. His words are settled for the second and third. The second must not dress
   the kept notes as live ones — a plain list, which is why the preview drops the sticky cards
   there.
4. **It must fail quietly and late.** Whatever fetches the notes cannot hold up the rest of the
   page, and its failure path is the fallback rather than a console error and a hole.

## 6 · The order to build it in

**One batch, and the wall is not in it.**

1. `renderAreaEngagement(a)` beside the other two, branching from `renderArea()`, plus `own-eng`
   added to the class the router removes on the way out.
2. The photograph card, the photo strip, the module list, Who to Ask, Forms and Tools — all
   Direct, all from existing helpers.
3. The Instagram block, calling Home's own viewer functions.
4. The arrival motion, as CSS only.
5. **The wall last, in its own batch, after the address and the moderation ruling arrive.** Until
   then the page ships without it and nothing on screen refers to it.

## 7 · Checks

- **No new route.** `#/area/engagement` is already in the one manifest.
- **`ops/_probe_smalla.mjs` asserts on `#/area/business`, not here** — confirmed by reading it, so
  this port does not have to change it. **Re-verify that before the port**; that file was edited
  this same day and a claim about a check is a claim about code.
- The tier-1 render walk covers this address; it will exercise the new page automatically.
- **Name the check this breaks before building:** nothing found. If that stays true it is worth
  saying out loud in the report rather than leaving as silence.

## 8 · What the port must not do

- must not copy the `bd-` names;
- must not write a second Instagram viewer;
- must not name photograph files in code;
- must not emit an empty `#dp-head-meta`;
- must not ship the wall before the address and the moderation ruling;
- must not put any address or credential for the outside source into `repo/`.
