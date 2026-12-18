# Campus configuration

One JSON file per campus that runs SPILL. The file says which campus an instance is — its names,
domains, time zone, brand, mail and content profile — and the code reads those facts from it
instead of carrying UW–Madison's. `badger.json` is UW–Madison's own instance; `example.json` is a
fictional campus used to prove the boundary, and it is the starting shape for a real campus's file.

## The rules

- **Facts only.** A campus config holds public facts about a campus: names, domains, a time zone,
  brand file paths, public addresses. It never holds a secret, a key, or a person's data — those
  stay in the instance's environment variables and database (`docs/CONFIGURATION-CHECKLIST.md`).
- **One profile per campus.** `content.profile: "badger"` is UW–Madison's alone: its defaults are
  UW's own content, kept whole. Every other campus uses `"empty"`: it starts with its own names,
  none of UW's history, testimonials, crisis lines or legal text, and template bodies where UW's
  legal text stood, with an editor note on those fields saying so. The overlay that does this is
  `site/shared/campus-defaults.mjs`.
- **The generated module is committed.** `site/shared/campus.generated.mjs` is generated from the
  config of the campus the tree deploys (UW–Madison's, in this repository) and committed, so a
  deploy never depends on a generation step having run. `npm run check` fails if it is stale.

## Commands

```bash
node ops/check-campus-config.mjs campus/<id>.json   # validate one config (P0 findings block)
node ops/gen-campus.mjs campus/<id>.json            # regenerate site/shared/campus.generated.mjs
CAMPUS_CONFIG=campus/<id>.json npm run build        # build that campus's site into dist/
node ops/scan-residue.mjs                           # count UW facts in what this campus would run
```

The residue scan reports counts for UW–Madison (its own facts, not gated) and gates any other
campus at zero unallowlisted hits.

## Fields worth knowing

The schema is `campus.config.schema.json`, and the validator (`ops/check-campus-config.mjs`) is
the readable form of the rules. Three fields exist because real behaviour needed them:

- `campus.timeZoneLabel` — how the campus's zone is named to people ("Madison time",
  "Eastern time"), used wherever the words are shown.
- `campus.institutionShortName` — the short name the name substitution uses where UW's short
  name stood.
- `campus.programShortName` — the program's short name ("SPILL"), used where space is tight.
- `campus.operatorName` — the organisation named as the operator in footers and the legal
  text defaults; normally the institution or the student organisation that runs the program.
- `applications.domains` — the domains a Student Supporter application address may use, when
  they differ from the intake domains. UW–Madison's is `wisc.edu` alone, as it has always been;
  leave it out and the intake domains apply.
- `providers` — which provider serves each of the five services (identity, roster, resources,
  training, photos): `connect` or `standalone`. Leave a service out and it runs on Connect.
  UW–Madison's config names Connect for all five, and the validator refuses to build it any
  other way.
- `identity` — the standalone identity provider's public facts (Phase 2, W2): whether local
  accounts are allowed, and the campus's OIDC provider and client id. The client secret is
  never here; it is the SPILL_OIDC_CLIENT_SECRET environment value.
- `centralDisable` — the pinned Ed25519 public key of the SPILL centre, whose signed
  instructions this instance honours (Phase 2, W7; the pin became the centre's single
  key on 21 November 2026 — it pinned each named platform admin's own key before that).
  The console signs only inside a request that passed the authorising admin's passkey
  verification, and the payload names that admin. Public keys only; the validator
  refuses private key material. Leave it out and the channel is closed: every
  instruction is refused. The key value is the raw 32-byte key in base64url — the `x`
  value of the key's JWK export, not a PEM or DER encoding.
- `platformAdmins` — the named Support Badgers, Inc. platform admins with read-everything
  access to this instance (Phase 2, W8): individuals, each under their own name and email.
- `mail.route` — which mail path sends this campus's email (Phase 3, W3): `campus` (the
  default — the campus's own Apps Script transport, as its own mailbox) or `central` (the
  centre's transactional mail service sends for the campus; `mail.centralService` then
  names that service, and the centre holds its key). The setup wizard records the
  operating choice per instance; every message still leaves only through `enqueue()`.
  No shared accounts. Removing someone from the list ends their access at once.

## Provisioning a campus (Phase 3)

`ops/provision-campus.mjs` stands a campus up from its config file — the automation
of `docs/CONFIGURATION-CHECKLIST.md`, whose rows it answers per instance:

```bash
node ops/provision-campus.mjs campus/<id>.json                                  # a plan; changes nothing
node ops/provision-campus.mjs campus/<id>.json --target local --apply --dir <instance-dir> --master-admin <name>
node ops/provision-campus.mjs campus/<id>.json --target netlify [--apply]
```

The local target builds a scratch proof instance outside the repository (its own
tree copy, database and `instance.env`, mode 0600) and verifies it boots; run it
with `ops/instance-server.mjs`. The campus admin’s own guide to what happens next is `docs/CAMPUS-ADMIN-QUICKSTART.md`. The Netlify target works through the API against
the centre's account and prepares the site, its database and its environment —
publishing stays the owner's command, printed at the end of the run, never run by
it. Every secret is generated by the tool (or taken from the operator's
environment when another system issues it) and is never printed, logged or
recorded: the machine-checked report (`provision.json`) names values, never
carries them. Re-running against an existing instance reports drift and changes
nothing.

Driving an instance by API (proofs, automation): every `POST /api` call must carry the
header `x-spill-request: 1` — the portal's own scripts send it; it is the cross-site guard,
and a call without it is refused `request.cross_site`.
