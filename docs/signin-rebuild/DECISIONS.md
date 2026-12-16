# Sign-In Rebuild — decisions log

Append-only. Newest block at the bottom. **Every session that changes a sign-in decision adds a
dated block here AND edits the affected section of `SPEC.md` in the same pass.** A decision that
lives only in this log and not in the spec is a decision the build session will miss.

Do not delete a superseded decision. Strike it and say what replaced it.

---

## 2026-08-11 · the design round

He asked for a sign-in page with *"proper spacing"* that is *"welcoming, feels authoritative, and
empowers people to have trust in the website"*, and asked to see options. Three layouts were
built against the real tokens over four rounds of his corrections.

**Chosen: the split panel.** Rejected: a centred single column, and a red masthead.

| # | Decision | His words, where he gave them |
|---|---|---|
| 1 | Split panel, brand beside the form | — |
| 2 | The logo is **centred** in the panel | *"I want the logo to be centered"* |
| 3 | ~~**One** security line visible, the rest collapsible~~ — superseded for queued 30 Oct flow | *"I only want the Badger Supports will never ask for your NetID password or Duo/MFA code, the rest of the text collapsable somewhere"* |
| 4 | The helper sentence, and it sits **outside the card** | *"The Badger Supports Intranet is for student leaders and staff only."* · *"move this … to be outside the frame"* |
| 5 | `Sign In` **bigger** — 1.75rem → 2.35rem | *"Have 'Sign In' be bigger and more clear"* |
| 6 | Fields **solid**, not see-through | *"I like solid as the fields"* |
| 7 | A **bookmark** in the top right corner | *"I want there to be a bookmark icon to be on the top right hand corner of the sign in field"* |
| 8 | The **dotted line** becomes a sitewide token | *"I love the dotted line look, we should use that elsewhere too"* |
| 9 | Drop `· home.badgersupports.org`; sign-in footer cut to one link | *"Get rid of: · home.badgersupports.org text"* · *"Shrink the above to just be Privacy, Terms & Accessibility"* — **sign-in page only**, other pages keep the full row |
| 10 | The landmark is **anchored to the bottom**, behind the fields | *"have the icon be more anchored on the bottom of the sign in area"* · *"move the icon to be transparent behind the area where you enter your username and password"* |
| 11 | Watermark settings: **M (360px) · 10% · red** | *"I like M, 10%, RED"* |
| 12 | Bookmark carries the **cream hand with the red heart** | *"hand as a bookmark, use this hand"* |
| 13 | All six of the first extras stay on | *"I love all on"* |
| 14 | Of the second six, **only the perforated seam** | *"I only like 8 from those options"* |
| 15 | Of the third six: **ruled paper panel · the building is named · the hand on the button** | *"keep 15,17,18"* |
| 16 | The greeting is **Title Case, both words** | *"capitalize good morning both words"* |
| 17 | Less space between the outside line and the footer — 48px → 18px | *"Decrease the space in between them"* |
| 18 | The four (now five) logo files are canonical | *"mark it as the one that should be used everywhere eventually"* |
| 19 | Logo padding: trim, then re-pad 10% height / 3% width | *"There should be more space in the logo at the top and the bottom, it shouldn't be too tight"* |
| 20 | The logo swap ships **in the same build** as this page | button answer |

**This amends his 3 August ruling.** That day he ruled *"less text on the page — identification,
password and reset copy live in a closed-by-default `<details>` panel"* (see
`docs/` history and the anti-phishing record). The conflict was put to him rather than resolved
quietly, and #3 above is the amendment: one line out, the rest still collapsed. The evidence that
moved it was already in his own file — with the panel closed, the password label was *"the only
anti-phishing signal left on the page."*

**Two corrections to the record made in the same session.**
- The `badger-intranet-framework` skill says the ASM funding line rides in the footer on this
  route. `grep -n "segregated\|Associated Students"` across `repo/index.html` and
  `repo/assets/js/app.js` returns **nothing**. There is no ASM line in the footer.
- `--fs-3` computes to 13.4px against a stated ≥14px floor, and the sign-in help panel was
  running at `--fs-2`, 12.5px. Body copy on this page is now `--fs-4`.

**Not built, no ruling either way:** the bookmark year rolling over on 1 July; a seasonal landmark;
a torn edge round the whole card.

<!-- APPEND BELOW THIS LINE -->

## 2026-10-30 · queued Google-first sign-in and shared SSO rules (not built)

Owner revision, queue/rule records only: GOOGLE-SIGNIN, SPILL G1 and Public WORK item 20. The 11 August warning/help
decision #3 above is superseded for the queued ordinary sign-in flow; its exact historical words remain struck.

- Enabled/configured Google: one email field plus Sign In, with entered-email/domain hints for exact wisc.edu and
  badgersupports.org. No separate Google choice; hints cannot guarantee an account, silent login or fresh NetID/Duo.
- The owner corrected the override to "just be able to click the logo": an accessible existing-logo control reveals
  the password route for this visit only; refresh/new visit resets it. The ribbon stays decorative, no SPILL bookmark.
  Google off/missing configuration restores passwords. SPILL delegates to Connect and does not collect passwords.
- Entered/verified returned emails can differ only as existing approved addresses of the same active Connect person.
  Multiple verified issuer/sub pairs may belong to that person; a subject attached elsewhere fails. No new accounts,
  aliases, merges, roles or activation. Signed provider availability and all ordinary access checks remain.
- Remove the ordinary warning/help; one optional Connect-managed shared quote list/switch serves the main form,
  shared SSO doors and consumers. Bulk plain-text lines, safe display, choose once per load and hold while typing;
  off/empty/unavailable shows nothing. No fixed starter wording is approved. Legal links/errors stay.
- Google-derived sessions skip only password setup/change gates, including Public authorize/token/status checks.
  Keep notices, terms/onboarding, active status, current grants, signed SSO audience/scopes/PKCE/return protections
  and password-only SPILL Admin recovery/sensitive confirmations. Public keeps no Google SDK/client or extra roster.
  Invitations/setup/welcome pages and public header logos are outside scope. No code or live settings changed.

## 2026-10-30 · built locally (same day)

Built as queued, with the switch off and nothing deployed; `QUEUE.md` GOOGLE-SIGNIN "Built" lists the
files and evidence. Choices the build made inside the settled rules:
- The logo is a real `<button>` named "Use password sign-in"; the mode is held in memory only, so a refresh, a new
  visit or a page restored with Back is Google-first again.
- Keep me signed in on this device stays in the Google form; a Google sign-in remembered that way is ended with the
  rest when the switch goes off.
- The quote is chosen once when the page is drawn and is not drawn again while typing; it is plain text, at most 300
  characters a line and 500 lines.
- The help's last sentence ("Contact a Student Director to reset your Connect password") went with the help. **Owner
  ruling, 30 Oct 2026: it comes back on the password route only**, as "Forgot your password? Ask a Student Director to
  reset it." (key `app:signin:forgot`): on the main sign-in inside the password row, on both SSO doors under Sign in
  with `data-pw-only` so their tab order stays email, password, Show Password, Sign in. Google mode hides it on all
  three. The reset itself is still a director's (`adminResetPassword`).
- **Owner ruling, 30 Oct 2026:** Keep me signed in on this device stays in the Google form, as built.
- A Google return lands with one plain word in the address (`?google=cancelled` and the like) that the page reads and
  removes; Google's own codes and tokens never reach the page.

## 2026-10-30 · live (same day)

Published as `202b88f` and switched on by Nicholas after a real-account test (his report). The Google client lives in
its own Google Cloud project owned by directors@badgersupports.org (his ruling: the shared organisation account, so the
sign-in does not depend on one person). The shared quote list starts empty. `QUEUE.md` GOOGLE-SIGNIN "Status" records it.
