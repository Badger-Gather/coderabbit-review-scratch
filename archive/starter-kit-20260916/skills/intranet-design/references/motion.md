# Motion — the rulings in full

The body carries the settled motions and the standing prohibition; everything below is the detail.
Every organisation-specific figure — the wave asset and its exact angles, the duration token names,
the gate that enforces them, the bench file, the dates — is in `profiles/<org>.md`.

## Contents

- [The reduced-motion contract](#the-reduced-motion-contract)
- [Nothing loops on resting content](#nothing-loops-on-resting-content)
- [The wave is a named asset](#the-wave-is-a-named-asset)
- [Two rules that follow from it](#two-rules-that-follow-from-it)
- [Press, springs and durations](#press-springs-and-durations)
- [Dialogs, glass and tracking](#dialogs-glass-and-tracking)

## The reduced-motion contract

Everything animated sits behind `@media (prefers-reduced-motion: reduce)`, and **the reduced state
is checked as its own case, not assumed.** Settled motions on an intranet of this shape: the
bookmark's single wave · the page watermark's focus brighten · the card's 3px lift on hover or
focus-within.

## Nothing loops on resting content

**Nothing loops on resting content; a loading indicator may loop while it is loading.**

An unscoped "nothing loops" is almost never true of a real tree — spinners, shimmers and skeleton
sheens all ship `infinite` legitimately. Only a loop on content at rest is the defect: a multi-second
highlight inside the slow-oscillation band, on a screen someone is trying to read.

**Write a prohibition so it can be grepped, then grep it against the tree before believing it.**
Either correct the tree or scope the rule, in the same read.

## The wave is a named asset

An organisation's signature motion is an asset like a colour. Reuse it; do not invent a curve.

```css
--dur-wave: 1500ms;   --delay-wave: 450ms;
@keyframes wave {
  0% { transform: rotate(0); }    18% { transform: rotate(-9deg); }  38% { transform: rotate(7deg); }
 58% { transform: rotate(-5deg); } 78% { transform: rotate(3deg); } 100% { transform: rotate(0); }
}
.bm-wave { transform-origin: 50% 8%; animation: wave var(--dur-wave) ease-in-out var(--delay-wave) 1; }
```

`transform-origin: 50% 8%` is load-bearing — it pivots near the wrist, which is what makes it read as
a wave rather than a wobble. (The angles above are one organisation's; the profile states whether
they are yours.)

**This holds off the site as well.** An offhand request for "maybe some waves" on an e-mail banner,
read as a request for decorative wave shapes, produces something generic; grepping the stylesheet
first finds the wave already exists and belongs to the brand. **Before animating anything for an
organisation — a banner, a deck, a video — grep the site's CSS for `@keyframes` and for duration and
delay tokens.** A vague request for motion is usually a request for the motion the product already has.

## Two rules that follow from it

- **A new motion either reuses a settled one or names, in the delivery, which one it could not use
  and why.**
- **Motion outside the browser still obeys the reduced-motion intent.** An image cannot read the
  user's preference, so the obligation moves into the design: it stops, it does not loop, and its
  resting state carries the whole message.

## Press, springs and durations

- **Feedback belongs on the press, not the release.** A pressed state responds on `pointerdown`,
  tracks the pointer while held, and cancels visibly when the finger leaves before release. A lift
  that fires on `:hover` and `:focus-within` only means that on a phone the first thing a student
  sees is the page already changing.
- **Under reduced motion a press changes colour or opacity, never transform.** WCAG 2.3.3 covers
  motion triggered by interaction; a cross-fade sits outside its scope and a transform inside it, and
  removing press feedback altogether takes away the one signal a touch user gets.
- **Springs replace a transition only where a finger touches** — a press, a drag, a dismissal. State
  one as **damping ratio** (1.0 settles flat, ~0.8 bounces) and **response** (seconds to target),
  never mass and stiffness. Bounce is earned by momentum: a flick may overshoot, a menu that faded in
  may not.
- **Every duration in a `transition:` is a token, and a gate enforces it** — the shorthand everywhere
  and `transition-duration` longhands too, exempting only the reduced-motion kill switches, found by
  **brace depth** and matching `reduce` specifically, because `prefers-reduced-motion: no-preference`
  blocks hold live transitions and must not be exempted with them.
- **A duration maps by ROLE, never to the nearest number.** The token comments are the rule: the
  shortest for a hover or a colour change · the middle one for a state change with movement, a rotate,
  a knob sliding, a dot advancing, a tilt · the longest for something opening or growing.

## Dialogs, glass and tracking

- **A modal task dims and steps its background back; a parallel panel does not.** A dialog pairs a
  scrim with a background pushed away and **materialises** — blur radius and scale animated together —
  rather than fading. A non-blocking panel uses translucency and offset, no scrim.
- **Glass is scoped to a named short list** — typically the header and the edit pop-up only; cards,
  page grounds and the dotted edges stay paper. Translucency obliges **`prefers-reduced-transparency`**
  and **`prefers-contrast`**, and both land before the glass does. Neither belongs in a tree with
  nothing translucent in it yet.
- **Tracking is size-specific.** Large display type takes negative tracking and tighter leading; body
  copy stays at zero and at the body size token. **Weight, not size, marks rank on a card.**
