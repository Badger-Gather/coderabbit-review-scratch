# Operations configuration

Operations is the settings home. Each destination uses its existing server capability; moving a control changes no role pack or approval owner. Task records and actions stay in their functional areas.

| Configuration | Operations destination | Existing authority and owning record |
|---|---|---|
| Intake, break, deadlines, workflow, mail, leadership, membership and program settings | Settings | Each `settings.*` capability; settings and settings_history |
| Recruitment/signup and group-request availability, contact choices and summary interval | Recruitment | `recruitment.manage`; dedicated recruitment setting keys, versions and history |
| Standing approval of automatic recruitment templates and rules | Recruitment → Review Automatic Emails | `recruitment.approve`; approval fingerprint, setting version and audit |
| Public and portal announcements | Announcements, directly visible among Operations tabs | `settings.intake`; existing single announcement editor and versioned list |
| Website wording, forms, theme and email templates | Website & Email links to its specialist editor | Existing `content.edit`, `content.publish` and practice permissions; content versions/drafts/restore remain there |
| Testing switch, fictional fixtures and test-mail copies | More → Testing | Existing Admin-only `testing.manage`; existing environment and destructive confirmation guards |
| Role confirmation and permission controls | Roles & Permissions | Existing granular `roles.*` capabilities and approval boundaries |

Membership → Recruitment retains requests, subscribers, custom message drafts and separately approved message sends. It links to Operations for configuration. Your Account keeps personal settings and away dates. Alumni records, year transitions, practice actions, mail review and individual cases remain their own workflows. These are not duplicated as settings.

The old Testing address opens Operations → Testing. Announcements under Your Account continues to show current and past announcements, with an authorized link to the single Operations editor. Page editing and content-editor links retain their existing destinations and ownership.

## Guided recruitment changes

**Contact Options:** current values → offered choices → summary interval → exact differences against a fresh saved snapshot → required reason → Save Contact Options. The team enables the available modes; each subscriber chooses their own. The shared browser/server validator requires a whole interval of1–365 days while summaries are offered, allowing0 while they are off. Changes invalidate readiness by fingerprint and restart the summary clock. Existing subscriptions and their recorded consent are retained.

**Open or Pause Recruitment:** current values and consequences → independent signup/group choices → fresh differences → required reason → Save Recruitment Availability. Opening signup needs current approval. Pausing suppresses pending automatic recruitment messages and baselines existing events, with no later backfill. The existing server performs all side effects in the same transaction.

**Review Automatic Emails:** current saved choices → exact captured templates, audiences and timing rules → approval consequence → required reason → Approve Automatic Emails. Management cannot approve. The preview fingerprint describes the exact captured templates, theme and choices. Final approval compares that fingerprint to current state and checks all reviewed recruitment versions.

Every wizard saves only at the final step. Back preserves controls; Cancel/Escape discards this dialog's draft. Reopening reads current saved values. A refused final save keeps the dialog and choices; Review Latest Settings opens a fresh review with those choices. No choice, navigation, configuration save or approval queues a message or enables SPILL intake, global sending or a scheduler. Existing configured automation can run later under its existing controls and approved rules.

Dedicated Operations actions lock and compare all four recruitment setting versions; multi-setting writes are atomic. Generic Operations setting actions continue to refuse screen-owned recruitment keys. Configuration reads contain no request, subscriber or custom-message records. Existing action names remain compatible for older clients.

## Publication

Nicholas selected revised option3, “Join them in one dashed panel”. The integrated N16–N18 build retains native training and process cards, makes the More Training Dates action quieter, and groups the questions and group-training sections within one native dashed panel. Existing wording and saved override keys remain authoritative. The application link stays session-specific while a session is available, with a generic application fallback for empty, full or failed listings. Unsubscribe remains independently accessible.

The release includes the earlier summary interval validation fix. Operations → Recruitment → Contact Options now guides the team to the interval field and gives the specific required-interval message before advancing. Review files, exact verification evidence and the protected numbered owner publication helper are under the active handoff’s SPILL-QUEUE-BUILD/n16-n18-release folder. Publication is an owner action; this source does not enable intake, mail, accounts or scheduling. No separate Connect contract change is included.
