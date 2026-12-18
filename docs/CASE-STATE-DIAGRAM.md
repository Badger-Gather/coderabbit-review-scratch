# Case, assignment and practice states

The stored states are enforced in `netlify/lib/domain/*.mjs`: each transition locks the row, checks
the expected version, writes an append-only event and touches the workbook report outbox. Labels
shown to people are editable (`status.*` keys); the identifiers below never change.

## SPILL (case)

```mermaid
stateDiagram-v2
  [*] --> awaiting_screening: intake recorded (identity encrypted, confirmation queued)
  awaiting_screening --> cleared: Non-Urgent + topics + screened text reviewed
  awaiting_screening --> flagged: Flag for leadership review (reason required)
  cleared --> flagged: Flag (any time before sending)
  cleared --> package_approved: approve exact package (3 approved responses)
  package_approved --> cleared: any change to responses or resources (approval invalidated)
  package_approved --> flagged: Flag
  package_approved --> sending: Send (rechecked; one per case)
  sending --> closed: mail service accepted it (completion rule "on provider acceptance")
  sending --> sent: accepted (completion rule "manual")
  sending --> delivery_problem: send failed after retries
  sent --> closed: coordinator closes
  sent --> delivery_problem: bounce evidence
  closed --> delivery_problem: bounce evidence
  delivery_problem --> cleared: abandon failed send (package retired; compose and approve again)
  delivery_problem --> closed: coordinator closes
  flagged --> closed_flagged: leadership disposition
  closed --> [*]
  closed_flagged --> [*]
```

There is no edge from `flagged` back to the supporter path, by the owner's policy.

While `cleared`, the queue shows a derived **stage**: needs matches → offers awaiting approval →
awaiting decisions → awaiting responses → awaiting review → select three.

## Assignment (one supporter's offer for one SPILL)

```mermaid
stateDiagram-v2
  [*] --> proposed: coordinator proposes (ranked, with reasons)
  proposed --> withdrawn_proposal: withdrawn
  proposed --> approved: coordinator approves dispatch
  approved --> offered: mail service accepted the offer (decision clock starts; window frozen)
  approved --> dispatch_failed: offer could not be sent
  approved --> cancelled
  offered --> accepted: portal or ACCEPT reply (response clock starts)
  offered --> declined: portal or DECLINE reply
  offered --> cancelled
  accepted --> submitted: response (portal or email)
  accepted --> returned: supporter returns it
  accepted --> cancelled
  submitted --> revision_requested: coordinator feedback
  revision_requested --> submitted: revision
  submitted --> approved_response
  submitted --> not_usable
  approved_response --> revision_requested
  approved_response --> not_usable
  approved_response --> included: final email accepted by the mail service
  note right of offered: any state except closed ones → held_flagged when the SPILL is flagged
```

`declined`, `returned` and `not_usable` free the slot; the next proposal for that slot is an
**Alternate** (after a decline) or **Replacement** (after a return or not usable), linked to the one
it replaces. History is never rewritten.

Deadlines: the decision deadline is 12 hours after the offer is **sent** (a failed send starts
nothing); if those 12 hours would end inside the overnight window, the deadline moves to the
window's end, so it never expires in the small hours. The response window (24 standard / 36 overnight 00:00–07:59 / 48 Finals) is chosen when the
offer is first dispatched, frozen, and starts when the supporter **accepts**. Duplicate acceptances and
delivery retries never restart either clock. Each assignment records the deadline-policy version it
was given, so a later settings change never moves it.

## Practice attempt

```mermaid
stateDiagram-v2
  [*] --> queued: coordinator sends (command id; duplicates ignored)
  queued --> offered: mail service accepted it
  queued --> dispatch_failed
  offered --> accepted
  offered --> declined
  accepted --> submitted
  submitted --> revision_requested: reviewer approves specific feedback
  revision_requested --> submitted
  submitted --> approved: reviewer approves the response
  queued --> cancelled: reassigned
  offered --> cancelled: reassigned
```

The person's **stage** (shown to Membership and the trainee) combines this with readiness:
Onboarding → Ready for Practice → Queued → Sent/Awaiting Decision → Accepted → Response Submitted →
Revision Requested → Practice Approved → **Awaiting Membership Activation** → Active (only after
Membership records the activation).

## Outbound message

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> claimed: transport leases it (pre-send checks first)
  queued --> suppressed: no longer warranted
  claimed --> sent: mail service accepted
  claimed --> queued: failed (retry with backoff, up to 5 attempts)
  claimed --> failed: still failing after 5 attempts
  claimed --> uncertain: outcome not observed / lease expired
  uncertain --> sent: reconciled — found in Sent
  uncertain --> queued: reconciled — not found
  failed --> queued: operator retry (same message)
  queued --> cancelled: operator
```

"Sent" means accepted by the mail service; bounces and delays are recorded separately as delivery
evidence.
