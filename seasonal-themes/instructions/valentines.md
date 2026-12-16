# Valentine's Day / appreciation

**Status: not started.**

**Presented name: "Appreciation".** And the strong recommendation is to **decouple it from 14 February
entirely** and run it as an appreciation week for volunteers. §1.

---

## 1 · Design intent

**Thank the people who show up.** Badger Supports runs on volunteers doing emotionally demanding work.
The February slot is worth having *because* of that, and the version of it that serves the organisation
is appreciation, not romance. Romance is the least useful reading available and the only one with a
downside.

Should feel: warm, hand-made, specific, a little bit like getting a note in your pigeonhole.
Should not feel: romantic, saccharine, pink, or like an assumption about anybody's life.

**Settled 6 September 2026: it runs for the month of February and it is about volunteers.** Not a day,
not a week. That removes the entire §5 risk surface by itself — a month of February cannot be *about*
the 14th — and it turns the theme into what the organisation actually needs, which is a month in which
the people doing emotionally demanding work are visibly thanked. Everything in §5 still applies, because
14 February still happens inside it.

**A month changes the design.** Paper craft accumulating slowly reads better over four weeks than a
burst does: notes appearing on the board, a few more each week, is a shape a month can hold. A field of
floating hearts is not.

## 2 · Palette

Berry, coral, muted rose, lavender, cream, one restrained red. **Not a pink site.** The strongest
version of this theme is mostly cream and paper with colour used the way a stamp uses colour — small,
saturated, and only in a few places. Same derivation rules; the six ownership hues stay untouched.

## 3 · Visual vocabulary

The register is **paper craft**: cut, folded, stuck, written on. That is the thing this theme has that
none of the others do, and it is a natural fit for a site whose ground is already paper.

| Object | Canonical view | What carries recognition | Failure mode |
|---|---|---|---|
| **Heart** | flat-on | The **top cleft** (a concavity) and the **bottom point** (a vertex) — exactly the two feature types the recognition literature says carry identification. Keep the cleft deep enough to survive antialiasing; keep the bottom an actual point | A rounded bottom reads as a peach. A shallow cleft reads as a blob |
| **Envelope** | flat-on | The **flap V** — two diagonals meeting at the vertical centre. Aspect about 3:2 landscape. For an open state put the flap triangle **above** the top edge, do not just recolour it | A rectangle with a horizontal line is a card, not an envelope |
| **Heart + envelope together** | — | **Do not overlap them.** A heart *on* an envelope cancels both silhouettes. Put the heart at the flap junction as a seal, which preserves both outlines | — |
| **Folded note** | slight three-quarter | The **crease lines and one lifted corner**. Same construction as New Year's turning page | Flat = a document icon |
| **Conversation heart** | flat-on | The heart silhouette plus **short text in caps**, and the text must be real `<text>` or DOM nodes, **never baked into the path**, or a screen reader gets nothing | Text inside a heart at small size fails legibility and contrast before it fails anything else. Set a minimum size below which the shape renders blank |
| **Flower** | flat-on | **Five or six petals radiating from a visible centre disc**, petals wider than they are long. The centre is what says flower | Petals meeting at a point read as a star or a pinwheel |
| **Ribbon** | flat-on | The **two tails plus the loop crossing**. A bow's recognition is in the crossing point | A symmetric double-loop with no crossing is a butterfly |
| **Stamp** | flat-on | The **perforated edge** — and this site already draws perforations, so it is the site's own vocabulary bent | Without perforations it is a small picture |

**Conversation-heart wording, and this is the part with a rule.** Safe wording is **appreciative and
available**, never affectionate or desiring. A working set:

> `THANK YOU` · `YOU MATTER` · `NICE WORK` · `WE SEE YOU` · `GOOD SHIFT` · `TAKE A BREAK` · `ASK ME` ·
> `I'M HERE` · `YOU GOT THIS` · `PROUD OF YOU` · `HI` · `NICE` · `GO YOU`

The rules that make those safe: second-person **appreciative**, never second-person **desiring**; no
imperative directed at the body; nothing that presumes a relationship between sender and reader; nothing
that reads as pressure to perform. **Avoid `YOU'RE ENOUGH` and similar therapeutic affirmations** — in a
peer-support context, encouragement coming from the furniture reads as counselling from the furniture,
which is the one register this organisation should never accidentally adopt.

## 4 · Interactions

**Reuse:** everything.

- **arrival** — an envelope opens at a card's edge and a note slips out *(a two-part figure like
  Halloween's leaves; the wrapper carries the envelope, the child carries the note)*
- **arrival** — a small number of hearts float up and away from a card *(the `leaves` keyframe, retimed —
  three at different arcs and delays, never a stream)*
- **arrival** — a flower blooms at a corner and closes *(scale + rotate, the `eyes` open/close envelope)*
- **arrival** — a paper valentine drops out and settles *(the `candy` keyframe)*
- **flash** — a stamp or a seal already on the page brightens

**Ambient** — a warm wash, and a few paper textures at the page's edges. No floating hearts as weather.
A field of hearts is the single most saccharine thing this project could ship.

## 5 · Do not build

**No paired figures, couple silhouettes, cupid, rings, or matchmaking of any kind.** No "find your
Valentine". No wording that presumes a partner.

- **10% of LGBTQ young people aged 13–24 identify as asexual or on the ace spectrum** (The Trevor
  Project, 2020, n > 40,000), and ace youth in that survey showed slightly elevated odds of generalised
  anxiety and major depressive disorder relative to other LGBTQ youth; 41% also identified as trans or
  nonbinary against 25% of the overall sample. In a volunteer cohort of any size, aro and ace people are
  present, and romance-default theming reads as an assumption about them.
- *Verification note: the widely repeated claim that Valentine's Day causes measurable distress in
  single people is asserted almost entirely by clinical practice blogs. I could not verify a robust
  study and it should not be cited.* The defensible argument is the prevalence figure above plus the
  ordinary fact that a peer-support intranet's users include people in bereavement, in breakups, and in
  abusive relationships.

**Do not use "Galentine's".** It originates in *Parks and Recreation* (S2, aired 11 February 2010) as
"ladies celebrating ladies" and is explicitly women-only in its conventional form. In a mixed-gender
volunteer organisation it excludes men and reads awkwardly for nonbinary volunteers. *"Palentine's"
exists colloquially as a gender-neutral variant but I found no reliable sourcing for it — do not present
it as an established tradition.*

**Banned conversation-heart text:** `BE MINE` · `KISS ME` · `MARRY ME` · `TRUE LOVE` · `HOT STUFF` ·
`XOXO` — anything desiring, anything possessive, anything about a body.

**Also do not build:** excessive pink; a heart-shaped cursor or pointer; hearts as weather; a
single-heart-with-arrow motif; anything that could be read as the organisation having feelings about a
member.

**Timing note.** In 2026, 14 February falls three days before Ramadan begins on 17 February. No direct
conflict, but if anything food-themed is ever considered for February, that is the window to check.

## 6 · Accessibility and performance

Shared. Two theme-specific items:

- **Conversation-heart text must be real text nodes.** Baking it into a path makes it invisible to a
  screen reader — and since the hosts are `aria-hidden`, the correct answer is that decorative text is
  *not announced at all* and that is deliberate. But it must still be text in the DOM, so that zoom and
  high-contrast modes render it as type rather than as a shape.
- **Set a minimum render size** below which the conversation heart draws blank rather than illegible.
  Text inside a small shape fails contrast before it fails anything else.

## 7 · Testing

Standard matrix, plus: every conversation-heart string checked against the §5 banned list by an
assertion, not by eye; no heart renders text below the minimum size; the theme reads as appreciation
rather than romance to somebody who has not been told what it is.

## 8 · Build status

| | |
|---|---|
| Status | **Not started** |
| Branch | — |
| Folder | `repo/assets/themes/valentines/` (not created) |
| Research | Cultural and inclusivity research complete and recorded above |
| Visual direction | Proposed: paper craft, appreciation not romance, presented as *Appreciation*. **Whether it runs on the 14th or as a week is Nicholas's call** |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything, including the two-part figure pattern the leaves established |
| Shared added | Possibly a minimum-render-size gate for figures carrying text — useful to any later theme that draws type |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | — |
| Activate | `ACTIVE_THEME = "valentines"` once built |
| Return to default | Set it back to `"default"` |
