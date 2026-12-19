# Editorial QA checklist

Used at the content review (proposed gate 15, `GOVERNANCE.md` §7) and at any wording change. Work down the list in the rendered site, not only in files — wording is reviewed where it will be read.

## Voice and structure

- [ ] First lines carry the point (V5): status messages, emails, and sections state their outcome or purpose first.
- [ ] Every instruction names its actor and place (V2); no agentless passive in instructions.
- [ ] No narration, reassurance, or interface self-explanation survives (V3) — the helper-text test: could this sentence be deleted without the reader losing an action, consequence, limit, format, or unseen fact?
- [ ] Confirmations name the thing acted on and follow a verified success (V4); statuses name the system's real state (queued is not sent; unknown is not failed).
- [ ] Sentences within the length rules (V1: average ≤ 20 words, none over 40 outside legal text).
- [ ] Limits and formats are spelled out (V7); dates written out; times carry the timezone label.
- [ ] No exclamation marks, intensifiers, or filler in interface text (V8); sentence case on headings, labels, buttons.
- [ ] en-US spelling throughout (DEC-L6).

## Terminology and patterns

- [ ] Every contested word matches its registry record — term, casing, scope (member ≠ client ≠ Student Supporter).
- [ ] Buttons use registry verbs for the effect the system actually performs (Save ≠ Publish ≠ Submit ≠ Send); wizard buttons read "Start Wizard: ‹name›".
- [ ] Every reusable message comes from a pattern; any locally written message is named as a candidate pattern or recorded as an exception.
- [ ] Every `{{variable}}` in shipped text is declared in its pattern; no raw variables or silently empty slots.
- [ ] Labels quoted inside other text render the control's own current label (R-10), never a retyped copy.
- [ ] Two controls on one screen do not carry near-identical names for different jobs (R-06).
- [ ] Status and filter labels cover everything they hold (R-12).

## Forms, errors, states

- [ ] Every field has a visible label; no instruction lives only in placeholder text.
- [ ] Validation names the field, the expected form, and an example; the user's entry is preserved; errors are tied to their fields and announced.
- [ ] Errors state what happened, what was preserved, and the remedy — in the message, where a remedy exists.
- [ ] Empty, loading, failure, and permission states are distinct and correctly used (an empty state is never shown over a load failure).
- [ ] Help and documentation name controls by their exact on-screen names.

## Email

- [ ] Subject carries the triage fact (identifier, deadline, or state change); test sends are prefixed by the system.
- [ ] The email states why the recipient received it, whether action is required, and the named help route.
- [ ] No banned openings ("A quick reminder"); deadlines written out with timezone.
- [ ] No confidential content in the body unless the workflow authorises it and the template records that authorisation.
- [ ] Email terminology matches the interface exactly; routing follows the registry (joining/staff/volunteer → hiring@).

## Sensitive and legal

- [ ] Class O statements carry their recorded approval and version.
- [ ] Class L text renders from its versioned file only; no editing tier exposes it; the locked-files gate passes.
- [ ] No absolute security/privacy claims; protections are stated as mechanisms (H2).
- [ ] No commercial commitment (price, refund, uptime, response time) exists without a decision-register entry behind it (H3).
- [ ] Institutional relationships are stated exactly; no implied affiliation or endorsement (H4).
- [ ] Peer-support wording is non-clinical; crisis/referral language is the approved text, untouched (H1).
- [ ] Short-form claims (cards, testimonials, summaries) have been checked against the policy text they compress.

## Accessibility of content

- [ ] Link text describes its destination out of context.
- [ ] Instructions never depend on colour, position, or shape alone.
- [ ] Informative images have text alternatives that carry the same information; decorative images have empty alternatives.
- [ ] Acronyms are expanded on first use on the page.
- [ ] The same thing has the same name everywhere on the site (WCAG 3.2.4).
