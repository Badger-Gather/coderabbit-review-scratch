/* The Badger SPILL confidentiality document — SPILL's confidentiality design statement, read in
 * Setup (portal/setup.js) as a fixed program document. Fixed text, not editable in Website & Email.
 *
 * The words are docs/CONFIDENTIALITY.md, the confidentiality design document, rendered section by
 * section; the two never drift apart on purpose. When the document changes, this file changes in the
 * same release and the version moves with it, so docSha256 is the SHA-256 of docs/CONFIDENTIALITY.md
 * as it stands for this version. Unlike the AI Policy, this document is SPILL's alone.
 *
 * RETIRED AS AN AGREEMENT (4 December 2026, Nicholas's direction — "the confidentiality agreement
 * should be retired as that is in the agreement now"): the click-to-agree portal page and gate
 * (CAIQ decision 28, 15 November 2026; on hold from 17 November 2026) are gone, and the
 * confidentiality terms live in the main agreement. Agreements recorded before the retirement
 * stand exactly as recorded in policy_acceptances under docId "spill-confidentiality" — they were
 * never sent to Badger Supports Connect, and nothing about them changes. */

import { subCampusText } from "./campus-defaults.mjs";

const RAW_CONFIDENTIALITY = {
  docId: "spill-confidentiality",
  title: "Badger SPILL Confidentiality",
  version: "1.2",
  updated: "December 6, 2026 · Version 1.2",
  docSha256: "ce234a3c8397aa7c9cf67fba57ed4a1e85a722e3de13536751e734bf4cedc4c8",
  sections: [
    {
      id: "statement",
      heading: "Confidentiality design \u2014 what is protected, and what is not",
      html:
        "<p>Badger SPILL is <strong>confidential, not anonymous</strong>. This page is the plain statement behind the homepage's confidentiality panel and the purge screen. If a sentence here stops being true, the code or the page is wrong.</p>",
    },
    {
      id: "three-identifiers",
      heading: "Three identifiers",
      html:
        "<table><thead><tr><th>Identifier</th><th>What it is</th><th>Where it appears</th></tr></thead><tbody><tr><td><strong>Submitter reference</strong></td><td><code>HMAC-SHA256(key, per-case random salt \u2016 address)</code></td><td>the case row only. Useless without the key <em>and</em> that case's salt; the same address in two SPILLs gives two unrelated references, so there is no repeat-writer profile</td></tr><tr><td><strong>SPILL ID</strong> (<code>SPILL-0042</code>)</td><td>the case's name</td><td>everywhere a case is discussed, including email subjects. It is not a secret and grants nothing</td></tr><tr><td><strong>Assignment ID</strong> (<code>SPILL-0042-3</code>, <code>-A1</code>, <code>-R1</code>, <code>-M1</code>)</td><td>one supporter's offer, keeping replacement history</td><td>supporter emails, the portal, reports</td></tr></tbody></table>",
    },
    {
      id: "where-the-address-lives",
      heading: "Where the address lives",
      html:
        "<ul><li><strong>One place in the database:</strong> <code>identity.submitter_identities</code>, AES-256-GCM encrypted with a key held only in the Netlify environment (<code>SPILL_IDENTITY_ENC_KEYS</code>). A copy of the database alone does not reveal addresses.</li><li><strong>The restricted identity workbook</strong> (\"SPILL: Submitter Identity (Restricted)\"), kept by the Identity Sync script under its own key, as the owner required. Sharing on that workbook is the only access control; it must be limited to the people who may see identities.</li><li><strong>The SPILL mailbox</strong>, because the confirmation and final emails are addressed to the writer \u2014 the owner's explicit exception (full response by email).</li><li>Transiently, at send time, inside the Mail Transport script. The queue row stores a reference, not the address.</li></ul><p>It is <strong>not</strong> in: case, message, response, assignment, queue, report, audit or log tables; the workbook reports; any URL; the leadership review payload until <strong>Show submitter email</strong> is pressed. <code>test/scenario-ordinary.test.mjs</code> checks the case, message, queue, event and audit tables for it.</p>",
    },
    {
      id: "who-sees-what",
      heading: "Who sees what",
      html:
        "<p>Confirmed Response Coordinators (SPILL has two; there is no backup role) may see the original SPILL and, on request, the address \u2014 every view is recorded with who and when, never the address itself. Confirmed Associate Directors see flagged SPILLs only and reveal the address with a separate, recorded action. Student Supporters see only the <strong>screened</strong> text of their own assignments, and nothing once a SPILL is flagged. The Membership, Operations and Technical Coordinators see no case content or identity. A master admin can give a role more, but a confidential permission reaches a person only once a confirmed Associate Director (or a master admin) confirms them in that role in SPILL, and never reaches a Student Supporter. Details: <code>docs/ROLE-ACCESS-MATRIX.md</code>.</p><p>The screened version exists because hashing does not remove what someone writes about themselves: the coordinator removes identifying details before supporters see it, and must tick that they did.</p>",
    },
    {
      id: "the-private-response-page",
      heading: "The private response page",
      html:
        "<p>The emailed link carries a random token in the URL <strong>fragment</strong> (<code>#t=\u2026</code>), which browsers never send to a server or in a Referer header. The page swaps it for a short session cookie bound to that one package and removes it from the address bar. Tokens are stored only as hashes (while the email waits in the queue, the link is sealed with the identity encryption key and dropped once it is sent; the rendered email body is never stored), expire after <code>recipient.invitation_days</code> (30 by default), and are revoked by a purge. Opening the page changes nothing about the case and records nothing about the visit. The page is <code>noindex</code>, sends no referrer and loads no third-party script. A fresh link always goes to the address on file, never to an address typed on the page.</p>",
    },
    {
      id: "optional-feedback-rating-and-testimonial",
      heading: "Optional feedback (rating and testimonial)",
      html:
        "<p>The final email and the private response page offer two optional things: a 1\u20135 rating of the experience, and a few words for the website. They are stored in two separate tables (<code>experience_ratings</code>, <code>testimonial_submissions</code>) with <strong>only the month</strong>. Neither row holds the SPILL, the package, the session, an address, a time of day or any link to the other; neither is written to the audit log. The page needs a valid private-page session to accept them (so only someone who received responses can send them), but nothing about that session is kept. A testimonial is shown publicly only after a SPILL Technical Coordinator approves it (and may shorten it); approving or declining blanks the submitted text. The page says plainly that the two aren't connected to the SPILL or the address.</p>",
    },
    {
      id: "applications-and-onboarding-forms",
      heading: "Applications and onboarding forms",
      html:
        "<p>Applications, their answers and the onboarding uploads (the RRR screenshot and the signed agreement) are seen only by the roles that read applications (SPILL Membership Coordinators and Associate Directors, as standard), in Portal \u203a Applicants, and opening an upload is recorded. They hold nothing about any SPILL. The applicant's private link works like the SPILLer's: a random token in the link's fragment, stored only as a hash and exchanged for a short session cookie; <code>/join/</code> is served with <code>no-referrer</code>, <code>noindex</code> and <code>no-store</code>. The apply and lost-link forms answer the same whether or not an address already applied, and the lost-link forms (this one and the SPILLer's) look the address up only once they have answered, so neither the answer nor the time it takes can be used to learn who did. Uploads are checked by their own bytes (pictures and PDFs only, up to 3 MB each and 50 MB a year from any one person) and stay in the database: the workbook tabs name a file, never copy it. Once a form is submitted, Workbook Sync also files a copy of each upload in the Badger Supports Google Drive folder the owner chose (<code>SPILL_DRIVE_FOLDER_ID</code>), at the owner's request (8 October 2026); who can open them there is that folder's sharing, so keep it to Membership. Test uploads are never copied. An upload never attached to a form is cleared after a day. Applications made in development mode never reach a workbook and are removed when development mode is turned off.</p><p><strong>The backup spreadsheet.</strong> Since Workbook Sync 13.3.0 every report tab is written to one spreadsheet, the <em>Badger SPILL Backup</em>, instead of the three old workbooks. It therefore holds the case reports (SPILL IDs, statuses, topics, flags, never a SPILLer's address or message) beside the supporter, roster and applicant reports that used to sit in Administration and Membership &amp; Roster. It is made in the installing account's My Drive and shared with nobody: share it only with people who may see Confidential Operations. The old workbooks are only read.</p>",
    },
    {
      id: "alumni",
      heading: "Alumni",
      html:
        "<p>The public Alumni page shows each person's name and role for academic years that have ended, never a supporter ID, an address or anything else, and leaves off anyone Membership hides. Names of earlier cohorts live only in the database (<code>alumni</code>), uploaded through the portal, never in this repository. The page's form keeps a name, an address and the years given (<code>alumni_signups</code>), seen only with <code>membership.roster</code>; it is not a SPILLer's address and is never joined to a case.</p>",
    },
    {
      id: "purging-an-identity-mapping",
      heading: "Purging an identity mapping",
      html:
        "<p>The <strong>Purge identity mapping</strong> action (separate permission, preview first, typed confirmation) deletes the salt and ciphertext for the selected SPILLs, revokes their private links and sessions, suppresses queued mail to the writer, writes a non-identifying purge record and a tombstone, and the next Identity Sync run clears the workbook row. After a purge: the reveal shows \"Identity mapping purged\"; no new email to the writer can be sent; lost-link requests reach no one; a restore re-applies purges from the ledger before reopening (<code>docs/MIGRATION-AND-RECOVERY.md</code>). Default selection: completed, non-escalated SPILLs. No age threshold or schedule exists unless someone adds one deliberately.</p><p><strong>What a purge does not do \u2014 stated plainly:</strong></p><ul><li>It does not remove the address from email threads already in the SPILL mailbox or the writer's mailbox, or from any forwarded copy.</li><li>It does not remove anything the writer typed about themselves in their SPILL or replies.</li><li>It does not remove earlier versions of the identity workbook (Google Sheets version history), exports, downloaded copies, existing reports, or backups.</li><li>The submitter reference stays on the case; with the salt gone it can no longer be recomputed from an address, even with the key.</li></ul><p>So it is never described as \"anonymisation\" or \"erasure\", only as removing the active mapping.</p>",
    },
    {
      id: "other-protections",
      heading: "Other protections",
      html:
        "<ul><li>Service calls (Apps Script \u2194 backend, backend \u2194 intranet) are signed with per-project keys, scoped, timestamped and replay-protected; the browser API requires a same-site header and refuses cross-site requests.</li><li>Rate-limit counters store a keyed hash of the network address, never the address, and are swept after two days.</li><li>The general audit log scrubs anything shaped like an address and drops content fields.</li><li>The portal's Today list and Updates (<code>portal_notifications</code>, <code>work_claims</code>) hold a task key, a reference (a SPILL ID, an applicant ID), a count and timestamps \u2014 never SPILL text, a reply, a name, an address or a phone number. A person's finished updates are removed 14 days after the work was done; updates and claims about test work go when development mode is turned off.</li><li><strong>Refused recently</strong> (<code>permission_refusals</code>) counts each time someone was turned away for want of a permission: the person, the action or portal page (an ID in a page address becomes <code>:id</code>), the permission it needed, a count and the day \u2014 never the request, SPILL text or an address. Only those who can read the permissions table see it, and rows go after 30 days, when the list stops showing them.</li><li>The portal and response page set <code>Cache-Control: no-store</code>, <code>Referrer-Policy: no-referrer</code> and a strict content policy; the only third-party script on the site is the homepage CAPTCHA.</li><li>No marketing tracking, no link redirection in emails, and no tracking of any person. Every email sent carries one transparent picture so opens can be counted in aggregate \u2014 by template and day, never by whom: a count holds no address, browser or time of day, and nothing keeps a picture's code beside a recipient. The counts are estimates, shown to admins only, and only once enough emails carried the picture that a figure cannot point at one person.</li><li><strong>Your screen.</strong> Lock it whenever you step away, and take care who can see it in shared spaces: a SPILL is only as private as the screen it is read on.</li><li><strong>Master admin accounts</strong> (two at most, set in <code>SPILL_MASTER_ADMINS</code>) are not intranet accounts and hold every capability, including identity access. They sign in with a password at <code>/portal/a</code>, which no page links to; the password is kept only as an scrypt hash, attempts are rate-limited per network, per account and overall, and every attempt is audited without the password. Removing an account from the setting ends its session at the next request.</li><li><strong>Development mode</strong> (only while <code>SPILL_TESTING_ALLOWED</code> is set, switched on by a master admin) creates fictional people and test SPILLs, and catches every email in a test mailbox instead of sending it. The mailbox keeps the rendered email (including private links) <strong>for test SPILLs only</strong>, so the links can be followed; while development mode is on, every new SPILL is a test SPILL. Turning development mode off deletes every test SPILL and the whole test mailbox, and switches the fictional people off. Test SPILLs are never offered to real people, and fictional people are never offered real SPILLs.</li></ul>",
    },
    {
      id: "keys",
      heading: "Keys",
      html:
        "<table><thead><tr><th>Key</th><th>Purpose</th><th>Rotation</th></tr></thead><tbody><tr><td><code>SPILL_IDENTITY_ENC_KEYS</code> / <code>_ACTIVE</code></td><td>encrypt addresses</td><td>add a new id, switch <code>_ACTIVE</code>; old rows keep decrypting with their id</td></tr><tr><td><code>SPILL_SUBMITTER_HMAC_KEYS</code> / <code>_ACTIVE</code></td><td>submitter references</td><td>add a new id; each case records its key id</td></tr><tr><td><code>SPILL_RATE_KEY</code></td><td>rate-limit buckets, email-open pictures</td><td>replace any time: the per-network counters start again (the site-wide and per-account ones keep counting), and emails already sent stop counting opens. A master admin's retired starting password stays retired (an scrypt mark, keyed by nothing)</td></tr><tr><td>Service keys, intranet secrets</td><td>integration signing</td><td>add new, switch the script/intranet, remove old</td></tr></tbody></table><p>Losing the encryption key means losing every un-purged address (the cases remain). Keep a copy in the organisation's password manager.</p>",
    },
  ],
};

/* The campus’s own names stand in its copy of the document (multi-campus Phase 1, W6); at
 * UW–Madison the text is the document as written. */
export const CONFIDENTIALITY = subCampusText(RAW_CONFIDENTIALITY);
