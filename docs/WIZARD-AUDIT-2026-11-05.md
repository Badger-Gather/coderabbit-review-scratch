# Wizard audit — 5 November 2026

Scope: the owner's Operations usability request, based on main `b2494e3`. This is a source and fictional-browser audit; it is not evidence about real members, delivered email, or current live configuration.

| Wizard group | Findings | Implemented treatment |
| --- | --- | --- |
| Intake, Finals, Applications (Most Used) | A repeated introduction delayed the actual choice. Settings could be stale. The break date did not explain that it cannot reopen intake. Application automation choices needed consequences. | Start with current values and the choice. Keep useful consequences under What This Changes. Fetch fresh settings on opening and before review. Explain the break date and each application automation choice. Show the selected response interval in Finals review. |
| Deadlines, Offers, Reminders, Email Sending, Onboarding, Requirements, Leadership, Response Links, Completion, Feedback, Questions, Length | Shared stale-snapshot and conflict-recovery gaps. Deadline creation lacked the ordinary settings version guard. | Apply the same fresh review and retained-draft recovery to every settings wizard. Lock and compare the reviewed policy version before creating a new current policy. Preserve exact before/after rows, required reasons and deliberate saves. |
| Recruitment Contact Options, Availability, Automatic Email Approval | Different flows appeared identical because each began with the full settings summary. Too much repeated text. | Contact starts with modes, availability with its two independent switches, approval with exact modes/cadence and templates. Fold the page-wide summary. Preserve fresh fingerprint/version checks, email approval ownership, cancellation and retained-draft recovery. |
| Role Permissions | Exact differences, fixed permissions, confidential-role restrictions and review were already present. | Preserve those controls. Make the Associate Director's existing response permissions standard defaults; retain confirmation before confidential access. |
| Roster, Alumni, Application Import, Form Answer Upload | Next could advance before a file finished reading. A slower earlier selection could overwrite a later file or manual paste. | Block Next during the current read, discard stale read completions, and let manual paste supersede an outstanding read. Preserve server previews, hashes, row-level problems, confirmations and send previews. |
| Shared wizard | A synchronous read exception could escape the click handler. | Display synchronous and asynchronous validation failures inside the dialog. Retain Back, Cancel, required reason, single-save and focus-return behavior. |

## Other requested changes

- Sign-in summary consolidates only proven identity aliases: retired password Admin names absent from the configured account list, and Connect identities linked to a current password Admin. It never merges people merely because names match and never deletes history or accounts. Never Signed In is a separate closed disclosure.
- Only an actual Admin (password Admin or confirmed SPILL Admin) receives network addresses, ban patterns or the viewer IP. Non-admin IP filters and ban mutations are refused; old IP-ban audit details are redacted too.
- Announcements have separate Portal and Website groups. Add Announcement asks which destination and opens the form with that destination selected. Existing Both announcements remain editable in either group, using their original list index.
- Testing and Test Accounts share one navigation destination. Each section keeps its separate capability check. The old Test Accounts address redirects.
- Deployment switch info buttons explain the work stopped and the owner's configuration/redeployment step. They do not enable anything. The separate Connect sync and mail-transport distinctions are explicit.
- Bug report filters stay in one aligned row. On narrow screens, the toolbar scrolls within its container rather than overflowing the page.

## Limits

Production identity links must be checked after owner publication before asserting that the two specific older entries disappeared. No real account was disabled or deleted. No intake, sender, scheduler or test-account setting was changed. Publication remains the owner's action under the repository rules.
