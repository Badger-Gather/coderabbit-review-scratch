## Badger SPILL — initial implementation

Confidential written peer support at badgerspill.org, built from `OVERNIGHT-PROMPT.md` (2026-10-07).

**Start here:** `START-HERE.md`.

### What this adds
- Public homepage (message-bubble intake, panels, crisis line, processing disclosure), private
  response page, and a portal for supporters, trainees, Response Coordinators, leadership, Membership,
  identity purge, content editors and operations.
- One API function and one scheduled worker on Netlify with Postgres: server-enforced permissions,
  single-source case transitions, deadlines (12 h decide from dispatch; 24/36/48 h respond from
  acceptance, America/Chicago), approvals bound to exact content, durable mail queue with dedupe and
  uncertain-send reconciliation, encrypted identity store with a separate manual purge.
- Apps Script projects (Workbook Sync, Mail Transport, Identity Sync), the intranet patch for shared
  sign-in, account feed and resource export, and a one-time workbook migration.
- Editable website, theme and email templates with drafts, previews, publish, history and rollback;
  every piece of text can also be edited by clicking it on the page.
- Step-by-step screens for Student Supporters and Response Coordinators, with a full-form view.
- An "on a break" (vacation) mode: the message box stays for writing it out, nothing is sent, and support
  opens in a pop-up.
- How it works, Confidentiality, Testimonials, Resources, Get involved, About and the three policies are
  short pages of their own (one template, every word editable); old `/#about`-style links forward.
- A texting-style message box, one spacing scale and a small set of shadows; `npm run click-through`
  builds a clickable preview of every screen.
- Two master admin accounts that sign in without the intranet with a password, at `/portal/a` (linked
  from nowhere; starting password in a Netlify secret, changed in the portal), and a testing mode for them: intake open with a stand-in check, every email
  caught in a test mailbox, fictional people to see the portal as, review notes on every page, and
  everything test-only removed when it is turned off.
- *Get involved* lists the intranet's SPILL Student Supporter Training sessions with their own sign-up
  links; the testimonials from thebadgerspill.com; optional, unlinkable rating and testimonial from the
  private page and the final email, approved in the portal; Privacy, Terms and Accessibility notes.
- The full Badger SPILL logo throughout (the cow alone stays on the message box), a "Learn more about
  Badger SPILL" toggle on the homepage, and a sign-in page laid out like Badger Supports Connect's.
- **Applications and onboarding forms on SPILL**, replacing the four Google Forms: a step-by-step
  application at `/apply/` with the training RSVP built in; a private `/join/` page for each applicant
  (their session, what comes next, and the onboarding forms with the RRR and agreement uploads once
  they've attended); the same forms under Portal › My forms. Membership gets Portal › Applicants: where
  everyone is, a training check-in register, every form's answers and uploads, invite/decline when
  review is manual, and CSV copies. Every applicant email is an editable template; reminders stand down
  when their reason has gone. Forms are editable in Website & email › Forms, and Workbook Sync 13.1.0
  keeps spreadsheet copies (Applicants (Portal) and one "(Portal)" tab per form). Applications stay
  closed until Membership turns them on.

### Safety
Intake, sending and the scheduler are off until the documented enablement. Production fails closed on
missing configuration. Nothing was deployed or sent; all data is fictional.

### Validation
`npm test`: 135 passed, 0 failed, 11 skipped (the skipped 11 need a patched intranet copy; on 2026-10-07 they passed, 22/22 with the contract tests, against
a patched copy of intranet `2f1537f`). `npm run check`: 0 errors. axe-core: 0 serious or critical
violations at desktop and phone widths, on 38 pages including the application, the applicant's page and
an open onboarding form.
`npm run editable`: every visible word on 57 screens is editable.
An independent security review found nothing critical; its ten findings are fixed, each with a test.
Details and what remains unverified against live services: `docs/VALIDATION-REPORT-2026-10-07.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01VRTD4zFwcywZebSafwSHoW
