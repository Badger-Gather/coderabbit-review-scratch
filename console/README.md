# The Centre Console (multi-campus Phase 5)

A separate, small application: the centre's side of SPILL multi-campus.
Support Badgers, Inc.'s named platform admins work here; campuses never see
it. It has its own Netlify site (`console/netlify.toml`), its own database,
and its own release cadence. Its database holds registry and operations data
only — **never case content**. Case content stays in the instances; the only
door to it is the instance-side platform access built in Phase 2 (W8), under
its own name-and-audit rules.

## What it does, by workstream

- **W1 — the console itself.** Named admins, each with their own password;
  every sign-in, view and act in an append-only audit log. The operator CLI
  (`ops/console-admin.mjs`) generates an admin's starting password once and
  writes it to their credential file (mode 0600, outside this repository);
  the console stores only its hash. Revoking an admin ends their sessions
  at once.
- **Passkeys (21 November 2026, replacing the signing keys).** Until this
  change each admin held an Ed25519 signing key, presented from their
  credential file per signed act. Nicholas's ruling retired the keys
  entirely: a password sign-in authorises the console, each admin enrols a
  passkey from inside it (Connect's native pattern, in `lib/passkeys.mjs`
  and `lib/webauthn.mjs`), and the consequential acts — a status read, a
  share approval or retirement, a disable, a reinstatement, a release
  check — run only inside a request carrying a fresh passkey assertion
  bound to that act and its parameters. The console signs with the
  CENTRE's own key, held server-side in `CONSOLE_CENTRE_KEY` and never in
  the repository (`lib/centre-key.mjs`); instances pin the centre's public
  key. Credential files written before the ruling still hold a private
  key; those keys are simply no longer used.
- **W2 — registry and health.** One record per instance, health read from the
  instance's own checks over the signed channel.
- **W3 — share approvals.** Approve, return, retire-everywhere.
- **W4 — disable issuance.** Safety or abuse only; reinstatement likewise.
- **W5 — releases.** Tagged releases, UW first, applied per campus with
  checks after; rollback to the previous tag.
- **W6 — backup verification.** Restores checked on a scratch copy.
- **W7 — the onboarding pack.** A checked list per campus.

## Running it

Locally (the operator's machine, loopback only):

    node ops/console-server.mjs            # http://localhost:8920
    node ops/console-admin.mjs add --name "…" --email …
    node ops/console-admin.mjs list
    npm run test:console

The console home (default `~/.spill-centre`, or `CONSOLE_HOME`) holds the
local database and the credential files. Deployed, the console is its own
Netlify site over `CONSOLE_DATABASE_URL` (any Postgres). Publishing it is the
owner's command, like every other publish.

The instance side of the signed channel lives in the instances
(`netlify/lib/domain/central-*.mjs`, migration 053): status reads, share
distributions, disable and reinstate instructions, each signed by the
centre and verified against the centre key pinned in the campus config
(`centralDisable.centreKey`); each payload names the authorising admin,
and the instance's audit records who authorised it.
