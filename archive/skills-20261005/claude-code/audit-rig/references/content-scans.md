# Mechanical scans — copy, constraint, asset, structure, motif, layout — and the screenshot suite

Read when building the copy, constraint, asset, structure or motif gates (§6b), or when wiring the
screenshot suite (§15). Everything here is a **runnable scan**: a rule that only lives as judgment
gets violated under load, so the highest-signal rules are converted into scripts that exit nonzero.
The original shape was CI-style quality gates for hand-built static sites — one Python audit script
that exits nonzero on failure, plus a headless-browser screenshot suite.

Absorbed from the retired site-audit harness skill. Law 1 still applies to every scan below —
each one prints its corpus size, and silence is a failure, not a pass.

## Contents

1. [Build the corpus from visible text only](#1--build-the-corpus-from-visible-text-only)
2. [AI-tell scan and the em-dash budget](#2--ai-tell-scan-and-the-em-dash-budget)
3. [Constraint scan — required and banned strings](#3--constraint-scan--required-and-banned-strings)
4. [Asset uniqueness](#4--asset-uniqueness)
5. [Structure scan](#5--structure-scan)
6. [Motif scans — flat section, signature presence, register boundary](#6--motif-scans--flat-section-signature-presence-register-boundary)
7. [The screenshot suite](#7--the-screenshot-suite)
8. [Two full-page artifacts that read as layout bugs](#8--two-full-page-artifacts-that-read-as-layout-bugs)
9. [Layout and motion scans — four defects in full](#9--layout-and-motion-scans--four-defects-in-full)
10. [Measurements that lie](#10--measurements-that-lie)

## 1 · Build the corpus from visible text only

Strip `<script>`, then `<style>`, then tags, **before** any copy scan. An input's `placeholder=`
attribute once false-positived a "no placeholder language" check — the corpus included an attribute
nobody reads as copy.

This is §6 applied: enumerate the corpus, print its size, rank by render count, and never scan
`document.body.textContent` on a single-file build. **Scan the visible-text extraction** — which has
already stripped those tags — **and assert on named DOM nodes**, never on the body as a whole.

## 2 · AI-tell scan and the em-dash budget

Regex the visible text for:

- **"isn't just X" / "not just" / "more than a"** constructions.
- **Fragment chains** — "No X. No Y."
- **AI vocabulary** — delve, tapestry, testament, beacon, robust, seamless, elevate, unlock,
  empower, foster, journey, landscape, ecosystem, game-chang-, paradigm.
- **Significance inflation** — "stands as," "serves as," "boasts."
- **Stock phrases** — "here's the thing," "at its core," "in today's."
- **False ranges** — "from X to Y to Z."

Plus an **em-dash budget per page — flag more than 3** — with an explicit allowance list for locked
verbatim quotes: mission text, canonical sentences, legal boilerplate, user-submitted content. A
budget with no allowance list either fails on quotes nobody may edit or gets switched off.

Partition the hits before reporting a count (§6): a regex finds a shape, only the partition finds a
defect.

## 3 · Constraint scan — required and banned strings

Project-specific, and **one verbatim grep per constraint** — never one clever regex covering
several, because a combined pattern cannot say which constraint failed.

- **Exact phrases that must appear** — compliance sentences, crisis links with `tel:` / `sms:`,
  required disclosures.
- **Strings that must not appear** — names, rival-brand mentions, "coming soon" and other
  placeholder language.

## 4 · Asset uniqueness

- Every image referenced on **exactly one page** — metadata `og:` URLs excluded, or given their own
  accounting line so the exclusion is visible.
- **No missing files** — every referenced asset resolves on disk.
- **No shipped-but-unused files** — an asset in the deploy that no page references is either a leak
  (§10) or dead weight, and both are findings.

## 5 · Structure scan

- Internal links resolve.
- Exactly one `<h1>` per page.
- Every `<img>` has `alt`.
- Nav and footer **link counts within a budget** — a nav that grows silently is how a site stops
  being navigable without any single change looking wrong.

## 6 · Motif scans — flat section, signature presence, register boundary

Design-motif checks, run **per page group**, implemented as class-string presence/absence checks.

- **Flat-section scan** — flag any section on a designated *engaging* page that is heading +
  paragraph(s) + bare button with no rich element (figure, card, component). Each flag is repaired
  or **exempted in writing**; crisis and legal pages are exempt by design.
- **Signature-presence scan** — each engaging page contains at least one signature component; a page
  with no signature moment is the flag.
- **Register-boundary scan** — conventional pages (funder, governance, crisis) contain **none** of
  the motif class markers. The boundary is the check: a signature moment leaking onto a crisis page
  is the same defect as an engaging page with none.

## 7 · The screenshot suite

- Every page at **360 / 768 / 1280**, full-page, via headless Chromium (Playwright).
- **Abort external requests** — fonts, analytics, remote fetches — by route interception.
  **`networkidle` hangs on blocked requests in sandboxes**, so use `load` plus a fixed settle that
  outlasts any reveal-animation safety net.
- One **no-JS run** (JavaScript disabled) and one **reduced-motion run**. Both must produce
  complete pages, not broken ones.
- **Console errors captured and filtered** for known sandbox noise (blocked font and CDN fetches);
  anything else fails the run.
- Give lazy-loaded images explicit `width` / `height` so full-page captures do not shoot blank
  frames.

## 8 · Two full-page artifacts that read as layout bugs

`fullPage: true` stitches a tall image from multiple captures, and two things survive that process
wrong. Both nearly got filed as defects; neither reproduces in a real browser.

- **`position: sticky` / `fixed` chrome renders mid-page.** The bar is painted into whichever stitch
  segment was on screen when it was captured, so it appears floating in the middle of the tall
  image. **Before filing:** re-shoot with viewport-sized screenshots at explicit scroll positions
  (top, mid, bottom). If the bar sits correctly in each, it is a stitching artifact, not a bug.
- **Below-the-fold `loading="lazy"` images capture blank** — including inline `data:` URIs, because
  the lazy heuristic never fires for content that was never "loaded." Fix at the source: strip
  `loading="lazy"` from any folded single-file build (nothing is fetched, so the hint is
  meaningless), and give every remaining lazy image explicit dimensions.

**Know your verification tooling's failure modes before you trust a bug it reports.** A screenshot
is evidence about the capture as much as about the page.

## 9 · Layout and motion scans — four defects in full

SKILL.md §7 carries these in one line each. Here is what each one asserts and what it cost.

1. **Fixed-chrome clearance, reserved exactly once.** A fixed bar overlaps the viewport, so the room for
   it is one number at the **end of the document**. Reserved per-container — bottom padding on the content
   grid *and* on the footer — it multiplies; one build carried 130 px + 84 px and left ~260 px of dead
   page under all 40 pages, reported by the owner as *"the scrolling feels weird,"* which is what
   over-reservation feels like from outside. Assert the worst gap between the last content block and the
   footer across every page state stays under a threshold you set, and that the document ends with at least
   one bar-height of slack — **both in document coordinates**, because the first version of the second
   check scrolled to the bottom and read viewport rects, and failed on scroll timing rather than on the
   thing it tested.
2. **Hover on the hit area.** `translateY(-2px)` applied to the hover target moves the card out from under
   the pointer; hover un-applies, it drops, it oscillates along the boundary. Invisible to CLS, which
   excludes shifts within 500 ms of input. Assert a card's own bounding box does not change on hover, and
   that a hover sweep adds 0 to CLS. Grep for `transition: all` and any `:hover` rule touching height,
   margin, padding, border-width, top, left or width.
3. **`scroll-behavior: smooth` on the root.** Each Tab interrupts the previous animation, so a keyboard
   user outruns it and focus lands below the fold — 20 of 69 tab stops on one build. It belongs on the
   specific deliberate jump, never on `html`. Tab every stop and hit-test a grid over each focused
   element's **visible** box; zero stops may be fully unreachable (WCAG 2.4.11). Sample only the on-screen
   portion — an element taller than the viewport is not obscured, and probing outside the viewport returns
   null and manufactures failures.
4. **Scroll containers under fixed chrome.** A sidebar list with a fixed `max-height` cannot know where
   the list starts, so 58 px of it sits under the bar. Make the container the height-constrained box and
   let the list flex inside it.

Give every image `width`/`height` or an `aspect-ratio` box and assert the proportion that reserve their
space; one build shipped 1 of 75, and the fix moved CLS meaningfully.

## 10 · Measurements that lie

**A geometric assertion has to be written from the failure mode, not from the intuition.** "Do the icon and
the heading share a line" is **horizontal** — `text.left >= icon.right || icon.left >= text.right`,
two-sided so it also handles a footer's external-link mark, which trails its text — and never vertical
overlap, because a `display:block` icon still shares the heading's first line box and a Range over the text
node overlaps it by 5–7 px. **When a check disagrees with a screenshot, suspect the check first: it is the
thing nobody looked at.** Two more of this class sit inside §7 — viewport rects read after a scroll, and
probing outside the viewport — and this one was wrong in the direction that hides a defect.
