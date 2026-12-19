# Security and authorisation — the kit standards

The standards a site with a backend, a sign-in, or confidential records adopts from the kit. Each standard names the rule, the production evidence it came from, and what a builder must show at handover. A site that has no backend applies only the signed-in surface class rule, which also lives in `editing/EDIT-LAYER-CONTRACT.md`. Workflow #10 in `docs/WORKFLOWS.md` runs the review; `docs/QUALITY-GATES.md` #8 is the hard gate these standards give evidence for. The invariant template that a site fills in is `docs/SECURITY-INVARIANTS.template.md`.

Terms used once, for every standard below: a **tier** is the named standing a caller must hold to call an action; a **capability** is a named permission inside a tier or role; the **top tier** is the highest standing a site defines (Connect calls it `super`, SPILL reaches the equivalent through its master roles).

## 1. Authorisation — a declared tier or capability per action, asserted at boot

**Rule.**

- Every server action declares, in one action table, who may call it: an `auth` class in SPILL's form, a tier in Connect's form. A staff action also declares the capability it needs. An action with no declaration does not exist — there is no default standing.
- The declaration is asserted when the module loads. A missing declaration, or one naming a tier or capability the site does not define, throws and the backend refuses to start. A misspelling therefore stops a deploy; it never widens access.
- Authorisation is decided in the router and again inside the domain function, which re-checks ownership, record state, and flags under a row lock where the record can change. Hiding a control is presentation, never the guard.
- A separate parity-style check confirms that an action whose name or surface is administrative carries a server-side tier or capability wrapper, not only a hidden control in the client.
- Everything the boot path composes for a signed-in caller is declared at the lowest signed-in tier unless a named reason raises it.

**Fail-closed override rules.** A site that lets an administrator change what a role may do filters the change twice — when it is saved and when it is applied — so a value written straight into storage cannot do what the screen refuses. The fixed points never move by override: confidential capabilities never reach the lowest staff role; capabilities the site names as fixed to one role stay with that role; the top standing keeps its full set, so no override can lock the site's owners out; and a capability takes effect for confidential work only once the person is confirmed in the role that carries it.

**Evidence.** SPILL at `main`: `netlify/lib/router.mjs` — `assertActions()` runs at module load and refuses to boot on a missing `auth` or an unknown capability; `netlify/lib/permissions.mjs` and `netlify/lib/roles.mjs` — six roles, capability groups, overrides filtered at save and at apply. Connect at `4b68f6d8`: `ops/p7_tiers.mjs` — five tiers (`public`, `user`, `admin`, `area`, `super`), `assertTiers()` at module load in `netlify/functions/api.mjs`, and five deliberate breaks each throw and name their cause; `gates/parity.mjs` check 2 — an administrative action must carry a server-side tier wrapper.

**Handover proof.** The action table; the boot assertion running at load; a calibration record showing a missing declaration and an unknown name each refuse to start and name the action; the parity check report; for overrides, the refusal list for each fixed point.

## 2. Grants — a named per-person grant only widens

**Rule.**

- A grant names one person, one grant entry, and the exact actions that entry opens. Actions are named one by one, never derived from a name prefix or a screen, so a later action is not absorbed silently.
- A grant only widens. It is consulted after the tier check has refused, and it can turn that refusal into an allow. It can never turn an allow into a refusal, and removing every grant restores the behaviour that stood before grants existed.
- No grant reaches the top tier, by any route. The assertion runs at load: a grant naming a top-tier action refuses to start.
- A grant is not a role, not a group, and carries no inheritance. If a grant would need to apply to a category of people, that is a decision for the owner, not a widening of the grant.
- Clearing a person's grant removes the access at once, on the next request, with no other change. An unknown grant id stored on a person is ignored and is a tidy-up item, not an incident.

**Evidence.** Connect at `4b68f6d8`: `netlify/lib/grants.mjs` — `GRANTS`, `assertGrants`, `actionsFor`; `ops/p9_grants.mjs` — the load-bearing assertions are the refusals (only widens, exactly the named actions, nothing reaches `super`, clearing removes access immediately). The pattern is the owner's ruling of 31 July 2026: per-person permissions are an added feature for niche cases.

**Handover proof.** The grant list with its named actions; the load-time refusal for a grant naming a top-tier action; a test showing a granted person reaches exactly the named actions and no more, and reaches nothing once the grant is cleared.

## 3. Owner gate — an owner-only surface is gated on identity, never on a scope

**Rule.**

- A surface that belongs to the owner alone is gated on the named person's identity — the stable person identifier the sign-in system issues for that one person, held in a named server-side setting — never on a scope, a role, or a tier the person happens to hold.
- Holding a broad scope is not enough, and losing a scope does not open or close the gate: the match is on the person the setting names, and on nothing else.
- With the setting unset or blank, nobody passes. The route answers a refusal (403 in Public's form) to everyone else, including other administrators.
- The wider staff console around an owner-only surface may be scope-tiered; that tiering never substitutes for the identity match on the owner-only route itself.

**Evidence.** Public, from its checkout: `netlify/lib/credit-log.mjs` — `isCreditLogOwner` matches the staff session's person identifier against the `PUBLIC_OWNER_SUB` setting, and its header states the match is on the person it names, never on a scope it holds; `netlify/lib/router.mjs` refuses the credit-log route for anyone else; `test/credit-log.test.mjs` holds the pair — the owner passes, a director does not.

**Handover proof.** The gate function and the setting it reads; a test pair naming the owner passing and another administrator with the broad scope failing; the unset-setting case refusing everyone.

## 4. Confidentiality — identity isolation, scrubbed logs, log-safe error tags

Applies in full to any site that holds confidential submissions; the scrubbing and error-tag rules apply to every site with a backend.

**Rule.**

- **Identity isolation.** A submitter's address lives in one place only: a dedicated identity table, encrypted at rest with a key held only in the deployment environment. No address column is added to a case, message, queue, report, audit, or log table, and no address is written to a log or carried in a URL. Where a case must refer to a submitter, it carries a keyed reference that cannot be reversed from the case row alone, so the same address in two cases yields two unrelated references.
- **Audit-log scrubbing.** Before any audit or log details are written, they pass through one scrub function. Keys that can carry content are dropped outright (SPILL's list includes `body`, `message`, `text`, `html`, `email`, `address`, `to`, `from`, `response`, `feedback`, `reason_text`, `note`, `outcome`, `password`, `secret`, `token`, `idToken`); any remaining value shaped like an email address is replaced with a fixed placeholder; long strings are cut. The scrub is applied by the logging function itself, so no caller can write an unscrubbed row.
- **Log-safe error tags.** A server log line names an error only by a tag built from its class and, for a database error, its code and the schema objects it names (table, column, constraint) — never its message and never its stack. A database error message can carry a submitted value verbatim, so raw error text in a log can hold confidential content.
- No real people, messages, or cases appear in a repository for such a site, in fixtures or anywhere else; fixtures are fictional.

**Evidence.** SPILL at `main`: `AGENTS.md` rules 1–2 and `docs/CONFIDENTIALITY.md` — the address lives only in `identity.submitter_identities`, AES-256-GCM encrypted, and is not in case, message, response, assignment, queue, report, audit, or log tables; `netlify/lib/audit.mjs` — `scrub()` drops the content-bearing keys and replaces email-shaped values before any row is written; `netlify/lib/errors.mjs` — `errTag()` logs class, code, and schema names only, for the reason stated above.

**Handover proof.** The schema showing the identity table as the only address holder; the scrub function and its drop list; a test that plants an address and case text in audit details and in a database error and shows neither in the stored row or the log line.

## 5. Audit log — who and when only, scrubbed, test-marked, views recorded

**Rule.**

- Every audit row records who acted, when, the action, the target, and the outcome — and scrubbed details only (standard 4). No row asks for, stores, or gates on a reason: there is no why field and no why prompt, for edits or for any other action.
- Test activity is marked on the row itself at write time. An entry is test activity when it is written while a test or development mode is on, when the actor or the target is a test or fictional record, or when the action is itself testing or practice work. Working out the marking must never lose the entry: if the marking cannot be read, the row is written unmarked.
- A view of a confidential record is itself a recorded event: who viewed it and when, the record, and the path taken — never anything that was read, and never an address. A view is recorded as a view, not as work on the record, so looking never makes a record appear touched.
- Under a view-as or act-as session, the recorded actor is the administrator doing the viewing, not the person viewed or acted as, and the row says a view-as or act-as session made it.

**Evidence.** SPILL at `main`: `netlify/lib/audit.mjs` — the general log (actor, action, target, outcome, scrubbed details), `caseViewed()` recording every view of a case's content with the administrator named under view-as and act-as sessions, migration `097_audit_log_test_flag` and `entryIsTest()` marking test activity on the row. The edit-layer contract already requires the same who/when-only shape for edits.

**Handover proof.** The row shape; the scrub applied on the write path; rows showing a test-marked entry, a recorded view, and a view-as view naming the administrator.

## 6. View As — read-only impersonation behind a fresh step-up proof

**Rule.**

- Starting a view requires, in this order: the caller holds the administrative tier in their own right (checked again inside the start action, so a grant can never hand the start to a non-administrator), and a fresh step-up proof — in Connect's form, a passkey proof from the last few minutes, read by its method, not only its age, so a fresh password or provider sign-in does not pass. The refusal asks for the proof in place and changes nothing.
- The view is bound to the administrator's own session: the record is keyed by the hash of that session's token, so a new sign-in cannot replay it, and the view dies with the session (sign-out, password change, suspension) without anything having to end it separately.
- The view is time-capped at two hours or the session's own end, whichever is earlier. An expired record is deleted where it is found.
- The view is revalidated on every request: it stands only while the caller is still an administrator, the record is theirs, and the target is still an active, non-test account at the member tier. Any failure ends the view quietly and the administrator sees their own surface.
- The read-only guard is enforced at the database layer, where every statement passes — not in handlers, and not by asking actions to declare themselves read-only. While a view is live, a statement that would write is refused before it runs. The one exception is the end-view action itself.
- A person may not view as themselves, as another administrator-tier account, as a test account, or as a suspended account.

**Evidence.** Connect at `4b68f6d8`: `netlify/lib/viewas.mjs` — the record keyed by the hash of the administrator's session token, the two-hour cap, per-request revalidation; `netlify/actions/viewas.mjs` — the start gated twice, tier plus the handler's own check, and requiring a fresh passkey proof (the owner's ruling of 23 November 2026, passkey form settled 24 November 2026); `netlify/lib/db.mjs` — the guard refuses a writing statement while the router's view mark stands. SPILL holds the earlier form of the pattern.

**Handover proof.** The start refusal without a fresh proof and with a non-passkey proof; the cap and session binding; a write attempted inside a view refused at the database layer; a view ending when its target stops qualifying.

## 7. Sign-in — the Google-first rule set

Sign-in is on the standing NOT-build list for in-house invention; a site adopts a provider route under this standard instead of improvising one.

**Rule.**

- **Off by default.** The provider route stands off until it is switched on. Switching on requires all four, recorded together: the configuration present and well formed, a stated reason, the current version of the setting, and a top-tier administrator making the change. Missing or malformed configuration is the same as switched off — the ordinary password route, never a dead end.
- **What the provider proves, and nothing more.** A provider sign-in proves the person controls an account whose verified address the site already holds for an active person. It creates no account, alias, merge, role, or grant, and requests no scope beyond identity and address (`openid email` in Google's form). Both the typed address and the returned address must resolve to the same active person.
- **Exact-domain restriction.** Only addresses in the site's named domains may sign in this way. The match is exact: a subdomain of a named domain, and a domain that only begins with a named domain's text, are not the named domain. The signed domain claim and the returned address are both held to the list.
- **Sessions from the provider** skip the password gates, because no password was presented. Switching the route off ends provider sessions and remembered devices, and refuses a return already in flight; removing the configuration does the same without the switch.
- **Starting-password retirement.** A provider sign-in on an account still carrying its starting password retires that password server-side in the one completion every provider sign-in passes through: the issued credential is deleted so the old password fails afterwards, the must-change flag is cleared, and sessions the issued credential opened end with it. The flag standing is the trigger — with no flag, a provider sign-in changes no credential. A password sign-in carrying a starting password still lands on the must-change remedy, unchanged.

**Evidence.** Connect at `4b68f6d8`: `netlify/lib/google-auth.mjs` — the rules in one place, configuration re-read on every call, `allowedGoogleEmail` holding the exact-domain match; `ops/suite_google_signin.mjs` — fourteen numbered sections proved against a stand-in provider with real RSA and PKCE, section 2 holding off-by-default and the four-part switch-on; `ops/suite_google_retire.mjs` — the retirement rule and its trigger, the owner's ruling of 15 November 2026.

**Handover proof.** The setting record showing configuration, reason, version, and the top-tier administrator for the switch-on; refusals for an address outside the named domains and for a subdomain; the retirement case — flag standing, the starting password failing afterwards, the flag cleared — and the no-flag case changing nothing.
