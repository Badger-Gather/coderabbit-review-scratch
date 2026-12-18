# Setting up your campus SPILL — a quick start for campus admins

*For the person (or pair) who will run SPILL at a new campus. You do not need
to know how SPILL is built, and you never touch code or GitHub: everything in
this guide happens in the portal, in your browser. Multi-campus Phase 3
(18 November 2026).*

## What you receive

From Support Badgers, Inc. (the centre), one email — or a handover in person —
with four things:

1. **Your SPILL's address** (for example `https://spill.example.edu`).
2. **The Admin sign-in**: the page `<your address>/portal/a`, an account name,
   and a starting password. This is the *master Admin* account — the
   break-glass account that can do everything.
3. **The names of your platform admins** — the centre's named people who can
   see everything on your SPILL and, for safety or abuse only, disable an
   account at once. You confirm these names in setup; if a name is ever
   wrong, stop and contact the centre before going live.
4. **Your mail route**: whether your SPILL's email is sent by your own
   campus mailbox (the campus route) or by the centre's mail service (the
   central route). It is already in your campus's configuration; setup asks
   you to confirm it.

Until setup is finished, your SPILL is **not open**: visitors see a holding
page ("We're Getting Ready"), the form accepts nothing, and only staff can
sign in. Nothing is public until you press the go-live button yourself.

## First sign-in

1. Go to `<your address>/portal/a` and sign in with the Admin account name
   and the starting password. That first sign-in makes the starting password
   this account's password — so change it straight away, in **Account**:
   your own password, at least 15 characters, kept in your password manager.
   Nothing will prompt you; do it before anything else.
2. Open **Set Up SPILL** (in the portal's Today section). This is the setup
   wizard: a walkthrough of six steps and a go-live step, one step at a
   time, with the work done inside each step. Each step says what it needs;
   some complete on evidence (SPILL can see they happened), the rest on your
   confirmation, recorded with your name. Leaving and coming back resumes
   at the first step not done.

## The six steps

### 1. Campus identity

Check the facts on screen — program name, domain, time zone — against what
the centre told you. Then make the site yours, in the step: the name, the
logos, the mascot and the colours are all edited there, with the colour
pairs' readability shown as you go. Move on when the site looks and reads
like your campus's program, not a template.

### 2. Safety content — required, and there are no defaults to keep

Four texts ship as *starting text* and the step completes only when all four
have been replaced with your campus's own, approved words:

- the **crisis line** on the homepage (your campus's real crisis numbers —
  this is the most important text on the site);
- the **Privacy Policy**;
- the **Terms**;
- the **accessibility statement**.

All four are edited in the step; each is badged "still the starting text"
until you replace it. The step also shows your campus's copies of the
**confidentiality** and **AI-use** documents, to read there: these are the
program's fixed texts — the same words every supporter agrees to — with
your campus's names substituted. Moving on records that you read them.

### 3. Mail

Choose the route the centre told you (campus or central; the central service
is named on screen when it applies), save it, then **send a test email**.
It goes to your own address (or the first designated test recipient in
Operations › Settings › Mail, if you are signed in as the master Admin,
which holds no address). Sending the test also switches mail on — a fresh
SPILL starts with sending paused. The step completes when a test has been
accepted — and you should see it arrive. If it doesn't, check the address it was sent
to and your spam folder before anything else; mail problems found now are
free, and mail problems found after go-live are not.

### 4. Sign-in

Your people sign in the way your campus chose: a local password, your
campus's own identity provider (Google or Microsoft), or — for campuses that
run it — a connected portal. Prove the door works: sign in once as a roster
person (step 5 puts the first one on the roster; a private/incognito window
lets you do both in one sitting). The step completes when SPILL has recorded
that sign-in.

### 5. People

Add your first campus admin in the step — in practice, yourself and/or your
co-lead — with the **Associate Director** role. A person you add gets a
one-time set-password link (the **Set-Password Link** button beside their
name); send it to them over a channel you already trust, never by a mailing
list. The full roster is one link away, under People › Membership. The step
also names the **platform admins**; check them against the centre's
handover. These people can see case content on your SPILL; moving on is
your campus saying the names are right.

### 6. Program content

Set the program's own facts before anyone relies on them:

- **Deadline policies**: set in the step — how long a supporter has to
  accept an offer, and to respond, in normal weeks and in finals. (The same
  policies live in Operations › Settings afterwards.)
- **Email templates** (Mail): read the ones your campus will send most —
  the offer, the response, the reminders. They are your campus's words now.
- **Forms**: the Coverage & Comfort and Resource Experience forms are what
  matching reads. Leave their questions alone unless your centre contact
  says otherwise; a supporter with either form empty cannot be matched.
- **Resources** (Local Resources, on a standalone campus): the campus
  resources a SPILL can be matched to. Add your real ones. You may also ask
  the centre to *share* one of your resources to every campus — sharing
  needs the centre's approval, and the centre can retire a shared resource
  everywhere; you can always hide one here without affecting anyone else.

## The go-live checks

The last step runs **seven automated checks** and shows each in plain
language: configuration complete · mail delivered · sign-in proven · a test
SPILL completed · the centre's disable drill applied · platform-admin
access proven · intake and sending enabled. Two of them need other people,
so arrange them before your go-live sitting:

- **A test SPILL, completed.** Turn on **development mode** (the master Admin's
  switch, in the portal's Development Mode screen). The homepage now takes fictional
  SPILLs. Submit one from a fictional address at your campus domain, claim
  it (only the person working on a SPILL can screen it), screen it, offer
  it, accept it as a fictional supporter, and send the response — the whole
  journey, once. Then turn development mode off only *after* go-live
  (turning it off removes the test material; the check stays green on the
  go-live record).
- **The centre's disable drill.** Ask your centre contact to run it: they
  send a disable instruction signed with the centre's key, verified by the
  platform admin's passkey, against a *drill account* they name — never a
  real person. Your SPILL applies it at once, and the check records who
  authorised it. A campus admin cannot lift a central hold; only the centre
  can.
- **A platform-admin visit.** One of your named platform admins opens their
  sign-in link once. The check confirms the visit happened and is in the
  audit log.

When every step is done and every check passes, **Open this SPILL** is
available. Pressing it is recorded with your name. The holding page goes,
the form opens, and setup is complete — the wizard page stays readable at
`#/setup` afterwards, checks included, but nothing on it can be changed.

## Your first week live

- Add the rest of your team on the roster, a few at a time; each person sets
  their own password from their set-up link.
- Run a training session (standalone campuses record their own sessions and
  attendance under Training) and walk one supporter through their forms.
- Watch **Operations › Health** and the mail queue for the first real
  SPILLs; the alerts there are the same ones the checks used.
- Tell the centre you are live, and ask them to remove the instance's
  testing allowance (the provisioning report names it).

## If something is wrong

- **A name is wrong** (platform admin, domain, sender address): stop, and
  contact the centre. Those facts live in your campus's configuration,
  which only the centre changes.
- **Mail isn't arriving**: re-run the Mail step's test. If the test arrives
  and real mail doesn't, the difference is the recipient's side, not yours.
- **Someone is locked out**: a campus admin can restore a roster account
  from the roster. An account under a *central hold* says so, and only the
  centre can clear it — that is deliberate, and it is only ever for safety
  or abuse.
- **You are stuck in setup**: every step and check says, in plain words,
  what it is waiting for. Read that first; it is written to be the answer.
