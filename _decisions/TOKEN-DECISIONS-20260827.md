# The 219 refusals, grouped — eight decisions instead of two hundred and nineteen

27 August 2026. During the token fold the run found 219 hand-typed values with no token holding
exactly that value **in the same role**. It changed none of them, which was right: a nearest-but-
not-equal snap moves pixels, and that phase had to be invisible. Every one is still in the site,
working, today.

Below they are grouped by what the decision actually is. The full list, value by value with every
file and rule, is `_run/phaseC-refusals.md` on the refresh branch.

---

## 1 · Three values that are almost certainly mistakes — 11 sites

These are not design decisions. Nobody picks them on purpose.

- **`#000000`** on 8 sites — nearest --charcoal (#393737, ΔRGB 96)
- **`#123456`** on 2 sites — nearest --rsT-teal (#0b5e5b, ΔRGB 43)
- **`#999999`** on 1 site — nearest --rule-strong (#cdbba2, ΔRGB 63)

`#123456` is the colour people type when they need *a* colour. `#000000` and `#999999` are pure
black and a flat grey on a site whose ink is a warm charcoal — they are further from anything in
the system than any other colour in the list.

**The decision:** replace all three with the token nearest in role, or tell me they are deliberate.

## 2 · Nine colours that are already exactly a token — 13 sites

Each of these is byte-identical to a token that exists. The snapper refused them because the token
belongs to a different role — the colour is right, the name would be a lie. Using the name anyway
changes nothing on screen and makes a future repaint reach them.

- **`#ddeee1`** ×2 — identical to `--tone-green`
- **`#e1bf4b`** ×2 — identical to `--tint-sand-edge`
- **`#e8f2ec`** ×2 — identical to `--tile-add-tint`
- **`#fbecec`** ×2 — identical to `--own-exec-tint`
- **`#fadfda`** ×1 — identical to `--tone-rose`
- **`#fbecc0`** ×1 — identical to `--tone-yellow`
- **`#f5faf7`** ×1 — identical to `--status-ok-bg`
- **`#b7d8c4`** ×1 — identical to `--state-done-edge`
- **`#c6bce6`** ×1 — identical to `--tier-super-border`

**The decision:** for each, use the existing name and accept that the role reads oddly, or mint a
second name for the same value. I would use the existing name and note it.

## 3 · Text sizes within half a pixel of a token — 18 values, 54 sites

Snapping these is invisible: the largest move in the group is under one pixel, most are under half.
They are the single biggest reduction available and the safest.

- **`1rem`** ×16 — nearest --fs-5 (.96rem, 0.64px away)
- **`1.02rem`** ×5 — nearest --fs-6 (1.05rem, 0.48px away)
- **`12.5px`** ×5 — nearest --fs-2 (.78rem, 0.02px away)
- **`1.1rem`** ×4 — nearest --fs-h4 (1.0625rem, 0.6px away)
- **`1.2rem`** ×4 — nearest --fs-h3 (1.25rem, 0.8px away)
- **`1.6rem`** ×3 — nearest --fs-h2 (1.625rem, 0.4px away)
- **`1.3rem`** ×3 — nearest --fs-h3 (1.25rem, 0.8px away)
- **`1.08rem`** ×2 — nearest --fs-h4 (1.0625rem, 0.28px away)
- …and 10 more in the same band.

**The decision:** snap the lot, or hold the exact sizes. I would snap them.

## 4 · Text sizes one to three pixels out — 18 values, 46 sites

This is the judgement band. Three pixels is visible if you are looking at two headings side by side
and invisible if you are not.

**The decision:** snap them too, or leave them as named exceptions. This is the one group where I
would want you to look at a before-and-after picture first.

## 5 · Letter spacing has twelve values and one token — 43 sites

The whole site spaces its small-caps labels by hand, from `.01em` to `.12em`, and there is exactly
one token for it. This is not a set of exceptions; it is a family with no system.

- **`.04em`** ×10
- **`.05em`** ×9
- **`.06em`** ×9
- **`.02em`** ×5
- **`.01em`** ×2
- **`.08em`** ×2

**The decision:** three or four spacing tokens — tight, normal, caps, wide — and everything reads
one of them. Or accept twelve.

## 6 · Transparency has sixty-nine values and no tokens at all — 98 sites

Every faded colour on the site is typed out in full. Most are the same three inks — the warm
charcoal, a near-black, and white — at about twenty different strengths. There is no token for any
of them, so a change to how heavy the site's shadows and scrims feel means finding all 98.

**The decision:** a small set of strength tokens (say five: faintest, faint, medium, strong,
heaviest) that the inks are mixed with. This is the largest single win in the list and the most
work.

## 7 · Twenty-eight shadows, none used twice — 28 sites

Every shadow on the site is unique. Not one is reused. The system has three shadow tokens and
nothing outside the token file reads them.

**The decision:** fold them onto the three tokens plus perhaps two more (a focus ring and a
sticker lift), or accept twenty-eight.

## 8 · The rest — the genuine one-offs

What is left after the seven groups above is the tail: single colours a few steps from a token,
`inherit`, `0`, `100%%`, and one fluid heading size. Each is one site and none is wrong.

**The decision:** leave them, and let each become an exception with a name the day its screen is
next opened.

---

## If you want a shorter version of this page

Groups 1, 2 and 3 are free — nothing on screen moves and the count drops by about a third.
Groups 5, 6 and 7 are the real work and the real payoff. Group 4 is the only one that needs your
eye. Group 8 is a decision to do nothing.
