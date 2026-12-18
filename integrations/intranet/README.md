# Intranet patch for Badger SPILL

**What this is.** The intranet-side half of the Badger SPILL integration, as a reviewable patch against
the intranet repository (`BSS Intranet Transfer v23`). The wire contract is
[`docs/contracts/INTRANET-API.md`](../../docs/contracts/INTRANET-API.md); the owner-facing explanation is
[`docs/INTRANET-INTEGRATION.md`](../../docs/INTRANET-INTEGRATION.md). Nothing here was written into the
intranet: its repository and branches were only read.

**Where it stands (9 October 2026).** The intranet session applied the earlier version of this patch on
its own branch, `spill-integration-20261008` (commit `b261f41`, on `main` = `7fd4de9`), and finished
what the patch owed there: the Badger SPILL Resource List card, and `ops/build_public.mjs` regenerating
`builtin-resources.mjs` on every build. It is now moving that branch to SPILL's six roles. **This patch is
generated from that branch**, so it is the branch rather than a second copy:

- **Base** `7fd4de9`. **Source** the branch at `b261f41` plus the six-role work not yet committed there,
  read from the branch's checkout at 15:24 on 9 October 2026. `patch/SOURCE.json` lists the files that
  came from uncommitted work.
- Rebuild it whenever the branch moves, from this repository's root (read-only towards the intranet):

  ```bash
  node integrations/intranet/regenerate.mjs "<intranet repo>" 7fd4de9 "<checkout of the branch>" spill-integration-20261008
  ```

  It refuses to finish if the branch changes a file it has no line for, so nothing is dropped silently.

**Since then (read on 9 October 2026, evening).** The branch is in the intranet's `main`, and `main` is
`origin/main` = `0666e58`: the six roles (`08558e9`), the queue note (`0d05a14`), then migration 028, which
normalises existing supporter labels (`deb6538`), and an audit-filter check (`0666e58`). SPILL's tests
against a copy of `0666e58`: 28 run, 26 pass. The two that fail are contract `2026-10-09.2`'s acceptance
tests, asked of the intranet in `Admin/Handoffs/Exchange/to-intranet/SPILL-SSID-PROFILE-ROSTER-2026-10-09.md`.
Regenerate this patch from `main` once the intranet has done that. The script will want a line for
migration 028 and `ops/p5_editlog.mjs`.

## What it changes, and why

| Change | Why |
|---|---|
| **Migration `027_spill_integration`** (the intranet's own `026_outbox` came first) — `people.subject` (opaque, permanent, minted for every row, a trigger refuses changes except an audited merge move), `people.spill_exported_at`, `spill_sso_codes`, `spill_service_nonces`, `spill_subject_tombstones` (written by trigger on delete), `spill_subject_moves`, `spill_accounts_made`, `spill_setup_links` | SPILL links a supporter's permanent records to a value that survives an address change; the intranet must be able to tell SPILL when someone it knows loses their role or is deleted |
| **`netlify/actions/spill.mjs`** — 12 actions: `spillSsoAuthorize` (tier user), `spillSsoToken`, `spillAccountStatus`, `spillAccountFeed`, `spillReadinessUpdate`, `spillResourceExport`, `spillTrainingEvents`, `spillApplicantAccount`, `spillAccountSetupLink` (tier public, each with its own signature lock), `spillAccountSetup` (public: the set-up page), `adminSpillPublication` / `adminSaveSpillPublication` (tier admin) | Sign-in through the intranet, one shared roster, the approved resource export, the upcoming SPILL Student Supporter Training sessions (for the SPILL homepage's *Get involved*), the publication list directors control, and the Connect account for an applicant who has finished onboarding |
| **SPILL's six roles** (owner's rulings, 9 October 2026) — `03` `store.mjs`, `04` `fields.mjs`, `06` `app.js` (twins) | The closed list holds exactly Associate Director of Badger SPILL, SPILL Membership Coordinator, SPILL Operations Coordinator, SPILL Response Coordinator, SPILL Technical Coordinator, SPILL Student Supporter, read by name (`SPILL_SUPPORTER`, `SPILL_RESPONSE`), never by position. A cell saved earlier reads as its role without being rewritten: Student Supporter and Trainee as SPILL Student Supporter, Response Coordinator as SPILL Response Coordinator, each role's name without "SPILL" as that role. The general Coordinator and SPILL's retired permission types give no role. The feed, account status and sign-in carry only the six |
| **Connect accounts for applicants** (owner, 8 October 2026) — `repo/spill-welcome.html` + `repo/assets/js/spill-welcome.js` | SPILL asks; the intranet decides. `spillApplicantAccount` makes an active `member` with the role SPILL Student Supporter and **no password** (`must_change` set), or finds the existing account by address or alias. It never makes a director, never switches a deactivated account back on (it answers `inactive`), never touches an existing password, and adds SPILL Student Supporter only to an active account with no SPILL role. `spillAccountSetupLink` mints a one-time link (stored as SHA-256, two hours) only for an account SPILL made that has no password yet; the welcome page sets the password with the intranet's own floor and sends the person back to the SPILL portal |
| **`netlify/lib/spill-service.mjs`** | The signature check (same algorithm as SPILL's `netlify/lib/service-auth.mjs`), nonce replay protection, assertion signing |
| **`netlify/lib/derive-builtin-resources.mjs` → `netlify/lib/builtin-resources.mjs`** (generated; `09` `ops/build_public.mjs` now regenerates it on every build) | The export answers from the same effective catalog members see: the runtime replacement under `kv:resources`, otherwise the shipped library. The server cannot read `repo/modules/resources.json` at run time |
| **`repo/spill-sso.html` + `repo/assets/js/spill-sso.js` + `repo/assets/css/spill-sso.css`** | The page SPILL redirects to. No inline script or style (the site's content policy and its build refuse both) |
| `01` `netlify/functions/api.mjs` | Registers `spillRoutes`; passes the exact request text (`rawBody`) to handlers, because the signature covers bytes |
| `02` `netlify/lib/ratelimit.mjs` | SPILL's server gets its own `__spill` bucket so it never spends the signed-out members' budget |
| `05` `netlify/actions/people.mjs` | A merge refuses when both accounts are SPILL-linked (refused before any write), carries the SPILL subject to the kept account when only the absorbed one was linked, and keeps both accounts' roles. Every editor and upload compares a stored role cell as the roles it holds, so a label saved earlier is not counted as a change on every save |
| `06` `repo/assets/js/app.js` | Besides the role twins: the **Badger SPILL Resource List** card in Admin › Resources (directors and super admins), with its Mock twin |
| `07` `gates/parity.mjs`, `08` `gates/security.mjs` | `SERVER_ONLY_BY_DESIGN` rows with their reasons; the signed actions added to `DECLARED_PUBLIC`, with why they are safe signed out |
| `09` `ops/build_public.mjs`, `10` `ops/p11_siteroll.mjs` | Publishes the two stand-alone pages; classifies `spill_resource_publication` as not a site store (a rollback must not silently withdraw or republish what SPILL recommends) |
| `11` `ops/dev.mjs`, `12` `ops/fixtures/demo-account.json`, `13` `ops/suite_matrix.mjs` | Local-rig constants for the new variables, and the action matrix signs the server actions so it measures real answers instead of "Unknown action." |
| `14` `netlify/actions/content.mjs` | The coordinator desk opens for SPILL Response Coordinator; the directory sends a person's roles under their names today |
| `15` `netlify/lib/editlog.mjs` | Change History names the Resource List save |
| `16` `ops/commit_scope.mjs`, `17` `tools/precommit_check.py` | `builtin-resources.mjs` is a rebuilt file; the commit guard allows that one file and its seven published office addresses, with the reason |
| `18` `ops/suite_areaimport.mjs`, `19` `ops/suite_peoplequiz.mjs`, `20` `ops/suite_safety.mjs`, `21` `gates/coverage-baseline.json` | The intranet's own suites and coverage ratchet, moved to the six roles |

Left out on purpose (`regenerate.mjs` › `LEFT_OUT`): `MAP.md`, `QUEUE.md`, `docs/`, the intranet's
observation log, and two generated files, `netlify/lib/builtin-admintext.mjs` (`node ops/build_public.mjs`)
and `repo/assets/js/copy-index.js` (rebuilt when the preview is folded).

**Training sessions.** `spillTrainingEvents` exports the calendar events marked **SPILL** that members can
see and that haven't ended: title, date and time, place, who it's for, a plain-text description, whether
it's full, and the event's own sign-up form link (so SPILL's *Get involved* uses the same form). Events in
a category whose team is Student Supporter Training are marked SPILL automatically (`normaliseSpill` in
`netlify/lib/evmark.mjs`); the event editor's SPILL tick adds or removes any other event.

**What crosses to SPILL, and only this:** an opaque subject, the current address and aliases, the
shown name, a preferred first name, pronouns, whether the account is active, and the SPILL roles (the
six labels) — for people with a SPILL role, or people SPILL already knows who lost one. A cell that
names no role, on someone SPILL has never been told about, is not sent. Never tier, area, phone,
payroll, graduation, T-shirt, photo, grants or any other column. Two things go the other way:
`profile.spillStatus` (display only, with the person's SSID from contract `2026-10-09.2`; it grants
nothing, creates nothing and does not bump `updated_at`), and, when SPILL asks for an applicant's account,
the applicant's own answers for the roster's own-words fields, written only where a field is blank
(contract §8). No SPILL case data ever reaches the intranet.

**Asked of the intranet on 9 October 2026, not yet in this patch** (contract `2026-10-09.2`): keep
`ssid` in `profile.spillStatus` and show it with the SPILL status on a person's Admin page, in Admin › People and on the member's own My Account;
write `spillApplicantAccount`'s `profile` into blank roster fields. The last two tests in
`test/intranet/patched-intranet.test.mjs` check both, and fail until the branch has them. Regenerate this
patch once it does.

## Apply

The intranet branch already holds all of this; apply the patch only to rebuild that state elsewhere.
From the root of a clean checkout of `7fd4de9` (replace the path with wherever this repository is):

```bash
P="../Badger SPILL/badger-spill/integrations/intranet/patch"
git apply --check "$P"/diffs/*.diff && git apply "$P"/diffs/*.diff
cp -R "$P"/new/. .
node ops/build_public.mjs                          # regenerates builtin-resources.mjs and builtin-admintext.mjs
python3 tools/make_map.py --html                   # MAP.md is generated, and the pre-push guard checks it
npm run check
```

**Publishing is the owner's call.** On this intranet a push to `main` deploys to members and costs
build credits, and there are no branch previews. Nothing here pushes.

## Environment variables for the intranet's Netlify site

| Variable | Value | Notes |
|---|---|---|
| `SPILL_SERVICE_KEYS` | `{"spill-2026a":{"secret":"<64 random hex>"}}` | The same id and secret go into SPILL as `INTRANET_SERVICE_KEY_ID` / `INTRANET_SERVICE_SECRET`. Unset → every SPILL server action answers "Unknown action." |
| `SPILL_SSO_SECRET` | `<64 random hex>` | Same value in SPILL as `INTRANET_SSO_SECRET`. Signs the identity assertion |
| `SPILL_SSO_CLIENTS` | `{"badger-spill":{"redirect":["https://badgerspill.org/api/auth/callback"]}}` | Exact-match allowlist for where a sign-in code may go. badgerspill.netlify.app was retired on 16 Oct 2026 |
| `SPILL_SSO_ISSUER` | `https://home.badgersupports.org` | Optional; defaults to the request's own origin. Must equal SPILL's `INTRANET_ORIGIN` |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
Rotate a service key by adding a second id, switching SPILL to it, then removing the first.

## After deploying

1. Give people their SPILL roles on the intranet (roster cell or the person editor): Associate Director
   of Badger SPILL, SPILL Membership Coordinator, SPILL Operations Coordinator, SPILL Response
   Coordinator (both coordinators), SPILL Technical Coordinator, SPILL Student Supporter. A Response
   Coordinator's SPILLs and an Associate Director's leadership review and identity purge take effect in
   SPILL only after a confirmed holder of the same role confirms them there (the very first holder is
   confirmed by a master admin, who can confirm anyone).
2. Approve the first resources for SPILL in Admin › Resources › **Badger SPILL Resource List**. The
   library's existing `featured.spill` ids (`osas`, `mhs-let-s-talk`, `mental-health-services`,
   `uhs-24-7-mental-health-crisis-support-line`) are a starting suggestion, not an approval: which
   resources SPILL may recommend is Wellness & Support's decision.
3. In SPILL's Operations screen, run the account sync and the resource refresh and check both report
   a success. A record still holding Trainee, Student Supporter or Response Coordinator arrives under its
   role's name without being rewritten. After that SPILL syncs by itself every 30 minutes from 9am to 9pm
   Madison while the portal is in use (every 5 minutes, with the rest of the scheduler's work, once
   `SPILL_SCHEDULER_ENABLED` is on).
4. Once the intranet keeps and shows the SSID (contract `2026-10-09.2`), press Operations › Health ›
   *Send statuses to the intranet again* in SPILL once, so every SSID shows without waiting for a change.

## What was measured

- **This repository's tests against the patched intranet**, 9 October 2026: 26/26 (11 contract, 15
  against the intranet's own router and database) on a clean `7fd4de9` with this patch applied, and the
  same on a copy of the branch's checkout as it stood at 15:24. On `b261f41` as committed, before the six
  roles, 5 of them fail, as they should. Every patched file is byte-identical to that checkout's.
- **The intranet's own checks** are the intranet session's to run on its branch. Its `b261f41` commit
  records the full check against `main`'s (five lines differ, each named in its `QUEUE.md`), the edit-mode
  browser gate 213/0, and SPILL's tests 25/0 before the six roles.

Build a scratch copy and run SPILL's tests against it like this:

```bash
S=/tmp/intranet-patched && mkdir -p $S
(cd "<intranet checkout>" && GIT_OPTIONAL_LOCKS=0 git archive 7fd4de9 | tar -x -C $S && cp -R node_modules $S/)
(cd $S && git apply "<this repo>/integrations/intranet/patch/diffs/"*.diff && cp -R "<this repo>/integrations/intranet/patch/new/." .)
INTRANET_PATCHED_DIR=$S node --test "test/intranet/*.test.mjs"
```

Or point `INTRANET_PATCHED_DIR` at a checkout of the branch itself.

## Known limits and owed work

- **The general Coordinator** (owner, 9 October 2026) is no SPILL role until a super admin ticks one of
  the six on the person's page; it is never worked out from a title, because a title is a director's to
  edit and a SPILL role a super admin's (the intranet's SPILL-1 rule). Three people hold only it today:
  until their roles are ticked, the feed sends them no SPILL role and SPILL sign-in refuses them.
- **Directory and quiz visibility.** The SPILL role cell is shown in the member directory and used by the
  people quiz, so members see who holds each of the six roles. If any should be private, move it to a
  super-only field; SPILL only needs it in `spillRoles`.
- **Both coordinators open the intranet's SPILL desk** — it checks for SPILL Response Coordinator, which
  both hold. There is no backup label.
- **Merging two SPILL-linked accounts is refused** until SPILL combines its two records; SPILL has no
  person-merge tool yet.
- **Rollback** is `netlify/database/rollbacks/027_spill_integration.sql`; it keeps `people.subject`.
