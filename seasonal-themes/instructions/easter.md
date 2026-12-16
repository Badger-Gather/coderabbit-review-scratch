# Easter / early spring

**Status: not started.**

**Presented name: "Spring".** Not "Easter" — the word is the problem, not the eggs, and §5 says why.
Not "Early spring" either: **March holds early spring now** and April has to be a different theme.

**April is BLOSSOM. March is the THAW.** March is grey-brown, wet, first green, ice going out; April is
full colour, birds back, everything at once. The two are six weeks apart and share a season, so the
distinction is the specification: if April could run in March, it is the wrong April.

---

## 1 · Design intent

**The thaw.** In Wisconsin, spring is not a colour scheme, it is an *event*: the ice goes out, the
ground softens, the light comes back, and everything happens at once after months of nothing. That is a
better subject than pastel eggs and it is genuinely local.

Should feel: fresh, bright, slightly wet, hopeful without being twee.
Should not feel: childish, religious, or like a nursery.

The failure mode named in the brief — "designed primarily for children" — is real and specific to this
theme. Pastel plus rounded plus bunnies is a nursery. The fix is **botanical accuracy and restraint**:
real flowers drawn properly, in a limited palette, with the same ink line as every other theme.

## 2 · Palette

Soft spring greens, one clear yellow, a pale sky, cream, one violet. **Not a full pastel palette** —
pastel-everything is what makes this theme read as juvenile. Keep the site's paper ground doing most of
the work and use colour in a few saturated places. Same derivation rules; the six ownership hues stay
untouched.

## 3 · Visual vocabulary

| Object | Canonical view | What carries recognition | Failure mode |
|---|---|---|---|
| **Rabbit** | three-quarter or flat-on | **The ears, and essentially nothing else.** Two long parallel ovals, 1.2–1.5× head height, slight outward splay, bases **close together near the top of the skull**, each with a smaller concentric inner-ear shape in a warmer pink | Ears too short → cat or bear. Bases too far apart → donkey. **No inner-ear shape → horns.** Second cue worth having: the **cotton tail** as a white circle breaking the body outline. Face: a small inverted-triangle nose plus a short vertical to a split mouth — that "Y" is what says lagomorph |
| **Decorated egg** | flat-on | The **ovoid asymmetry** — one end genuinely narrower — plus **banded decoration following the curve**. Bands must curve; straight bands flatten it | A symmetric ellipse is a pebble |
| **Butterfly** | flat-on, wings open, exact bilateral symmetry | (1) **Four wings, not two** — larger rounded forewing, smaller hindwing, with a visible **notch** between them per side. (2) **Clubbed antennae** — long, thin, ending in a thickened tip | **Straight antennae with no terminal knob is a moth, not a butterfly.** Thin smooth body = butterfly; chubby furry body = moth. Both the four-wing notch and the antenna knobs are first to vanish at 40px — exaggerate both beyond realism |
| **Crocus / daffodil** | flat-on or slight three-quarter | Crocus: **six pointed tepals in a closed cup** rising straight from the ground with grass-like leaves. Daffodil: **six flat petals plus a protruding trumpet corona** — the trumpet is the whole recognition | A generic five-petal flower is neither. These two are worth drawing properly; they are the actual first flowers here |
| **Bud on a branch** | flat-on | The **swelling at the node** and a scale or two peeling back. Reuse the bare branch from late autumn and put buds on it — that is a nice link between two themes six months apart | A dot on a stick |
| **Grass** | along a bottom edge | **Varied blade heights and directions**, a few blades crossing. Evenness reads as a comb | — |
| **Petal** | flat-on | Asymmetric, one curved edge and one straighter, with a visible base point where it detached | A symmetric leaf shape |
| **Rain** | — | Short parallel strokes at a consistent slight angle, not vertical, varied lengths | Vertical lines read as a texture |

## 4 · Interactions

**Reuse:** everything.

- **arrival** — a rabbit peeks from behind a card and goes *(the `ghost` rise/settle/sink keyframe;
  the ears do all the work, so the reveal must clear them — this is exactly the trap Halloween's ghost
  fell into, and the arrivals-in-front decision already solves it)*
- **arrival** — an egg rolls out from under a card *(the `candy` drop-and-roll keyframe)*
- **arrival** — a flower blooms at a corner and closes *(scale + rotate on the `eyes` envelope)*
- **arrival** — two or three petals drift out and away *(the `leaves` keyframe)*
- **arrival** — a butterfly crosses a horizontal band *(the `bat` sideways traverse — same motion,
  different wing rhythm: slower, with a pause at the top of each beat)*
- **flash** — something already on the page catches the light

**Ambient** — a bright, high, cool wash rather than Halloween's low warm one. Optionally a slow drift of
two or three petals, behind the pause control, at the fog's tempo.

**The optional hunt.** The brief asks for a lightweight hidden-object hunt, and the constraints it gives
are the right ones: **a small number of hidden objects; participation optional; nothing gated; no data
collected; progress lightweight; trivially resettable and removable.** Add three of this project's own:

- **It is shared infrastructure, not Easter's.** St Patrick's wants a hidden four-leaf clover. Build the
  mechanism once with a per-theme object pool, exactly as the surprise system works.
- **Progress is a count in `localStorage` and nothing else.** No server, no member record, no
  behavioural tracking — CLAUDE.md rule 5 forbids writing a flag when something is merely *shown*, and
  a hunt records only what somebody *did*.
- **A found object must never be a control**, must stay `pointer-events: none` for hit-testing purposes
  that matter, and finding one must not change the page's layout. The safest implementation is a hover
  or click on a decorative node in the fore host that swaps its own class — no navigation, no dialog, no
  toast.

## 5 · Do not build

**No crosses, empty tombs, "He is risen", or lilies in a liturgical arrangement.** Under the UW System
General Counsel guidance summarised in `README.md`, an overtly religious symbol on a public campus needs
pluralistic context; a cross is unambiguously in that category.

**Do not name the feature "Easter".** The word is the problem, not the objects. Note the useful
ambiguity in the project's favour: *"Easter egg" is a standard software term* for a hidden feature and
carries essentially no religious reading in a UI context — so a hidden delight described internally as
an Easter egg is fine, while a spring-themed hunt *branded* Easter is not.

**Do not repeat the "eggs and rabbits are pagan, therefore secular" claim.** It is contested. The
popular story rests on Jacob Grimm's 1835 inference from a single passing mention by Bede (c. 731 CE);
the Smithsonian frames recent archaeology as *appearing to* confirm rather than settling it, and other
scholars argue both symbols have traceable *Christian* pathways — hares via medieval Marian iconography,
eggs because they were forbidden during Lent and became symbols of gratitude when it ended. **Eggs and
rabbits are ambiguous, not reliably neutral.** They are still far safer than a cross. Plain botanical
spring is cleaner than either.

**Also do not build:** a full pastel repaint; baskets as a primary motif; anything that reads as a
children's product; a hunt that gates functionality, collects data, or cannot be turned off.

**Timing, checked.** 2026: Easter Sunday 5 April; Passover 1–8/9 April — **they overlap**; Ramadan has
ended (19 March). 2027: Easter 28 March, Orthodox Pascha 2 May — a five-week split worth knowing about
if there are Orthodox volunteers; Passover 21–28 April, no overlap; Ramadan 7 February – 9 March, which
lands on Valentine's instead. **The "everything collides in spring" assumption is year-dependent**, and
this is another argument for the theme being about spring rather than about a date.

## 6 · Accessibility and performance

Shared. Two theme-specific items:

- **The hunt must be invisible to assistive technology unless it is functional.** Hosts are
  `aria-hidden`; a hidden object is decoration. A screen reader must not announce "egg".
- **Petal drift is the same WCAG 2.2.2 case as snow and leaves** — over five seconds, parallel with
  content, therefore behind the pause control, and never beneath body copy.

## 7 · Testing

Standard matrix, plus: the hunt resets cleanly and leaves no `localStorage` key when the theme is
switched off; no hidden object overlaps a control; every butterfly has clubbed antennae and four wings
(the two things that make it not a moth); the theme reads as spring, not as a nursery, to somebody who
has not been told what it is.

## 8 · Build status

| | |
|---|---|
| Status | **Not started** |
| Branch | — |
| Folder | `repo/assets/themes/easter/` (not created) |
| Research | Cultural, legal and timing research complete and recorded above |
| Visual direction | Proposed: the thaw; presented as *Early spring*. Not ruled on |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything |
| Shared added | The hidden-object system, if St Patrick's has not already built it |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | Shares a season with March, which took early spring on 6 September 2026. April must be blossom, not thaw — verified by asking whether it could run in March |
| Activate | `ACTIVE_THEME = "easter"` once built |
| Return to default | Set it back to `"default"` |
