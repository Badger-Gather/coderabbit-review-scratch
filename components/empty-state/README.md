# empty-state

**Purpose:** the designed view for a list, queue, or page that currently has nothing in it — what this place is, why it is empty, and the one action that fills it.

**Source:** SPILL's Case Queue empty state and Connect's Events empty state.

**Configuration:** copy via `data-edit-key`; the action uses buttons-links. An illustration may be added by the page, above the heading.

**Contained, on product and operational surfaces (Nicholas, 4 December 2026).** An empty state renders **inside a card** — a bordered panel — never as bare text on the page ground. The same rule covers the standing state pages: Access Denied, "This Page Didn't Load", a setup-complete line — each shows its message inside a card. The component's own dashed boundary is that card; a page does not set the component loose on the background without it. (CHARACTER R6 carries the cross-reference; the ruling followed the Bug Reports empty state — "This text needs to be in a container" — and the containers sweep's borderless Case Queue and My Assignments states the same day.)

**States:** empty (the only state — when content exists, this component is not rendered).

**Accessibility duties:** the empty message is a heading + text in reading order, never an image alone; the action is a real link/button. WCAG 2.2: 1.1.1, 1.3.1.

**Do not:** render a blank area, a spinner that never resolves, or "No results" with no next step; show the empty state while data is still loading (that is the loading state of the owning component).
