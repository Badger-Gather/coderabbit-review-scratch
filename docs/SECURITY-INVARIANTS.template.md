# Security invariants — the site template

Copy this file into a site that has a backend, rename it to the site's security gate record, and fill in the site column with that site's own values. An invariant is a property that is true today, measured, and re-checked on every change, so a weakening fires on the day it happens instead of passing silently in a diff. The list is the kit template; the values are per-site facts — a site adopts an invariant by naming its own value, its own check, and its own calibration, or records why that invariant does not apply to it.

**Evidence for the list.** Connect at `4b68f6d8`: `gates/security.mjs` holds thirteen measured invariants as a source-only gate that runs on every change, and `gates/cal_security.mjs` calibrates it. The artefact this template provides is the evidence `docs/QUALITY-GATES.md` #8 asks for: before this template, gate #8 had a review process and no kit artefact behind the invariant half of it (kit gap audit, Finding 14, artefact half).

## How a site adopts this template

- One row per invariant, in the site's own record. The check is source-only where the property allows it — no database, no browser, no network — so it belongs in the run that happens on every change.
- The gate prints a count of what it examined (files read, statements counted, actions counted), so a clean run and a run that examined nothing read differently.
- The gate reports and exits 0, like every kit gate; the finding is the work item. What it does not check is stated in the site's record, in the same words as the model: a clean run means these facts are unchanged — nothing more.

## The thirteen invariants

| # | Invariant | What the site records as its value | Connect's value, as the worked example |
|---|---|---|---|
| 1 | Signed-out action set | The exact list of actions a caller with no session may call; any addition is a finding | The set is enumerated in the gate; a sixth public action is the defect the gate was written after |
| 2 | Session cookie flags | The flags on the session cookie | HttpOnly, Secure, and a SameSite that is not None |
| 3 | Password hashing floor | The algorithm and its cost floor | PBKDF2 at 210,000 iterations of SHA-256 or more |
| 4 | Token storage | How a session token is stored | Only its SHA-256 is stored, never the token |
| 5 | Lockout floors | The failure ceilings that trigger a lockout | 5 failures per address in fifteen minutes, 50 per network |
| 6 | SQL shape | The one permitted query form | Tagged-template SQL only; no call form, no interpolation inside a quoted string |
| 7 | No exception text to the client | What an error reply may carry | No exception text and no stack; the client receives the site's own error wording and reference |
| 8 | No secrets in logs | What no log call may receive | No credential, secret, hash, or salt reaches a console call |
| 9 | Validate before delete | The order inside any destructive or re-seed action | The credential is checked before any delete runs |
| 10 | Log-forgery refusal | How a caller-supplied value is kept from forging a log line | A report reachable without a session cannot write a raw newline-bearing value into the function log |
| 11 | Security headers | The site-wide header set and where it is declared | The headers block in `netlify.toml`, including Permissions-Policy, Cross-Origin-Opener-Policy, and Cross-Origin-Resource-Policy |
| 12 | Prototype-key refusal | The keys the router refuses anywhere in a request body | `__proto__`, `constructor`, and `prototype`, refused after parsing and before any action is looked up, with no count cap that could fail open |
| 13 | Service-bucket proof | How a server-to-server caller is proved before it is counted in its own rate bucket | Proof is derived from the handler the action uses, checked after the action lookup and before the database and the count |

## Calibration — every invariant must prove the check notices

A check nobody has broken on purpose is a check nobody has tested. For each invariant the site keeps a calibration: one deliberate break, made in a copy of the tree under a temporary directory and never in the working tree, with the gate pointed at the copy. The calibration passes only when all three hold:

- the untouched copy is clean — an unbroken copy that reports findings makes every later result meaningless;
- the broken copy is reported under that invariant's own code, naming its own cause — a break caught for the wrong reason does not count;
- the pristine text each break starts from was read once, before the first break, and every restore comes from that reading.

**Handover proof.** The filled-in template as the site's security gate record; the gate's output with its examined counts; the calibration output showing the clean control and one named break per invariant.
