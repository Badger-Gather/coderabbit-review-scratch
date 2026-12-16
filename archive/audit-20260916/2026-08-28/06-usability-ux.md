# 06 — Usability, terminology, and information architecture

His §10 (eleven personas), §11 (IA). Walked as a director against the folded preview (`scripts/walk.mjs`) and read every renderer; the member/employee views are read from the renderers and the directory payload (the fold signs in as one demo director, so member-only stumbles are inspected, not driven — noted).

## 1. The eleven personas — where each stumbles

| Persona (mapped to a principal) | Where they stumble | Register |
|---|---|---|
| Brand-new volunteer (member, first sign-in) | must-change prompt → agree-first notice → tour: a clean funnel. But the notice is the one blocking screen and it is only reachable on the rig; if it fails to paint, there is no way past. | (notice gate, `gapsOwned`) |
| Student employee day one (member, payroll fields, compliance) | Training page reads well (ring + path). The Concerns page renamed from "Report a Concern" to "Concerns" is clearer. | — |
| Returning student leader (director) | Admin side-cards are intuitive; the roster is rows. **The pencil says "Edit" and appears only for supers, but a director can still save overrides via the API** (AUTH-003) — the UI and the permission disagree. | AUTH-003 |
| Program lead in a hurry (director + events grant) | Events form/wizard is thorough; **the weekly view is reachable only by a chip and has dead controls** ("Edit Meeting" unwired, "Open Agendas" is `href="#"` toast) — a lead who clicks them gets nothing (L5). | (L5, `02`) |
| Director juggling directorates (director + area) | The area page editor is off (`AREA_OWN_CARDS = false`), so "get rid of the Edit Page" is honoured; the area's own cards edit in place. | — |
| Administrator / Super | Start of Year is six sheets download/fill/upload — a guide, not a wizard (clear). Restore points work. | — |
| Occasional visitor | The nav collapses to "More" on narrow; the sub-nav is scoped per area. Findable. | — |
| Phone user (390) | Every screen paints at 390/320 (walk); the heavy panes (links 2325 nodes) are the slow ones. | RESP-002 |
| Under time pressure | The finder, the one-request boot, the ring — fast paths exist. | — |
| Unfamiliar with the words | See terminology below — "directorate", "SPILL", "PSG", "Executive", "Restore Points", "Tidy" are institutional. | UX-TERM |
| SPILL Response Coordinator (member + spillRole) | **Their desk is broken** — `spillDesk` 500s, so the Coordinator sees "Something went wrong" where their links should be (SPILL-1). This is the persona the code gives a shape the site then fails. | SPILL-1 |

## 2. Institutional knowledge functioning as undocumented software (his §10)
Named workflows where a member must already know something the interface does not teach:
- **PSG slots** — a member's `psgSlot` ("M 7:00") is joined to a weekly group by a derived code; a member who does not know "PSG" or the slot scheme cannot tell which group is theirs.
- **The taxonomy words** — "directorate", "SPILL", "Executive" (an area whose stored id is `business`), "Tidy the Roster", "Restore Points" — these are the organisation's own vocabulary and the interface uses them without a gloss.
- **The compliance track's "Overview" appears twice** in its sub-nav and the previous-module button reads `Previous Module  : Overview` with a double space (`docs/WORK.md`) — a member navigating the track meets a duplicated label.
- **The Concerns funnel** relies on the member knowing they can report anonymously — the page says so, which is the right mitigation.

**UX-TERM (P3):** a terminology gloss (a one-line "what is a directorate?" on first use, or a help section that defines the six words) would remove the institutional-knowledge dependency for a new member. Low cost, real payoff.

## 3. Terminology consistency (his §10) — the same thing under two names
| Thing | Names found | Recommendation |
|---|---|---|
| Reporting | "Report a Concern" (registry `report.title`) vs "Concerns" (home strip, §7a) vs "Report" | Settle on "Concerns" (the 28 Aug change) everywhere. |
| The People page | "People" (nav) vs "People Finder" / "Need Finder" (admin pane `contacts`) vs "Who to reach out to" (edit-log label) | One name — "People" for the page, "People Finder" for the admin editor. |
| Area / directorate / team | "Directorate" (roster, UI) vs "area" (`profile.area`, code) vs "team" (events ownership) | Display "directorate" everywhere; `area`/`team` are internal ids and fine as such. |
| Sign-in log | "Sign-In Activity" / "Sign-ins" / "Sign-ins" | Minor; consistent enough. |
| Edit log | "Change History" (pane) vs "edit log" (code/docs) | "Change History" for members. |

Overall terminology is **more consistent than most** — the copy is deliberately curated (the `bss-intranet-copy` skill governs it) and `gates/coverage.mjs` keeps strings keyed. The gaps above are a handful, not systemic.

## 4. Information architecture (his §11)

- **Primary nav** (shell `NAV`): Home, Links, Resources, Events, People, Training, Admin(director). Account moved to the profile pill. Clean, six items + admin.
- **Duplicate destinations / buried functionality:**
  - `#/module/resources` redirects to `#/resources` (good — one finder).
  - The **weekly meetings view has no address** (chip-only, L3) — buried; and `#/events/weekly` dead-ends. Give it a real route or remove the chip's ambiguity.
  - `#/module/design-system`, `#/module/changelog` are hidden but reachable by URL; the changelog is member-searchable but member-unreadable (PRIV-002).
  - Four `status:"soon"` modules render **Page Not Found** — correct (no placeholder), but they are registry entries a member could reach by URL and find "not found".
- **Ambiguous categories / multi-purpose pages:** the admin `contacts` pane is "People Finder" but edits the member-facing "who to ask" contacts — one editor, two mental models (people vs needs). `#/module/legal` is ~20 screens holding privacy + terms + accessibility — a candidate to split into three routes with the jump list as the index.
- **Page-specific things that should be global services:** empty states, loading states, error states, confirmation dialogs, and search are **partly** centralised (the `components` layer has `emptyState`/`errorState`/`skeleton`/`toast`/`dialog`), but the legacy screens each build their own — so the same empty/error state is drawn two ways depending on which layer owns the page. Finishing the component migration makes these global (see `14`).

**IA map with recommended fate** is folded into `15-gap-analysis.md` (KEEP/REFACTOR/…). No page is recommended for deletion; the candidates to **combine** are the weekly view (into events with a real route), and to **split** is the legal module (three routes).

## Register rows
UX-TERM, UX-CAP-1 (`09`), SPILL-1, AUTH-003, PRIV-002, RESP-002; plus the L3/L5 weekly-view findings (`02`). KEEP: the curated copy, the scoped sub-nav, the profile pill, the Concerns funnel, the side-card admin.
