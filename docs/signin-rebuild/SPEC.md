# Sign-In Rebuild — the spec

**Built baseline (verified 25 Oct 2026): BUILT, and live on that date.** Built 12 Aug 2026 in `11e9647` ("Approved sign-in page") and refined
since, among them `ca0c151` on 5 Oct 2026. Checked 25 Oct 2026, with the evidence named:
*local* — `renderSignin()` in `repo/assets/js/app.js` draws the clock greeting, the one security
line, the closed `More About Signing In` panel and the `Badger Supports Password` field; *live* —
the script home.badgersupports.org served that day carries all four strings, and `11e9647` is in
`origin/main`. The preview beside this file is still the acceptance target for the look; where
this file and the code disagree, the code is what members see.

*History:* until 25 Oct 2026 this line read "DESIGN SETTLED, NOT BUILT. Nicholas has approved the
look; nobody has written it into `repo/` yet. He will say when to build it. Until then this file
and the preview beside it are the whole record." It went on saying so for ten weeks after the build.


**Owner amendment · 30 October 2026 — built, published and switched on the same day** (`QUEUE.md`
GOOGLE-SIGNIN, "Built"). Where the "Queued 30 Oct, not built" notes below say queued, read built locally. GOOGLE-SIGNIN governs the future Google-
first behavior of ordinary sign-in and the credential-entry states of `repo/public-sso.html` and `repo/spill-sso.html`.
Its shared behavior also applies to the SPILL portal and Public staff entry, within their own authorization/contract
boundaries. This pass changes rules/queues only, not code, deployment or live settings. The historical baseline below
and the preview remain evidence of the built design; the dated amendments in §§3, 4 and 7–9 supersede its password-
first and warning/help requirements only when implemented. SPILL G1 and Public WORK item 20 are the consumer queues.

**Route:** `#/signin`, rendered by `renderSignin()` in `repo/assets/js/app.js`.
**Reference render:** `approved-preview.html` in this folder — open it in a browser. It is a
mock, not site code: standalone HTML, tokens copied from `repo/assets/css/intranet.css`, fonts
embedded so it renders correctly offline. **It is the acceptance target for unaffected visual details; the queued
30 Oct amendments supersede its password-first and warning/help content.**

**How this folder works.** Every later session that changes a sign-in decision appends to
`DECISIONS.md` and updates the affected section here in the same pass. Do not start a second
spec file. The build session reads this file, builds, and then records what shipped at the
bottom of `DECISIONS.md`.

---

## 1 · What it is

A two-column card on the cream page, header and nav hidden (`body.signin-only`, already in the
stylesheet). Left is brand and reassurance; right is the form. Below about 800px the card
becomes one column with **the form first** and the brand panel under it.

The built baseline below is settled except for the explicitly dated queued amendments. Those govern future
implementation only; current code remains evidence of what is implemented.

## 2 · Layout

| Piece | Rule |
|---|---|
| Card | max-width **940px**, centred, radius 14, `--shadow-lift`, two columns `1fr / 1.04fr` |
| Left panel | `--cream-deep` ground, **ruled-paper surface** (see §5), centred content |
| Right column | white, form vertically centred, `overflow:hidden` so the watermark crops |
| Seam | **perforated**, not a straight rule — see §5 |
| Stack under 800px | panel `order:2`, form `order:1` |
| Page | 5vh top padding, the existing paper-grain cream |

**The old 34rem single column is gone.** It never satisfied his 3 Aug instruction — *"have the
sign in be larger, and fill the entire row."*

## 3 · The left panel, top to bottom

**Queued 30 Oct, not built:** the existing centred logo becomes the accessible Use password sign-in control
(keyboard focus, at least 44px), revealing the password route for this visit only. The corner ribbon remains
decorative; no new SPILL bookmark. The historical security line and help below are removed from ordinary sign-in,
replaced only by optional quotes from one Connect Settings list/switch shared with both SSO doors and consumers.
Bulk entry is plain text, one per line, safely rendered; choose once on page load, stable while typing. Off, empty
or unavailable data leaves no quote/help text. No approved quote library is invented. Other brand/greeting rules stay.
The numbered list below records the built baseline, not the queued copy/control changes.

1. **The lockup, centred** — `brand/bss-lockup-red.png`, max-width 250px. Centred is his
   explicit instruction, 11 Aug.
2. **The greeting**, Caveat 600, 1.55rem, `--red-dark`, centred. **Set by the clock, and both
   words are capitalised**: `Good Morning.` before 12, `Good Afternoon.` before 17,
   `Good Evening.` after. Reads the clock only — nothing is recorded, so rule 9 is untouched.
3. **One security line**, in a white box with a **dotted** border and a green tick:
   *"Badger Supports will never ask for your NetID password or Duo/MFA code."*
4. **`More About Signing In`** — a native `<details>`, closed, carrying the other two sentences
   verbatim (§7).

## 4 · The right column

**Queued 30 Oct, not built:** when Google is enabled/configured, one email field plus Sign In starts Google with
email/domain hints for exact `wisc.edu` or `badgersupports.org`; no visible password or separate provider-choice
button. The logo reveals passwords for this visit only; refresh/new visit restores Google-first. Off or missing
Google configuration restores the existing ordinary password route; SPILL delegates to Connect and captures no
Connect password. Hints do not guarantee silent login or a fresh NetID challenge. Existing identity/access checks,
one-request/waiting/error behavior and destination remain; the full verified same-person mapping is GOOGLE-SIGNIN.
The historical field sequence below applies to the password fallback, not the enabled Google form.

1. **`Sign In`** — Baloo 2 **700 at 2.35rem**. It was 1.75rem and he asked for bigger and clearer.
2. Email Address · Badger Supports Password (with the eye toggle) · Keep me signed in on this
   device · error slot · the button. Field styling is unchanged from today: full width, 52px
   min-height, 2px charcoal border, radius 12, **solid white fill** — his choice over see-through.
3. **The button carries the hand.** `brand/bss-hand-cream.png` at 24px, left of the label, gap
   .6rem. Label is **`Sign In`**, Title Case, matching the heading — today's `Sign in` is the
   inconsistency this fixes.
4. **The landmark watermark** — see §5.
5. **The corner bookmark** — see §5.

## 5 · The four new patterns (these are sitewide, not sign-in only)

**The dotted line.** One token, `--dot-line: 2px dotted var(--line)`, plus
`--dot-line-strong: 3px dotted #CDBBA2`. His words: *"I love the dotted line look, we should use
that elsewhere too."* On this page it is the security box border and the rule above the footer.

**The perforated seam.** A 16px strip centred on the column boundary, punched with cream circles
— `radial-gradient(circle at 50% 8px, var(--cream) 6px, transparent 6.5px) repeat-y`,
`background-size: 16px 18px`. **It only works because the card sits on cream.** If a surface
behind a perforation is ever a different colour, the punch colour moves with it. Hidden below
800px, where the panel takes a `--dot-line-strong` top border instead.

**The ruled-paper surface.** `repeating-linear-gradient(to bottom, transparent 0 27px,
rgba(57,55,55,.075) 27px 28px)` on the cream panel. It replaced the dot grain on this panel; the
page behind the card keeps its dots.

**The landmark watermark, bottom-anchored.** One of the eleven `repo/assets/img/*-red.png`
drawings, **centred on the bottom edge of the form column and cropped by it** — not centred in
the column, his correction. **360px · 10% opacity · red (no greyscale)**. A **different landmark
each visit**, chosen at random on load. It **brightens to about 19%** while any field in the
column has focus, and settles back. **The building names itself** in Caveat, 1.05rem, muted,
bottom right — the icon set teaches itself that way.

**The corner bookmark.** A ribbon at the top right of the card, 56px wide, `--red` face, pointed
tail, `top:-6px` so it overhangs. It carries **`brand/bss-hand-cream.png`** at 30px — the cream
hand with the red heart, because the white hand knocks the heart out and loses it on red. It
**waves once on arrival** (1.5s, 0.45s delay, no loop). **It is decoration, not a control** — no
browser lets a page add itself to bookmarks, and it must not be given a click handler that
implies otherwise.

**The card lifts** 3px on hover or focus-within.

**Evening tint.** After 19:00 and before 06:00 the page cream deepens from `#F2EBE1` to
`#EDE1D2`. Clock only.

Every animation above is behind `@media (prefers-reduced-motion: reduce)`.

## 6 · Below the card

**Outside the frame** — his instruction — centred, `--fs-4`, muted, 18px under the card:

> The Badger Supports Intranet is for student leaders and staff only.

Then the footer, **18px below that**, not 48. Two lines:

> © Friends of Badger Supports 2026
> [Privacy, Terms & Accessibility](#/module/legal).

**`· home.badgersupports.org` is removed** from the copyright line, and the sign-in footer is cut
to that one link. **The other pages keep the full row** — Help · Something wrong on this page? ·
Email the directors · Privacy, Terms & Accessibility · Report a barrier. That is his ruling and
it is scoped to this page only.

## 7 · Copy — exact strings

**Queued 30 Oct, not built:** warning/help rows marked for removal below are historical strings, not future display
requirements. Password label/reveal remain on the password route. The ordinary logo control is named Use password
sign-in. Quotes have no fixed approved wording: authorized staff bulk-add them to the shared Connect list and can
switch them off. Remove corresponding Public `/staff/` help too; keep legal/privacy links and authentication errors.

| Where | String |
|---|---|
| Heading | `Sign In` |
| Field 1 | `Email Address`, placeholder `you@wisc.edu` |
| Field 2 | `Badger Supports Password` |
| Checkbox | `Keep me signed in on this device` |
| Button | `Sign In` |
| Greeting | `Good Morning.` / `Good Afternoon.` / `Good Evening.` |
| Visible security line (historical; queued removal) | ~~`Badger Supports will never ask for your NetID password or Duo/MFA code.`~~ |
| Panel summary (historical; queued removal) | ~~`More About Signing In`~~ |
| In the panel, 1 (historical; queued removal) | ~~`Your Badger Supports password is used only on this site. <strong>Do not use your NetID password.</strong>`~~ |
| In the panel, 2 (historical; queued removal) | ~~`Contact a <a href="mailto:directors@badgersupports.org">Student Director</a> to reset your intranet password; UW–Madison NetID credentials remain unchanged.`~~ |
| Password route only (30 Oct ruling): under the password field; on both SSO doors under Sign in | `Forgot your password? Ask a <a href="mailto:directors@badgersupports.org">Student Director</a> to reset it.` (key `app:signin:forgot`; same line on both SSO doors) |
| Under the card | `The Badger Supports Intranet is for student leaders and staff only.` |

**`Use your @wisc.edu address.` is DELETED** — helper text, and the placeholder already carries it.

**Every one of these needs an edit key** (`ed`/`edb`/`edt`), including the greeting variants and
the building names, or a director cannot reach them. The greeting is three separate strings, not
one string with a variable.

## 8 · Build steps

**Queued 30 Oct, not built:** the steps below describe the original August rebuild; "nothing about authentication
changes here" belongs to that historical task. New authentication work follows GOOGLE-SIGNIN, with both shared SSO
doors, signed provider/availability metadata, audience/scopes/PKCE/return validation and current grants preserved.
Google sessions skip password-only mustChange/password creation in the browser and server authorize/token/status
checks, while terms, notices, onboarding, suspension and password-only SPILL Admin operations remain. Public keeps
its restrictive CSP and no Google SDK, client, passwords or second roster; Connect owns Google authentication.
Invitation/setup/welcome pages and the public header logo are outside this change. No implementation is done here.

1. Rewrite `renderSignin()` in `repo/assets/js/app.js` to the markup above. Keep the existing
   submit handler untouched — **nothing about authentication changes here.** In particular do not
   disturb the post-sign-in chain (`Promise.all([loadServerData(), warmRouteData(dest)])
   .then(loadOverrides).then(loadSheetUrl)`); it is one of two doors into a signed-in site and it
   has been broken before.
2. Add the CSS beside the existing `.signin-card` block in `repo/assets/css/intranet.css`. The
   old `.signin-card` rules can go; `body.signin-only` stays exactly as it is.
3. Swap the brand assets: copy `brand/bss-lockup-red.png` and `brand/bss-hand-cream.png` into
   `repo/assets/img/`, and update the `IMG["bss-logo.png"]` key `logoSrc()` reads. **Confirm the
   image count the fold prints.**
4. Refold: `python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html`
5. `node ops/check.mjs` — 25 seconds, free.
6. **`gates/ux3.mjs` will object to the shortened footer.** WCAG 3.2.6 wants the help mechanism
   in a consistent place; the gate checks for it. Add a **sign-in exception by name** to the gate
   — do not weaken the rule for every route — and mutation-test it: break the exception and
   confirm the gate fails under its own name.
7. Drive the real thing with `ops/dev.mjs`, not only the folded preview. Sign in from node, seed
   both the cookie and `sessionStorage.bsi_session`.
8. Check at 1180, 820, 390 and **320** — no horizontal scroll at any of them.
9. Enter edit mode on the route: every string reachable, nothing occluded by the bookmark or the
   watermark.

## 9 · Acceptance

**Queued acceptance, 30 Oct (not yet met):** GOOGLE-SIGNIN's checks cover the shared email-first/logo flow, exact
domain and verified same-person/multiple-subject mapping, safe shared quotes, Google-off/password fallback,
provider-aware post-login gates and both SSO consumers. The built baseline below continues for unaffected layout
and accessibility; password autocomplete/reveal requirements apply when the password route is shown. A real client
test is separate from fixtures; this queue/rule update proves no new live authentication behavior.

- Matches `approved-preview.html` at 1180px and 390px.
- No horizontal scroll at 320px; the submit button is ≥54px tall everywhere.
- Contrast measured, not assumed. Known good: white on `--red` 7.03 · charcoal on white 11.83 ·
  charcoal on `--cream-deep` 9.05 · muted on `--cream-deep` 5.45 · `--ok` `#2C6E4E` on white 6.09.
- **No text below 14px** anywhere on this page. `--fs-3` computes to 13.4px, so body copy here is
  `--fs-4` (14.4px). The old help panel ran at `--fs-2`, 12.5px, on the most security-critical
  screen on the site.
- `autocomplete="username"` and `autocomplete="current-password"` survive; paste is not blocked;
  the show-password toggle works. WCAG 2.2 SC 3.3.8 depends on all three.
- Reduced-motion: the wave, the lift and the focus brighten are all off.
- The bookmark has no click handler.

## 10 · Things that are NOT in scope

Rejected on 11 Aug and not to be revived without him: the heartbeat, the icon filling in as you
type, all eleven landmarks along the bottom, a second handwritten line, the ticket perforation
round every edge, the folded corner, the stitched border, the red masthead layout, the plain
centred-column layout, see-through fields.
