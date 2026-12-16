# DECISIONS

Why the system is the way it is. Append-only. Newest at the top.
The full audit evidence behind the 2026-08-14 entries is in
`_archive-20260814/AUDIT-FINDINGS-20260814.md`.

---

## 2026-12-02 — Connect multi-organisation Phase 5: the centre console, and the signed channel it holds

**His direction:** Phase 5 authorised by Nicholas's tap on 2 December 2026, after the Phase 4 testing
piece landed. The settled model is the one Badger SPILL's centre console proved in November 2026, and
this phase builds Connect's version of it — commit-only on its branch, like the phases before it;
nothing is published, no site is created, and no hosted database is stood up.

**The channel decision, in Connect's shape — this answers Phase 2's open item.** Phase 2 recorded that
the centre held NO channel inside a Connect instance and built none, leaving a signed in-instance
channel as Phase 5 design work. It is now built, and it is pin-gated: an instance's channel opens only
when its own config pins the centre's public key (`centre.publicKey` in org/<id>.json — a public fact,
safe in config). It carries exactly three signed instructions — status (operations data only: build,
migration state, the Health registry's connection states, aggregate counts; never member content,
never a name), instance disable (the whole instance, for safety or abuse only), and reinstate. There is
no account-level power, there is no in-instance platform-admin account, grant or tier, and a disable
never touches the instance's own `setup.live` record — while one stands, member sign-ins and member
actions refuse with the setup gate's closed answer, the config-named operator still signs in and reads
the disable state where setup state is surfaced (reason, authorising admin, time), and the centre door
itself keeps answering, because reinstatement arrives through it. With no pin, the instance's three
centre actions answer byte-identically to an action that does not exist (the Phase 2 parity rule), and
the console refuses every act on a closed instance before anything is signed.

**How an act is authorised.** Named platform admins sign in to the console with a password (an operator
creates an admin with centre/ops/centre-admin.mjs; the generated starting password goes only into the
admin's credential file in the centre home, mode 0600, outside the repository, and is changed at first
sign-in). A consequential act — status read, disable, reinstate — runs only inside a request carrying
a fresh passkey assertion bound to the act and its parameters, modelled on Connect's own passkeys; an
admin with no passkey enrolled cannot issue. The console then signs with ONE server-side centre key
(CENTRE_SIGNING_KEY, the private JWK, in the console site's environment only — never the repository,
the database, a page, or a log; absent, every signed act fails closed). Per-admin signing keys are NOT
rebuilt: they were retired by his ruling of 21 November 2026, and the signed payload's admin field —
still carried, still recorded by the instance in its centre_instructions table (migration 080) — names
who authorised the act. On the instance side, an instruction's id is spent in the same work that
applies it, so a replay applies nothing twice; refusals are recorded durably in the same table with
applied_at NULL, a pattern chosen over the edit log because a refused instruction is a system fact, not
a person's change.

**What was built.** centre/ — the console app in the SPILL console's shape: lib (crypto, a lean wording
table, named-admin auth with lockout and must-change first password, append-only audit, the database
layer, the centre key, the signing table with fixed field orders, the registry reading org configs and
carrying each instance's pin state, the instance client with injectable fetch, passkeys and WebAuthn),
migrations 001–004 (core, registry, instructions, passkeys), a plain self-hosted site (no third-party
assets), its own functions/api.mjs and netlify.toml (a site definition only — nothing created or
deployed), and ops (centre-server.mjs on loopback port 8921, centre-admin.mjs, centre-key.mjs, which
prints only the public half). Instance side: the optional centre block in org/org.config.schema.json,
validated by ops/check-org-config.mjs (a malformed non-empty key is a P0; absent or empty is fine) and
normalised always-complete by ops/gen-org-config.mjs — UW's regenerated module gains only the empty
centre block, and UW's config file is not edited; netlify/lib/centre-service.mjs and
netlify/actions/centre.mjs; the router's centre-disable gate beside the setup gate; the disable state
surfaced in setupState. The exercise (ops/phase5.test.mjs + ops/phase5-probes.mjs, registered in
ops/check.mjs beside Phase 4 in the same edit) walks the whole thing: console booted in-process, admin
created through the centre-admin code path, passkey enrolled with a software authenticator, UW
registered closed and refused before signing, a pinned temporary Lakeshore variant provisioned fresh
and walked to open, status filed as registry health, disable refused without step-up and applied with
it, the member refused and the operator reading the disable, reinstate restoring the member, and the
negatives (wrong key, replay, expiry, a reason other than safety/abuse refused by both sides, the
enrol-required refusal) — with the home module and UW live byte-identical afterwards.

**The substitutions, named:** a temporary PGlite database in a temporary centre home stands in for the
console's Neon database; the exercise runs in-process rather than against a real console site; the
Lakeshore variant that pins the centre key is a temporary file, and the committed org/lakeshore.json is
not edited.

**What remains Nicholas's:** creating the console's Netlify site and its Neon database, setting
CENTRE_SIGNING_KEY and CENTRE_DATABASE_URL on it, enrolling his own passkey, and any future decision
to pin the centre key in UW's config — UW's channel stays closed until he does.

**The check gates' registrations, added in the same round:** the three centre doors are declared in
gates/security.mjs's DECLARED_PUBLIC with their reason; the centre_disable key is named in
ops/p11_siteroll.mjs as deliberately not a site store; migration 080 carries its migration-safety
waiver (a new index on a table the same migration creates empty); ops/suite_matrix.mjs names the
closed door as the one deliberate exception to its unknown-action assertion; and MAP.md was
regenerated with a PURPOSE line for centre/. The full check's one remaining failure after this round
is the code map's route-reading disagreement over `me.focusOutline.set` — a parser finding that
predates Phase 5 (the route landed 30 November 2026, in e55bdf02) and is recorded here, not fixed in
this phase.

**The security review, and the fix round (2 December 2026, later the same day).** A fresh-context
security review of this phase returned NOT SOUND: the console half largely sound, the instance half
carrying three High findings, six Medium and the Lows below. All were closed on this branch in the
fix round, and the suites re-run green (centre tests 26, org-config 8, standalone 3, provision 5,
phase4 2, phase5 4 — the phase5 walk now runs 68 probes; the full check's one failing check is the
code map gate, whose findings are the pre-existing `me.focusOutline.set` parser disagreement named
above plus this round's own stale-map lines and untracked migration, both resolved by regenerating
MAP.md and committing, after which the map gate shows only the pre-existing finding).

- **H1 — a disable now closes the signed service doors.** The signed doors are the router's
  service-bucket set (netlify/lib/ratelimit.mjs's SERVICE_BUCKETS: the SPILL, Public and form doors).
  The router's centre gate refuses any request that arrives through one — proven signature and all —
  while a disable stands, in the doors' own closed shape (`{ok:false, error: SETUP_NOT_OPEN,
  setup:true}`); the two signed doors that carry no bucket (formSyncPush, the policy sync pair) check
  centreDisabled() inside their handlers, after their own key checks, in the same shape. Unknown-action
  parity for the unpinned case is untouched: the refusal fires only where a signature was proven.
- **H2 — sign-in completion of every kind refuses while disabled.** googleCallback tests
  centreDisabled() beside instanceLive(), with the same operator exception; the router's resume gate
  peeks the remembered token's owner without spending it and refuses a non-operator (the refusal
  spends nothing — the same token resumes after reinstate, and the probes prove it); passkeyAuthFinish
  refuses a non-operator once the challenge is spent and the name is known, with the closed answer.
- **H3 — spend-and-apply is one statement, and refusals live apart.** Migration 081 moves refusal
  records to their own table, centre_instruction_refusals, keyed by instruction id — one refusal row
  per id, ever, first refusal kept; an envelope with no usable id is keyed by a hash of itself. A
  refusal can therefore never occupy an instruction's applied slot. Applying a disable or a reinstate
  is a single SQL statement that writes the applied record and the state change together, and the
  caller proceeds only when the statement proves the record was inserted; a replay of any applied
  instruction, disable or reinstate, is refused. Durable refusal logging is kept, in the new table.
  This also answers **M5**: refusal rows are capped at one per instruction id ever, and centre-door
  calls already count against the router's anonymous rate ceiling like every other unsigned call, so
  no flood of malformed envelopes can grow either table without bound.
- **M1 — revoke and register are verified acts.** centre.admins.revoke and centre.instances.register
  joined VERIFIED_ACTS with their parameters bound (the admin's id; the instance the config names, its
  address and its kind — registration reads the config's fields first, so the verified parameters are
  the ones registered). The console page runs both through its step-up helper.
- **M2 — the operator's admitted set while disabled is read-only in effect.** It is a named set in
  netlify/lib/setup.mjs, CENTRE_DISABLED_OPERATOR_OK: the sign-in machinery (password, passkey,
  view-as end, password change) and reads — setup state including the disable state, notice state and
  versions, the resource list and its CSV, the SPILL desk read, health, the roster read, the sign-in
  preview check. Everything else an operator's session names refuses while a disable stands: the
  setup wizard's own steps and go-live, notice saves and publishes, resource saves, imports and
  rollbacks, the SPILL desk save, the whole sign-in settings surface, and roster writes.
- **M3 — public member actions refuse while disabled.** A second named set,
  CENTRE_DISABLED_PUBLIC_REFUSED, joins the router's public gate: the exit survey, the onboarding
  submission, the applicant-hiring family, the public form ingest, the problem report and the
  newsletter ingest answer with the same closed answer while a disable stands.
- **M4 — step-up requires user verification.** Ceremonies for verified acts offer
  userVerification "required", and the centre's assertion check refuses any assertion whose
  userVerified flag is false.
- **M6 — starting passwords.** The generated starting password is eight words from a 64-word list
  plus a four-digit number — about 61 bits, counted in the generator's own comment.
- **L2 — the centre key is never overwritten in passing.** centre-key refuses an existing key file
  unless --force names the rotation deliberate, and the centre home is created mode 0700.
- **L3 — a reinstate binds the disable it lifts.** The console chooses the standing applied disable
  first; its instruction id is one of the verified parameters, on the page and in the act alike.

**Rules touched by the fix round:** rule 3 (server-side validation of every form input) — satisfied,
unchanged: the round adds refusals at gates that already validate, and no input path was widened.
Rules 1, 2, 4, 5, 6 and 7 — not touched: no third-party asset, no analytics or capture, no age data,
no marketing email, no checkout, no uploads were added or changed by this round.

**The verification round, and fix round 2 (3 December 2026).** A fresh-context verification of the
fix round returned SOUND WITH FIXES: every High and Medium closed in substance, four Low items left,
plus two small companions. All are closed on this branch in fix round 2, and the suites re-run green
(centre tests 27, org-config 8, standalone 3, provision 5, phase4 2, phase5 4 — the phase5 walk now
runs 76 probes). The full check ran to completion: its one failing check is the code map gate, whose
only finding is the pre-existing `me.focusOutline.set` parser disagreement named above — this round
added no map finding of its own.

- **M1 — registration binds the fields it registers.** The verified act for centre.instances.register
  bound the instance id, its address and its kind, but the fields actually registered from the config
  — name, programName, domain (memberDomain), timezone, pinState — were unbound, so an assertion
  minted for those parameters would have validated against a request carrying a different config
  under the same organisation id. The act now also binds a canonical sha256 hash of the full
  registered field set (id, name, programName, domain, timezone, pinState, baseUrl, kind):
  registeredFieldsHash in centre/lib/registry.mjs, computed in centre/lib/registry-actions.mjs from
  the same object registerInstance stores, and mirrored in the console page's verifiedAct call.
- **L3 — a reinstate names the disable it lifts, on the wire.** The first fix round bound the chosen
  disable in the console's step-up only; the signed payload carried no disable field, and the
  instance cleared whatever disable stood. The connect-central-reinstate field order — identical in
  centre/lib/signing.mjs and netlify/lib/centre-service.mjs, the order being the contract — now
  carries `disable` after `instance`; the console's reinstate issuance fills it with the chosen
  disable's instruction id; and the instance refuses a reinstate whose disable field is not the
  standing centre_disable record's instruction id (centre.disable_mismatch, recorded in
  centre_instruction_refusals like every refusal). The walk proves both halves: a well-signed
  reinstate naming an earlier disable is refused and the disable still stands; the matching one
  applies, at the door and through the console alike.
- **N1 — spendReinstate requires both halves.** It returned success on the spend alone, so a racing
  second reinstate could be recorded and reported applied with no state change. It now requires
  cleared_n === 1 as well — spendDisable's rule; cleared_n === 0 is a refusal, recorded, not applied.
- **N2 — bootstrap refuses while centre-disabled.** The bootstrap action (public tier, secret-gated)
  sits in none of the router centre gate's named sets and carries no service bucket, so the gate
  never reached it, and with BOOTSTRAP_SECRET known it could have created or replaced an account on
  a centre-disabled instance below its two-account ceiling. The handler now refuses for itself while
  centreDisabled() stands, in bootstrap's own refusal shape — the same answer a wrong secret gets,
  so the reply does not say which check failed.
- **N4 — the form-sync door is exercised under a disable, and the policy-sync refusal takes the
  doors' shape.** The walk now arms formSyncPush the way it arms its other doors — its own keyring, a
  signed push — and proves the closed answer while a disable stands. FormSyncPush alone is
  exercised; no policy-sync mapping is armed. The policy-sync handlers' in-handler refusal
  (netlify/actions/policies.mjs) now returns {ok:false, error: SETUP_NOT_OPEN, setup:true}, the
  refusal shape the other doors carry.
- **M4 — scope note.** The user-verification refusal from the first fix round lives in the centre's
  shared assertion check (verifyAssertion in centre/lib/passkeys.mjs), so it governs every ceremony
  that check serves — not only the verified acts, whose ceremonies offer userVerification
  "required", but also passkey sign-in and passkey re-proof, whose ceremonies offer "preferred". A
  possession-only authenticator — one that proves a touch with no PIN or biometric behind it —
  therefore loses passkey sign-in and re-proof as well, while password sign-in is unaffected. The
  behaviour is deliberate and is recorded here; no code changed for this item.

**Rules touched by fix round 2:** rule 3 (server-side validation of every form input) — satisfied,
unchanged: the round adds refusals and bindings at gates that already validate, and no input path
was widened. Rules 1, 2, 4, 5, 6 and 7 — not touched: no third-party asset, no analytics or capture,
no age data, no marketing email, no checkout, no uploads were added or changed by this round.

## 2026-12-01 — Connect multi-organisation Phase 4: the testing piece in place of a pilot

**His direction:** Phase 4 authorised by Nicholas on 1 December 2026 as a testing piece instead of a real
pilot — no pilot organisation is named, and no outside contact is permitted — so the full pilot path is
proved against a fresh fictional organisation, org/lakeshore.json (the Lakeshore Peer Support Alliance),
which the earlier phases never used. Nothing here is published, and the home instance is untouched.

**What the proof is** (ops/phase4.test.mjs + ops/phase4-probes.mjs, listed beside the standalone and
provisioning suites among the sequential source checks). The suite provisions Lakeshore with the Phase 3
script itself — its own folder, its own generated secrets, its content emptied, its boot check answering
at its own domain — then walks the pilot path its operator would take: born closed, the eight setup steps
finished on the organisation's own evidence (its own notice over the shipped seed, its own resource
catalogue, its mail sender's check-in with the provisioned key, its first roster import, the safety
attestation), go-live as the separate act, and the opened instance exercised as a member (invitation,
password, reset code, passkey on the instance's own domain, the org's own catalogue) and as an admin
(health registry, setup state, sign-in settings) — with the member refused the admin actions. When the
walk is over, the home instance's generated module is regenerated from its own config and required
byte-identical to the one the suite found: the testing organisation leaves no trace in instance #1.

**The substitutions, named:** the member domain connect.lakeshore.edu is fictional and unregistered, so
the instance is exercised in-process against its own origin rather than at a public address; no Netlify
site or hosted database was created (provisioning ran with --target local; the Netlify path was proved
in Phase 3 and is unchanged); the Google door carries no client, because a Google client is
operator-supplied — the instance signs in by password, which the settled model allows, and the Google
first-where-present ruling is unexercised until a real organisation brings its own Google project.

## 2026-11-30 — Connect multi-organisation Phase 3: provisioning, and the setup wizard that opens an instance

**His direction:** Phase 3 authorised by Nicholas's tap on 30 November 2026, on the Phase 1 and Phase 2 entries
below and the assessment's phase outline. Provisioning runs against the fictional example organisation only;
nothing here is published — the phase is commit-only on its branch, like the phases before it.

**Provisioning is a script, not a set of hand steps** (ops/provision-instance.mjs, shaped on SPILL's
provisioning script). With no target it prints the plan and changes nothing. `--target local --apply --dir`
prepares the instance folder — a copy of the release with the content profile's emptying applied, the
environment file (mode 0600) kept OUTSIDE the copy, a record naming the environment variables it set and
never their values — and boot-checks the copy against its own domain. `--target netlify` reports; with
`--apply` it finds or creates the site (named from the organisation's id), confirms the database, sets only
the environment values that are missing, attaches the member domain, and prints the owner's deploy command:
provisioning never deploys, because deploys are manual and owner-commanded. Applying it to the home
instance's own config is refused outright. A site found by name that already carries a different domain is
never taken — provisioning stops rather than replace a domain — and a folder whose record names a different
site stops it too; the Netlify path also stops on a drifted folder, and pushes only the environment names in
the instance's own plan. The bootstrap secret and the service keys are generated on the
machine that runs it; the Google client, the human-verification keys and every door keyring come from the
operator, and a door keyring is set only for a door the config records as paired — a paired door without its
keyring is a named follow-up, never an invented key. Re-running against a provisioned folder reports drift
and overwrites nothing.

**A new instance is born closed, and the gate is the router's** (netlify/lib/setup.mjs). Born closed is a
fact of the content profile: an `empty`-profile instance is closed until its own setup record says it opened;
any other profile — the home instance among them — is open without the record ever being read, so the home
instance's request path is the one it already had. While closed: on the public side, sign-in and its lookups
answer only for the operator account the config names, and the invitation doors, the notice document and the
Google door are refused outright; on the session side, a session that is not the operator's is refused
everything, and the operator's own session may use only the named setup list (the setup actions, the notice
and resources editors, sign-in settings, roster import, passkey enrolment, the health read) with the
notice-acceptance gate excused for those requests — the operator cannot be asked to accept a notice they
have not written yet. Passkey sign-in's finish step is deliberately not gated: it is bound to the challenge
its options step minted, and while closed an options call can only have been minted for the operator, so
gating the finish would lock the operator out of a passkey they enrolled during setup. Every refusal says
the same sentence: the site is not open yet and its operator is still setting it up.

**What "its own safety content and legal notices" means, exactly.** The shipped legal document is served
structure-only while the profile is empty — its sections, terms and access lists emptied, its shape intact —
until the organisation's own save replaces it; the legal step is done when the current version of each
required notice was authored in that instance's own portal, told from the shipped seed by its minting record.
The safety step is done when the instance's OWN stored resource catalogue — the one its admins saved, never
the shipped catalogue the code falls back to — holds at least one visible resource under each of the crisis
categories (mental and emotional health; safety and survivor support), and, where the SPILL door is paired,
at least one desk link its operator saved. Presence is not the whole test: once the evidence stands, the
operator must also attest on the record that the content is the organisation's own — the step is done only
when both stand, and the attestation cannot be given before the evidence exists. The Safety Exit destination
is the one exception the assessment already settled: it keeps its coded neutral default and is not setup
evidence. Go-live is its own act,
super-tier, and it recomputes every step at the moment it is pressed; a refusal names the steps still
missing. The setup record (kv `setup:state`) is the instance's operational state, not site content — it is
named as such in the site-roll check, because a content restore must never re-close an opened instance or
open a closed one.

**The doors are closed too.** The signed doors that create accounts or carry the instance's content to the
paired sites (the SPILL applicant-account and resource-export doors; the public site's team, events and
resource-export doors) refuse a verified caller while the instance is closed — gated inside their handlers,
after the signature check, so an unverified caller still gets exactly the answer it got before and the
doorless parity stands. The SPILL account-setup door is refused outright: no setup link is issued into a
closed instance. The keyed operational doors setup itself runs on — the mail sender's check-in above all —
stay as their keys govern, and the Google callback completes a sign-in only for the operator while closed,
as defence in depth behind the refused start door.

**The wizard** is an Admin pane (Maintenance › Setup, super-only) that shows the server's own step list: a
Confirm press for the four steps a confirmation finishes (organisation, sign-in, taxonomy, sign-in page
quotes) and a way through to the editor for the four evidence steps (legal notices, safety content, mail
transport, first roster). The mail step is done when the transport key is set and the sender in the
organisation's own Google account has checked in. The taxonomy step confirms the config's units and roles —
units are still config-only; a wrong one is a provisioning correction, and the step says so. One Phase 2
remainder closed itself on inspection: there are no coded default sign-in quotes in this codebase (a fresh
instance serves none until its operator writes some), so the quotes step reports what is actually there
rather than replacing a default that does not exist.

**The home-domain literals are config-derived now.** MAIL_SITE and MAIL_HOST in netlify/lib/mailtpl.mjs are
derived from the instance's member domain below the shared MAILTPL block, which stays byte-for-byte the
block the client twin carries; the hiring lifecycle's event links and the onboarding origin fallbacks derive
from the same value. On the home instance the derived values are the literals they replace, character for
character, and the mail suite's block check is the proof. One remainder, recorded rather than smoothed over:
the client's mail-preview twin still carries the coded home address — putting the member domain into the
client preview is a later phase's work, and the preview is a preview.

**Proof.** The standalone suite gained a third run that provisions the example organisation with the
provisioning script itself and walks the provisioned instance through its wizard to open — closed answers
first, the four confirmations, the org's own legal notice entered through the notice editor's own actions,
its safety resources saved, the mail sender checked in, the first roster imported, an early go-live refused
naming the missing steps, then the opening recorded and the org's notice served. One clause of the safety
step is not exercised by the suite: the desk-link requirement, because the example organisation is unpaired
and the paired run ends before the walk — it is three lines sharing the step's own computation, recorded
here as a known gap rather than a silent one. The full check passes everything except the reading budget
(1 P1, 7 P2), which is identical on main — it arrived with the stylised README of 29 November and is not
this phase's to fix. A fresh-context security review (the stricter tier, sign-in and provisioning) found no criticals; its one
High — a site found by name could have had its domain replaced, the takeover the domain guard above now
refuses — and the Medium findings behind the door gating and the safety attestation were fixed on this
branch, and the suites re-run green. The review's remaining Lows are recorded in the phase handoff.

---

---

## 2026-11-30 — Connect multi-organisation Phase 2: standalone operation, and what the centre may do inside an instance

**His direction:** Phase 2 authorised by Nicholas's tap on 30 November 2026, on the Phase 1 entry below and the
assessment's phase outline. The existing instance stays unchanged; nothing here is published — the phase is
commit-only on its branch, like Phase 1 before it.

**What Phase 2 proved** (ops/standalone.test.mjs, listed in ops/check.mjs beside the Phase 1 suite; the probes
run inside the instance, through the router, against a fresh database):

- **A second instance runs whole on its own config.** Booted from org/example.json — a fictional organisation
  with the empty content profile — with an environment built from nothing: its own operator account created
  through bootstrap, password sign-in with the forced first change, a member arriving by invitation, the
  reset-code door, passkey enrolment and passkey sign-in, its own units served by its own tools, its own
  sign-in quotes written by its operator and served back, and the health registry reporting its missing
  connections as states rather than failing.
- **Doorless is a parity, not a hope — with one recorded exception.** With every keyring unset, the SPILL,
  public-website, mail, newsletter and backup doors answer byte-identically — same words, same status —
  to an action that does not exist. The form-sync door is the exception: it refuses inside its own handler,
  before anything is staged, in its own refusal sentence. It is shut; it announces itself. Giving it the
  same parity would change what instance #1's door answers today, so it is recorded here for a later
  phase to decide, not smoothed over by this one.
- **Google is optional in fact.** No Google client configured: the sign-in form offers no Google door, names
  the instance's own domains, and googleStart refuses with a sentence; every other way in works.
- **The pairing is configuration and keyrings alone.** The same build, with the SPILL door recorded paired
  in a temporary variant of the same config and the keyring present in the environment, answers a correctly
  signed SPILL call and refuses an unsigned or stale one with the same parity; no other door opens.

**One home fact the probes caught, fixed in this phase:** the passkey ceremony origin was pinned as a
literal to instance #1's address (netlify/actions/passkeys.mjs), so on any other instance every ceremony
would have been refused — the authenticator binds the real origin, and the verification expected the home
one. The pin now reads web.memberDomain from the instance's config; on instance #1 the value is the same
address the literal held, and the passkey suite's ceremonies against it are the proof nothing moved.

**The platform-admin question, answered in Connect's shape:** the centre holds NO channel inside a Connect
instance, and this phase builds none. What the settled centre powers give the centre over a Connect instance
is exercised where the centre already acts — the deployment layer, whose deploys are manual and
owner-commanded — so disabling an instance for safety or abuse means stopping or replacing its deployment,
never an instruction the instance obeys and never an account inside it. Inside an instance the top account
is the instance's own operator, named in its config (Phase 1); no platform admin holds an in-instance
account, grant or tier, on any instance, instance #1 included. A signed in-instance channel, if one is ever
wanted, is Phase 5 design work, to be decided there with the console — it is not assumed here.

**Left for Phase 3 (provisioning and the setup wizard), unchanged from the assessment:** standing the
instance up (site, database, environment, domain), entering the organisation's own content over the coded
defaults — the mail and link wording literals the residue scan counts are that work, not this phase's —
the organisation's own legal notices and safety content before go-live, and the mail transport in the
organisation's own Google account.

---

## 2026-11-29 — Connect becomes a multi-organisation platform, Phase 1: the organisation config

**His direction:** turn Connect into a multi-organisation platform the way Badger SPILL was turned into one in
November 2026, on the settled model — managed single-tenant instances, no forks: each organisation gets its own
Netlify site, database, domain, keys and mailbox, deployed centrally from the same tagged release of this one
private repo, customised in-portal only; this instance is instance #1 and keeps its name and its members'
experience unchanged. Phases are authorised one at a time; Phase 1 was authorised on 29 November 2026 after the
assessment (`~/workspace/CONNECT-MULTI-ORG-ASSESSMENT-2026-11-29.md`).

**Decisions settled before the build (his taps, 29 November 2026):**

- **Licensor of record: Badger Gather LLC**, confirming his ruling of 28 November 2026 that the intellectual
  property in all four works sits in that company. The programme brief's naming of Support Badgers, Inc. is
  superseded for Connect as for SPILL.
- **Offer shape: Connect alone first.** The SPILL pairing is switched on later by configuration; the config
  carries the door settings, and an instance with every door closed is the normal standalone shape.
- **Sign-in: Google first where the organisation has it, password sign-in always available.**
- **Operator account: each instance names its own in its config.** Instance #1's value is the account the code
  named before the config existed, unchanged in effect.

**What Phase 1 shipped to this branch (not published):** one config file per organisation
(`org/badger-supports.json`, `org/example.json` for a fictional second organisation, `org/org.config.schema.json`,
`org/README.md`), a validator (`ops/check-org-config.mjs`), a generator (`ops/gen-org-config.mjs`) producing
`netlify/lib/instance.generated.mjs`, and the code reading the instance's facts from it: the Google sign-in
domains (`google-auth.mjs`), the sign-in countries and the geo gate (`auth.mjs`), the operator account, the year
boundary and the taxonomy (`store.mjs`), the time zone (`evtime.mjs`, `rewards.mjs`), and the passkey
relying-party name (`passkeys.mjs`). The schema is seeded from the archived starter kit's `org.config.json`
(September 2026), extended with the fields it missed. `ops/org-config.test.mjs` is listed in `ops/check.mjs` and
proves both configs valid, the generated module byte-identical to the config, and the code's values equal to the
config's; `ops/scan-residue.mjs` counts what of the home organisation remains outside the config, classified in
the phase handoff. Instance #1's values are exactly the values the code held before: the phase's proof is a
deep-equal of the effective constants and every coded default against the pre-Phase-1 tree, plus the full check.

**Not Phase 1:** standalone operation proofs and the centre channel (Phase 2), provisioning and the setup
wizard (Phase 3), a pilot organisation (Phase 4, not yet named), the central console (Phase 5). The programme
name for instances generally is his to choose and is not settled by this entry. Publishing any phase is his act.
## 2026-11-28 — Migrations add only, and every switch is registered

**The ruling:** Nicholas adopted items 5 and 7 of the GitHub practices review
(28 November 2026).

**Migrations (item 5).**

- A publish may only add database structure: new tables, new columns, new
  indexes. It drops nothing and renames nothing.
- A removal or a rename waits at least one release. First the code stops using
  the old shape and that ships; a later publish removes the old shape. Every
  publish can then be undone by redeploying the code before it, against the
  schema it leaves behind.
- A migration is never edited after it has applied anywhere.
- Before a publish, every pending migration is rehearsed against a restored
  copy of the production database (the newest backup set, restored the way the
  monthly restore drill restores it) or against the seeded test database, and
  the rehearsal is recorded with the publish.
- The check gate scans every migration added since this ruling for the
  dangerous operations (the strong_migrations list): dropping a table or a
  column, renaming a table or a column, setting NOT NULL on an existing column,
  creating or dropping an index without CONCURRENTLY, and filling a new column
  with UPDATE in the same migration that adds it. A dangerous operation ships
  only when the migration itself carries the waiver line
  `-- migration-safety: waive <operation> - <reason>`, and the reason says the
  wait-a-release rule was kept. Migrations that existed at this ruling are the
  baseline and are not scanned; they are applied, and applied migrations are
  never edited.

**Switches (item 7).** Every switch that turns behaviour on or off is entered
in docs/FEATURE-SWITCHES.md with an owner. A release switch (one that hides
unfinished work) carries a removal date and is deleted by it; the standing ops
and permissioning switches carry a review date six months out instead. The
gate names any switch past its date. No flag service is bought; switches ride
the settings patterns the site already has. Checks report; they never block (owner ruling, 28 November 2026, 23:50): every check this item adds names what it finds in its output and the run continues — no finding in either check stops a landing or a publish.

---

## 2026-10-20 — Volunteer sign-ups on Connect, and a Share button on every event

**His words:** *"Build an integrated event volunteer signup system for **Badger Supports Connect**, with editable
presets, automatic emails from **directors@badgersupports.org**, director communications, CSV exports, a Google
Sheets backup, and member participation counters."* Then: *"You should be able to set the time, and the preset shoudl
automatically adjust the roles and the times, the preset should not have a defined time"*, and *"I also need a share
button for all of the events, so you can share a link so that people can sign up for an event."*

**What shipped to the tree (not published):** an event can carry a volunteer sign-up — roles, times, places — made in
the event wizard or the full editor. The rulings it rests on, so nobody re-derives them:

- **The database is the record.** The place is taken under a lock before anything else happens; an email that fails,
  a sender that is off or a backup that lags never stops or undoes a sign-up. The workbook is a one-way copy, and
  editing it changes nothing on Connect.
- **Places count the most people there at once**, not the number who signed up for some part of the role, so a
  flexible stay cannot overbook an hour.
- **Volunteer emails go only from directors@badgersupports.org**, and only from version 2 of the sender, which reports
  the account it runs as. They never fall back to another account. Volunteer email starts **off**, and a restore point
  never carries the setting.
- **A preset has no time of its own.** Its roles and shifts are stored relative to the event, so setting the event's
  time moves them, and an event takes its own copy, so editing a preset never changes an event that used it.
- **The counter:** Signed Up (not cancelled), Manually Added (by a director), Recorded Events (either, each event once).
  A sign-up is not proof of attendance, and the screen says so.
- **Share records nothing.** Who shares which event is behaviour (rule 5). The director's old Copy Link, which said
  "Link copied." and copied nothing, is gone; Share replaced it for everyone.

The whole account, setup and test evidence is `docs/VOLUNTEER-SIGNUPS.md`.

**His answers, 20 Oct 2026:** no open-count picture in volunteer emails; a privacy notice sentence on who sees a
volunteer's name (section 2.2); volunteer email stays off until he switches it on; hidden events count only when
**Count hidden events** is ticked; the backup workbook belongs to directors@. **Not done, by the brief:** no historical
sign-up imported and no existing sheet changed.

---

## 2026-10-19 — Admin folds its rare tools under More Tools

**His words:** *"I want you to investigate how we can compact the admin functions in Badger
Connect, currently there seem to be so many options… Look at how things are done on Badger
SPILL"*, then, shown three options side by side in
`Claude outputs/ADMIN-COMPACT-PREVIEW-2026-10-19.html`: *"I like option 2, do it."*

**What shipped to the tree (not published):** each section screen shows its everyday tools as
cards, and a pane carrying `tucked: true` in `ADMIN_PANES` is drawn under a closed **More Tools**
fold beneath them. This is the SPILL portal's More Tools (`site/assets/js/portal/shell.js`, `MORE`,
`tucked`, his 17 Oct 2026 ruling there). No screen merged, no address changed, no tool was
removed: Find in Admin still lists every pane, and the fold opens by itself when the crumb brings
someone back from one of its own tools. A section a person sees with nothing folded shows no fold.

**Measured on the folded preview, 19 Oct 2026:** a super admin's 38 tool cards become 16 showing
and 22 folded; a director's 24 become 14 and 10. (The investigation's first count said 37 and 22;
it was read off `ADMIN_PANES` with a pattern, and a flag in one entry's comment leaked into its
neighbour. These figures are from the rendered section screens.)

**The split is his call and was shown to him as a guess.** Tucked: Import Roster, Org Chart,
Email Opens, Training Pages, Points & Economy, Badges & Styles, Badger Compass, History, Event
Types, Event Roles, Event Rooms, Bulk Add, Event Settings, Link Addresses, People Finder, Resource
Use, Privacy Notice and Terms, Search All Text, Restore Points and Downloads, Start of Year,
Concerns Tracker, Version History. Add Goals stays out of the fold: the preview had missed its
card, so he never saw it folded. Moving a tool either way is one word on its entry. Rule 9 means
there is no record of which tools get opened to decide this from, and there will not be one.

**Not taken, so nobody re-proposes them without him:** merging related tools into one screen with
section headings (option 1); its SPILL-style tab variant, which would also need his 4 Oct 2026
Admin rule — *"A pane never adds its own tab bar"* — lifted; and an Admin that opens on a list of
waiting work, with six sections regrouped into three (option 3).

---

## 2026-09-16 — iron rule 5 is overridden for four acts, by name, and the privacy notice changes in the same edit

*(Written into this log on 16 September 2026, after REQ-8 found the decision recorded only in
`netlify/actions/usage.mjs`'s header, two migration headers and `repo/modules/legal.json` itself.
A future student leader reading this log to find out why the site records anything about anyone
would have found nothing, which is the case this log exists for.)*

**HIS INSTRUCTION, IN HIS OWN WORDS.** "I also want there to be a tracker on who clicked the
'Concerns' button and who clicked 'Report a Concern'… ignore previous instructions on tracking
restrictions", and "I also want a tracker on who is clicking on what resources, and who is
searching on what resources, it should be an admin feature." He was shown what the by-name
version costs and chose it.

**WHAT RULE 5 SAID AND WHAT IS LEFT OF IT.** `CLAUDE.md` rule 5 is "No behavioural tracking,
ever. Stated preferences are stored; observed behaviour is not. Write a flag when somebody
*acts*, never when something is merely *shown*." **The first sentence is overridden. The second
is not, and it is the line.** Four kinds, every one of them an act a person performed —
`concern`, `report`, `resource`, `search`, the `USAGE_KINDS` array in
`netlify/actions/usage.mjs`. No impressions, no page views, no scroll depth, no dwell time, no
hover, no ordering of what somebody looked at before they pressed. **A future addition to that
file that writes on a render rather than on a press is the line moving**, and it has not moved.

**WHAT IT COSTS, STATED RATHER THAN MANAGED.** A `search` row carries what somebody typed into a
mental-health resource finder and a `concern` row says who walked up to the reporting path.
Badger Supports is a peer-support organisation, and a member who believes a list exists of who
approached the concerns page is a member who does not approach it. That cost is real. It is why
the two concern kinds are split from the two resource kinds at the source (`CONCERN_KINDS`) and
why the concerns half sits behind a second password and a named account rather than behind the
ordinary director tier, cannot be downloaded, and is restricted to the accounts in
`CONCERN_OWNERS`. The resource half is the ordinary admin tier with an export, which is the half
he asked for in order to run the resource list better — "it should be an admin feature", his
words.

**THE PRIVACY NOTICE CHANGED IN THE SAME EDIT, AND THAT IS RULE 7.** Section 2 of
`repo/modules/legal.json` lists what the website records and had no category covering any of
this, so shipping the table without the sentence would have made the live legal page false. §2.F
*Feature-use records* now names the four acts, what each record contains, that a search record
also carries the result count and the filters, that a resource record also carries whether a
telephone number or a link was selected, who can see them, and — the sentence that carries what
is left of rule 5 — that the Website "does not record which pages you view, how long you spend on
them, what you scroll past, or the order in which you look at things". §7 sets the retention.

**WHERE IT LIVES.** `netlify/actions/usage.mjs`, migrations `014_usage` and `015_usage_detail`,
the `usage` table, and §2.F and §7 of the notice. Rows are trimmed at `USAGE_RETAIN_DAYS` by the
press that writes them, and `usage` is deliberately not in the whole-intranet download.

**THE REVERSIBLE PART.** Deleting `netlify/actions/usage.mjs`'s routes and the client's `logUse()`
calls stops the recording; the table and the notice section would then need removing in the same
edit, for the same reason they arrived in one.

---

## 2026-09-13 (later the same day) — the structured field decides who a person is, a field fills its row, and four screenshots are answered

*(His four screenshots, and the eight things they were evidence of. This sits above the entry
below it because it is later work on the same day by his calendar; the machine clock read
2026-09-12 throughout, a day behind, exactly as the entry below records. Every number here was
measured in a browser against the folded preview at the commit this entry ships with. The four
photographed defects were ALSO confirmed on the LIVE build at `home.badgersupports.org` by
fetching the deployed `assets/v/v865ad0e86de3/` bytes — `--maxw-field:340px`,
`input[type=checkbox]{width:22px;height:22px}`, `.wiz-node[data-state="now"] .nm{color:var(--ink)}`
and one `icon("chevron")` — rather than inferred from a local commit.)*

**HIS RULING, ASKED AND ANSWERED BEFORE ANY CODE MOVED: Member type decides, Advisor is its own
group, and a standard field fills its cell.** Both were put to him as the only two questions this
round could not answer from the repository.

**ADVISOR IS A TRAINING GROUP NOW, AND THAT MOVES TRAINING OFF PEOPLE.** `levelOf()` had three
buckets — Director, Volunteer, Staff — and no words for Advisor, so the empty fall-through row
swept every advisor into **Staff**. Any requirement assigned to Staff therefore reached them.
Advisor is now the fourth bucket in both halves and `levels()` emits a fourth checkbox. **An
advisor stops receiving Staff-assigned training the day this deploys.** That is the one change in
this commit that alters who owes what, it is his ruling rather than a repair, and it is written
here rather than left to be discovered on somebody's training page.

**MEMBER TYPE AND ROLE LEVEL ARE DIFFERENT AXES, and reading them as one list was wrong twice in
one hour.** `levelOf()` read `roleLevel || internalTitle` and never read `memberType` — the one
field on the roster whose stated range is exactly "Staff, Volunteer, Advisor" — so a person saved
as Volunteer with the title "SPILL Coordinator" produced the string "spill coordinator", matched
none of exec/director/volunteer, and fell to Staff. The first repair took `memberType` first
unconditionally and resolved **every Executive Director to Staff**, because Member type has no
value that can mean Director. `ops/p22_levelparity.mjs` caught it within the hour, which is the
entire reason that file exists. The rule that shipped: Volunteer or Advisor on Member type is
final; Director is decided by Role level then the title; Staff is what is left; a display title is
reached only when both structured fields are empty.

**THE MEMBER DIRECTORY HAD A THIRD CLASSIFIER AND NOBODY KNEW IT WAS ONE.** `titleRank()` groups
the People page, and one row of its table — `[/\bcoordinator\b/, 50]` — put anybody whose title
contained "Coordinator" in the Staff band (31–60). So the admin roster said Volunteer and the
member directory said Staff, about one person, on the same day. The rank is now CLAMPED into the
band the Member type allows, and the title still decides the ORDER inside it — two Volunteers
still sort by title, they just both sort inside Volunteers. **Staff has no band on purpose**: a
Staff member is legitimately an Executive Director (1) or a Programs Coordinator (50), and a
0–60 band mapped an Associate Director to 24 and printed them under Executive & Directors.

**A CONTRADICTION IS SHOWN, NEVER GUESSED AT.** Member type "Volunteer" beside Role level
"Director" is a data error somebody has to fix. `apLevelWarning()` states both answers and names
the one that wins, on the wizard's Review step and on the full form. It WARNS and never refuses —
a roster import that refused every contradictory row would drop people on the floor.

**THE FIELD CAP WAS TWO CAPS AND A LAYOUT, AND ONLY FIXING ALL THREE MOVED ANYTHING.**
`--maxw-field` was 340px; `.ctl` separately carried `max-width:460px`; and the element rule named
four input types out of ten, so an email field sat at 460px beside a text field at 340px on a form
where every row is the same shape. Both caps now read one token, set to 100%. That alone changed
nothing visible in the resource editor, because **`.frow` is declared TWICE in components.css** —
a grid at line 510 and a flex row near the foot — and the later one won, so `.k` and `.v` were
plain flex items sized BY THEIR CONTENT. Measured in that 680px dialog before: Name 197px,
Description 226, Topic 265, Cost 197, Location 146. After: **450px each**. The two `.frow` rules
are still both there; `.k` and `.v` now carry flex sizes as well as grid ones so the pair renders
correctly under either. **Consolidating the two form models is owed and is NOT done here** — it
is a change to every admin screen rather than to the four he photographed.

**THE QUICK SLIDER WAS A 22px CHECKBOX FOR THE SECOND TIME.** `intranet.css:5774` records the
first, on 14 August, in its own words: "`.sw input` and `.sw > input` carry the SAME specificity,
so the tie broke on source order." That fix deleted the offending rules from the other sheet and
could not stop a new one being written in `components.css` — `input[type=checkbox]{width:22px}`,
(0,1,1), later in the file than `.sw > input`. The knob is absolutely positioned at `left:20px`
and is 18px wide, so it ended at x=38 inside a 22px box: **16px of white circle outside the track,
sitting 3px over the label's first letter.** That is the Coming Up screenshot. The track is now
`[type=checkbox]`-qualified, (0,1,2), which no bare element rule can tie. Measured after: 42×24,
knob 4px inside the track, 14px of clear air before the label. A note is not a check, so
`gates/rules.mjs` now asserts it.

**TWELVE RED DASHED SQUARES WERE ONE MISSPELLED ICON NAME.** `d.icon("chevron")` asks the sprite
for `#i-chevron`; the sprite ships `i-chev-d`. `dom.icon()` sets `data-missing` on a name it
cannot resolve and `components.css:1748` draws `outline:2px dashed var(--status-danger)` on it —
visible, on purpose — so every field chevron on Add an Account painted as a red dashed box.
`chevron` was the ONLY unresolved icon name in the whole of `app.js`.

**THE WIZARD'S CURRENT STEP HAD NO LABEL, NOT A DIM ONE.** Two steppers are declared in
`components.css`: `.wiz-rail > button[aria-current="step"]` paints the node charcoal, and
`.wiz-node[data-state="now"] .nm` set the label span back to `var(--ink)`, which IS charcoal.
Measured: **1.00:1 — identical, not low.** The dark pill stays and the label is white, written
against `[aria-current="step"]` so the ground and the ink are decided by one selector and cannot
drift apart. After: 11.83:1, with a white ring on the pip because `--red` on `--charcoal` is
2.31:1, under WCAG 1.4.11's 3:1 for a control boundary.

**GLASS WIDENS TO EVERY POP-UP AND THE DIAL DOES NOT MOVE.** His 13 September ruling refused 62%
for the bar on a measured 4.09:1; that refused a TRANSPARENCY, not a surface. `--glass-pop` stays
at the 88% he left standing and now reaches nine surfaces instead of one. **The move that made it
work was moving the block to the FOOT of the sheet**: it stood above `.site-header`, and
`.nav-menu` and `.ev-peek` — declared later in the same file — rendered opaque white with the
blur applied, which is glass that is not glass. `dialog.ev-dlg[open]` keeps its own qualifier
because (0,1,1) beats source order. Texture and glass do not stack: the dialog grain goes to 0 on
the two surfaces that set it. Exempt, and stated rather than left to be noticed: `.spot-ov`
(a spotlight's job is a clear hole onto what it points at), the four `::backdrop` scrims (no
text), and `.toast` (two seconds over an unknown ground). All three preference blocks in
`base.css` — reduced transparency, increased contrast, forced colours — name all nine.

**ONE TYPEAHEAD, NOT TWO.** `apCombo()` was a second implementation. It had the placement right —
fixed, parented to the `<dialog>`, flipping above the box, closing on a scroll — and that half was
lifted into `components.combo()` rather than rewritten. What it had wrong: the input carried NO
combobox semantics at all (role, aria-expanded, aria-controls, aria-autocomplete and
aria-activedescendant were all null; the only aria-expanded was on the chevron), it **never opened
while you typed** — the input listener read `if (open) draw()` — and its filter was a bare
`indexOf` with no ranking and no cap, while a measured ranker had been sitting in the resource
finder since August. That ranker is now `BSI.components.match` and the finder's own
`findNorm`/`findPreLen`/`findFuzzy` delegate to it, so there is one fuzzy matcher on this site.

**THE PRIVACY AND TERMS CONTAINER DID NOT REPRODUCE, and that is stated as a failure rather than
papered over.** Measured at 320, 390, 768 and 1280 on `#/module/legal`: horizontal overflow 0 at
every width, no element outside the viewport, no child spilling its parent, three `.legal-doc`
cards at the full container width with equal padding and margins. The deployed build is the same
commit as the source (Netlify deploy `6aa4f9b39ab44b0008263709`, `commit_ref 8fa1827`), so there
is no divergence to explain it either. **Nothing was changed on that page.** If the problem is
real it is on a surface these four widths do not cover — a specific browser, a zoom level, or the
notice DIALOG rather than the page — and it needs one screenshot to place.

**WHAT IS STILL OWED, so it is in the file the next builder opens rather than in this one:**
the two `.frow` models in one sheet (paid 25 Oct 2026, SIGNIN-PARITY: one `.frow`, and the event
pop-ups build `.k` and `.v` like every other form); the near-duplicate control declaration at
`intranet.css:239`, which restates the same field's font, padding and border a fourth time; and
`.ev-trow select`'s 180px cap, which is kept deliberately because a closed list of six team names
in a 700px box reads as a mistake.

---

## 2026-09-13 — the glass stays at 72%, the announcement hint leaves the frame, and the type floor is re-cut

*(His three rulings are dated 13 September, as he gave them. Every measurement below was taken at
2026-09-12 01:39 by this machine's clock, which is a day behind that; the readings are stamped with
the clock rather than with the instruction.)*

**THE RAISED TRANSPARENCY IS NOT APPLIED. `--glass-bar` stays at 72% and `--glass-pop` at 88%.**
He ruled 62% and 72% from what the Motion Bench showed him, with the standing guard that those two
numbers had never been contrast-measured. Measured, **62% fails**: the worst string in the bar falls
to **4.09:1** against the 4.5:1 AA floor this site holds, on `#/area/wellness`, where the header
crosses the hero photograph. The string is "Admin" at 14.4px.

| `--glass-bar` | worst string on the glass | bottom rule |
|---|---|---|
| **62%** | **4.09:1 — below the floor** | 1.45:1 |
| 64% | **4.31:1 — below the floor** | 1.44:1 |
| 66% | 4.52:1 — clears by 0.02 | 1.44:1 |
| 68% | 4.74:1 | 1.44:1 |
| 70% | 4.96:1 | 1.45:1 |
| **72% (unchanged)** | **5.25:1** | 1.45:1 |

**The lowest tested value that clears is 66%, and its margin is 0.02**, which is inside the noise of
a pixel measurement; 68% is the first with real margin. That choice is his and the difference was not
split. A pure-black backdrop, as a bound, gives 4.69:1 at 62% rising to 5.98:1 at 72%. The pop-up
over its own scrim at 88% holds **5.44:1** on its worst string, measured against the darkest ground
sampled in the panel, so that half of the ruling would have been safe on its own.

**Only a photograph drives it down.** The two other content kinds named in the ruling — a dark date
number and a coloured kind line — hold above 9:1 at every value tested. Glass over a photograph is
the case, and it is the case at every route where a hero image can pass under a sticky bar.

**The bottom rule measures about 1.45:1 at every value INCLUDING the 72% already shipped.** That is
not caused by anything considered here and it reads the same today. Softening it was Stage 6's stated
intent — "the hard divider becomes a short fade" — so WCAG 1.4.11's 3:1 is probably the wrong test
for a decorative seam, but the number is recorded rather than left to be discovered.

**HOW IT WAS MEASURED, because the first two attempts were wrong and a wrong contrast number is worse
than none.** The first rig reported a flat 7.03:1 at every alpha: that is white-on-red, the nav count
bubbles, which sit on their own opaque pill and never touch the glass. Strings whose own ancestry
paints a ground are now excluded and named. Its border column was blank at every value because
`color-mix()` computes to `color(srgb r g b / a)` and the colour parser only knew `rgb()`/`rgba()`.
And the ground under each string is isolated by setting the bar's text `visibility:hidden` and
screenshotting — layout does not move and the backdrop does not change, so what is sampled under each
glyph box is exactly the ground that glyph sits on.

**THE ANNOUNCEMENT HINT MOVES OUT OF THE CONTROL'S GRAVITY.** Two sentences sat under the image field
on the announcements form at rest — commentary on a control, which is Rule 0, and the same shape
returning: `intranet.css:1401` records `.photo-help`, the last two-sentence helper under this exact
field, being struck on 12 August 2026. His ruling: move it outside the frame, do not delete it. It now
sits below the form, addressed to the pane, which is the shape the sign-in round settled on 11 August.
The words and the edit key are untouched, so a director's saved wording survives.

**The error did not go with it, and that is the whole of the split.** The old node was BOTH the hint
and the error target, swapping its class and text between them; carrying it below the form would have
carried the error away from the field it is about. An empty `.form-error` slot stays under the field —
an error is one of Rule 0's three named exceptions — and `.form-error:empty` is `display:none`, so at
rest there is nothing under the control at all. Measured at 1280, 390 and 320: nothing renders in the
40px beneath the input at rest, the sentence is below the form at every width, it is 15.36px, and
horizontal overflow is 0.

**THE TYPE-FLOOR BASELINE IS RE-CUT TO 1120, AND NO STAGE REMOVED THE TWENTY-FOUR.** He asked which
of the seven did, so the next person could tell an improvement from a drift. The answer is none of
them. All 24 sit in one bucket on `#/admin/events` — the weekday label on an event ROW, a
`<span class="dow">` outside any `.date-block`, which the gate counts because the 11px date-edge floor
may only be spent inside one. That bucket was 18 visible per width when 1144 was recorded and is 12
now: six per width, four widths. The demo events are seeded relative to the clock, so that route
lists whatever is still upcoming and the count tracks the seeded calendar rather than the code. **It
will rise again with no commit behind it.** Stages 3, 6 and 7 were the only ones to land between the
two measurements and none of them renders an event row.

It is known to be real rather than a short walk because the re-measurement reports the same 31,818
elements across the same 66 routes at the same four widths, and the same 492 in the prose band — only
the edge-floor band moved. A gate that had simply measured less would have moved both. The ratchet
rules are unchanged: a rise is a P0, and so is a fall of more than half.

---

## 2026-09-12 — the apple-design port lands, the quick slider is struck, and five checks are found passing defects

**All seven live stages are built on `apple-design-stage1`, one commit each.** Build order held:
1 → 2 → 3, then 4, then 5 → 6, then 7. Stage 8 stays struck. Stage 0 is published on `main` at
`ac3b8fa`, and the plan's status line — which still said "unpushed" — is corrected.

**HIS RULING, 12 September 2026: the quick-slider half of Stage 3 is STRUCK; the edit pop-up half
is built.** The plan asks the quick slider to gain "grab-offset tracking, rubber-banding past both
ends, and notch selection from the projected resting point". There is no such control:
`components.quickSlider()` builds `<input type="checkbox" role="switch">` and `events.js sw()`
builds `<button aria-pressed>`, both two-state, and between them they carry ZERO pointerdown,
pointermove, pointerup or touch handlers. `intranet.css:6777` records the decision in writing —
"`.qs / .qs-track / .qs-knob` — the site's switch is components.quickSlider's `.sw`, a real
checkbox. The preview's role=switch `<button>` was a stand-in for it." There are no notches to
select and no ends to rubber-band past, and building the draggable control would have reversed a
recorded decision AND broken the plan's own controlling constraint, that no control moves and
nothing gains a step. **Struck the way Stage 8 was struck, with the reason kept so nobody proposes
it again.** §2, §3, §5, §6 and §9 keep the edit pop-up as their only adoption site, and it now
carries all of them: the origin at the pencil, 1:1 drag, rubber-band upward, velocity handoff,
momentum projection and interruptibility, all in `components.dialog()`.

**AD-1 contradicted `badger-intranet-design` and the skill won, on instruction.** Its
reduced-motion criterion read "the pressed state appears with no transition", which permits a
transform to appear instantly. The skill rules a press under reduced motion a colour or opacity
change and NEVER a transform, because `intranet.css:2007-2010` records the reasoning: WCAG 2.3.3
covers motion triggered by interaction, a cross-fade is outside its scope and a transform is
inside it. Measured after the change: `filter: brightness(0.92)`, `transform: none`.

**Chromium does NOT drop `:active` when the pointer leaves the element mid-press, so §10's cancel
had to be written.** `gates/press.mjs` measured `.btn-primary` still fully pressed 200px away from
the pointer. `:hover` is the cancel, scoped to `@media (hover: hover)` because on a touch screen
`:hover` is either never set or set stickily, and a flat rule would delete the press on the one
device class §1 was adopted for. The touch side needed nothing: a real CDP touch sequence shows
Chromium defers `:active` until it knows the gesture is not a scroll, which is AD-1's Watch note
answered by measurement rather than by looking.

**FIVE CHECKS WERE FOUND PASSING DEFECTS IN ONE RUN, and every one was caught by something other
than itself.** They are recorded together because the pattern is the point.

1. **A closing script tag in a shipped JS file truncates it, comment included.** `motion.js`
   described the fold's exact-string mechanism and quoted the tag; 1,335 of its 10,774 bytes
   reached the preview, `BSI.motion` was undefined while every sibling loaded, and the demo
   director could no longer sign in. `node --check` passed because the file is valid JavaScript;
   the fold reported success because `swap()` verifies only that the TAG was found, never that the
   result parses; `ops/p21_motion.mjs` passed 23 of 23 because it runs the file in node where
   there is no HTML parser. Found by `gates/type_floor.mjs` failing to sign in while measuring
   something else. Now a case in p21_motion over every file the fold inlines.
2. **The same mistake twice more, in comments that named the pattern their scanner matches.**
   `type_floor.mjs`'s comment explaining the route-list problem quoted the literal form
   `honest.mjs` H6 matches, and re-triggered it. A file that describes a scanner must not spell
   what the scanner reads.
3. **`gates/glass.mjs` was measuring the wrong part of the document.**
   `page.screenshot({clip})` takes PAGE coordinates and `getBoundingClientRect` gives VIEWPORT
   ones; for a sticky header they agree at scrollY 0 and diverge at 700. It read 20.01 mean
   channel steps of difference over an OPAQUE bar and called it see-through. `cal_glass` caught it
   as case 1 MISSED, twice. `locator.screenshot()` captures the element where it is.
4. **`gates/prefs.mjs` measured a focus ring on an element that was not focused.** `el.focus()`
   does not satisfy `:focus-visible`, which is a heuristic about HOW focus arrived, so the 3px it
   reported belonged to nothing. It presses Tab now.
5. **`gates/popup.mjs` was testing a distinction without a difference, and `cal_popup` said so
   twice.** Its case for the 250 px/s velocity threshold could never fail: putting the threshold
   out of reach routes the same flick to the momentum projection, which carries it 499px and
   dismisses it anyway, so both rules agree and nothing changes on screen. The two rules are now
   isolated — a fast short throw the position rule cannot explain, and a glide under both
   thresholds that only momentum can carry past. Its first run also reported three failures that
   were all the test's own: an origin assertion that did not know about the clamp it was
   measuring, a "slow" drag that was 330 px/s and 43% of the panel, and two assertions reading a
   panel a previous one had already dismissed.

**A transform at rest would have re-anchored a picker nobody was looking at.** `.ap-drop` is
`position: fixed` and parented INTO the `<dialog>` on purpose (`components.css:495`), because
`.dlg-body` scrolls. An unconditional `transform: translateY(0)` on `.dlg` — the obvious way to
write a draggable panel — makes the dialog the containing block for it, on every admin dialog, at
rest. The transform is behind a class that exists only while a finger is on the panel or a spring
is returning it, and `gates/popup.mjs` asserts the resting state carries none.

**The glass feature query must test `color-mix()` as well as `backdrop-filter`, and no check on
this machine could have found it.** A custom property accepts any token stream, so an engine that
cannot parse `color-mix` registers `--glass-bar` happily and then discards
`background: var(--glass-bar)` as invalid AT COMPUTED-VALUE TIME — which falls back to the
property's INITIAL value, `transparent`, and not to the opaque rule above it. `backdrop-filter`
shipped in Safari 9 and Chrome 76; `color-mix` in Safari 16.2 and Chrome 111. An iOS 15 phone is
exactly that engine and would have been served transparent chrome over scrolling text. Found by
reasoning about the fallback rather than by rendering it, because every machine that runs these
gates supports both.

**The type-floor debt is 1,144 and the check is a ratchet, not a target.** Measured signed in
across 66 routes at four widths: 31,818 elements carry their own text and 1,144 sit under the
floor their ROLE is entitled to — 652 spending the 11px date edge outside `.date-block`, 492 of
prose under 14.4px. Every one pre-existing, and the two bands are the two tokens `tokens.css`
itself marks LEGACY. The plan's check — "no computed font-size below 14.4px on any screen" —
cannot be written as stated: `--fs-grid` is 12.48px and `--fs-dateedge` is 11px on purpose, so a
flat rule forbids a permitted state. A rise is a P0; so is a fall of more than half, because the
cheapest way to make a ratchet green forever is to break the measurement under it.

**Stage 7's plan text was wrong in three of its four parts.** `.msg-warn` had 16 live call sites
and `.msg-ok` had 7 before this run; `.msg-info` was the only kind that did not exist. And "Rule 0.
Not broken" is false of the tree today: `app.js:32770` renders two sentences under `#ann-img-url`
at rest and `app.js:32821` turns that node into the error, so the site's only inline validator is
built on a Rule 0 breach. It is left alone — the sentence is arguably load-bearing, and a
load-bearing sentence is shown to him, not deleted inside a refactor.

**Every duration remains a token.** `node ops/audit.mjs --id=motion_tokens` reports 0 findings
after each of the six commits.

---

## 2026-09-11 — the audit patch copies leave the snapshot, the motion gate reads the longhand, and three folders stay open

**`season-wiring.patch` stays tracked; 151 other files leave the WIP snapshot.** His ruling: the
patch is unapplied forward work, named by `MAP.md`, `HALLOWEEN-THEME-NOTE.md`, this file and three
documents under `seasonal-themes/`, and an untracked patch is absent from a fresh clone. What left
is the 147 `.patch` files under `archive/audit-20260916/2026-09-04/` — 87 in `batch3plus-v2/patches` and 54 in
`batch3plus/patches`, both earlier cuts of the 92-patch series main already tracks under
`_final/batch3plus-final/patches` (all 141 of their subjects are in it), and six `fix-*.patch` files
directly in the folder — and four media files under `archive/history-20260916/20260825/`: two compliance-email
GIFs and two zips. They were chosen by path, never as "binaries". The snapshot was rewritten to drop
exactly those paths and the five Stage 0 commits replayed onto it unchanged. `.gitignore` names each
location and nothing wider, because 109 sibling patches, the four GIFs under `repo/assets/email/` and
the other 151 files in the history folder stay tracked; `git ls-files -z | git check-ignore --stdin
-z --no-index -v` names only the two admin previews that matched before. All 151 are on disk, copied
with SHA-256 sums to `_preserve-stage0-closeout-20260911/` beside the repository, and the local
branch `backup/stage0-closeout-pre` still carries them; `archive/INDEX.md` records all three places.
Four tracked scripts need patches a fresh clone no longer has: `land-h07-spill-ordering.sh`,
`land-roundtrip-contacts.sh`, and the `apply.sh` of `batch3plus/` and of `batch3plus-v2/`.

**The motion gate covers the longhand, and the reduced-motion kill switches stay literal, found by
brace depth.** `gates/motion_tokens.mjs` matches `transition-duration:` as well as `transition:`, and
exempts the longhand only, and only inside `@media (prefers-reduced-motion: reduce)`. Each of the
three conditions is one a simpler gate gets wrong: the block is found by counting braces, because
`intranet.css:2016` is a sibling rule inside the block that opens at 2011; the query must read
`reduce`, never the bare feature name, because a `no-preference` block is where live motion is
switched on, and a comma list counts only when every query in it reads `reduce`, because
`(prefers-reduced-motion: reduce), (min-width: 1px)` applies to everybody; and the shorthand is
never exempt, because the 22 inside reduce blocks today, all `transition:none`, are where a
duration added later would hide. Five longhands are exempt: `base.css:291`, `components.css:2248`, `intranet.css:2013` and
`2016`, `skills-guide.css:624`.

**Four more rulings the same day, on a question put to him.** The 10 September verification refuted
the gate's first version — `TRANSITION:`, `202MS`, `-webkit-transition:` and `var(--DUR-1)` all passed
it silently — and he ruled the fix into the same change rather than leaving it for Stage 1: any
letter case, any vendor prefix, wrong-case and mistyped tokens, and a literal written as a `var()`
fallback reported as a second copy. `cal_motion_tokens` has its own honesty row, the only calibration
that had none, so `node ops/audit.mjs` runs it — and, since a missed case now ends on a FAIL line,
reads it as red when it misses. The port plan marks its superseded "nearest token" and
"zero visible change" sentences and corrects its status line. `docs/CHECKS.md` names `motion_tokens`
in the layout row and counts the honesty rows as they stand.

**The three held folders are ignored, and stay on this machine.** `_review_materials_codex_2026-09-04/` (the 4 September
outside review, 13 files, cited by seven other tracked documents), `_skills-20260906/` (the 5–6 September
skill changes and their packages, 64 files: every loose file has a byte-identical copy elsewhere on
this machine, the five newest only in the Claude desktop app's skill cache, and its eight `.skill`
packages exist only here) and `season-tools/`
(the seasonal layer's preview builder and verifiers, 7 files) stay on disk, untracked and unignored.
The commit guard refuses five files in them, for the fictional demo addresses `robinalva@`, `demo@`
and `director@wisc.edu`. **Ruled the same day, all three the same way:** a dated sentence each in
`.gitignore`, so they stay on this machine and out of the repository. Committing them would put
demo addresses past the guard and 1.2 MB of packages into history; deleting them would lose the
outside review and the seasonal layer's 45-assertion verification, which tracked documents cite and
nothing else holds.

## 2026-09-10 — transition durations map by role, and the seasonal theme leaves the shipped assets

**His ruling on the twenty-eight durations no token equalled:** map by ROLE, never by the nearest
number. The roles are the comments in `tokens.css` section 11: `--dur-1` 120ms is a hover or a
colour change, `--dur-2` 160ms a state change with movement, `--dur-3` 200ms something opening or
growing. A hover tint or a shadow lift is `--dur-1`; a rotate, a knob sliding, a dot advancing, a
tilt is `--dur-2`; a fold expanding or a width growing is `--dur-3`. This replaced two sentences of
the 8 September plan, "the nearest existing token" and the zero-visible-change contract. Twenty-eight
durations moved by 10 to 30 ms on purpose; fifteen more and one easing were equal-value lookups.
Three tokens were added for values with no home: `--dur-4` 400ms for two photograph hovers,
`--dur-slide` 220ms and `--ease-slide` for the map settle, which `app.js` waits a hard-coded 260ms
for. The full table is in the commit "Every transition duration reads from tokens.css, and
twenty-eight of them change by role."

**Two edge cases he kept as ruled.** The wizard rail pip changes only colour but is "a dot
advancing", so `--dur-2`. The event switch recolours its track at `--dur-1` and slides its knob at
`--dur-2`, while the older switch keeps its knob at `--dur-1` because it was already tokenised and
outside the set. "A fold expanding" matched nothing: no fold animates its height, so fold chevrons
are rotates at `--dur-2`.

**The gate is tier 2.** `gates/motion_tokens.mjs` with `cal_motion_tokens.mjs`, because a returning
literal is invisible to a member, which is `docs/CHECKS.md`'s rule for the audit pass.

**The seasonal theme leaves `repo/assets/`** for `seasonal-themes/assets-themes/` until it is
wired. The build ships everything under `repo/assets`, and an unwired `season.js` that calls
`console.warn` was a build P0 that also stopped the local check rig before any database suite ran.
It moves back when `season-wiring.patch` is applied.

**Two housekeeping rulings the same day.** The WIP snapshot of the working tree was rewritten to
drop a personal receipts PDF and Python bytecode, both now ignored, and twenty-three byte-identical
Finder duplicates; `undefined/`, 12 MB of mutation-rig scratch, was deleted. Three scratch folders
stay on disk, untracked and unignored, pending a ruling on the fictional demo addresses inside them
that the commit guard refuses.

## 2026-08-17 — profile photographs are Drive links, and two rulings

**His standing decision:** *"Always keep them in drive, the new standard will be to have all photos
be drive links."* Thirty-eight member photographs were loaded into `kv` as `photo:<username>`,
normalised to `https://lh3.googleusercontent.com/d/<id>=w400`. The width is chosen, not copied:
avatars draw at 34/60/96 CSS px, so 96 x 2 rounds up through this repo's ladder to 400.

**No bulk-photo interface was built, deliberately.** He ruled it a one-time load. `setPhoto` remains
tier `user` and writes only `photo:${session.u}`; there is still no admin write path, and
`adminSaveOverrides` is still fenced off from `photo:` rows. Do not build one unless he asks again.

**The Alumni Advisor stays out of the Executive leadership row.** `EXEC_POSTS` names four posts and
that is the whole list. His ruling: the row is headed "Who Leads Badger Supports" and it should show
exactly the students who run the organisation, so a fifth card for an advisory role is refused. He
remains findable in the member list. This is a governance decision, not an omission — do not
"fix" it.

### The defect the load exposed, and why no check saw it

`imgSrc()` resolved a FILENAME and had no branch for an address, so a full URL fell through to
`"assets/img/photos/" + file` and 404'd. The member list was unaffected — it writes `src` directly —
but every leadership card goes through `photo()`, which calls `imgSrc()`, and **those cards have
therefore never once drawn a person's own photograph.** Before this load the only stored photo was a
base64 data URL, which broke by the identical route. Nobody noticed because nobody had a photo.

Fixed in **both** copies of the resolver — `repo/assets/js/app.js` and `repo/assets/js/ui/dom.js`,
kept in step by name the same way `IMG_HOSTS` is — by returning the string untouched when it matches
`/^(?:https?:|data:)/i`.

**Found by looking at the page, not by a gate**, and that is the point worth keeping: the audit in
`badger-drive-images` pairs a slot to a shipped file by sha256, so a slot drawing a REMOTE address
is outside what it measures. A check that a leadership card renders a non-shipped photograph does
not exist. The calibration for one, if it is ever written: set a person's stored photo to an address
and assert the card's `naturalWidth` is greater than 2.

**Reaching the database, for the next person who needs to.** The Netlify MCP connector cannot run
SQL. `NETLIFY_DATABASE_URL` is not a project variable — `getDatabase()` is provisioned by the
extension at function runtime, so `netlify dev:exec` has nothing to inject. The string comes from
`npx netlify-cli db status` or the project's **Database** page, which also carries the
"Allow personal access tokens full access" switch that must be on to write and off afterwards.
`pg` on 5432 does not work from the Cowork container — the host resolves to IPv6 only and TCP times
out; `@neondatabase/serverless`'s HTTP driver rides 443 and does.

---

## 2026-08-14 — the reorganisation

Six read-only investigators read the instructions, the front end, the back end, the checking
machinery, the preview artefacts and the work state. Nicholas ruled on four questions. Nothing in
`repo/` or `netlify/` was changed.

### His four rulings

1. **Home ships first**, cut into four batches. Events conformance is deferred, not written off.
2. **Deep cut, nothing deleted.** Everything superseded moved to `_archive-20260814/`.
3. **Re-key the overrides first**, as its own shipped batch, before any screen is rebuilt.
4. **Two check tiers.** *"The 7 that run on every change should be the minimum necessary to get the
   site working as it is expected for the user experience, and it should be written to actually try
   and catch the most things."* The other forty-four go into one audit pass he will add security
   and fail-safe checks to.

### What changed

| Change | Why |
|---|---|
| Seventeen root documents → six | session-start reading was ~68 KB across four files, over its own 60 KB budget, and the check meant to catch that was measuring the wrong thing |
| `RUN.md`, `TRANSFER.md`, `CLAUDE.md` merged into `START-HERE.md` + `ARCHITECTURE.md` | three documents each claimed to govern process, and `TRANSFER.md` carried a concurrency rule that was never measured and is wrong |
| `BUILD-STATE.md` (308 KB) → a twelve-line block in `WORK.md` | its own block declared a twelve-line ceiling and held thirteen keys, one of them labelled "retired" while still inside the markers |
| `DEFECTS.md` and `WAITING-ON-PEOPLE.md` folded into `WORK.md` | seven defect rows read OPEN permanently while a later section of the same file closed them, and a standing correction table had been built to work around it |
| Seven tier-1 gates → five, with a new `render` check | four of the seven were narrow; none of them would have caught an invisible primary button, which is the shape of most defects Nicholas has reported himself |
| Forty-four orphaned checks → one registry, one command | including `honest.mjs`, whose job is auditing the other checks and which had never been wired to anything |
| Six hand-maintained route lists → `gates/routes.json` | eight copies of one fact, in files that do not run automatically, so a missed edit was caught by nobody |
| A preview standard with a mechanical checker | the events port was transcribed from a description rather than the prototype, and the card lost 524 px of design down to 222 px |

### What was preserved, and why

- **The tier system on every action, and the two boot-time assertions that refuse to start on an
  untiered action or an over-reaching grant.** This is the best safety mechanism in the system.
- **Append-only enforcement by database trigger** on `acceptances` and `notice_versions`. A consent
  record that can be edited is not a consent record.
- **The build lock**, downgraded in status, not removed. It is a presence signal and has never been
  a gate.
- **The docs budget, the brief-to-criteria check and the queue integrity check** — all three are
  actually wired and each closes a documented incident.
- **`check.mjs`'s stdout requirement**: a step whose output does not match a findings line is a hard
  failure. This is the fix for the day five gates printed "ok — clean" without executing.
- **Every rule about honest checking** — mutation tests, no mirror assertions, break each guard
  separately, compare against a pristine copy. Those were paid for and none of them cost time.

### What actually shipped this session

- Six new root documents; fourteen archived with supersession banners and an index saying what was
  *not* carried forward. `CLAUDE.md` 9,733 B → 1,988 B.
- `gates/routes.json` — one route manifest, 61 addresses, replacing nine copies of the same fact.
- `gates/render.mjs` and `gates/cal_render.mjs` — the new tier-1 check and its calibration, 7 of 7
  cases holding, both negative cases carrying a control injection that must fire.
- `gates/registry.mjs` (136 rows) and a rewritten `ops/audit.mjs` — one command, one report,
  one row to add a check.
- `ops/check.mjs` regrouped into build / contract / content / safety / render.
- Three document checks repaired. Two of them shared a regex bug that made their headline
  assertions no-ops; one had been comparing against a baseline taken before a rewrite and calling
  the difference 261 lost criteria.
- **One real site fix.** The new render check found a copy key on six Skills Guide lessons carrying
  two different labels — derived from a link's URL, so a director editing one would silently have
  rewritten the other. Five lessons re-keyed; the first keeps its key so no saved override is
  orphaned. Tier 1 is green.
- `tools/preview_kit/` and `tools/preview_check.py` — the preview harness and its seven mechanical
  checks, calibrated, and run against both real previews.
- `tools/rekey_export.py`, `tools/rekey_plan.md`, `out/rekey/` — batch 0, specified and measured,
  not executed.

### What was not done, deliberately

- **The Mock was not extracted from `app.js`.** It is 5,155 lines interleaved with the UI, and it
  only has to move if `app.js` is replaced wholesale. Porting screen by screen leaves it working.
- **No stable backend was rewritten.** The capability modules in `ARCHITECTURE.md` §4 are a naming
  and grouping of what already exists, not a refactor.
- **Only one site file changed** — `repo/assets/js/module-skills.js`, the key collision above.
  `netlify/` is untouched and no backend behaviour moved.

### His closing rulings, same day

5. **Push this.** The only member-visible change is the key fix.
6. **`AUDIT.md` + `AUDIT-CHECKS.md`: mine it, then write it off.** Read both, extract anything the
   two-tier system does not cover, register it, and close them. An hour or two of reading, owed
   before the Admin design round. Until that happens they stay archived and non-governing.
7. **Training's repair moves to the server.** Derive the module addresses into the function bundle
   at build time, the same way the gated-module list already is. Then the server enforces its own
   rule and a rebuilt Training screen cannot break by forgetting to call through the seam. Roughly
   a day, both halves. **This is a prerequisite of the Training batches, not part of them.**
8. **Consolidate the laptop's four package copies** into one dated backup — compare first, report
   anything present in a copy and missing from the live package, move the rest aside. Nothing
   deleted by me.

### Still needs his decision

1. **`DEF-A607`** — three documents, three states. Needs one look at the live site, not a ruling.
2. The seven questions in `WORK.md` under "Waiting on Nicholas", the first of which has a 24-hour
   reporting window attached.

---

## Standing decisions carried forward

Dated where the record gives a date. These were settled before this session and are not re-opened.

- **2026-08-12** · The approved sign-in design is the sign-in page. No site header, nav, sub-nav or
  footer on that route.
- **2026-08-11** · The events colour system wins sitewide; blue is Workshops. Colour means
  ownership, never category — six hues and grey, resolving type → primary contact's directorate →
  grey.
- **2026-08-11** · Home and Training are the base design system. The two hero photos stay; consent
  is held.
- **2026-08-11** · No helper text unless he has seen it and approved it. A sentence he has struck
  may return *outside* the frame — the rule is about position, not about whether a sentence may
  exist.
- **2026-08-11** · Hide, never delete. Everything hidden goes to a recoverable list carrying who hid
  it and when.
- **2026-08-11** · The round pencil, top right, opening a pop-up — never an inline panel. One row
  per field. The sparkle wizard in the bottom toolbar of any long form.
- **2026-08-11** · Nothing below 14 px on any screen.
- **2026-08-09** · Ceremony scales with risk. A one-line CSS fix does not get the loop a backend
  refactor gets.
- **2026-08-07** · Every session ships two or three small visible improvements alongside the big
  one, and ends with a handoff prompt as well as the publish command.
- **2026-08-03** · Read-only by default; writes are git-gated; the lock can never gate a build.
- **2026-08-02** · Executive is the fifth directorate, renamed from Business & Operations. Display
  only — the area id stays `business`.
- **2026-08-02** · "Engagement", never "Communications & Engagement". "Event types" and "Roles",
  everywhere.
- **Standing** · Scope ceiling: a members' site with a friendly tracker. No LMS, no roles beyond
  member/director/super, no email. Notifications are in-app only.
- **Standing** · Peer support only. Not therapy, diagnosis, treatment, case management or emergency
  services.

- **2026-08-14** · **Restore Points STAY.** He was asked to remove them as non-functional and ruled
  *leave it alone*: the feature works (a registered check saves a point, deletes a link, restores,
  and the link comes back), a rename and a step-by-step wizard are already planned for it, and two
  planned features save a point before they write. Item 10 of that batch was struck on his word.
- **2026-08-14** · **The page ground is DOTS, not the kraft grain.** He was shown that the grain is
  what is on the page today, that he had rejected a dotted build on 2 August for reading as dark
  polka dots, and that the dots he remembered are the approved sign-in design's. He chose the dots.
  Restored from `docs/signin-rebuild/approved-preview.html` byte for byte — two radial layers at
  7px `rgba(57,55,55,.045)` and 11px `rgba(57,55,55,.030)`, offset `0 0, 4px 5px` — declared once
  in `tokens.css` and read by both `.paper` and the page layer. **Do not retune these by taste.**
  The per-surface Q34 strengths on panels, cards, dialogs, sign-in and Admin are untouched.
- **2026-08-14, closing round** · Three things left open by the copy batch were put to him and he
  ruled **leave all three as they are.** (a) **The dots stay at the approved strength** — not
  darkened, and no side-by-side round; the sign-in values are the values. (b) **The team page keeps
  its own "Edit Page" button** — the two controls do different jobs and differently-named is honest.
  (c) **The Home walkthrough stays in the code and unreachable** — not deleted, not re-homed.
  Nothing on the site changed as a result; this exists so nobody re-asks.
- **2026-08-14** · **The floating edit control stays floating and is now called "Edit".** He was
  asked to move it to the bottom of Home as a normal button and ruled against moving it. It is one
  control shared by every page a director can edit; the area page's own button keeps its own name
  until he rules on that separately.
- **2026-08-14** · **A finished training item says nothing.** The word came off the ribbon, off the
  state pill and off the due line; the circular tick is the only completion signal and nothing
  replaced the word. His ruling on the module head the same day — *"the heading and both lines"* —
  took the outcome sentence, the Learning Outcomes label and the sentence under it off every module
  on every track. The DATA stays in the module files: `mod.outcome` is transcribed from the deck
  and authored content is not ours to delete, only to stop rendering.
- **2026-08-14** · **The hero's hollow People button keeps its hollow fill.** His words: *"I like
  the hollowed out button for People and it should remain that way."* Only the label changed, and
  only because a `:visited` rule outranked it. **A contrast sweep cannot see this class of defect** —
  browsers refuse to report `:visited` to script — so it read clean at three widths and was found
  in a screenshot he sent.

---

## Reversals worth remembering

- **The closed sign-in panel** (2026-08-03) was amended on 2026-08-11 — but only because the ruling
  was quoted back and a question was asked rather than overridden quietly. Every option on the table
  contradicted it, and asking produced a better answer than either side had. **Name the ruling you
  are about to overturn.**
- **"One suite at a time"** was written into four documents and was never measured. Ten concurrent
  lanes measured byte-identical to their solo runs. The real constraint is that nothing may refold
  the preview while something is reading it.
- **A hard sitewide copy cut** was authorised by button and cancelled mid-run for *"just give me a
  CSV"*. A request he composes himself outranks a button answer to options someone else wrote.

## The bundle split — 15 August 2026

**Ruled twice and now built.** *"Admin strings are served from the function's response, not from
the static files"*, then, asked again in plain words with the cost of each order in the option:
*"Actually I want it before the screens."* It is built, it is green, and it went before Shell B.

**The rule is POSITIONAL, not by key, and that is the decision.** The obvious design — strip every
key with an admin-looking prefix — would have blanked **69 member-facing strings**. `app:top:` is
not a namespace: it is an auto-derived scope name meaning *declared at the top level of app.js*,
and it splits 75 admin against 69 not — the weekday and month names every date on the site formats
through, the event-type and role vocabularies, the area colour-band labels, the contact categories,
the rank words. `app:paint:` splits 47/37 and `app:import:` 39/10 for the same reason. So the
boundary is two markers in the source, and the build refuses if a key inside them is also used
outside them.

**A key used on both sides keeps its literal.** One exists today —
`app:adminNotice:no-history`, which renders in the notice pane and in the in-place notice editor
on a page outside Admin. It is a named exception in `ops/publish.mjs` with its reason written
beside it, never a rule, so the next collision still stops the build. Renaming one of the two call
sites was the tidier fix and is the wrong one: an edit key is a copy-sheet key, and a director who
had already rewritten that sentence would find their edit orphaned on one screen.

## The rail contrast defect is not live — 15 August 2026

He spotted red-on-a-dark-ground in the Admin design preview and it is real **there**. Measured
against the shipped rail: red on white **7.03:1**, red on cream **5.94:1** — both clear AA. The
1.00–1.38:1 failure needs a pane tone behind the item, and only Shell B puts one there. **The two
declarations stay until Shell B lands, and the fix ships in the same edit as the tone.** Deleting
them now would take the red off the rail he looks at today and buy nothing.

## The sign-in retention promise is deleted, not reworded — 15 August 2026

`#/admin/signin` said *"The 100 most recent sign-ins are retained."* It was false: the 100 is a
DISPLAY limit and nothing anywhere deletes a sign-in row. Offered the three real options — reword
it, make it true by deleting old rows, or remove it — he ruled **remove it entirely**. Nothing
replaces it; the "Showing X–Y of Z" line beside it is true and computed. This is the second time
this exact claim has been found in this build, the first being in the privacy notice on 3 August.

## Shell B and the count bubbles — 15 August 2026

**The rail is the navigation and there is no landing page.** `#/admin` opens on the first pane of
the current section. The five-drawer landing, the tile grid and the flat admin sub-nav strip are
all deleted. `#/admin` came out of `gates/routes.json` in the same edit, which is what
`gates/route_manifest.mjs` was built to demand the day the landing renderer stopped existing.

**"I no longer want the count bubbles so you can remove that from the site."** Every count badge is
gone from every admin pane. **This overturns design-round ruling 5** (People and Training carry a
badge, Events and Content carry none) and it is what made the rail buildable at all — the badges
were computed inside the landing that Shell B deletes, which was the batch's only real dependency.
**The two badges on the site's own top nav stay.** Asked separately, because those reach members: a
member still sees the red number beside Training when they owe something. He ruled they stay.

**A section opens on the pane you go there to LOOK at, not the one that changes things.** Array
order used to decide tile order and now decides where a section lands, which is a different job. So
Events moved ahead of Events Spreadsheet — **reversing the tile order ruled on 11 August, which was
about tiles that no longer exist** — and Sign-In Activity moved to the front of Maintenance, which
otherwise opened a director one click from restoring the whole site.

**The sentence under every pane title is gone**, ruling 12 applied to the one place it appeared on
all nineteen screens. The `admin:pane:<id>:note` keys still exist and any override saved under one
is untouched, so restoring the line is a one-line change and nobody's edit was thrown away.

**The rail contrast fix shipped in the same edit as the tone, never before it.** Measured on the
live screen afterwards: all five sections run 5.93:1 to 9.69:1 for label and icon. Putting the red
back reproduces the design round's own numbers exactly — 1.00:1 on Training, 1.38:1 on People.

## The Admin navigation goes back to cards — preview round, 15 August 2026

**His instruction, the same day the rail shipped:** *"The current Admin navigation direction is not
correct. The goal is to return to the earlier concept where Admin options are presented as a set of
side cards, not as a long list of menu items."* **This overturns Shell B**, ruled 14 August and
live since that morning as `96dc68b`. The rail and the pane list are the "long list"; the tile
grid that Shell B deleted is the "earlier concept". A card model here is a REVIVAL, and the
deleted markup is recoverable from git.

**PREVIEW ONLY. Nothing was ported, published or reverted.** The session that built it touched
`ADMIN-CARDS-PREVIEW.html`, `tools/extract_admin_inventory.py` and one hardcoded count in
`tools/fold_admin_preview.py`. Nothing under `repo/`, `netlify/` or `gates/`.

**Three rulings, 15 August:**

1. **No line under a section name.** The preview offered it as a switch because his brief permitted
   "a restrained description"; that contradicts his own *"I really hate helper text"* (11 Aug) and
   *"strike every sentence under a control in Admin"* (14 Aug). Quoted back, he ruled it off, and
   **the control was stripped from the file** rather than left switched off.
2. **The live navigation stays until the cards are ready.** One change to review, not two, and no
   paid build spent on something being replaced.
3. **A stand-in destination is enough** to judge the model; the panes themselves are not redrawn in
   the preview. The next step after approval is the production port.

**His review of round one, verbatim:** *"I don't like the staircase spacing and where the title
sits… maybe it needs a faint line separating the two… introduce dynamic motion… no need for the
subtitle."* All five acted on:

- **The staircase was a rhythm mismatch, not a margin.** Side cards stepped 84px, tool cards 96px,
  so from row three down nothing lined up. Both columns now read ONE step from `--adm-row` and
  `--adm-rowgap`, and the alignment is asserted by measurement — row-by-row drift is 0 in every
  section at every width.
- **The title moved out of the right-hand column** into a header line above both, with the search
  beside it. That is what let both columns start at the same y.
- **A faint line** under the header and a second down the middle, both `--line`, the site's only
  border colour.
- **Motion**: the tools rise in sequence, 32ms apart, capped at nine; off entirely under
  `prefers-reduced-motion` and under the preview's own toggle, never merely shortened.
- **The subtitle is gone.** It read "Super admin · every directorate" — a fact about the reader,
  and already true by construction, since a tool somebody cannot open is absent rather than greyed.

## The Admin dashboard is side cards — ported 15 August 2026

**Shell B is overturned one day after it shipped.** His words: *"return to the earlier concept where
Admin options are presented as a set of side cards, not as a long list of menu items… the current
list-based navigation is not intuitive and makes the Admin area frustrating to use."* The rail of
pills and the flat pane list are deleted; `#/admin` paints a section screen again and each section
has its own address, `#/admin/section/<id>`.

**`section` is the one non-pane segment in the admin address space**, because three group ids —
people, training, events — are also pane ids and `#/admin/people` has to keep meaning the roster.
`gates/route_manifest.mjs` reads that literal out of `app.js` rather than being told it.

**The side cards sit beside every admin screen, not only the section screens.** Seventeen pane
renderers write their content as siblings of the shell; `admShellFill()` moves it into the main
column after the paint. That is one function instead of seventeen edits, and it is why no pane
renderer was touched by this port.

**Four rulings taken during the port:**

1. **The Account column is gone.** A key icon and a red stop sit beside the name instead, each
   carrying its words in a `title` and an sr-only span. A row with nothing wrong carries no mark —
   the column was drawing a green "Active" pill on every row to say nothing had happened. The stop
   emoji is a **named exception** to "no emoji in the rail"; that ruling is about navigation.
2. **Start of Year is a muted card under the sections**, not a bar across the top of every pane.
   Same audience, same condition, same address — what changed is the weight. When its wizard is
   built, that card is where the ✨ goes.
3. **The back link sits above the main card**, in its own grid row spanning the right column only,
   so the side cards align with the CARD rather than with the link.
4. **The ✨ mechanism ships and no flow does.** A pane declares `wizard: true`; nothing declares it.
   `bss-intranet-wizards` is explicit that it is one wizard per release, and training's is a
   separate piece of work already under way. A sparkle that opens nothing is a control that lies.

**Two defects the checks caught, both invisible by eye:**

- **27 icons were stranded on a line of their own above their words**, across seventeen admin
  screens. `base.css` blockifies every `svg`, which is right for a picture and wrong for an icon in
  a heading. He has now reported this three times on three screens; the rule that fixes it is in
  `intranet.css` under its own heading, and it un-blocks the icon rather than making every heading
  a flex row.
- **One copy key carried two different texts.** The super-admin mark was written INSIDE the span
  carrying `admin:pane:<id>:title`, so the section screen's copy of that key read "Import
  RosterSuper admin only" and the header's read "Import Roster". Editing either would have
  rewritten the other, and a save from the section screen would have stored the screen-reader words
  into the pane's title. `gates/render.mjs` R5 named all six.

**How to extend this dashboard is written down: `docs/ADMIN-DASHBOARD.md`**, and `START-HERE.md`
points at it. Three edits in one file — a section, a tool, or a step-by-step — and the four checks
that catch each way of getting it wrong.

## The directorate pages — one standard, five pages, 15 August 2026

**Preview and design session only. Nothing under `repo/`, `preview/`, `netlify/` or `gates/` was
written, and nothing was published.** The standard, the module library and the per-directorate
briefs live in the `badger-directorate-page` skill, not in this package — `START-HERE.md`'s reading
rule is unchanged and no document was added.

**Four rulings, and one of them overturns a ruling of his from the day before.**

1. **The shape is Balanced, and all five pages inherit it.** The team's headline card at full
   width, then a two-column body of roughly equal length, one column under 1000 px. It is the
   shortest of the four options built, and it is the one where the two columns end near each other
   at every width — which matters because a page whose blocks can be switched on and off has to
   hold together whichever ones are on. The other three shapes are rejected and are not to be
   re-proposed.

2. **The page top is the photograph, unchanged.** The ownership colour band and the quiet dotted
   rule were both built, shown and rejected. **Strip both controls from any future preview** — a
   settled choice left adjustable invites re-opening it.

3. **"Who to Ask" — three rows, each a reason with the person who handles it.** **This overturns
   his ruling of 14 August** that renamed the box to "Directors" and listed three directors with
   their job titles and no sentence. Quoted back before it was overturned. The reasons already
   exist in the contacts store and a director can change them; the person is resolved from the
   roster by keyword and is never typed, which is what keeps a contact right when the post changes
   hands. **Supply is short and was not hidden from him: one stored reason for Wellness & Support,
   two for Programs, two for Engagement, four each for Business Development and Executive.** What
   fills the third row on the thin three is an open question, and no reason is to be invented.

4. **Business Development goes first.** One directorate designed, previewed, ported, verified and
   published on its own, then stop. Never two in one implementation session.

**Three things the audit found that a document had wrong, all corrected in the skill rather than
carried forward:**

- **A directorate's block set is NOT "a row in the area record".** `adminSaveArea` whitelists
  `cards` and `tabs` and nothing else, so a per-area on/off set for modules is a **Refactor** in
  both halves, or a build-time constant in the client. The claim came from the Wellness & Support
  options document and is false against the save path.
- **`ops/_probe_wave4.mjs` does not read `area-people`.** `ops/_probe_smalla.mjs` and
  `ops/_probe_wave3copy.mjs` do. The wrong filename is carried in this package's own briefs. Find
  the reader by grep, never by a filename in prose.
- **Opening the folds breaks a registered check.** `ops/_probe_smalla.mjs` asserts that
  `area-people` sits **inside** `details.card.fold`. The standard requires both folds open, so that
  assertion has to change in the same edit as the markup, with a mutation test. Named before the
  build, per the standing rule.

**And one contradiction that needs his ruling before any directorate page draws a colour.** Each
area record in `repo/modules/registry.json` carries its own `accent` block, and `renderHome()`
writes it straight onto the directorate card. Those accents disagree with the ownership hue table:
Engagement's accent is red `#8F0000` where ownership gives Engagement dark yellow `#8A6100`;
Executive's is indigo `#4F4F7D` where ownership gives Executive red `#B60000`; Business
Development's is navy against ownership's purple. **Two systems answer "whose page is this" and
they disagree on three of five.** Not resolved here, because picking one quietly is how a colour
system forks.

**Three more rulings the same day, taken at the end of the same session:**

5. **The ownership hues win the colour contradiction, and the second palette is retired onto
   them.** Engagement moves to dark yellow, Executive to red, Business Development to purple.
   The retirement lands in the first directorate port, in one edit, and **the five front-page
   directorate cards change colour in that publish** — a visible change to a page he did not ask
   about, and it goes in the report.

6. **"Who to Ask" shows only the rows that exist.** One row on Wellness & Support, two on Programs,
   two on Engagement, three on Business Development and Executive. **No reason is invented and the
   box is never padded with a director.** The pages are allowed to differ in length, and a box
   grows on its own the moment somebody adds a reason — no code change.

7. **A directorate's section set is fixed when the page is designed. Nobody switches a section on
   or off at runtime** — not a director, not a super admin. **No per-area block store is to be
   built**, which retires the Refactor named above before it was ever started. A director still
   edits their own cards in place exactly as today; changing a team's sections is a small change
   and a publish.

## Business Development — audited, previewed, approved. 15 August 2026

**PREVIEW ONLY. Nothing under `repo/`, `netlify/`, `preview/` or `gates/` was written and nothing
was published.** The approved file is `BD-AREA-PREVIEW.html`, generated by
`tools/bd_preview/build.py`. The full record is `docs/directorates/business.md`.

**Seven rulings.** Four settled the design: the injury row stays exactly as it is, and Purchasing
and Reimbursement drops to make room · the page carries no figures, only a clear way in to the
trackers · the page opens on the everyday money and hours things · compliance is a short chooser
into the existing training, restating nothing. Three closed the preview: the first card groups into
Getting Paid and Spending Money · the compliance rows use topic names · two Who to Ask rows naming
one person stay as two rows.

**The rejected variants are deleted from the approved file**, not switched off — the flat-row and
two-raised first cards, and the "I need to…" and question wordings. One line of the question
wording was word-for-word a Quick Reference title further down the same page.

**The whole page is Direct.** No new action, no new field, no new route, no both-halves work. That
is unusual, and it is why this directorate went first.

**Three things recorded rather than resolved.**

1. **The injury row names somebody the record has marked unconfirmed since 30 July 2026, and it
   carries no address**, so the page will show a name that cannot be contacted from it. His ruling
   settles what the page does; it does not settle whether she is the supervisor of record, which is
   still item 1 on his own waiting list and carries a 24-hour reporting window.
2. **Opening the folds breaks a registered check.** `ops/_probe_smalla.mjs` asserts `#area-people`
   sits inside `details.card.fold`. The assertion changes in the same edit as the markup, with a
   mutation test — named before the build, per the standing rule.
3. **`tools/preview_check.py` must be run against a LINKED twin of a folded preview.** Fold the
   repo's own CSS into the file and the checker reports the repo's own hex literals and token
   declarations as the preview's findings — 174 of them on the first run, none of them real. The
   builder now emits both files for exactly this reason.

## Business Development is ported — 15 August 2026

**Ported, verified, NOT published.** Four files changed: the app, the stylesheet, the regenerated
copy index, and one check. The full record is `docs/directorates/business.md`.

**The Wellness & Support page had already shipped, and that changed the port.** `f5271c6` and
`aeed685` landed the shared directorate shell as `.dp-*` before this session's container was
built, while the work file's state block still named an older commit. **The approved preview's own
`bd-` class names were NOT ported** — they would have been a second copy of a shell that already
exists. The preview's grounding block had already said the prefix was provisional.

**Two defects the port surfaced, both fixed, both reaching other screens.** Three elements on the
shared contact row measured under the 14 px floor and are now at 14.4 px, on this page, on
Wellness & Support and on the People page. And an outside contact — the work-related-injury row —
rendered as "No One Assigned" over a record that names somebody; it now shows the record's own
name and role and says when it has no address.

**A shared component was emitting one copy key from five pages.** The featured "more" link carried
`area:wellness:sec:res:more` on every area page. Wellness keeps that key so no saved override is
orphaned; the other four now emit their own.

**The check that this design breaks was changed in the same edit and mutation-tested.** It asserted
folds on this page; the standard opens them, so it now asserts the inverse. It was proved
discriminating by running it against Programs, which still has folds and would go red.

**Tier 1 has not been run against this change** — no database in the container, no network on the
bridge. Named as unproven rather than implied.


## Sign-in activity and Connect-owned SPILL entry — 3 November 2026

SIGNIN-ACTIVITY-DETAIL records authentication separately from validated SPILL/public handoff preparation and code
exchange. Related handoff stages share an independent random flow ID. Exchange means Connect handed over its assertion,
not that a recipient session or page view happened. Authentication method and session use are separate; missing old
metadata stays Not Recorded. Ordinary password authentication targets Connect; the known route names each handoff.
Credential lockout and roster Last Sign-In exclude handoff rows. Failed private password checks remain credential
failures. Activity remains outside Change History and backups, with the existing twelve-month trim and newest-100-row
display; the display groups related stages without claiming 100 completed sign-ins. Service exchanges collect no person
network address. Authorized network reveal still requires a super admin's current password.

SPILL-CONNECT-ENTRY-N6 accepts the reviewed generic provider=connect request; Connect selects its enabled method and may
reuse either eligible session. Explicit/legacy password requests remain password-only. Assertion methods stay password
or Google; no role, account or confidential access is granted by the request mode. The active SPILL candidate is not
changed here. Integrated/local and real-service acceptance remains in the shared handoff; this record is not publication.


## Add People, Mail discovery and SPILL website links — 3 November 2026

ADMIN-A2 uses one Add People entry for the individual guided flow and the existing file/paste importer. The full form
and invitation path remain secondary, with old routes retained. Both person editors use the field registry and same
CSV operation. An explicit SPILL membership instruction fills only an empty role, retains stored/explicit roles and
normal import blank/removal rules, and never infers membership from Directorate. The canonical role is the membership
record; no separate member flag is stored and the super-admin role boundary remains. Missing public-profile fields
continue to prompt under configured P1 completion settings without preventing publication.

The one-person operation is create-only, including an atomic insert conflict. Structured conflicts open the matching
existing account; generic refusals return the same guided controller to Review with answers retained. Wizard/full-form
switching keeps deliberate blanks and passwords in memory; passwords stay outside saved drafts and sign-out clears
carry. Local actor/session/route/form/draft ownership guards protect delayed replies and follow-up operations. The API's
optional ownership guard runs before reply hydration/auth/notice/reward effects; unguarded callers retain their existing
behavior. Shared wizard primitives are unchanged. These safeguards do not undo an already authorized in-flight write.

ADMIN-A6 presents Mail as one task entry. Directors retain invitations; existing mail, sender, template and delivery
tasks keep their super-admin boundaries. Legacy Email/Pending Invites routes still land on their corresponding tasks.
Events tools and Admin search use task categories while preserving original capabilities and contextual event messaging.
No mail is sent by opening a view, selecting a category or merging navigation.

CONNECT-SPILL-LINKS-MOTION is locally partial: the existing public-website registry entry is styled on Home and the SPILL
Forms and Tools rail. Effective labels/addresses, targets, order, manual overrides and coordinator-only desk access stay
authoritative. Motion affects only decorative logo/outward marks, honors OS and existing personal animation/effects
preferences, and never delays navigation. Google Forms/mailto entries do not become website links. The wider equivalent
icon-part adapter and full SPILL bottle/milk animation are not implemented by this slice. No new website address, sign-in
system or permission follows from the decoration. Local checks and publication limits belong in the shared build handoff.


## CONNECT-SPILL-PAGE-DESIGN — own forms metadata, local build 5 November 2026

SPILL owns forms, answers, uploads, current program year and completion. Connect's existing SPILL page reads only
its caller's private signed checklist cache, outside profiles, sessions, directory, admin-person and full backups.
The authenticated current subject selects the cache; body selectors are refused. Exact source account version,
checked-time ordering, a 36-hour freshness bound, restore invalidation and session/mount response guards protect
stale or cross-account views. Optional completion is evidence-based. Missing status never asserts nonmembership;
the application invitation remains conditional. The existing masthead and Training → Your Forms → Featured Resources
order remain. Consumer migration precedes producer publication. No publication, live resync or real-account check
was performed by this build.
