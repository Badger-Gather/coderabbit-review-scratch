# Start here — Badger SPILL

This page is for a person taking over Badger SPILL. It says what the system is, what is live, how
to run it, and where the rest is written. The work record is `QUEUE.md`; this page is not a second
tracker.

## What SPILL is

A student writes in under no name and gets a written answer from a trained student supporter.
badgerspill.org is the live UW–Madison instance. SPILL is a Badger Supports program, run through
Badger Supports Connect for identity: every SPILL role is a label on a person's Connect record,
synced in. SPILL grants no roles itself.

SPILL is not a provider of therapy, diagnosis, treatment or emergency services.

## What is live

- The public site and the staff portal at badgerspill.org, signed in through Connect.
- The full case flow: a SPILL comes in, is screened, is matched to supporters, is answered, and
  the answer is reviewed before it goes back.
- Onboarding and training records for supporters, synced with Connect.
- The multi-campus system: each campus runs its own instance from this repository, set up and
  watched from the centre console in `console/`. UW–Madison needs no setup; it runs as before.

## How the pieces fit

| Piece | Where it lives | What it does |
|---|---|---|
| Public pages and portal | `site/` | What visitors and staff see |
| Server side | `netlify/` | The API, the case logic, the mail queue, the migrations |
| People and roles | Connect | The roster, the role labels, sign-in. Synced into SPILL's `people` table |
| Workbooks and mail | `apps-script/` | The Google-side sync, mail transport and identity sync |
| Centre console | `console/` | Sets up a campus, holds the centre's own sign-in and records |
| Campus settings | `campus/` | The shape of a campus configuration. Values are set in each portal |

## Run it on your own machine

```bash
npm install
npm run dev        # http://localhost:8888 — portal at /portal/, local mail sink at /dev/mail
npm test           # every suite against a throwaway database
npm run check      # registry, configuration and safety checks
```

The local run uses fictional data only. Real configuration values are listed in
`docs/CONFIGURATION-CHECKLIST.md` and `.env.example`; the values themselves are never in this
repository.

## What only the owner does

Pushing, deploying, sending real mail, starting timers, opening intake, and changing accounts are
the owner's actions. A build on a branch changes nothing live. Publishing is one gathered set,
rehearsed in a clean copy first, then run by the owner's publisher file.

## The documents

| Your question | The answer is in |
|---|---|
| Who does what in the running system? | `docs/OPERATING-GUIDE.md` |
| What may each role do? | `docs/ROLE-ACCESS-MATRIX.md` |
| What must never leave the system? | `docs/CONFIDENTIALITY.md` |
| How is a campus set up? | `docs/CAMPUS-ADMIN-QUICKSTART.md`, `docs/CONFIGURATION-CHECKLIST.md` |
| Why is it like this? | `docs/DECISIONS.md` |
| How do I build and preview a change? | `docs/BUILD-AND-PREVIEW.md` |
| What work is open? | `QUEUE.md` |
| How does SPILL connect to Connect? | `docs/INTRANET-INTEGRATION.md` (written before the Connect rename; the system it names is Connect) |
