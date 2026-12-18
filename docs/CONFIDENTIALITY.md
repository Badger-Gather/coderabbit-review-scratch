# Confidentiality design — what is protected, and what is not

Badger SPILL is **confidential, not anonymous**. This page is the plain statement behind the
homepage's confidentiality panel and the purge screen. If a sentence here stops being true, the code
or the page is wrong.

## Three identifiers

| Identifier | What it is | Where it appears |
|---|---|---|
| **Submitter reference** | `HMAC-SHA256(key, per-case random salt ‖ address)` | the case row only. Useless without the key *and* that case's salt; the same address in two SPILLs gives two unrelated references, so there is no repeat-writer profile |
| **SPILL ID** (`SPILL-0042`) | the case's name | everywhere a case is discussed, including email subjects. It is not a secret and grants nothing |
| **Assignment ID** (`SPILL-0042-3`, `-A1`, `-R1`, `-M1`) | one supporter's offer, keeping replacement history | supporter emails, the portal, reports |

## Where the address lives

- **One place in the database:** `identity.submitter_identities`, AES-256-GCM encrypted with a key held
  only in the Netlify environment (`SPILL_IDENTITY_ENC_KEYS`). A copy of the database alone does not
  reveal addresses.
- **The restricted identity workbook** ("SPILL: Submitter Identity (Restricted)"), kept by the
  Identity Sync script under its own key, as the owner required. Sharing on that workbook is the only
  access control; it must be limited to the people who may see identities.
- **The SPILL mailbox**, because the confirmation and final emails are addressed to the writer — the
  owner's explicit exception (full response by email).
- Transiently, at send time, inside the Mail Transport script. The queue row stores a reference, not
  the address.

It is **not** in: case, message, response, assignment, queue, report, audit or log tables; the
workbook reports; any URL; the leadership review payload until **Show submitter email** is pressed.
`test/scenario-ordinary.test.mjs` checks the case, message, queue, event and audit tables for it.

## Who sees what

Confirmed Response Coordinators (SPILL has two; there is no backup role) may see the original SPILL
and, on request, the address — every view is recorded with who and when, never the address itself.
Confirmed Associate Directors see flagged SPILLs only and reveal the address with a separate, recorded
action. Student Supporters see only the **screened** text of their own assignments, and nothing once a
SPILL is flagged. The Membership, Operations and Technical Coordinators see no case content or identity.
A master admin can give a role more, but a confidential permission reaches a person only once a confirmed
Associate Director (or a master admin) confirms them in that role in SPILL, and never reaches a Student Supporter. Details:
`docs/ROLE-ACCESS-MATRIX.md`.

The screened version exists because hashing does not remove what someone writes about themselves:
the coordinator removes identifying details before supporters see it, and must tick that they did.

## The private response page

The emailed link carries a random token in the URL **fragment** (`#t=…`), which browsers never send to
a server or in a Referer header. The page swaps it for a short session cookie bound to that one
package and removes it from the address bar. Tokens are stored only as hashes (while the email waits
in the queue, the link is sealed with the identity encryption key and dropped once it is sent; the
rendered email body is never stored), expire after
`recipient.invitation_days` (30 by default), and are revoked by a purge. Opening the page changes
nothing about the case and records nothing about the visit. The page is `noindex`, sends no referrer
and loads no third-party script. A fresh link always goes to the address on file, never to an address
typed on the page.

## Optional feedback (rating and testimonial)

The final email and the private response page offer two optional things: a 1–5 rating of the
experience, and a few words for the website. They are stored in two separate tables
(`experience_ratings`, `testimonial_submissions`) with **only the month**. Neither row holds the SPILL,
the package, the session, an address, a time of day or any link to the other; neither is written to
the audit log. The page needs a valid private-page session to accept them (so only someone who received
responses can send them), but nothing about that session is kept. A testimonial is shown publicly only
after a SPILL Technical Coordinator approves it (and may shorten it); approving or declining blanks the submitted
text. The page says plainly that the two aren't connected to the SPILL or the address.

## Applications and onboarding forms

Applications, their answers and the onboarding uploads (the RRR screenshot and the signed agreement) are
seen only by the roles that read applications (SPILL Membership Coordinators and Associate Directors, as
standard), in Portal › Applicants, and opening an upload is recorded. They hold
nothing about any SPILL. The applicant's private link works like the SPILLer's: a random token in the
link's fragment, stored only as a hash and exchanged for a short session cookie; `/join/` is served with
`no-referrer`, `noindex` and `no-store`. The apply and lost-link forms answer the same whether or not an
address already applied, and the lost-link forms (this one and the SPILLer's) look the address up only once
they have answered, so neither the answer nor the time it takes can be used to learn who did. Uploads are checked by their own bytes
(pictures and PDFs only, up to 3 MB each and 50 MB a year from any one person) and stay in the database: the workbook tabs name a file, never copy
it. Once a form is submitted, Workbook Sync also files a copy of each upload in the Badger Supports
Google Drive folder the owner chose (`SPILL_DRIVE_FOLDER_ID`), at the owner's request (8 October 2026);
who can open them there is that folder's sharing, so keep it to Membership. Test uploads are never
copied. An upload never attached to a form is cleared after a day. Applications made in testing mode never
reach a workbook and are removed when testing mode is turned off.

**The backup spreadsheet.** Since Workbook Sync 13.3.0 every report tab is written to one spreadsheet, the
*Badger SPILL Backup*, instead of the three old workbooks. It therefore holds the case reports (SPILL IDs,
statuses, topics, flags, never a SPILLer's address or message) beside the supporter, roster and applicant
reports that used to sit in Administration and Membership & Roster. It is made in the installing account's
My Drive and shared with nobody: share it only with people who may see Confidential Operations. The old
workbooks are only read.

## Alumni

The public Alumni page shows each person's name and role for academic years that have ended, never a
supporter ID, an address or anything else, and leaves off anyone Membership hides. Names of earlier
cohorts live only in the database (`alumni`), uploaded through the portal, never in this repository. The
page's form keeps a name, an address and the years given (`alumni_signups`), seen only with
`membership.roster`; it is not a SPILLer's address and is never joined to a case.

## Purging an identity mapping

The **Purge identity mapping** action (separate permission, preview first, typed confirmation)
deletes the salt and ciphertext for the selected SPILLs, revokes their private links and sessions,
suppresses queued mail to the writer, writes a non-identifying purge record and a tombstone, and the
next Identity Sync run clears the workbook row. After a purge: the reveal shows "Identity mapping
purged"; no new email to the writer can be sent; lost-link requests reach no one; a restore re-applies
purges from the ledger before reopening (`docs/MIGRATION-AND-RECOVERY.md`). Default selection:
completed, non-escalated SPILLs. No age threshold or schedule exists unless someone adds one
deliberately.

**What a purge does not do — stated plainly:**

- It does not remove the address from email threads already in the SPILL mailbox or the writer's
  mailbox, or from any forwarded copy.
- It does not remove anything the writer typed about themselves in their SPILL or replies.
- It does not remove earlier versions of the identity workbook (Google Sheets version history),
  exports, downloaded copies, existing reports, or backups.
- The submitter reference stays on the case; with the salt gone it can no longer be recomputed from
  an address, even with the key.

So it is never described as "anonymisation" or "erasure", only as removing the active mapping.

## The rights-deletion suppression record

A deletion carried out for a submitter rights request (migration 095) goes further than a
purge: the cases and everything tied to them are removed, not only their mapping. So the
deletion cannot be silently undone later, one record is kept in `rights_suppressions`: a
keyed hash (HMAC-SHA256) of the address, the date, and the scope of the deletion — nothing
else. The hash is made under a dedicated secret (`SPILL_SUPPRESSION_KEY`) held in the
environment, apart from the table; the legacy-import path, future
address imports, and restore tooling are the only paths permitted to test a
candidate address against it and refuse to recreate what the person had erased.
Key use is limited to those paths. The
record is never used to contact the person, to profile them, or to block, flag or treat
differently a new SPILL from the same address — it never stops the person using SPILL
again. It has no listing screen and no export, and it is not mirrored into any workbook.

**Retention:** the record is kept for the life of the service, reviewed annually, and
deleted if the import and sync paths it guards are retired. It is a one-way code SPILL
keeps under its own control; it is never called anonymous or deidentified, in this
document, in the Privacy Policy, in a requester's notice, or in code. The Privacy Policy
(§5) tells the person it is kept, why, and for how long, and the deletion notice repeats
it after the fact.

## Other protections

- Service calls (Apps Script ↔ backend, backend ↔ intranet) are signed with per-project keys, scoped,
  timestamped and replay-protected; the browser API requires a same-site header and refuses
  cross-site requests.
- Rate-limit counters store a keyed hash of the network address, never the address, and are swept
  after two days.
- The general audit log scrubs anything shaped like an address and drops content fields.
- The portal's Today list and Updates (`portal_notifications`, `work_claims`) hold a task key, a
  reference (a SPILL ID, an applicant ID), a count and timestamps — never SPILL text, a reply, a name,
  an address or a phone number. A person's finished updates are removed 14 days after the work was
  done; updates and claims about test work go when testing mode is turned off.
- **Refused recently** (`permission_refusals`) counts each time someone was turned away for want of a
  permission: the person, the action or portal page (an ID in a page address becomes `:id`), the
  permission it needed, a count and the day — never the request, SPILL text or an address. Only those
  who can read the permissions table see it, and rows go after 30 days, when the list stops showing them.
- The portal and response page set `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and a
  strict content policy; the only third-party script on the site is the homepage CAPTCHA.
- No marketing tracking, no link redirection in emails, and no tracking of any person. Every email sent carries one transparent picture so opens can be counted in aggregate — by template and day, never by whom: a count holds no address, browser or time of day, and nothing keeps a picture's code beside a recipient. The counts are estimates, shown to admins only, and only once enough emails carried the picture that a figure cannot point at one person.
- **Your screen.** Lock it whenever you step away, and take care who can see it in shared spaces: a SPILL is only as private as the screen it is read on.
- **Master admin accounts** (two at most, set in `SPILL_MASTER_ADMINS`) are not intranet accounts and
  hold every capability, including identity access. They sign in with a password at `/portal/a`, which
  no page links to; the password is kept only as an scrypt hash, attempts are rate-limited per network,
  per account and overall, and every attempt is audited without the password. Removing an account from
  the setting ends its session at the next request.
- **Testing mode** (only while `SPILL_TESTING_ALLOWED` is set, switched on by a master admin) creates
  fictional people and test SPILLs, and catches every email in a test mailbox instead of sending it. The
  mailbox keeps the rendered email (including private links) **for test SPILLs only**, so the links can
  be followed; while testing mode is on, every new SPILL is a test SPILL. Turning testing mode off
  deletes every test SPILL and the whole test mailbox, and switches the fictional people off. Test SPILLs
  are never offered to real people, and fictional people are never offered real SPILLs.

## Keys

| Key | Purpose | Rotation |
|---|---|---|
| `SPILL_IDENTITY_ENC_KEYS` / `_ACTIVE` | encrypt addresses | add a new id, switch `_ACTIVE`; old rows keep decrypting with their id |
| `SPILL_SUBMITTER_HMAC_KEYS` / `_ACTIVE` | submitter references | add a new id; each case records its key id |
| `SPILL_RATE_KEY` | rate-limit buckets, email-open pictures | replace any time: the per-network counters start again (the site-wide and per-account ones keep counting), and emails already sent stop counting opens. A master admin's retired starting password stays retired (an scrypt mark, keyed by nothing) |
| Service keys, intranet secrets | integration signing | add new, switch the script/intranet, remove old |

Losing the encryption key means losing every un-purged address (the cases remain). Keep a copy in the
organisation's password manager.
