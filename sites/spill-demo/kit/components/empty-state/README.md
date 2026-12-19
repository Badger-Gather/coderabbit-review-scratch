# empty-state

**Purpose:** the designed view for a list, queue, or page that currently has nothing in it — what this place is, why it is empty, and the one action that fills it.

**Source:** SPILL's Case Queue empty state and Connect's Events empty state.

**Configuration:** copy via `data-edit-key`; the action uses buttons-links. An illustration may be added by the page, above the heading.

**States:** empty (the only state — when content exists, this component is not rendered).

**Accessibility duties:** the empty message is a heading + text in reading order, never an image alone; the action is a real link/button. WCAG 2.2: 1.1.1, 1.3.1.

**Do not:** render a blank area, a spinner that never resolves, or "No results" with no next step; show the empty state while data is still loading (that is the loading state of the owning component).
