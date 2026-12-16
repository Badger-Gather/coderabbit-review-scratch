# The organisation config

One file per instance (`org/<id>.json`) carries every deploy-time fact about the
organisation running that instance: its names, its domains, the domains a Google
account may prove at sign-in, its operator account, its time zone and year boundary,
its taxonomy, its mail identity and its door pairings. If a value is not in a config,
it is not an organisation fact — it is either code (the same for every instance),
a runtime setting an admin edits in the portal (the `kv` settings store), or content
(the modules in `repo/modules/`, edited in-portal over coded defaults).

`badger-supports.json` is instance #1, Badger Supports: every value in it is a value
the code or the deployment already held when the file was created, measured from the
tree. `example.json` is a fictional second organisation with the `empty` content
profile — structure only, every fact its own — kept so the validator, the generator
and the residue scan have a non-home instance to prove themselves against.

## What may never go in a config

- **Secrets.** Keyrings, client secrets, transport keys and passwords live in the
  instance's environment, exactly as before this file existed. The config records
  *that* a door is paired, and with which instance, by its public address; the
  keyring that arms the door is an environment value.
- **Personal data.** The operator account is the one exception, and it is there
  because the code named that account before the config existed: it is the instance
  operator's own account, a deploy-time fact of the instance, not member data.
- **Another organisation's content.** The `badger` content profile may be selected
  only by the `badger-supports` instance; the validator refuses it for any other id.
  A new instance starts from the `empty` profile and enters its own content, its own
  legal notices and its own safety content in the portal.

## How the pieces run

```bash
node ops/check-org-config.mjs            # validate every shipped config
node ops/check-org-config.mjs org/example.json
node ops/gen-org-config.mjs              # regenerate netlify/lib/instance.generated.mjs
node ops/gen-org-config.mjs org/example.json   # (writes the same file — restore instance #1's after)
node ops/scan-residue.mjs                # count home-organisation facts left in code
```

`netlify/lib/instance.generated.mjs` is generated and committed, never hand-edited;
`ops/org-config.test.mjs` (listed in `ops/check.mjs`) proves the committed copy
matches `org/badger-supports.json` and that the code's sign-in constants, operator
account, year boundary, time zone and taxonomy equal the config's values.

## Which fields the code reads today

Read from the generated module now: `identity.googleDomains`,
`identity.signinCountries`, `operator.account`, `year.boundaryMonth` /
`year.boundaryDay`, `year.timezone`, `taxonomy.units`, `taxonomy.spill`,
`org.programName`, `web.memberDomain` (the passkey ceremony origin, Phase 2).

Recorded for the phases that consume them (provisioning, the setup wizard, the
console): the rest — names and web domains (carried today by the content and by
`netlify.toml`), brand, place, legal, governance, mail, and the door pairings
(the doors themselves are armed by their environment keyrings, as before).
