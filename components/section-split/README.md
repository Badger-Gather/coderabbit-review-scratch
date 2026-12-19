# section-split

**Purpose:** alternating text-and-image rows inside a contained section — the interior-page workhorse for explaining two to four ideas in sequence, each with its own picture and action.

**Source:** Public's programme pages (panel with fact rows and photography) and its homepage's alternating programme panels; generalised in refinement Pass 2.

**Configuration:** rows are `.k-split`; add `.k-split--flip` to alternate. Media is any `<img>` (photograph or kit illustration); the frame, edge, and ledge come from the component.

**States:** default · flipped · mobile stacked (image first, either direction).

**Accessibility duties:** one descriptive alt text per meaningful image; repeated decorative images take `alt=""` (WCAG 2.2: 1.1.1). Reading order is words-then-image in the DOM regardless of visual flip (1.3.2) — the flip is CSS order on the media only, and the heading still precedes its image in source.

**Content:** one idea per row, two or three sentences, one action (`language/STYLE-GUIDE.md` V3). If a row needs a fourth sentence, it needs its own page.

**Do not:** alternate more than four rows on one page; flip two rows the same way in a row; use the split for content with no meaningful image — use section-editorial.
