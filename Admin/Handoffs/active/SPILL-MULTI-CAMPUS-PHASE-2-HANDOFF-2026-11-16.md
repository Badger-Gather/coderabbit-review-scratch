# SPILL Multi-Campus — Phase 2 Handoff

16 November 2026 (completed 17 November 2026). Branch `spill-multicampus-phase2-2026-11-16`, in its own worktree (`_work/wt-multicampus-phase2-2026-11-16`). **Nothing merged, pushed, published or deployed; the live UW site, its database and its services were never contacted.** Spec: `~/workspace/SPILL-MULTI-CAMPUS-PHASE-2-SPEC-2026-11-16.md`.

**Starting point (the spec's dependency note):** Phase 1 was never merged into main. Phase 2 is branched from the refreshed Phase 1 branch tip, `d449e92` on `spill-multicampus-phase1-2026-11-16` (verified before branching). This branch therefore contains Phase 1 whole, and the publish commands below bring both phases at once.

## What Phase 2 built

The standalone campus, end to end. The five services SPILL used to take from Badger Supports Connect — identity, roster, resources, training listings, profile photos — now sit behind a provider seam (W1). Under a standalone campus config, SPILL provides each itself: sign-in by the campus's own OIDC provider (Google Workspace, Microsoft, or a custom IdP) or by local password accounts (W2); its own roster and roster administration (W3); its own resource catalogue with the share lifecycle toward the centre (W4); its own training sessions and attendance (W5); its own photo store (W6). Two centre channels are built on the instance side: the signed safety/abuse disable instruction (W7) and read-only platform-admin access for the centre's named admins, audited by name (W8). W9 proved the whole thing running with no Connect at all; W10 proved UW unchanged. Migrations 047–051, all additive.

UW's config (`campus/badger.json`) keeps every provider on `connect`, names no OIDC provider, allows no local accounts, pins no central keys, and lists one platform admin (Nicholas) who has never been sent a link. Every standalone path is closed under that config, and the closures are test-proven, not just read (below).

## Commits (one per workstream)

| Workstream | Commit | What |
|---|---|---|
| W1 | `3bca3d3` | The provider seam: one facade per service over Connect or standalone implementations; `providers` in the campus config, validator and generator; UW pinned to `connect` by a validator P0 |
| W2 | `744339b` | Standalone identity: OIDC (authorization code + PKCE, per-provider claim rules) and local password accounts (NIST SP 800-63B-4: 15-character minimum, blocklist screening, throttling); migration 047; the local door exists only on a standalone instance |
| W3 | `42e3cc0` | Standalone roster: SPILL keeps its own people; Campus Roster administration (add, roles, on/off, set-password links) under `membership.roster`; audit throughout, no reason prompts |
| W4 | `c8d12e1` | Local resources and the share lifecycle (local → share requested → shared → retired; hide locally; the share package format); migration 048 |
| W5 | `c06cbaf` | Local training sessions and attendance recorded into SPILL's own readiness; migration 049 |
| W6 | `83ced62` | Standalone photos: the instance's own store behind the seam, byte-checked as before |
| W7 | `2af1c0c` | Central disable, instance side: Ed25519-signed instructions, keys pinned per named admin in the campus config, instruction id spent in the applying transaction, no instance path lifts it; migration 050 |
| W8 | `b55b9b9` | Platform-admin access, instance side: one-time emailed links, hash-only tokens and sessions, read-only over the portal's declared read-only actions, case views audited under the admin's name; migration 051 |
| W9 | `90c13ac` | The no-Connect staging proof (below); five defects it found, fixed in the same commit |
| W10 | `a4c866e` | The full-suite regression findings (three, all Phase 2's own) and the security verification's one fix-before-live item (S8) |

## UW proof

Baseline: before any code change, the Phase 1 capture method was run on the starting tip (resolved registry defaults 10,897 keys; public defaults 1,846; 47 email templates; confidentiality; AI policy). After **every** workstream commit: `npm run check` (0 errors required), the campus tests, the Connect contract tests for seam work, and the deep-equal comparison. Final state of the branch:

- **Deep-equal vs the starting-tip baseline: 419 keys added, 0 changed, 0 removed.** Every difference is a Phase 2 addition (new copy, the 48th email template `platform_signin`, its variables). No UW wording, template, confidentiality text or AI policy text changed.
- **Full suite on the finished branch: 166 of 166 files pass** (core lane 139/139, browser lane 27/27), re-run after the W10 fixes. The first full run read 163/166; the three failures were Phase 2's own misses — the set-password page's words in the public registry without the classifier counting them public, the communications matrix missing the `platform_signin` rows, and `platform.me`/`platform.signout` declaring no rate limit — all fixed in `a4c866e`, their suites green.
- **`npm run check`: 0 errors** (1 warning, pre-existing: tutorials recorded against older portal code; the a11y checks inside `npm run check` pass). **Campus tests 18/18. Connect contract tests 16/16.**
- **Rendered difference: none.** The Phase 2 worktree under UW's config was booted locally and photographed at 1280px — home, sign-in pop-up, and portal — against Phase 1's UW after-shots: identical. The sign-in pop-up shows the single Authenticate button and no local form; the portal shows no Campus Roster, Local Resources or Training Sessions entries. Shots: `mc-phase2-2026-11-16-uw-home-1280.png`, `mc-phase2-2026-11-16-uw-door-1280.png`, `mc-phase2-2026-11-16-uw-portal-1280.png` in `~/workspace/shots/`.
- **Connect-unreachable behaviour unchanged.** The SSO contract tests (code reuse refused, wrong PKCE refused, no-role refused, a switched-off Connect account refused) pass in the suite, and W2's `local-auth-uw` tests prove the standalone door refuses under UW's config — there is no fallback door when Connect is down, exactly as before Phase 2.
- **Standalone paths unreachable under UW's config, proven:** the validator raises P0 if `uw-madison` names any non-Connect provider; the local sign-in actions refuse `config.missing` unless identity is standalone (tested under UW's selection); the roster, resources and training actions refuse under Connect; the central channel is closed with no keys pinned (every instruction refused); platform links mail only a config-listed address.

## W9 — the no-Connect staging proof

A scratch copy of the branch (`/tmp/mc2-staging` on the Mac, never the live anything) was built under the fictional Example University config with **no `INTRANET_*` values in its environment at all** — the fake intranet was moved aside so the dev server could not set any. A 38-step scenario then passed in full (`W9 SCENARIO: all steps passed`): local sign-in; OIDC sign-in through a local test IdP (PKCE checked) landing on the same person; a roster add whose set-password link (the campus's own) leads to a working sign-in; suspension and restoration from the campus's own surface; a local resource created, share-requested, and packaged in the defined format; a training session created with attendance recorded into readiness; a platform admin (fictional Pat Platform) reading a case by one-time link, with the view audited; and the **central-disable drill** — a safety instruction signed with a scratch centre key disabled Ada's account at once, her sign-in refused, the campus roster showing the disable naming Pat Platform and the ground, and the campus's own reactivation refused (`central.holds`).

One honest limit: the running proof's OIDC issuer came from the identity provider's test seam pointing at the fake IdP's ephemeral port, while the scratch config file named a fixed loopback address. The config plumbing itself was proven in W2; the file's exact issuer string was not the one exercised.

Five defects the proof found, all fixed in `90c13ac`: share packages carried no campus id (`CAMPUS.campus.id`); two older migrations (019, 035) re-added narrower CHECK constraints than 047/051 and broke re-runs over standalone data, and migration 037's columns lacked `IF NOT EXISTS` (a regression test now re-runs the whole sequence over standalone data); the platform page was unrouted on the dev server and its token links lacked the no-referrer/no-store headers (both fixed, netlify.toml included); the central-disable badge used single-brace placeholders and printed them literally; and the platform page's defaults named "Support Badgers", which campus brand substitution rewrote on other campuses. Also recorded in `docs/DECISIONS.md`: the Associate Director role label still reads "Associate Director of Badger SPILL" on every campus — parameterising it would change UW's rendered portal text, so Phase 2's UW rule leaves it for a later phase.

Screenshots (all read by the builder): `mc-phase2-2026-11-16-example-home-1280.png`, `mc-phase2-2026-11-16-example-signin-local-1280.png` and `-390.png`, `mc-phase2-2026-11-16-example-roster-central-disable-1280.png` and `-390.png`, `mc-phase2-2026-11-16-example-local-resources-1280.png`, `mc-phase2-2026-11-16-example-training-sessions-1280.png`, `mc-phase2-2026-11-16-platform-signin-1280.png` and `-390.png` — in `~/workspace/shots/`. Staging caveat: the shots come from the source-asset tree, so UW's cow logo appears on the platform page where a real campus build ships its own brand assets; the fictional campus's header logo assets render as placeholder blocks for the same reason.

## Security verification (W2 / W7 / W8)

Full graded record: `~/workspace/SPILL-MULTI-CAMPUS-PHASE-2-SECURITY-VERIFICATION-2026-11-16.md`. Twelve findings: **one fix-before-live** — S8, a platform sign-in link's spend was check-then-update, so two racing exchanges could both mint a session; fixed in `a4c866e` (one atomic update; a regression test exchanges one link twice at once and requires exactly one session). **Seven fix-later** (custom-provider `email_verified` absence; multi-valued `aud` without `azp`; password blocklist depth; 24-hour set-password links; the `write: false` declaration audit; wider platform audit; link-retirement denial; the platform cookie's SameSite). **Four accept**, including the OIDC implementation against RFC 9700 and the central channel's design; Node/OpenSSL's permissive Ed25519 verification is accepted because keys are operator-pinned with a single trusted signer, with the revisit condition recorded. **No fix-before-live item is open.**

## Known limits carried forward

- The repo's test suite is still not fully parameterised per campus (Phase 1's recorded limit); the staging proof ran as a dedicated scenario rather than the whole suite under the example config.
- The verification's fix-later items are scheduled to the phases named in the record (Phase 3 provisioning, Phase 5 console, first real campus onboarding).
- The Associate Director role label (above).

## To publish (Nicholas's decision — not run)

This branch contains Phase 1 whole, so one push publishes both phases. From the repo on the Mac:

```bash
git push origin spill-multicampus-phase2-2026-11-16:main
npx netlify-cli@latest deploy --build --prod --site 01ef5a0a-12cf-4bad-9a1f-07ac00f76efe
```

(the deploy from a folder matching main, per the repo's standing publish pattern; the rendered-difference set above is the pre-publish screenshot evidence for this branch.)

## Phase 0 items still open (not Phase 2's)

Pilot-campus candidate (Nicholas's to name) and pilot mail default (deferred until the pilot campus's Google/Microsoft environment is known).
