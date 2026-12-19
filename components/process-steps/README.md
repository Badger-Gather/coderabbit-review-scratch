# process-steps

**Purpose:** sequences, in three shapes — the path tracker (a horizontal stepper showing where a person stands: Done / Now / Pending) the timeline (a vertical sequence of dated or ordered steps for processes and histories), and numbered rows (rules and filled number discs, for a process explained to a reader who is not standing in it).

**Source:** SPILL's Today path tracker (Application → Activation, with Done/Now/Pending states as words) and its 7-step case wizard rail; Connect's training module player (progress visible two ways). Generalised in refinement Pass 2.

**Configuration:** tracker: three to six steps in an `ol.k-path`; the current step carries `aria-current="step"` and the `--now` class. Timeline: any number of `.k-timeline__item`s, each with a when, a title, and at most two sentences. Numbered rows: an `ol.k-numsteps` of `.k-numsteps__item`s, each a disc number, a title, and one line.

**States:** done (filled, tick) · now (action colour, ledged) · pending (outline) · mobile: the tracker turns vertical, the timeline is already vertical.

**Accessibility duties:** state is text ("Done", "Now", "Pending"), never colour alone (WCAG 2.2: 1.4.1); the list is an ordered list so sequence survives without CSS (1.3.1); the current step is programmatically current (4.1.3 pattern via `aria-current`).

**Content:** step names are short verb phrases in the reader's words; a step the reader does not control is still named by what happens, not by the internal process (STYLE-GUIDE V2 — name the actor where it matters, in the timeline body).

**Do not:** use the tracker for navigation between pages (it shows state, it is not a menu); show more than six tracker steps — split the process or use the timeline; mark a step Done that the system has not verified (STYLE-GUIDE V4).
