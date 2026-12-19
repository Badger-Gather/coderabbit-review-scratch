# Study Final — The Noticeboard, with the Marquee hero

*December 2026. Nicholas's choice from the homepage round: Study 3's
page, Study 1's hero. Built in the recovered original tokens
(`tokens/tokens.css` + `themes/corporate.css` via `../shared.css`);
all copy is the decided Direction A copy; the showcase tabs work.
Files: `index.html`, `study-final.css`.*

## What the join required

The two halves did not simply stack. Four things had to be designed:

1. **One axis, one ground.** Hero and board both sit in `wrap-wide`,
   so the scene and the board share an edge. The board's sunken
   cream-200 is the hero's paper pressed in — the page reads as one
   sheet at two depths, not two sections.
2. **An overlap, not a gap.** The board is pulled up 3rem under the
   scene (`margin-top: -3rem`, board top padding raised to match), so
   the scene's lowest elements — the SPILL phone and the Caveat note
   "real screens — demonstration data" — land on the board's top edge.
   The hero's action buttons straddle the same edge on the left. The
   board begins before the hero has quite finished, which is what
   makes it a hand-off rather than a boundary.
3. **A verbal hinge.** Study 3's Caveat pointer — "three products,
   each running today ↓" — sits on the seam at the board's top-left.
   It takes the hero's claim and points at the evidence pinned below.
4. **A mobile variant of the same join.** There is no room for the
   overlap at 390px, so the hinge alone carries it: the pointer sits
   in open paper between the exhibit and the board, wrapped to two
   lines. The scene's circle moves to the exhibit's top corner (see
   fixes).

## Screen allocation — no screen twice

The round's repetition fault (Connect's admin home in both hero and
showcase) is solved by allocating every product three different
screens, one per beat — glimpse, board, detail:

| Beat | Connect | Public | SPILL |
|---|---|---|---|
| Hero scene | admin home (main exhibit) | homepage hero (circle) | reply-writing screen (circle); Today (phone) |
| Board pins | training module (full screen) | a form | public homepage |
| Showcase panels | member directory detail | resources directory (banner cropped) | supporter-path detail |

## Critique pass — against Public's homepage, and what it changed

Public's rhythm is colour field → paper → colour → paper, with
layered, labelled objects doing the storytelling. Judged against it:

- **The joint held.** The hero→board transition is the strongest on
  the page: shared axis, shared ground, overlap, and a pointer. The
  page's remaining transitions (board → showcase → steps → plans) are
  Study 3's, unchanged, and they alternate contained and open the way
  Public alternates colour and paper — quieter, at the corporate
  volume the round set. The one full colour field is still the
  footer; that is a deliberate difference from Public, not a miss.
- **Fault found: the small circle still didn't read.** Study 1's
  circ2 was SPILL's public homepage at 8rem. It now carries the
  reply-writing screen — SPILL's most distinctive screen, pink band
  and step tracker — at 10.5rem. It reads.
- **Fault found: the Public circle cut the wordmark.** The crop now
  centres on Public's photo circles and "YOU" badge
  (`object-position: 75% 45%`) — the device Public itself uses —
  instead of slicing "BADGER SUPPORTS" in half.
- **Fault found: the board's Connect pin was a strip.** The training
  *detail* (1100×326) left an empty pocket under the pin while the
  other pins ran tall. The pin now carries the full training screen;
  the pins vary in height, as the Noticeboard device intends, but
  each is a substantial screen.
- **Fault found: the prototype banner.** The showcase's Public panel
  used the resources capture with its "Prototype for review" banner.
  Cropped off as a recorded derivative (`public-resources-clean.png`,
  the public-home-hero precedent) — a corporate page does not show a
  client a prototype banner.
- **Faults found on mobile.** The scene's circle sat over the main
  exhibit's caption, hiding its words, and the pulled-up board hid
  the seam note behind the exhibit entirely. Fixed: the circle moves
  to the exhibit's top corner, the pull-up is dropped on mobile, and
  the seam note becomes the hinge in flow (above).

**Remaining weaknesses, stated plainly.** The showcase's Connect
panel image (the directory detail) is mostly white space — accurate,
and the sparsest screen on the page. The board's pins still end at
different heights; that is the chosen device, but the pocket under
the Public pin is the board's quietest corner. And the combination
inherits Study 3's known limit: the craft device (pins, rotations)
still has to prove it reads "software company" at full-site scale —
that test belongs to the interior pages, which this study does not
touch.

## 4 December — the field, the calm, and the bottom half

Two further directions from Nicholas, applied together.

### Gather's own colour field (approved composition change)

The ratio audit's measured fault: viewport 1 was 83% empty paper and
every piece of visual mass in it was borrowed product imagery;
Public's first viewport is 59% its own red field and photography.
The hero now sits on a full red field of Gather's own — Badger red
(`palette-red-700`), ink-edged, on the wrap-wide axis, with the
Marquee scene re-staged inside it (below).

**The footer question, decided.** The old rule was "the footer is
the site's only red field." That rule is replaced, and the
replacement is recorded here so it is a decision, not drift: **red
bookends.** Gather's red opens the page (the hero field) and closes
it (the footer); between the bookends, full-strength red is spent
only on actions, pin heads, and the step discs, and the one mid-page
wash is a tint (red-100), not a field. Study 2's recorded fault —
three red masses testing "colourful but controlled" — is answered
structurally: its third mass was a tint band *ruled in full-strength
red*; this page's band carries no red rules, so the page has two red
fields and one wash, not three masses.

**Buttons on the field, solved deliberately.** The red pill cannot
sit on red. The hero actions are the kit's on-field pair: a
cream-filled primary (cream ground, red-900 text, dark ledge) and a
cream-outline secondary. Heading is white with the second phrase in
red-100; the lede is cream-50. Measured contrasts on red-700: white
≈ 7.0:1, cream-50 ≈ 6.8:1, red-100 ≈ 5.6:1 — all pass AA at these
sizes, and the axe run over the page reports no violations.

**The join still works, redesigned.** The board is pulled up over
the field's lower edge (−4rem into the field's 6rem bottom padding,
so nothing on the field is covered): cream-200 crossing red is the
transition, not a hard stop at the field's border. The seam note
moved to the head of the board, in flow, where it points at the pins
below it. On mobile there is still no overlap; the note is the
hinge, and the field itself fills the first screen.

**Re-measured (same method as the ratio audit).** Desktop viewport
1: the field's box is 1,376 × 795 at y=87 — **84% of the viewport's
area is Gather's own field geometrically**; pixel-class sampling
reads red 53.8% (was 4%), paper 38.1% (was 83% — what remains is the
white exhibit mats and the board's top edge, both inside the
composition), colour 1.1%, ink 2.2%. Public's comparable figure is
59% own-field-and-photo; Gather now sits in that register with its
own colour. Heading still 3 lines; board top at y=818, inside
viewport 1. Mobile: the field is ≈83% of the first viewport
geometrically; the mobile hero no longer completes inside one
viewport (1,119 px incl. header, vs 812 for the collapsed paper
hero) — the trade is recorded honestly: on mobile the first screen
is now the company's field and the start of its evidence, instead
of a complete small hero on empty paper.

### The calm

Nicholas: the top was "too overwhelming — things floating in weird
angles and directions." The scene is re-staged level: the main
exhibit unrotated, and the two circles and the phone on a shelf —
one flex row, bottoms aligned on a single baseline beneath the
exhibit. The tint blob is gone. Nothing in the hero is absolutely
positioned or rotated; the field carries the energy the angles were
supplying. (The board below keeps Study 3's pins and slight
rotations — that device is the board's, below the fold line, and
was not what the direction named.)

### The bottom half, designed

Nicholas: "the bottom half feels like it has been forgotten." The
audit had measured it: a 1,674 px run (42% of the page) with no
image and no colour field. The bottom half now runs a rhythm in the
same composition — showcase (white panel on paper) → **How on a
red-tint band**, its step numbers in filled red discs with ink edges
and ledges (the family's button construction spent on wayfinding)
→ **Plans panel with the Extended entry tinted** inside it, as the
kit treats that plan everywhere else → pay strip on paper →
**closing ask in a sunken cream-200 panel** that echoes the board's
material → red footer. Measured after: the tint band is 710 px of
mid-page colour; no stretch longer than ~660 px now lacks a colour
field, a tint, or a contained object (was 1,474 px of bare paper).
The page grew 3,618 → 4,188 px to pay for the field's padding, the
band, and the panels — recorded as the cost, accepted because the
alternative was the desert.

### Critique — is the field Gather's, or borrowed?

The honest risk is Study 2: same red, same company, two years of
"red field = Public" association in this project. Three things make
this field Gather's rather than Public's clothes. First, what is on
it: Public's field carries poster type and its own photography;
Gather's carries framed product exhibits on a shelf — the field is a
gallery wall for the work, and the work is the company's evidence,
presented in the shot-frame treatment the kit generalised. Second,
what is not on it: no badge, no product tags, no circle cluster
wearing a product's hero (Study 2's c1 fault is designed out — the
Public circle here is small, on the shelf, one exhibit among
equals). Third, how the page leaves it: the board crosses the
field's edge, so the field is the first movement of this page's own
composition, not a banner pasted on top. What remains borrowed is
the colour itself — unavoidably, and correctly: red-700 is the
company's action colour and its footer's colour, and a company does
not need a second red to own the first one. The residual weakness
is the mirror of the desktop's strength: at mobile width the field
is so complete that the board's arrival is delayed past the first
screen, and the seam note's hinge work is postponed with it.

## 4 December (later) — restraint, and fuller windows

Two directions from Nicholas on the field version: "the language is
too wordy, it needs to feel more restrained," and "some of the images
are such a small and limited window that it is not useful, it is
missing so much context — try again." Both applied; the composition
(field, shelf, board, tint band, bookends) is unchanged.

### Editorial pass — word counts, before → after

Visible copy counted per section (header and footer untouched):

| Section | Before | After |
|---|---|---|
| Hero | 58 | 53 |
| Board | 43 | 24 |
| Showcase | 167 | 91 |
| How it works | 139 | 113 |
| Plans | 95 | 75 |
| Pay strip | 32 | 25 |
| Closing ask | 31 | 28 |
| **Page total** | **641** | **485** |

How the cuts were made, not just where:

- **The showcase lost its second telling.** Each panel's bullet list
  repeated its paragraph almost word for word (sign-in, training,
  directory — twice each). The lists are gone; each panel is one
  sentence. That is most of the showcase's −76.
- **The showcase heading repeated the seam note.** "Three products,
  each one running today" sat a screen below the board's "three
  products, each running today ↓". The heading is now "The three
  products"; the claim lives once, in the hinge.
- **Captions follow the caption rule strictly** — product, what the
  screen shows, demonstration data, nothing more. "A training module.
  Completion is recorded as members finish." is now "A training
  module." The board's three Caveat pin labels ("the member
  intranet", "your public face", "written peer support") repeated
  the showcase headings and are removed.
- **Steps are one short line each.** Step 3 keeps the quote facts
  (fees stated in writing; nothing charged before acceptance);
  step 1 keeps "a conversation, not a contract".
- **Plans say the difference once.** Standard is the base service;
  Extended is Standard plus chosen add-ons named in the quote. The
  add-on policy rationale ("the ones that create ongoing work, and
  only those") is cut — it explains; it does not distinguish. The
  terms line, previously printed under both plans, is printed once.
- **Decided wording is untouched:** the pricing line ("Pricing is
  confirmed in a written quote and invoice…"), register interest as
  a conversation and not a contract, and SPILL's "peer support —
  not therapy, and not a crisis service" all stand verbatim.

### Imagery pass — per-image verdicts

The test, applied to every image on the page: a first-time visitor
can say what product it is and what task the screen shows.

| Image | Before | Verdict |
|---|---|---|
| Hero main — Connect admin home | full screen, large | **Pass**, unchanged |
| Hero shelf — Public homepage | 10.5rem circular crop: a sliver of poster type and photo dots; the product unidentifiable | **Fail → replaced.** Now the full homepage hero (nav, poster type, photo circles, call to action) as a framed exhibit, 14.5rem wide. **Pass** |
| Hero shelf — SPILL reply screen | 10.5rem circular crop: a corner of a form, "SPILL-0018-1" and text lines, no context | **Fail → replaced.** Now the full reply screen (wordmark, assignment header, five-step tracker, response box) as a framed exhibit, 11.75rem wide. **Pass** |
| Hero shelf — SPILL Today phone | complete phone screen; TODAY heading and supporter path visible | **Pass**, unchanged |
| Board — Connect training | full screen | **Pass**, unchanged |
| Board — Public form | full screen | **Pass**, unchanged |
| Board — SPILL public homepage | full screen | **Pass**, unchanged |
| Showcase — Connect directory | a "detail" strip: page header, search box, and a collapsed "Who to Contact" fold — the directory itself below the crop and invisible | **Fail → replaced** with `connect-people-full.png`, a fuller crop of the same capture: navigation, People header, search, who to contact, and the staff directory with its member card. **Pass** |
| Showcase — Public resources | full directory page | **Pass**, unchanged |
| Showcase — SPILL supporter path | a complete panel: heading, six-step tracker, next step, training sessions | **Pass**, unchanged |

The two shelf exhibits keep the shelf: same row, same baseline,
widths set so the two full screens land at near-equal heights
(≈8.5rem). What changed is the window shape — a circle cut from a
wide screen is a fragment by construction, and no crop position
fixes that; a framed full screen is the kit's own exhibit treatment,
the same one the main exhibit already used. On mobile the two
exhibits sit side by side at half width; the poster type and the
assignment header still read. The tabs were exercised after the
change (Connect / Public / SPILL all switch; the SPILL panel's
verdict shot is in the render set).

Renders: `restraint-desktop-2026-12-04-1210.png`,
`restraint-hero-2026-12-04-1210.png`,
`restraint-mobile-2026-12-04-1210.png`,
`restraint-showcase-spill-2026-12-04-1210.png` in `review-shots/`
(Playwright, 1440×900 and 390×844, file URL).
