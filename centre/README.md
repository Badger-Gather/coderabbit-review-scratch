# The Connect Centre Console

The centre console for the Connect multi-organisation platform (Phase 5).
It is its own application: its own Netlify site, its own database, and a
registry that holds operations data only — never member content. An
instance's members, roster and content stay in the instance; the console
knows an instance's identity, its health, and the instructions it has
sent, and nothing else.

    node centre/ops/centre-server.mjs            # http://localhost:8921
    node centre/ops/centre-admin.mjs add --name "…" --email …
    node centre/ops/centre-admin.mjs list
    node centre/ops/centre-key.mjs               # prints the public half only
    node --test centre/test/

The centre home (default `~/.connect-centre`, or `CENTRE_HOME`) holds the
local database and the admin credential files — all outside the
repository. Deployed, the console is its own Netlify site over
`CENTRE_DATABASE_URL` (any writable Postgres); locally it runs on PGlite
in the centre home (`CENTRE_DB_DIR`). Publishing it is the owner's
command, like every other publish — this build creates no site and
deploys nothing.

## Who signs in, and how acts are authorised

Named platform admins sign in with a password (an operator creates an
admin with `centre-admin.mjs`; the generated starting password goes only
into the admin's credential file, mode 0600, and the admin changes it at
first sign-in). Consequential acts — a status read, a disable, a
reinstate — run only inside a request carrying a fresh passkey assertion
bound to the act and its parameters, on the model of Connect's own
passkeys. An admin enrols their passkey from inside the console; an admin
with none enrolled cannot issue.

The console signs instructions with ONE server-side key, held in the
console site's environment as `CENTRE_SIGNING_KEY` (the private JWK). It
is used only inside a passkey-verified request, and it never enters the
repository, the database, a page, or a log; absent or malformed, every
signed act refuses — the console fails closed. There are no per-admin
signing keys: they were retired by ruling on 21 November 2026, and this
console does not rebuild them. The signed payload still names the
authorising admin, and the instance's own record names them too.

## The pin rule

An instance's channel opens only when its own config pins the centre's
public key (`centre.publicKey` in org/<id>.json — a public fact, safe in
config). No pin, no channel: the registry record shows the instance as
closed, the console refuses every act on it before anything is signed,
and the instance itself answers the centre's three actions exactly like
an action that does not exist.

## What the channel carries

Three signed instructions, and nothing else: `connect-central-status`
(operations data only — build, migration state, the instance's own
checks, aggregate counts), `connect-central-disable` (the whole instance,
for safety or abuse only), and `connect-central-reinstate`. There is no
account-level power and no in-instance platform-admin account. A disable
never touches the instance's setup state: its `setup.live` record is the
instance's own, and only a verified reinstate clears a disable.
