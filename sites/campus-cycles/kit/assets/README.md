# assets — the kit's imagery system

The products' warmth is partly pictorial (CHARACTER.md): Public leads with photography, SPILL with its mascot, Connect with avatars and iconography. A kit that ships no imagery ships cold pages. This directory is the kit's own imagery, drawn in the family hand, vendored into sites by `builder/sync.mjs` like tokens and components.

## What is here

- **`icons.svg`** — a sprite of line icons (2px rounded-cap strokes in `currentColor`). Use with `<svg class="k-icon" aria-hidden="true"><use href="kit/assets/icons.svg#i-name"/></svg>`; size `.k-icon` in the consuming component (`width: 1.25em` is the house default). Icons are furniture, not decoration. House rule (all three products): an icon animation plays only on click, and a click plays only the single icon nearest it.
- **`illustrations/`** — flat scenes drawn for the kit: ink outlines (`#393737`-family), programme tints, no gradients. Each file carries its own `<title>`/`<desc>` and `role="img"`. Draw new ones to the same hand: 480×360 viewBox, 4px ink strokes, tint fills from the token palettes, one idea per scene.

## The rules

1. **No external hotlinks.** Every image a kit site shows is a file the site owns (vendored asset, or the site's own photograph). A page that phones home to a stock library is a finding.
2. **Photographs belong to sites, treatments belong to the kit.** Circular crops, panel frames, and gallery frames are component CSS (hero-media, gallery-grid). A site's own photographs drop into those treatments unchanged.
3. **Illustrations stand in honestly.** Where a demo or a young site has no photograph yet, a kit illustration is used *as* an illustration — never captioned as a photograph of real people or events.
4. **Alt text is content.** Meaningful images get real alt text (or their own `<title>`); decorative ones get `alt=""`. See each component's Accessibility duties.
