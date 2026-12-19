# error-reference

**Purpose:** the two-part error reference as working code — every error message ends with `Reference: E### · XXXX-XXXX`, where the E-number names the type of error and the incident code finds that one occurrence in the logs.

**Source:** the adopted scheme — `language/patterns/error.reference.md` (Nicholas, 4 December 2026: "Apply this to all sites, including future ones") and the research behind it (`~/workspace/ERROR-REFERENCE-ID-RESEARCH-2026-12-04.md`). Until kit 1.2.0 the kit held the scheme as documentation only and shipped no code that minted or rendered a reference (builder proofs 1–2, gap A-1); this component is that code.

**How it works:** `component.js` exposes `window.KitErrorReference`:

- `mint()` — one incident code: 7 cryptographically random Crockford Base32 characters plus a mod-37 check character, grouped 4–4. If the check value would print as one of Crockford's symbols (`* ~ $ = U`, values 32–36) the random part is redrawn, so a printed code is always in the clean alphabet (no I, L, O, U).
- `validate(code)` — verifies a quoted code (case-insensitive, hyphen ignored, O read as 0, I/L as 1) against its check character.
- `format(number, incident, label)` — the rendered line. The label is the surface's editable text; the reference is data joined by code, never part of the editable string.
- `numberFor(machineCode)` — maps a machine code to its E-number from the inherited registry entries (E101 sign-in failed, E301 not found, E401 form invalid, E501 rate limited, E900 server error — `language/error-reference-registry.json` is the source of truth; a site extends the map with its own entries).
- `renderAll()` — fills every `[data-error-reference]` element from its `data-error-number` (or `data-error-code`) and `data-error-incident` attributes; runs on page load.

**The incident half's rule:** an incident code is printed only where the occurrence was logged — a server supplies it (`data-error-incident`), or the surface that owns the occurrence mints it. A client-only error (a form refused in the browser before any request) shows the E-number alone: there is no log line to find, and a reference that finds nothing teaches people references are decorative.

**States:** full form (E-number + incident) · client-only form (E-number alone).

**Accessibility duties:** plain text in reading order at the end of the error, part of the announced error text, never conveyed by colour or position alone.

**Do not:** type a reference into copy; store an incident code in the registry; renumber or reuse an E-number (append-only); print an incident code for an error nobody logged; put a reference on a warning, confirmation, or status line — errors only.
