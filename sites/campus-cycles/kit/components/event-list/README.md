# event-list

**Purpose:** a schedule grouped by day — rehearsals, sessions, drop-ins, deadlines — where each event is a row carrying its time, name, place, and a status pill that tells the reader what they can do.

**Source:** Public's "Drop In This Week" (date-grouped schedule with a Today marker, per-event Drop In status pill, presented "as a designed component, not a table dump" — comparative inventory). Generalised in refinement Pass 2.

**Configuration:** days are `.k-events__day` groups in date order; statuses are a small closed vocabulary per site (Drop in / Book ahead / Full / Cancelled), each a word in a pill, with `--open`/`--full` tints where the meaning is availability.

**States:** default · today marked · full · mobile wraps (time and status stay visible).

**Accessibility duties:** status is a word, never colour alone (WCAG 2.2: 1.4.1); the day heading groups its list semantically (1.3.1); times are text, written in the site's chosen format with the timezone named where readers may be remote (STYLE-GUIDE V7, decision R-04).

**Content:** event names are the event's real name; the place names the room, not just the building, where a reader could get lost. A cancelled event stays listed, marked Cancelled — a schedule that silently drops events teaches readers not to trust it.

**Do not:** render a schedule as a table; show past events as if upcoming; use the list for a single event (use a card).
