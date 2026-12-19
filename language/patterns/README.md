# Content pattern library

The language twin of the component library: named, versioned, reusable units of wording, owned by the kit, resolved into sites through the five content layers (`../SENSITIVE.md` §3), and rendered in the gallery's content section inside the real components they belong to (follow-up integration — see the handoff list).

**The contract.** Every pattern file carries the same fields: purpose, used in, structure, default wording, variables, tone, product examples, alternatives, accessibility, common mistakes, do not use when, review class, editable layer, approval. A pattern missing a field is not finished, exactly as a component missing a state is not finished.

**Variables.** Every `{{variable}}` in a default wording is declared in that pattern's Variables field, with its source. Values come from records at send/render time — never typed by the writer. An undeclared variable is a gate failure (`../checks/`).

**Approval.** Pattern defaults were approved with the language system, 3 December 2026. Changes are kit changes and follow `../../docs/language/GOVERNANCE.md`.

## Index

| ID | Pattern | Class |
|---|---|---|
| `pay.confirmation` | Payment confirmation | O |
| `pay.failed` | Failed payment | O |
| `pay.status-unknown` | Payment status unknown | O |
| `pay.lookup-failure` | Invoice lookup failure | O |
| `pay.already-paid` | Already-paid notice | O |
| `pay.overdue` | Overdue invoice | O |
| `pay.renewal` | Subscription renewal | O |
| `form.submit-success` | Successful form submission | F |
| `form.submit-failed` | Failed form submission | F |
| `form.validation-required` | Required-field validation | F |
| `form.validation-invalid` | Invalid information | F |
| `form.unsaved-changes` | Unsaved changes | F |
| `form.save-confirmation` | Save confirmation | F |
| `access.permission-restriction` | Permission restriction | F |
| `access.session-expired` | Expired session | F |
| `account.invitation` | Account invitation | O |
| `account.authentication` | Authentication instructions | O |
| `service.maintenance` | Scheduled maintenance | O |
| `service.interruption` | Service interruption | O |
| `state.empty-dashboard` | Empty dashboard | F |
| `search.no-results` | Search with no results | F |
| `dialog.confirmation` | Confirmation dialog | F |
| `dialog.deletion-warning` | Deletion warning | O |
| `dialog.archive-confirmation` | Archive confirmation | F |
| `admin.change-notice` | Administrative change | O |
| `customer.onboarding` | Customer onboarding | O |
| `policy.update` | Policy update | O |
| `notice.testing-environment` | Testing-environment notice | F |
| `error.reference` | The two-part error reference | F |
