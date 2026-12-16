# Heuristics, charters and attack values

Read when designing what to test, running an exploratory session, or deciding whether something is
a bug. Everything here is generative — it produces test ideas, not a fixed list.

## Contents

- [1 · Coverage: SFDIPOT](#1-coverage-sfdipot)
- [2 · Is it a bug? FEW HICCUPPS](#2-is-it-a-bug-few-hiccupps)
- [3 · Test-idea generators — the card](#3-test-idea-generators-the-card)
- [4 · Formal techniques, and when each earns its keep](#4-formal-techniques-and-when-each-earns-its-keep)
- [5 · Attack values — use these verbatim as fixtures](#5-attack-values-use-these-verbatim-as-fixtures)
- [6 · The web-app edge cases that actually bite](#6-the-web-app-edge-cases-that-actually-bite)
- [7 · Permission testing](#7-permission-testing)
- [7b · The action × principal matrix](#7b-the-action-principal-matrix)
- [8 · Charters](#8-charters)
- [9 · Accessibility — the manual checks](#9-accessibility-the-manual-checks)

## 1 · Coverage: SFDIPOT

Walk the product's **elements** once, up front, and annually. Most teams find their holes in **T**
and **O**.

- **S**tructure — what it is made of: code, files, hardware, collateral, documentation
- **F**unction — what it does: calculations, time behaviour, security, transformations,
  startup/shutdown, error handling, feature interactions, testability aids
- **D**ata — what it processes: input/output, preset values, persistent state, sequences,
  cardinality, size, invalid and corrupted data, lifecycle
- **I**nterfaces — how it is reached: UI, system interfaces, APIs, import/export
- **P**latform — what it depends on: external hardware and software, resource consumption
- **O**perations — how it is used: user attributes, environments, common use, **disfavoured use
  (misuse)**, extreme use
- **T**ime — when things happen: input/output timing, speed, rate changes, **concurrency**

Quality criteria to score each against: capability · reliability · usability · charisma · security ·
scalability · performance · installability · compatibility · supportability · testability ·
maintainability · portability · localizability.

## 2 · Is it a bug? FEW HICCUPPS

Each letter is a consistency the product should hold. Use it when someone says *"this feels wrong
but I can't say why"* — it turns that into a filed bug in a minute.

- **F**amiliarity — consistent with patterns of *familiar problems* (we want it **in**consistent
  with these)
- **E**xplainability — you can articulately explain the behaviour
- **W**orld — consistent with things known about the world
- **H**istory — consistent with previous versions
- **I**mage — consistent with the organisation's reputation and image
- **C**omparable products — consistent with similar products
- **C**laims — consistent with what was said or documented
- **U**ser desires — consistent with what a reasonable user wants
- **P**roduct — internally consistent with comparable parts of itself
- **P**urpose — consistent with explicit and implicit intended uses
- **S**tatutes and standards — consistent with law and applicable standards

## 3 · Test-idea generators — the card

Five of these against any new form generate roughly twenty test ideas in five minutes. Keep it
where you can see it.

- **Goldilocks** — too big · too small · just right
- **CRUDSL** — create · read · update · delete · **search · list** (use the long form; list and
  search views are where scale bugs live)
- **Count** — 0 · 1 · many
- **Position** — beginning · middle · end
- **Selection** — some · none · all
- Also: variable analysis · touch points · boundaries · configurations · **interruptions** ·
  starvation · **multi-user** · flood · dependencies · constraints · input method · **sequences** ·
  sorting · state analysis · map making

## 4 · Formal techniques, and when each earns its keep

| Technique | Earns its keep |
|---|---|
| **Equivalence partitioning** | Every input field. It is why you do not need 200 tests per form |
| **Boundary value analysis** — 3-value (boundary + both neighbours) for anything security- or money-adjacent, 2-value elsewhere | Anything with a limit: lengths, counts, dates, percentages |
| **Decision tables** | Permission logic. Writing one will find an undecided cell |
| **Pairwise / combinatorial** (PICT, NIST ACTS — both free) | Configuration explosions: role × viewport × state. Cuts a 200-case matrix to ~15. The NIST interaction rule: failures are triggered by 1–6 variables, mostly one or two |
| **State-transition testing** | Session lifecycle, progress states. **The illegal transitions are where the bugs are** |
| **Error guessing** | Always — paired with the card above so it is not purely vibes |
| **Fuzzing with the Big List of Naughty Strings** (`minimaxir/blns`) | Once, thoroughly, on every field reaching the database or rendered back. Then keep as a regression fixture |

## 5 · Attack values — use these verbatim as fixtures

**Strings:** lengths 255, 256, 257, 1000, 1024, 2048+ · accented characters (àáâ) · CJK · emoji and
multi-codepoint grapheme clusters · RTL override characters · apostrophes and hyphens in names
(O'Brien, Nguyễn, Al-Rashid) · delimiters · leading and trailing whitespace · injection attempts.

**Numbers:** 0 · 32768 · 32769 · 65536 · 65537 · 2147483648 · 2147483649 · 4294967296 · 4294967297 ·
scientific notation · negatives · decimals · formatted (`1,234,567`).

**Files:** names over 255 chars · special characters · non-existent · write-protected · locked ·
corrupted · wrong extension for the content · a legitimate file at 100× the expected size.

**Time and date:** timeouts · timezone crossing · **leap day** · **Feb 29 in a non-leap year as
input** · format ambiguity (`06/05/2001` vs `6/5/2001`) · DST spring-forward gap · DST fall-back
repeat · the year-boundary of any annual reset · 31 December 23:59.

Timezone issues are **53.6 %** of published date/time defects and DST another **7.9 %**; **58.9 %**
arise from constructing the datetime object wrong, most often a naive datetime used incorrectly.
Store UTC, render in the local zone, never construct a naive datetime.

## 6 · The web-app edge cases that actually bite

**Automate these — they will happen:**

1. **Apostrophes and hyphens in names**, through upload, display, search and export. Breaks string
   building, CSV round-trips and slugs.
2. **Unicode and emoji.** The database copes; `.length` in the client does not.
3. **Length boundaries at every field.** A 10,000-character title is rejected with a message, never
   silently truncated and never a 500.
4. **Double-submit.** Non-developers double-click. Fire the same request twice concurrently, assert
   exactly one row. Fix with a unique constraint, not a disabled button.
5. **Concurrent edits.** Read as A and B, write as A, write as B, assert B is rejected. Lost-update
   is silent and permanent.
6. **Back-button after logout.** Capture the session cookie, log out, restore the cookie by hand,
   reload a protected page, assert nothing private appears. Test several protected pages, not one.
7. **Session expiry mid-form.** Assert either graceful re-auth preserving input, or an explicit
   warning. This is the single most infuriating real-world bug for non-technical users.

**Charter these rather than automate:**

8. **Offline and slow network.** Assert a real message, not an eternal spinner, and no data loss on
   a half-submitted form.
9. **Browser autofill.** The browser fills the form and the button stays disabled with the fields
   visibly full — because the app reads state from its own store rather than the DOM. Only a real
   browser dispatching native input events catches it.
10. **Password managers on credential screens**, overwriting the field you meant to change.

## 7 · Permission testing

| Technique | What it finds |
|---|---|
| **Vertical escalation** | A lower-privileged principal performing a higher-privileged function. Hold sessions for every role at once and replay privileged requests with each |
| **Horizontal escalation** | A principal reading a *same-level* peer's data. **The most likely real bug**, because tier checks pass while ownership checks are forgotten |
| **IDOR** | Object references taken from input without an ownership check. Needs **at least two accounts** owning different objects — one account cannot find it |
| **Forced browsing** | Restricted routes and actions requested directly, no session or a low one, bypassing the UI |
| **Parameter tampering** | Role-bearing fields modified: hidden inputs, token claims, cookie values, forwarding headers. If any tier decision derives from client-supplied data it is already broken |
| **Deny-by-default audit** | Read the router: does an unrecognised action fall through to *allow*? Call a nonexistent action and assert denial |

Also check specifically: mutating verbs (POST/PUT/DELETE) often go unchecked while GETs are covered
· CORS origins · session invalidation on logout.

## 7b · The action × principal matrix

The highest-value dimension and usually the weakest. **Every action × every principal, declared and
asserted**, table-driven, no browser, seconds to run. Principals must include two peers at the same level,
not just one of each rank. Each cell declares `allow`, `deny` or `allow-own-only`. Three things people skip:

- **`allow-own-only` with a foreign id must return 403/404.** Tier checks usually pass while ownership
  checks are forgotten. Peer-to-peer leakage is the likely real bug, not a junior user calling an admin
  action.
- **A new action with no matrix row fails the build.** Derive the action list from the router, never from a
  hand-maintained copy — a list that must be kept in step with another list is a defect class, not a design.
- **Assert the client-side simulator and the server agree, cell for cell.** A green gate against a mock
  proves the mock. Where a mock gates by position in a file rather than by a declared tier, assert that at
  the source — the UI cannot reach it.

**One UI assertion, labelled as such:** a member does not see admin navigation. That is a usability check,
not a security one, and naming it that way stops anyone mistaking it for coverage. **Hiding a control is
presentation; the server check is the gate.**

## 8 · Charters

Template: ***"Explore [target] with [resources] to discover [information]."***

Start broad (reconnaissance), then narrow. Timebox to 45–90 minutes. Record off-charter findings
separately — a high off-charter percentage means the charter was wrong, which is itself a finding.

Starters worth writing for almost any app:

- Explore the **privileged panel with a second privileged user's data present** to discover
  cross-account leakage.
- Explore **bulk import with pathological data** to discover encoding and length failures.
- Explore **any annual or scheduled reset with the clock at one minute before** to discover
  boundary failures.
- Explore **the whole product with the keyboard only** to discover unreachable and obscured stops.
- Explore **the product as a first-time user with no context** to discover where they stall.
- Explore **every error path deliberately** to discover what the messages reveal and whether the
  user can recover.
- Explore **the product on the slowest device and connection available** to discover what breaks.
- Explore **what the product looks like in DevTools** to discover what a curious member can read.

**Session sheet:** charter · areas covered · duration · rough split across **T**est design,
**B**ug investigation, **S**etup · on-charter vs opportunity percentage · bugs · issues (an obstacle
or concern, not a defect) · notes.

**Debrief with PROOF** — **P**ast (what happened) · **R**esults (what was achieved) ·
**O**bstacles (what got in the way) · **O**utlook (what is left) · **F**eelings (how the tester
feels about it). The last is not fluff: *"I felt rushed on the admin panel"* is a coverage signal.

## 9 · Accessibility — the manual checks

Automation caps at **57 %** of issue volume. These are the rest, and they need a person.

**Keyboard-only, ten minutes, every release:**

- Tab from the top to the bottom. Every interactive element reachable, focus always visible, order
  matches visual order.
- Nothing reachable that is not visible — no focus into hidden menus.
- Every dialog: focus moves in on open, is **trapped** inside, Esc closes it, focus returns to the
  trigger.
- A skip link exists and is the first tab stop.
- Everything doable with a mouse is doable with the keyboard, including drag interactions.
- Sticky chrome never covers the focused element.

**Screen reader, thirty minutes, quarterly, one platform is enough:**

- Headings list — does it read as a sensible table of contents?
- Links list — any "click here" or bare URLs?
- Forms mode — does each field announce its label, required state and error?
- Dynamic updates — does saving announce via a live region, or silently?
- Tables — real headers, or a `div` grid that reads as gibberish?

**No tools at all:** page titles descriptive and unique · zoom to 200 % with no overlap and no
horizontal scroll · disable CSS and confirm the content order still makes sense · anything
auto-playing over five seconds has pause and stop.

Record the result as a dated table of **criterion × page × pass/fail/not-applicable, with
evidence**, over a representative sample — sign-in, the front door, one content page, one form, the
privileged panel. That table is what an accessibility office asks for.
