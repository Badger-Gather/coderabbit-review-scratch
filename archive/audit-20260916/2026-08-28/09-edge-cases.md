# 09 — Edge cases, data integrity, failure and recovery

His §8 (integrity), §9 (adversarial-ordinary values), §16 (dependency failure). Driven against the real function (`logs/edge-probes-0846.txt`, `logs/matrix-0840.txt`, `logs/sec-probes-0842.txt`) and read where the rig cannot produce the state.

## 1. Adversarial-ordinary values (his §9)

The backend is unusually disciplined here — most attack values are already handled and there are calibrated suites (`p4_rosterdata` 44 assertions, `p2_accept` 27) proving it. What I drove and read:

| Value | Handling | Verdict |
|---|---|---|
| Empty / whitespace | `plain()`/`isBlank()` blank them; `EMPTY` sentinel set (`na`, `n/a`, `#n/a`, `#ref!`, error formulas) blanked on roster import (`fields.mjs:155`). | **KEEP** — this is where a spreadsheet's `#REF!` becoming a graduation term was stopped. |
| Very long | Per-field caps everywhere (120/200/400/2,000/6,000/20,000/24,000/260,000). **But `postShoutout` caps at 200 server / 400 client** (UX-CAP-1, driven) — the client lets 400 through and the server silently trims to 200. Overrides text truncates silently at 20,000 (documented, not reported — `content.mjs:2047`). | UX-CAP-1 |
| `&amp;` / entities | The known "rendered literally" class — the notice import re-escapes both directions (`content.mjs:857-862`); `esc()` is applied at render. Not re-reproduced. | Inspected |
| `=` / `+` / `-` / `@` / tab (CSV) | **DATA-005 (Confirmed):** no export prefix-escapes a formula cell; driven `funFact = "=1+2"` came back unescaped from `adminRosterExport`. Inbound: the notice import strips one Excel apostrophe and parses `=HYPERLINK(` out of the events sign-up column, so **inbound** is handled; **outbound is not**. | DATA-005 |
| `javascript:` / `data:` href | **SEC-007 (Confirmed):** an area card stores `javascript:` verbatim; other link writers refuse it via `normalizeWebUrl`. | SEC-007 |
| Malformed / far-future / leap dates | `isDate()` validates the calendar (2026-02-30 refused, driven by the suite); events reject a non-real date; the roster term parser keeps a bare term with no year rather than inventing one. | **KEEP** |
| Huge/negative/decimal numbers | `count`/`sortOrder`/hours are clamped or `Math.trunc`'d; the highlight cap is 3; `saveProgress` caps at 500. | KEEP |
| Emoji / RTL / zero-width | `tidy()` strips no-break/zero-width chars on import (`evfile.mjs:CELL_NBSP/GONE`); stored elsewhere and rendered through `esc()`. Not a break. | Inspected |
| Duplicate ids / records | events refuse a duplicate id by name across a file (`idProblems`); contacts/quiz mint or preserve ids; **event create with no id makes duplicates** (DATA-006). | DATA-006 |
| Two tabs editing the same thing | overrides/notice three-way merge; events `baseRev`. Different keys/events both land; same key/event conflicts and is returned. | **KEEP** |
| Refresh mid-wizard / close a dialog midway | the editor parks a draft per person+schema (`draftUserFn`); a route change closes open non-route-safe dialogs (`route()` top). Not driven end-to-end (owed — a Playwright wizard drive). | Inspected |
| Expired session mid-edit | the editor parks work under the person's draft key and offers it back (`signOut(expired)` → `EDIT_LAYER.park()`). | Inspected |
| Role changed mid-session | `adminSetTier`/import update open sessions immediately (driven via matrix; sessions' tier updated). | **KEEP** |
| Referenced person deleted/merged | merge re-points aliases and moves progress; a merged person can read as outstanding at the notice (DATA-003). | DATA-003 |
| Empty database | `adminTrainingMatrix` on a near-empty roster returned 7 people / 3 requirements with no crash (driven, `EMPTY`); the whole site is built so a never-written store is indistinguishable from a written one (nulls fall back to shipped files). | **KEEP** |
| Large dataset (50 vs 500) | Not driven at 500 (the rig roster is small); the heavy real screens are measured by DOM size instead (RESP-002): `#/admin/links` 2325 nodes. The linear-scaling assertion (10× input → ~10× cost) is **owed** as a controlled test. | RESP-002; owed |

## 2. Repeat and halfway (his §8) — for the six traced flows
Answered in `05` §3. The two that fail: **event create is not idempotent** (DATA-006 — a double-click makes two events, driven), and the roster import has **no transaction across its apply loop** (a crash mid-loop leaves the rows written so far — but re-running is a visible no-op, so it is recoverable, `REPEAT` driven).

## 3. Failure and recovery (his §16) — what a member sees when a dependency fails

| Failure | What the member sees | Finding |
|---|---|---|
| Authentication unavailable / DB down | the function throws → generic "Something went wrong. Try again."; the shell paints, `#view` shows the skeleton then `skelHonestFailure()` after `SKEL_GIVEUP` **12 s** with a real retry (measured value in the code, not driven). | Acceptable, but 12 s is a long spinner (`SKEL_GIVEUP`). |
| API times out / network drops | same skeleton→honest-failure path for a page's own data; a shared file that fails leaves its page thinner and does not dead-end (`route()`'s `owned` logic). | KEEP |
| A response is malformed | `api()` catches non-JSON; `pages/events.js` sets `S.error` and **never renders it** → shows the empty state (ERR-001, Confirmed). | ERR-001 |
| A record is missing/deleted | events "no longer on the site — reload"; person page "no roster account matches"; a `soon`/unknown module renders **Page Not Found** (not a spinner). | KEEP |
| Permission denied | a keyed sentence per tier (matrix), HTTP 200 `ok:false`. | KEEP |
| An asset/image unavailable | the profile pill/photo `onerror` swaps to initials once (`youPill`); a dead Drive link degrades to a letter. | **KEEP** |
| Partial data | boot's stamp-conditional composition sends only changed datasets; a client that cached an empty set is told `null` not "changed". | KEEP |
| Stale client state | the 10-minute wall-notes cache; `hydrateReqs()` refills training rows; `boot` stamps. | KEEP |
| The server throws | one generic sentence; **no request id**, `console.error` only (ERR-002) — an operator cannot tie a director's "it broke" to a server line. There is **no global `onerror`/`unhandledrejection`** in any shipped script (ERR-002), and `ui/router.js` dispatches a `bsi:route-error` event nothing listens for. | ERR-002 |

**The bar (his §16):** understandable guidance, never a blank screen, an endless spinner, a raw exception, a silent failure or a misleading success. The site clears it **except**: ERR-001 (events failure looks like an empty list — a silent failure), the 12 s `SKEL_GIVEUP` (a long spinner), and ERR-002 (no operator-side error visibility). SPILL-1 is a **misleading absence** — the Response Coordinator's desk 500s and shows the generic error where the desk should be.

## Register rows
DATA-005, DATA-006, DATA-003, DATA-008, UX-CAP-1, ERR-001, ERR-002, SEC-007, SPILL-1, RESP-002. KEEP list: the sentinel-value handling, the calendar validation, the merge/orphan handling, the empty-database equivalence, the draft parking, the immediate role-change, the image `onerror` fallback. Owed (unresolved): a 500-item linearity test, an end-to-end wizard interrupt/refresh drive.
