# S1 amendment — addendum handoff, 11 November 2026

Worktree `badger-spill-wt-overnight`, branch `spill-overnight-2026-11-10`. Unpublished; the owner
publishes. Publish order (owner ruling): SPILL first, Connect after. Fictional data only throughout.

## What now works

- **Every fixed logo is its own image field**: `home.footerImage`, `home.annImage`, `uptime.brandImage`,
  `apply.brandImage`, `join.brandImage`, `response.brandImage`, `portal.brandImage`. A shared
  `applyImage`/`applyImages` in `site/assets/js/lib/content.js` binds them; the slot proofs in the
  evidence folder show the footer and sign-in logos changing from their own field while the other
  logos stay put (replacing a link changes only the selected slot, DECISIONS 10 Nov).
- **Every editor name and help text is an editable field**: the registry now generates `meta.*` fields
  (10,395 fields in all) — each field's label and help, all 24 screen names (new editor screen "Field
  Names and Help", search-first), 51 icon names, theme token and contrast-pair names, email template
  names and descriptions, and email variable descriptions. The site editor, theme editor, email
  editor and Search All Text read the names through them, drafts included. A rename round-trip
  through the real editor is proven in the evidence screenshots.
- **The editable gate proofs each slot on its own**: the blanket classification of editor containers
  is gone. Every string inside one must trace to a key, equal a name or help value, a field key, or
  the field's own stored value. A planted-string self-check runs with the editor screens and fails
  the run if an uneditable string slips through (verified: it catches the planted string). The proof
  also survives tutorial reloads, and tutorial scene text counts as known data.

## Commits added (on top of the overnight four)

- `c6cb658` queue: SPILL-CHANGELOG-OPEN-4 closed by owner ruling; 31 Oct snapshot archived
- `165c647` editor: every fixed logo is its own image field
- `d8cd400` editor: field names, help, screen, icon, theme and email names are editable fields
- `fb0f821` gate: editor containers proofed slot by slot, with a planted-string self-check; email variable descriptions editable
- `4c03bcc` ops: tutorial recording refreshed after editor changes
- `28a9d26` gate: proof survives tutorial reloads and tutorial scene text counts as known data
- this commit: START-HERE records S1's remainder as built; this handoff

Every commit carries `[skip netlify]`; nothing was pushed or deployed.

## Checks (scratch server on port 8892, fresh in-memory store)

- `npm test`: 743 tests, 0 failed.
- `npm run check`: 0 errors, 0 warnings. START-HERE is 79 of 180 lines.
- Editable gate: 208 screens, 0 unowned strings (split sweep; see Limits).
- Accessibility: 93 pages, 0 serious or critical violations (split sweep; see Limits).
- Click-through: every capture through the SPILLer's email completed; the final response-page
  capture did not (see Limits). The response page itself passes the editable gate and the
  accessibility sweep (`response-invalid`, `response-sample`).
- Screenshots: `SPILL-S1-ADDENDUM-2026-11-11/evidence/` — logos before/after and slot proofs at 1280
  and 390 px, the Field Names and Help screen, and the rename round-trip.

## Limits — the scratch server's mail sink

The scratch server's dev mail sink drops some messages: the queue marks them sent, but the sink file
never lands. It happened repeatedly under load in this run; the same flows passed in the overnight
run on the owner's server. Because of it, these were not verified in this run:

- Editable gate, full sweep: the run stops in the applicant set-up. Unverified: the join page, join
  forms, applicant, applicant edit, and the walk's response page. Everything else passed (208
  screens, 0 unowned).
- Accessibility, full sweep: `join-page`, `join-form`, `portal-applicant`, `portal-applicant-edit`
  and `portal-applicant-review` unverified. The other 93 pages passed with 0 violations.
- Click-through: only the final "response" capture.

The first full gate run on the owner's server covers them; nothing in this code blocks it.

One false alarm, resolved: an early accessibility pass on the long-lived scratch server flagged one
colour-contrast failure on `portal-practice-trainee` (`.badge.badge-accent`). On a fresh store the
page is clean, and the committed overnight report (214 pages) is clean. The failure came from editor
testing saved on that server, not from this code.

## Queue after this run

- **S1 amendment: built.** START-HERE records it, including the one piece that is not an in-site
  field: the shared email header logo's picture is baked into the mail transport, so replacing it
  means replacing `site/assets/img/logo-email-320.png` and running `npm run email-logo`. Its
  description is already editable shared text.
- **SPILL-CHANGELOG-OPEN-4: closed as done** (owner ruling, 11 Nov). Its entry and the "Where things
  stand (31 October 2026)" snapshot are in `docs/QUEUE-HISTORY-2026-11-10.md`.
- **Not built, as the brief directs:** C1 (Connect-owned, queued only), N6 (publishing waits on
  Connect going live), EXPLORE-E-SPILL-LIBRARY, SPILL-CHANGELOG-OPEN-3 and SPILL-CHANGELOG-OPEN-5
  (Proposed), SPILL-VERSION-HISTORY-GATE (Proposed; the owner sees the exact CLAUDE.md/AGENTS.md
  diff before it is installed). The Deferred items need their owners (a screen-reader session, real
  email clients) and are not buildable here.
- Owner action unchanged: restore the break text when the site opens (START-HERE, Owner actions 3).

## For Nicholas

The tree is fully committed and clean — no modified or untracked files, and no `.command` file in
the worktree. Run the publish file when ready; publish SPILL first, Connect after.
