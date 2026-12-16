# 18 — Recommended minimum regression suite

His §19. Each test names the workflow it protects, the layer it belongs in, the assertion, and **how to calibrate it against a deliberate break** (a test that has never failed for a real reason is not an asset). Layers: **A** integration (real handler + fresh local DB — the strong existing layer) · **B** thin browser persona journey (folded preview or local rig) · **U** unit · **D** database constraint · **C** production canary.

| # | Protects | Layer | Assertion | Calibrate by breaking |
|---|---|---|---|---|
| 1 | Sign-in / lockout | A | correct password → session; 5 wrong at an address → locked 15 min; a non-US country → refused | flip the geo comparison; remove the lockout count → the case fails |
| 2 | **US-only on `resume`** (AUTH-002 gap) | A | a remembered token from a non-US context → refused | today this **passes wrongly** — write it red, then the fix makes it green |
| 3 | Session end | A | sign-out and password-change delete the session; a reused cookie → `auth` | skip the `DELETE FROM sessions` → the reused cookie succeeds |
| 4 | Deactivation | A | a deactivated account's still-valid cookie → `auth` on every non-public action | remove `p.active` from `readSession` → the cookie works |
| 5 | **Permission matrix** (TEST-001) | A | every action × {anon, member, grantee, director, areadir, super, deactivated} → the expected tier verdict (`scripts/matrix.mjs` is the prototype) | change one action's tier → its row moves; the test names it |
| 6 | Last-super guard | A | demoting/deactivating/importing away the last super → refused on all three writers | remove `wouldEmptySuper` from one writer → that path empties the tier |
| 7 | **Reset-code target + expiry** (AUTH-001) | A | a director resetting a super → refused; an expired reset code → refused | today the director-on-director path **passes** and expiry does not exist — write both red, fix, green |
| 8 | Roster import | A | good row creates; refused row rejected; unknown column named; blank preserves; re-upload is a visible no-op; a formula cell round-trips prefix-escaped (DATA-005) | drop the "leave alone" state → a re-upload reads as 40 updates; drop the escape → the formula cell exports raw |
| 9 | Notice gate | A | outstanding refuses everything but the three allow-listed; agree clears; **a merged person is not stuck** (DATA-003) | add a non-allow-listed action to `PRE_ACCEPTANCE_OK` → the gate leaks (this is the file's own calibration case); remove the alias join → the merged person stays outstanding |
| 10 | **spillDesk works** (SPILL-1 regression) | A | a Response Coordinator → `ok` with links | revert `personRow`→`personOf` → 500 |
| 11 | Overrides round-trip + **styles typed** (DATA-001) | A | save text/link/**style-object** → `overrides` returns them unchanged; a style is an object, not `"[object Object]"` | `String(raw)` over a style → the object stringifies (DBGIT-2's own calibration) |
| 12 | **Area-card URL guard** (SEC-007) | A/D | a `javascript:` card url → refused/normalised at store and at render | drop the guard → the scheme stores verbatim |
| 13 | Event create idempotency (DATA-006) | A | a repeated create with the same idempotency key → one event | remove the key → two events (as driven this run) |
| 14 | Every export's columns + escape | A | each CSV has the expected columns and prefix-escapes a formula cell | drop a column → a round-trip loses a field silently (the `p13_rosterexport` lesson) |
| 15 | Training completion is derived, not spoofable | A | `completeRequirement` on a module not walked → refused; `completeFrom` requirements from a signature only | make the module guard read `viaModule` from the body → a tick banks unwalked (T0's own reproduction) |
| 16 | A member completes training | B | tick a module's items → the ring drops and the badge clears; assert on **storage**, not the screen | assert on the screen instead → passes on a build that loses the data (the roundtrip lesson) |
| 17 | A director publishes an event | B | the event appears in the list; a double-click makes one, not two (DATA-006) | — |
| 18 | A director edits a page | B | a saved override survives a reload on the **published** path (not just the fold) | edit the fold only → the published path diverges (the fold-generosity trap) |
| 19 | The Concerns form + the finder | B | the form submits its options; the finder returns known results (precision@3 already 0.842) | — |
| 20 | Term/phone/slot/payroll parsers | U | the seven graduation spellings → one; a Workday number in the slot column → refiled | already `p4_rosterdata`; add a `languages`-as-string row (the census lesson) |
| 21 | The three-way merges | U | two edits to different keys both land; same key conflicts and returns both | — |
| 22 | The CSV quoter | U | a cell with `,"`newline is quoted; a cell starting `= + - @ \t` is prefix-escaped (DATA-005) | remove the escape → the injection case fails |
| 23 | Schema invariants | D | `UNIQUE`, `NOT NULL`, `CHECK (tier/kind/iterations)`, foreign keys, append-only triggers **all present** | drop a constraint → a dozen negative tests it replaces go red |
| 24 | Production canary (none today) | C | 200 with a known string; a synthetic sign-in; one read; **one privileged action on an ordinary session → a refusal**; zero critical a11y on the public legal page | point the privileged check at a member session that should be allowed → the canary flips |
| 25 | Accessibility floor | B | one `h1` per route (A11Y-002); every icon-only control has a name (A11Y-004); the events-time contrast ≥ 4.5:1 (A11Y-001); focus not obscured (A11Y-005) | remove an `aria-label` → the icon-name case fails |

## What to keep, merge, calibrate, delete (his §19, from `12`)
- **Keep:** the fourteen fresh-database suites, `render`, `security`, `portready`, the constraint/append-only tests, the calibrated calibrations.
- **Add:** #2, #5, #7, #10, #12, #13, #24 (the gaps this audit found) and calibrate #15/#16/#18 against their documented reproductions.
- **Merge/calibrate:** `ux3`, `editing`, `p9_importtidy` (uncalibrated) — calibrate or state green-by-assumption.
- **Delete/repoint:** the stale `roundtrip`/`editing`/`cal_inplace`/`cal_rules` anchors (TEST-002); make `cal_roundtrip`/`cal_rules` SIGKILL-safe (TEST-003).

Every test above has a break that makes it fail; none is a mirror assertion (an expectation computed by the code under test), following `docs/CHECKS.md`'s three rules.
