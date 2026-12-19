# Email and communication standards — Badger Gather

Email is interface text with a worse reading environment: no surrounding page, no state visible, often read once. The shared voice (STYLE-GUIDE §1) applies in full; this document adds the email-specific rules. Approved with the language system, 3 December 2026.

**The audit's starting facts** (language audit §5). SPILL is the only full template system — block-structured templates with declared variables and shared pieces defined once. Connect runs two wording families behind one screen, with unwired server families silently uneditable. Public sends no email of its own: its forms hand submissions to Connect, which is the system of record and sends any mail — a fact a future site builder must inherit, not rediscover. There is no shared template structure today; this document is it.

## 1. The shared template structure

Every template, in every product, is built from the same slots, in this order. A slot a template does not need is omitted — never padded.

| Slot | Rule |
|---|---|
| Subject | §2. |
| Preheader | One line that continues the subject's fact, never repeats it word for word. (SPILL's templates already carry a preheader field; the subject typed again as the first heading is a recorded drift risk — audit §5.1.) |
| Opening line | The outcome or the ask, first (V5). No greeting padding before it. |
| Body blocks | Typed blocks (heading, paragraph, callout, button, divider, data block) on SPILL's model — a template decides how a message looks and what it says; it never decides who receives it, when it is sent, what a deadline is, or whether an approval happened. |
| Action | At most one primary action per email. Its button/link text is the registry verb + object (V6). |
| Why-you-received-this line | §3. Mandatory on automated mail. |
| Footer | §6 — shared pieces defined once, drawn by every template, edited once for all of them. |

## 2. Subject lines

- **Functional, identifier-bearing, no marketing register.** The model subjects are SPILL's: "We received your SPILL"; "SPILL offer {{assignment_id}}"; "Reminder: response for {{assignment_id}} due {{response_due_local_short}}".
- The subject carries the fact the reader triages by: the identifier, the deadline, or the state change — in the subject, not discoverable only in the body.
- A reminder's subject says "Reminder:" and names the same identifier as the original.
- A test send is rewritten with a subject prefix ("[Test]") by the sending system, so a test can never be mistaken for live mail. This is system behaviour, not an editor's habit.

## 3. Why the recipient received this, whether action is required, how to get help

Every automated email states, in its body:

1. **Why you received this** — the event that caused the email, in one line ("Sent automatically after a SPILL is safely recorded." is SPILL's template-description form of the same fact). A recipient who cannot tell why they got a message treats the next one as spam.
2. **Whether action is required** — if yes, the action and its deadline are the opening line's business (V5); if no action is required, say so in the standing phrase where the email is the whole message: "No action is required from you."
3. **How to obtain assistance** — a named route: a person, a role, or an address. Never "contact support".

And where the email was not meant for the reader, the model line is SPILL's: "If you didn't send a SPILL, reply to this email and a coordinator will look into it."

## 4. Greetings and openings

- A greeting is one line at most ("Hi {{first_name}},") and is optional; the opening sentence follows immediately with the point.
- **Banned padding:** "A quick reminder" as an opener (the ecosystem's own wording rules name it; SPILL's `decision_reminder` template still carries it — a recorded divergence, audit §5.1, to be fixed in SPILL by its own project, not by this system); "I hope this email finds you well"; "Just reaching out".
- Automated mail does not pretend a person wrote it in the moment. It may be signed by a role or a system name (§6).

## 5. Action requests, deadlines, reminders

- An action request names the action (registry verb), the object, and where it is done (V2, V6).
- A deadline is written out with its timezone label ("due 14 February 2027, 5:00 PM Central time") — never a bare relative time ("in 48 hours") in a message that may be read late.
- A reminder repeats the original's facts and adds the time remaining as a fact. It does not escalate tone; escalation, where a workflow has it, is a different template with its own facts.
- Variables come from records at send time. Each template declares its variables and, following the placeholders ruling (R-08), a template's `required` list is a record of what its default wording uses — it is **not enforced**: an editor may remove a variable and the saved words are the words sent.

## 6. Signatures and footers

- Signatures name the sender as the reader knows them: the product or programme name for automated mail, the person's name and role for personal mail. No title inflation.
- The footer is a shared piece, defined once per product: the organisation's name as the registry holds it, the help route, and the product's standing lines (for SPILL, the crisis line — Class L, drawn from the locked record, never retyped per template).
- Joining, staff, and volunteer questions route to hiring@badgersupports.org wherever that routing applies (decision R-18) — the footer and template text must not route them to a directors' address.

## 7. Confidential content in email

- **No confidential information in email unless the workflow explicitly authorises it and the template records that authorisation.** SPILL case content is the standing example: mail carries identifiers, states, and links — the response itself lives behind the private link. A template variable that would place submission or response content in a body is a design defect, flagged at template review, not an editor's choice.
- Email terminology matches the associated website interface exactly (N1): the same names for screens, roles, and states. The audit's divergence — SPILL's `supporter_paused` email keeping reassurance the interface text had cut ("Nothing is wrong and this isn't a penalty") — happened because email was scoped out of the interface wording pass. **Email is in scope for every future wording pass**, and templates go through the same checks as interface text (`checks/`).

## 8. Versioning and preview

- Templates carry version numbers an editor can cite — the standard the Apps Script fleet already follows (28 Nov 2026 ruling) and email templates do not yet (audit §5.4). A sent email keeps the version it was sent with.
- Every template has a preview with realistic sample data, and the preview guard is stated in words where the system enforces it — SPILL's model: if the emails changed after preview, "nothing was sent" (`errors.mail.preview_changed`).
- Template changes follow the review classes in `SENSITIVE.md`: a template that carries a Class L piece (the crisis line) renders that piece from the locked record; editing the template cannot edit the piece.

## 9. Links in volunteer mail

- **In volunteer mail, only email addresses and the product's own links are clickable** (Nicholas, 3 December 2026, for SPILL volunteer mail; the rule is the kit's for any product's volunteer mail). An outside web address is written as plain text — the reader can copy it, but it is not an anchor.
- The product's own links are its own pages and routes (the portal, the product's site). A site declares its own domains in `volunteer-mail.json` (`ownDomains`) so the check can tell its links from outside ones.
- Machine-checked: `checks/check-volunteer-links.mjs` scans volunteer templates and reports any clickable outside link, naming the link to unwrap. It reports; it never blocks.
