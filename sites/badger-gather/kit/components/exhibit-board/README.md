# exhibit-board

**Purpose:** the evidence movement of a page — a sunken board of pinned exhibits that follows a hero-field, crosses its lower edge, and shows the screens the hero claimed, each one a screen the hero did not show.

**Source:** Study 3 (The Noticeboard) of the Badger Gather homepage round, chosen by Nicholas 3 Dec 2026 with Study 1's hero; the combination's join was designed and measured in study-final (COMBINED.md, RATIO-AUDIT.md). Admitted because no existing component composes exhibits as a group on a sunken ground: programme-panels grids identical cards, and a section of loose shot-frames has no board, no seam, and no hand-off.

**Configuration:** a `.k-board-wrap` (the pull-up and the wide axis) holding one `.k-board`: a `.k-board__note` at its head, then two to four exhibits as shot-frames carrying `.k-pin` and one rotation modifier (`--l`, `--r`, `--m`). Columns balance: choose exhibit crops whose heights land within roughly a 1.25 ratio of each other. On pages with no hero-field above, the wrap's negative margin is removed by the page (the board then sits on the paper as its own movement).

**States:** desktop pulled up over the field · mobile in flow (no pull-up; the note is the hinge) · exhibits stacked in one column.

**Accessibility duties:** the board is a grouping, not an interactive object — exhibits keep shot-frame's duties (alt text, real captions, product named in words). The note is plain text; its arrow is decorative punctuation inside a text line, never the only wayfinding. Rotations are small and never applied to text the visitor must read at length — captions stay inside their frames, which rotate as objects, as they do in the products' own craft.

**Content:** the note is one short line in the site's hand that takes the hero's claim and points at the evidence — it is a hinge, not a heading, and it never repeats the showcase heading below. Captions follow the shot-frame rule: product, what the screen shows, data status — nothing more (restraint pass, 4 Dec 2026).

**Do not:** repeat a screen the hero showed; pin more than four exhibits (a wall of evidence is a gallery — use gallery-grid); let one exhibit tower over the others; use the board as a generic container for text sections.
