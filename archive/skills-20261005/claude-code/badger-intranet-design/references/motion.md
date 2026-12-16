# Motion — the rulings in full

The body carries the settled motions and the standing prohibition; everything below is the detail.

## Motion *(sign-in round, extended 2026-08-20)*

Everything animated is behind `@media (prefers-reduced-motion: reduce)`, and the reduced state is
checked as its own case, not assumed. Settled motions: the bookmark's single wave · the page
watermark's focus brighten · the card's 3px lift on hover or focus-within.

**Nothing loops on resting content; a loading indicator may loop while it is loading.** The
unscoped "nothing loops" was never true — `spin`, `shimmer`, `sk-sheen` and `evr-hl-breathe` all
ship `infinite`. Only the last was a defect: a 2.6s highlight on content at rest, inside the slow
oscillation band. Scoped 11 September 2026. **Write a prohibition so it can be grepped, then grep
it against the tree before believing it.**

### The wave is a named asset. Reuse it; do not invent a curve.

```css
--dur-wave: 1500ms;   --delay-wave: 450ms;
@keyframes wave {
  0% { transform: rotate(0); }    18% { transform: rotate(-9deg); }  38% { transform: rotate(7deg); }
 58% { transform: rotate(-5deg); } 78% { transform: rotate(3deg); } 100% { transform: rotate(0); }
}
.bm-wave { transform-origin: 50% 8%; animation: wave var(--dur-wave) ease-in-out var(--delay-wave) 1; }
```

`transform-origin: 50% 8%` is load-bearing — it pivots near the wrist, which is what makes it
read as a wave rather than a wobble.

**This holds off the site as well.** On 2026-08-20 he asked, offhand, *"maybe some waves?"* for an
e-mail banner. Read as a request for decorative wave shapes it would have produced something
generic; grepping the stylesheet first found the wave already existed and belonged to the brand.
Both e-mail pictures now use these exact angles and this exact timing, and they move the way the
product moves. **Before animating anything for this organisation — a banner, a deck, a video —
grep the site's CSS for `@keyframes` and for `--dur-` / `--delay-` tokens.** A vague request for
motion is usually a request for the motion the product already has.

### Two rules that follow from it

- **A new motion either reuses a settled one or names, in the delivery, which one it could not
  use and why.**
- **Motion outside the browser still obeys the reduced-motion intent.** An image cannot read the
  user's preference, so the obligation moves into the design: it stops, it does not loop, and
  its resting state carries the whole message.

## Motion under the apple-design port *(ruled 8–12 September 2026)*

Stages, the ruling on all seventeen sections and every figure:
`docs/APPLE-DESIGN-PORT-PLAN-20260908.md`. Every rule below runs, demonstrated, in
`docs/APPLE-DESIGN-MOTION-BENCH.html`, which opens from disk. **Only Stage 0 has shipped.**

- **Feedback belongs on the press, not the release.** A pressed state responds on `pointerdown`,
  tracks the pointer while held, and cancels visibly when the finger leaves before release.
  `.card-lift` fires on `:hover` and `:focus-within` only, so on a phone the first thing a student
  sees is the page already changing.
- **Under reduced motion a press changes colour or opacity, never transform.** The site's own
  reasoning, written above `intranet.css:2011`: WCAG 2.3.3 covers motion triggered by interaction,
  a cross-fade sits outside its scope and a transform inside it, and removing press feedback
  altogether takes the one signal a touch user gets.
- **Springs replace a transition only where a finger touches** — a press, a drag, a dismissal.
  State one as **damping ratio** (1.0 settles flat, ~0.8 bounces) and **response** (seconds to
  target), never mass and stiffness. Bounce is earned by momentum: a flick may overshoot, a menu
  that faded in may not.
- **Every duration in a `transition:` is a token, and `gates/motion_tokens.mjs` (tier 2) enforces
  it** — the shorthand everywhere, `transition-duration` longhands too, exempting only the five
  reduced-motion kill switches, found by **brace depth** and matching `reduce` specifically,
  because four `prefers-reduced-motion: no-preference` blocks hold live transitions.
- **A duration maps by ROLE, never to the nearest number.** The token comments are the rule:
  `--dur-1` a hover or a colour change · `--dur-2` a state change with movement — a rotate, a knob
  sliding, a dot advancing, a tilt · `--dur-3` something opening or growing.
- **A modal task dims and steps its background back; a parallel panel does not.** A dialog pairs a
  scrim with a background pushed away and **materialises** — blur radius and scale animated
  together — rather than fading. A non-blocking panel uses translucency and offset, no scrim.
- **Glass is on the header and the edit pop-up only**, ruled 8 September; cards, page grounds and
  the dotted edges stay paper. Translucency obliges **`prefers-reduced-transparency`** and
  **`prefers-contrast`**, and both land before the glass does — neither appears in the tree today,
  correctly, because nothing is translucent yet.
- **Tracking is size-specific.** Large display type takes negative tracking and tighter leading;
  body copy stays at zero and at `--fs-4`. Weight, not size, marks rank on a card.
