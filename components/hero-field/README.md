# hero-field

**Purpose:** the opening of a page on the company's own colour field — the offer in words beside a scene of real exhibits, so the first screen is mostly the company's own identity and its work, not empty paper and borrowed imagery.

**Source:** the approved Badger Gather homepage (homepage-round study-final, approved 4 Dec 2026). Admitted because hero-panel put the offer in a contained panel on paper and hero-media led with one image; neither gives a page a colour field of its own in the first screen, and the measured fault of the paper-first opening was precise: 83% empty paper in viewport one, all visual mass borrowed (RATIO-AUDIT.md). The field is the fix, generalised: any kit site whose identity has a field colour can open on it.

**Configuration:** a `<section class="k-hero-field">` holding one `.k-hero-field__panel`: a `.k-hero-field__grid` of words (title with an optional tinted second phrase, lede, actions) and a `.k-hero-field__scene` (one main shot-frame exhibit, a `.k-hero-field__shelf` of further exhibits bottom-aligned on one baseline, an optional phone exhibit, a note naming the screens' status). Actions on the field use the buttons-links on-field variants (`k-btn--cream`, `k-btn--outline-cream`) — the action colour cannot sit on itself. A words-only field (no scene) is a configuration, not a variant: omit `.k-hero-field__scene` and the grid collapses in reading order.

**States:** desktop scene · mobile composed (words, exhibit, shelf row; the phone steps aside) · with exhibit-board following (the board pulls up over the field's bottom padding — the overlap zone is the field's own space-8 bottom padding, so nothing on the field is covered).

**Accessibility duties:** text on the field is the on-action colour and the tint, both AA against the action colour at these sizes in the corporate theme (measured in the study: ≈7.0:1 and ≈5.6:1 — re-measure when a theme changes the pair). Exhibits follow shot-frame's duties: real alt text, real captions, product named in words.

**Content:** the title is the offer, composed in at most three lines at desktop size; the lede is two sentences at most and claims nothing the exhibits do not show. The note under the scene states the screens' data status in the site's own hand (STYLE-GUIDE V1).

**Do not:** tilt, scatter, or float the exhibits (the calm is the design: one baseline, level frames); put a drawn mock-up or a decorative shape on the field; wear another product's hero as an exhibit (identity borrowing — the exhibit is a screen, framed, not a brand asset); add a second colour field of the same weight lower on the page (a page's fields are bookends, not wallpaper).

**Class names are namespaced for a reason:** this component's classes are all `k-hero-field__*`. An earlier draft used the bare `.k-field` family, which collided with schema-form's `.k-field` (the form-field wrapper) — every form field on a page with a hero painted itself the action colour (found by the corporate site's axe run, 2026-12-04). A component never takes a bare generic class name another component could plausibly own.
