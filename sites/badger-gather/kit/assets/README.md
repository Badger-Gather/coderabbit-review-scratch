# assets — the kit's imagery system

The products' warmth is partly pictorial (CHARACTER.md): Public leads with photography, SPILL with its mascot, Connect with avatars and iconography. A kit that ships no imagery ships cold pages. This directory is the kit's own imagery, drawn in the family hand, vendored into sites by `builder/sync.mjs` like tokens and components.

## What is here

- **`icons.svg`** — a sprite of line icons (2px rounded-cap strokes in `currentColor`). Use with `<svg class="k-icon" aria-hidden="true"><use href="kit/assets/icons.svg#i-name"/></svg>`; size `.k-icon` in the consuming component (`width: 1.25em` is the house default). Icons are furniture, not decoration. House rule (all three products): an icon animation plays only on click, and a click plays only the single icon nearest it.
- **`illustrations/`** — flat scenes drawn for the kit. **RETIRED AS A DEFAULT (design-judgment pass, December 2026; docs/ANTI-PATTERNS.md AP-09).** Simplistic geometric illustration imposed one naive style on every organisation and read as placeholder. The files remain for the two demonstration sites built on them (union, harbour) and for SPILL-derived work where drawn artwork is the product's own identity; new sites do not receive them as their imagery, and `builder/init.mjs` no longer lists them as the default imagery offer. A site's imagery is chosen in its art-direction brief: photography, product screenshots, or commissioned artwork.
- **`icons-lucide/`** — the kit's functional icon library (Lucide, vendored SVG subset, ISC licence; see that folder's README and `research/ICON-EVALUATION.md`). Functional icons only — navigation, actions, status. The hand-drawn `icons.svg` sprite remains the three products' own character artwork.
- **`media/`** — real imagery with provenance: `media/products/` (sanitised screenshots of Connect, Public, SPILL for product demonstrations) and per-site photography folders (e.g. `media/choir/`), each with a MEDIA-RECORD.md giving source, licence, and attribution. No image enters `media/` without a record.

## The rules

1. **No external hotlinks.** Every image a kit site shows is a file the site owns (vendored asset, or the site's own photograph). A page that phones home to a stock library is a finding.
2. **Photographs belong to sites, treatments belong to the kit.** Circular crops, panel frames, and gallery frames are component CSS (hero-media, gallery-grid). A site's own photographs drop into those treatments unchanged.
3. **Imagery is honest about what it is.** A product demonstration shows the real interface (a sanitised screenshot) or is captioned as a diagram (AP-10). A photograph is a photograph, credited per its licence record. An illustration is never captioned as either.
4. **Alt text is content.** Meaningful images get real alt text (or their own `<title>`); decorative ones get `alt=""`. See each component's Accessibility duties.
