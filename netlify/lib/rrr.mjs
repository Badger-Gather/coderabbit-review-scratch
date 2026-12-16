/* rrr.mjs — THE RRR COMPLETION RECORD (3 December 2026).
 *
 * RRR is Recognize, Respond, Refer, the University's Canvas course every member
 * takes once a program year. Nicholas's ruling, 3 December 2026: the Onboarding
 * screen carries RRR as its own stage, and the completion is proven two ways —
 *
 *   screenshot  — the person files a picture of their Canvas completion page
 *                 (the same proof Badger SPILL's Student Supporter Onboarding
 *                 Form takes);
 *   spreadsheet — an admin uploads a list of the email addresses of people
 *                 who completed it, and each address that matches a person on
 *                 record completes that person.
 *
 * ONE ROW PER PERSON PER PROGRAM YEAR (migration 080), because the course is
 * retaken yearly. The year a row speaks for is the onboarding form's year label
 * (currentOnboardingForm().year — the "2026–27" string), so this record turns
 * over on 1 July together with the form stage beside it on the Onboarding
 * screen, and the two stages always speak of the same year.
 *
 * WHICH PROOF WINS. A person's own filing replaces a spreadsheet row for the
 * same year (it is the fresher, stronger proof). A spreadsheet upload never
 * replaces a row that is already there — a person already on record is
 * reported back as already recorded, and their screenshot, if they filed one,
 * stays untouched.
 *
 * UNMATCHED ADDRESSES ARE NEVER DROPPED SILENTLY. applyRrrEmails returns every
 * address it could not match to a person, and the upload's answer carries them
 * back to the admin in plain words.
 */

import { sql } from "./db.mjs";
import { currentOnboardingForm } from "./onboarding.mjs";
import { mailIsAddress } from "./mailtpl.mjs";

/* The program year this record currently speaks for: the onboarding form's own
   year, so the two stages beside each other on the Onboarding screen can never
   disagree about which year they mean. */
export async function rrrYear() {
  return (await currentOnboardingForm()).year;
}

/* One person's completion for a year, or null. The screenshot itself rides
   along only here, for the member's own card; the batch reader below never
   selects it. */
export async function rrrStatusFor(username, year) {
  const rows = await sql`SELECT username, source, filed_by, created_at, (screenshot IS NOT NULL) AS has_shot
    FROM rrr_completions WHERE username = ${username} AND year = ${year} LIMIT 1`;
  return rows[0] || null;
}

/* The Onboarding read's batch: username -> { at, source } for everyone on the
   list who has a completion for the year. One query for the whole pane. */
export async function rrrDoneMap(usernames, year) {
  const out = new Map();
  if (!usernames.length) return out;
  const rows = await sql`SELECT username, source, created_at FROM rrr_completions
    WHERE year = ${year} AND username = ANY(${usernames})`;
  for (const r of rows) out.set(r.username, { at: r.created_at, source: r.source });
  return out;
}

/* The person's own filing. Replaces whatever row the year already holds for
   them — including a spreadsheet row — because the screenshot is the proof
   itself, filed by the person it belongs to. */
export async function recordRrrScreenshot(username, year, dataUrl) {
  await sql`INSERT INTO rrr_completions (username, year, source, filed_by, screenshot)
    VALUES (${username}, ${year}, 'screenshot', ${username}, ${dataUrl})
    ON CONFLICT (username, year) DO UPDATE
      SET source = 'screenshot', filed_by = EXCLUDED.filed_by,
          screenshot = EXCLUDED.screenshot, created_at = NOW()`;
}

/* The admin's spreadsheet, already cleaned to bare addresses by the caller.
   Each address is matched against every address on a person's record — their
   username, which is the address the account stands under, and the contact
   email on their profile — because a Canvas roster names people by address,
   and the address it holds is not always the one on the account. Returns
   { recorded, already, unmatched }: the people the
   upload newly completed, the people who were already on record (their row is
   left exactly as it was), and the addresses that matched nobody, carried back
   so the admin sees them. */
export async function applyRrrEmails(emails, year, actor) {
  const recorded = [], already = [], unmatched = [];
  const seen = new Set(), clean = [];
  for (const raw of emails || []) {
    const e = String(raw || "").trim().toLowerCase();
    if (!e || seen.has(e)) continue;
    seen.add(e);
    /* An entry that is not an address at all is carried back in unmatched
       with the addresses that matched nobody — never dropped in silence. */
    if (mailIsAddress(e)) clean.push(e); else unmatched.push(e);
  }
  if (!clean.length) return { recorded, already, unmatched };
  const people = await sql`SELECT username, profile FROM people`;
  const byAddress = new Map();
  for (const p of people) {
    const contact = p.profile && typeof p.profile === "object" ? p.profile.contactEmail : "";
    for (const a of [p.username, contact]) {
      const key = String(a || "").trim().toLowerCase();
      if (key && !byAddress.has(key)) byAddress.set(key, p.username);
    }
  }
  const done = await rrrDoneMap([...new Set(byAddress.values())], year);
  const fresh = [];
  for (const e of clean) {
    const username = byAddress.get(e);
    if (!username) { unmatched.push(e); continue; }
    if (done.has(username) || fresh.some((f) => f.username === username)) { already.push({ email: e, username }); continue; }
    fresh.push({ email: e, username });
  }
  for (const f of fresh) {
    await sql`INSERT INTO rrr_completions (username, year, source, filed_by)
      VALUES (${f.username}, ${year}, 'spreadsheet', ${actor})
      ON CONFLICT (username, year) DO NOTHING`;
    recorded.push(f);
  }
  return { recorded, already, unmatched };
}
