# The Org Chart — a guide for whoever maintains it

People › Who to contact has two buttons, **Org Chart** and **Organizational Design**. They open separate pages at
`#/org-chart` and `#/org-chart/design`, with a switch between the views. Back returns to the People, profile or Admin
page that opened them. There is no enlarged popup mode. This guide covers the chart built under ORG-1 to ORG-8 and
its later amendments.

## Where everything comes from

| What | Where it lives | Who changes it |
|---|---|---|
| People: names, photos, titles, directorates, role levels | The roster (Admin › People, Import Roster) | Directors, as now |
| His reporting rules, the positions kept when empty, the slide | `repo/modules/org-design.json` (shipped), read by the server through `netlify/lib/builtin-org.mjs` | A developer, then `node netlify/lib/derive-builtin-org.mjs` |
| Each directorate's Director, exceptions, extra positions, advisors and partners, confirmed boxes | Stored over the shipped file (`org_config`) | Super admins, in Admin › People › Org Chart |

Nobody is copied into the chart. It is worked out from the roster every time a view opens, so a new title, a photo or
a departure shows on the next open with nothing to edit.

## Maintaining the structure in Admin

Admin › People › Org Chart is for super admins. Use Find and the task filter to locate a decision, directorate,
exception, coordination link, retained position, external partner or design confirmation. Summary rows and task
actions open focused editors; Open the Org Chart and Organizational Design keep their separate destinations.

Cancel, Escape, the backdrop and navigation keep unfinished editor and Setup answers in this tab while the same
session remains signed in. They are not saved to browser storage or the server. Use the task's save action or the
wizard's Finish to apply them. Discard and Reload replaces that editor's unfinished values with current saved values;
Discard Setup Changes does the same for Setup. Signing out discards unfinished structure changes after confirmation.

A dirty draft keeps its opening version. If the saved structure changes, its save can be refused while the unfinished
values remain available to review. Discard and reload before making a new change against current settings. Immediate
Remove, Reset and Stop Keeping It actions retain their existing effects; editing structure never changes roster roles.


## Role turnover

When somebody leaves, deactivate them on the roster. Their position stays on the chart if it is a position kept when
empty, and shows **Vacant** with its lines intact. When the successor arrives with the same internal title, they take
the position and its lines automatically.

An exception made "for one holder only" stops applying when the holder changes, and Needs a Decision says so. Set it
again for the new holder, or Reset it.

## Vacancies

Only positions kept when empty can be vacant. They are listed in Admin › People › Org Chart, where you can add a
position (title and directorate) or stop keeping one. A vacancy never moves anybody's reports.

If the roster cannot be read at all, the chart says **Personnel data unavailable** and calls nobody vacant. Nothing
in the configuration changes.

## Where someone reports

His rules apply first, in this order:

1. The Associate Director of SPILL reports to the Managing Director.
2. Other SPILL staff report to the Associate Director of SPILL.
3. Lead Peer Facilitators report to the Director of Development.
4. Every director, the Managing Director included, reports to the Executive Director.
5. Associate Directors (outside SPILL) report to their directorate's Director.
6. Coordinators report to their directorate's Director.
7. Volunteers in a directorate report to that directorate's Director.
8. General volunteers report to the Managing Director.

The rules never guess. When a directorate has more than one Director, choose which is "its Director" under **Each
Directorate's Director**; until then its people wait in "Not yet placed on the chart". When two of the first three rules
disagree, or no rule covers a title, the person is flagged under **Needs a Decision**. **Decide** there sets an
exception for that position.

## Who counts as SPILL

His rule 2 places "other SPILL staff" under the Associate Director of SPILL. Somebody counts as SPILL by their
directorate, their title, or — when their only other place would be "general volunteer" — the SPILL role on the roster
(the same role the site reads everywhere else). A SPILL role held beside a director's or a coordinator's post does not
move that person: their line stays with their post. (AM7-9, 5 October 2026.)

## Teams and coordination — what is not reporting is never a line, with one exception

**The chart draws reporting as solid lines.** Every connector is a right angle measured from where the cards land —
down from a parent's bottom edge, along a bus, down into each card's top edge; a stacked branch hangs from a spine just
inside its parent's left edge. They are redrawn after every branch opened or closed, zoom, full screen and resize.
(Amendment 10, AM10-2.)

**The top row reads, left to right: the Managing Director, the Executive Director, its associate directors** (his
messages of 8 and 9 October 2026). On a wide screen with the Executive Director open, the Managing Director stands on
the left of that card with its own people below it, joined to its left edge; the associate directors stand on its
right at every width, joined to its right edge. All of them still report to the Executive Director. A narrow screen
keeps the outline. Presentation only, as AM7-8 was (which had the associate directors on the left).

**One line that is not reporting is drawn, at his request:** a red dashed line from the Managing Director to each
director of the Engagement directorate, named in the legend (default wording "also reports to"), in the list under each
of those directors, and in both Details panels. It amends AM10-4 for this one relationship. (ORG-CHART, 8 October 2026.)

A directorate can be drawn as a **team** around a principal director (`teams` in `repo/modules/org-design.json`;
Wellness & Support around the Director of Advancement; Admin › Org Chart › Each Directorate's Director, or the setup
wizard). Since 8 October 2026 a team is no chip on a card and no entry in the legend (his request); the Details panel and
the list still say "Works with …, as a team". Nobody's reporting changes. A typed second line is a chip ("Also reports
to …"), and so is coordination. Chips show for the chosen card and its counterparts, or everywhere with Show All
Relationships. (AM10-4.)

**Peer Facilitators sit beneath the leads they report to** (amendment 10, superseding how AM7-13 drew it). The links
between Lead Peer Facilitators and Peer Facilitators are many-to-many: a link exists when the two share a group time on
the roster ("Unassigned" or "Pending" is no time) or a maintainer added it. A facilitator — by role, not somebody more
senior who also facilitates — reports to the first of their leads and appears under every one, the same person each
time, each card naming the other leads ("Also reports to …"); the list says "Reports to A and B". A facilitator with
no link stays where the rules put them and is on the To Review list. An exception set for the position still wins.
Admin › Org Chart › Coordination shows every link and where it came from, Remove (a documented link stays removed),
Add a Link, and how many people have none yet. Links name people, so they are stored only in the live configuration,
never in the shipped file. (AM7-13, AM10-1, AM10-3.)

Three or more reports with the same title and nobody under them stack in one column under a small header ("Peer
Facilitator · 7"), so a director's branch fits a wide screen; on a narrow screen every branch stacks. (AM10-6.)

## External contacts

Advisors and University Health Services partners are added under **Advisors and Partners**: name, title, affiliation,
an approved photo address (https) and a contact. No intranet account is created. They sit beside the chart, outside
line management.

## Exceptions

An exception says where one position reports, for whoever holds it or for its present holder only. It can add a second
line, marked shared or secondary. A second line is never a second appointment. Every save checks that nobody reports
to themselves, that there is no loop and that the target exists. A save made after somebody else saved is refused
rather than written over.

**Return to automatic.** Reset on an exception stores "no exception" for that position, so an exception that ships
with the chart (AM7-11 and AM7-12 do) is turned off too, and stays off after a reload. A save is refused only for a
problem it brings — never for one already waiting under Needs a Decision — so a target position that empties never
locks the pane. An exception for a position nobody holds is dormant until somebody does.

## Setting it up step by step

**Set Up the Org Chart** — the ✨ at the end of Admin › Org Chart's top bar — walks the same settings this page edits,
one choice per step: the positions kept when empty and the directorates drawn as a team; his reporting defaults
(stated, not edited) and each directorate's Director; the coordination links; the exceptions; the design's boxes
confirmed. It opens on what is set now and only what differs is saved, so nothing already customized is lost. Its last
step lists what will be saved and what the chart will then show — asked of the save itself, with nothing written —
and Finish makes one save, one Change History row. Cancel saves nothing and keeps unfinished answers for this tab and
session; Discard Setup Changes reloads current saved settings. Advisors and Partners use their focused Admin editor.

A directorate with more than one Director can be **drawn as a team** around one of them (Each Directorate's
Director, and the wizard's first step). That is presentation: nobody reports to anybody because of it.

## Recovery

- **One setting wrong:** Reset that exception, or set that directorate's Director back to "Its only Director, when it
  has one". Nothing else moves.
- **Everything wrong:** go to Admin › Maintenance and restore an earlier restore point. The org chart's structure is
  part of every restore point; people are not, because they come from the roster.
- **Every change** is in Change History as "The org chart's structure", with what it was before.

## The Organizational Design

This is his slide of 12 March 2026, drawn from data. Its boxes come from `repo/modules/org-design.json`, with stored
customizations applied. Super admins use **Edit the Design** on its own page to edit boxes, review their changes and
save them. Confirmation remains separate metadata under Admin's **The Design's Boxes** and in Setup; unconfirmed boxes
do not display maintainer dots. Saving confirmed boxes sets the design's revision date to Chicago's current day.

"Crisis Intervention" is shown as "Crisis Response Referral", because Badger Supports is non-clinical. The final
wording is his to choose.
