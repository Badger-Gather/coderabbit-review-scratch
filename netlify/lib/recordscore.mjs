/* recordscore.mjs — THE RULES OF A MEMBER'S OWN RECORDS REQUEST, STATED ONCE.
 * RECORDS-REQUEST, 5 December 2026.
 *
 * His direction of 5 December 2026: the records-request feature built for Badger SPILL is
 * built for Connect too, and its handling is automated. A signed-in member files one of
 * three requests from #/records — access (a copy of what Connect holds about them),
 * correction, or deletion — and filing is the action:
 *
 *   · ACCESS assembles the copy from every store named in the map below that holds the
 *     member's own record content, and emails it to the member's own address (kind
 *     rec_copy). Sign-in secrets, live sessions and one-time codes are never emailed.
 *     Nothing is shown back on the page beyond the standing confirmation: the copy
 *     travels by email, to the address on the account.
 *   · DELETION purges the stores in PURGE ORDER below and emails the member what was
 *     deleted and what was kept and why (kind rec_notice). What the organisation must
 *     keep is never silently kept and never silently deleted: it is named in KEPT, in
 *     plain words, on the member's notice and on the request's record.
 *   · CORRECTION cannot be applied by a machine from free words, so the automation does
 *     what it honestly can — records the request and puts it in front of the super
 *     admin (the Admin › Records Requests queue count and pop-up, both super-only
 *     since his ruling of 6 December 2026) — and the member's notice is the super
 *     admin's own words, sent from that pane (adminRecordsNotice).
 *
 * THE DATA MAP — every store that holds a member's personal data, and what each request
 * does there. Keyed throughout by people.username, the member's lower-cased address;
 * there is no other person id. CASCADE means the row is a foreign key to people with
 * ON DELETE CASCADE and goes when the people row goes.
 *
 *   people (the account itself: name, tier, profile JSONB)      access: read · deletion: husk, then swept (below)
 *   person_alias, prefs, credentials, passkey_credentials,      CASCADE — go with the people row
 *     passkey_challenges, google_identities, auth0_identities,
 *     sessions, spill_sso_codes, spill_setup_links,
 *     public_sso_codes, rewards, badge_awards, people_quiz,
 *     compass_*, goals, progress, usage, vol_signups,
 *     vol_credits, spill_accounts_made, resource_suggestions,
 *     issue_reports, form_sync_fields
 *   kv photo:<u> / portrait:<u>                                 deletion: deleted outright
 *   kv shout:* rows the member authored (value.by)              deletion: deleted outright
 *   kv rem:* remembered devices (value.u)                       deletion: deleted at the husk step
 *   public_form_submissions the member sent (answers' email,    deletion: deleted with their files,
 *     or hiring_application_state.account_username), with         state, notes, attendance and
 *     public_form_files/_pieces, hiring_application_state,      applicant sessions (all CASCADE
 *     hiring_application_notes, hiring_training_attendance,     from the submission)
 *     hiring_applicant_sessions
 *   onboarding_responses, exit_surveys, rrr_completions,        deletion: deleted outright
 *     problem_reports (all keyed by a plain username)
 *   form_sync_events (email-keyed), form_sync_queue             deletion: deleted outright
 *   account_invites addressed to the member (invitee side)      deletion: deleted outright
 *   google_signin_attempts (entered_email),                     deletion: deleted outright
 *     auth0_signin_attempts (username)
 *   proj_item_assignees, proj_requests (requester)              deletion: deleted outright; the
 *                                                                 projects themselves are the
 *                                                                 team's records and stay
 *   mail_outbox addressed to the member, not yet sent           deletion: removed, words cleared —
 *                                                                 nothing more is sent to them
 *   KEPT, and named on the notice: edits (the Change History — the organisation's record of
 *     who changed what; a purge that rewrote it would falsify it), acceptances (legal-notice
 *     consent, append-only by database trigger — it cannot be deleted), signins (the
 *     security log, deleted by its own twelve-month retention), the member's name as the
 *     actor inside other records' histories (project events, hiring history, volunteer
 *     audit, newsletters they authored, mail they sent as an admin), copies of email
 *     already sent, their name inside event records, and — when the account was exported
 *     to Badger SPILL — SPILL's own records: deleting the people row writes the designed
 *     spill_subject_tombstones row, so SPILL is told; what SPILL holds is answered by a
 *     SPILL records request, not by this one.
 *
 * THE HUSK RULE. mail_outbox.username is a foreign key to people with ON DELETE CASCADE,
 * so a deletion notice filed under the member's own name would be deleted by the very
 * purge it reports. The purge therefore ends by reducing the account to a husk — name
 * blanked, profile emptied, active set false, sessions and remembered devices deleted —
 * and queues the notice against the husk. recordsSweep() deletes the husk row (and with
 * it, by cascade, the credentials, passkeys, points and the rest) once the notice has
 * settled, or after seven days if it never settles, and scrubs the request's own row.
 * A husk holds nothing but the address itself, which the outbox also holds until the
 * notice goes; it cannot sign in, because sign-in reads active alone.
 *
 * A STEP THAT FAILS IS NAMED, NEVER SKIPPED OVER. Each purge step and each export
 * section runs in its own guard; a failure is recorded in the result and, for a deletion,
 * puts the request in `failed` state in front of the super admin — the member is never
 * told a purge completed when part of it did not.
 *
 * Twin: the Mock's records automation in repo/assets/js/app.js answers the same shapes
 * against the demo store.
 */

import { sql, asMaintenance } from "./db.mjs";
import { kvPrefix, kvDel } from "./store.mjs";
import { FIELDS } from "./fields.mjs";
import { fmtSrv } from "./srvtext.mjs";

const fmt = fmtSrv;

export const RECORDS_KINDS = ["access", "correction", "deletion"];
/* HOW LONG WHAT THE MEMBER WRITES MAY BE. The box's maxlength reads RECORDS_WORDS_MAX in app.js, the Mock's twin. */
export const RECORDS_WORDS_MAX = 2000;
/* HOW MANY REQUESTS ONE MEMBER MAY FILE IN 24 HOURS — the "obvious abuse" line, as for suggestions. Twin in app.js. */
export const RECORDS_DAY_MAX = 3;
/* A SCREEN IS NOT A DATABASE: the newest 200 requests on the admin pane. Twin in app.js. */
export const RECORDS_PAGE = 200;

/* WHAT WAS KEPT, AND WHY — the catalogue. Every code the purge can record has one plain
   line for the member's notice (a srv: key, so the words are editable) and one for the
   admin pane. A kept thing with no code here is a kept thing nobody stated: the purge
   names only codes from this list. */
export const RECORDS_KEPT = [
  { code: "audit",       mail: () => fmt("srv:records:kept-audit", "The Change History keeps a record that changes were made to your account. It is the organisation's record of who changed what, and deleting it would falsify that record.") },
  { code: "acceptances", mail: () => fmt("srv:records:kept-acceptances", "Your agreements to the site's legal notices are kept. The database keeps them append-only, so they cannot be deleted.") },
  { code: "signins",     mail: () => fmt("srv:records:kept-signins", "The sign-in security log keeps the attempts on your address for twelve months, under its own retention rule, and then deletes them.") },
  { code: "actor",       mail: () => fmt("srv:records:kept-actor", "Your name stays as the person who took an action inside other records' histories — for example a project update or a hiring decision you recorded. Those histories belong to those records.") },
  { code: "sentmail",    mail: () => fmt("srv:records:kept-sentmail", "Copies of email already sent to you stay in the sent-mail log. Email that had not been sent yet was removed and will not be sent.") },
  { code: "events",      mail: () => fmt("srv:records:kept-events", "Your name stays inside event records you were part of, as part of each event's own record.") },
  { code: "spill",       mail: () => fmt("srv:records:kept-spill", "Badger SPILL was told this account was deleted. What SPILL itself holds is a separate record, answered by a records request to SPILL.") },
];
export const keptCodes = () => RECORDS_KEPT.map((k) => k.code);
export const keptLine = (code) => {
  const hit = RECORDS_KEPT.find((k) => k.code === code);
  return hit ? hit.mail() : "";
};

/* The request row's shape, the same in both halves' replies. After a completed deletion
   the sweep blanks username and name: the record keeps the kind, the dates, the state
   and the counts, and names nobody. */
export function recordsShape(r, name) {
  return {
    id: Number(r.id), username: r.username || "", name: name || "",
    kind: r.kind, words: r.words || "", state: r.state,
    result: r.result || {}, noticeState: r.notice_state || "",
    noticeWords: r.notice_words || "", handledBy: r.handled_by || "",
    handledAt: r.handled_at ? new Date(r.handled_at).toISOString() : null,
    at: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

/* ---------------- ACCESS — the copy ---------------- */

const line = (label, value) => {
  const v = value == null ? "" : String(value).trim();
  return v ? `${label}: ${v}` : "";
};

/* Assemble the member's copy as plain text, section by section. A section that cannot
   be read is named in `missing` rather than silently absent: a copy that quietly omits
   a store is a wrong copy. */
export async function assembleExport(username) {
  const sections = [];
  const counts = {};
  const missing = [];
  const section = async (title, fn) => {
    try {
      const body = await fn();
      if (body) sections.push(`${title}\n${body}`);
    } catch (e) {
      missing.push(title);
      console.error("records export section failed", title, (e && e.message) || e);
    }
  };

  const people = await sql`SELECT username, name, tier, active, exit_kind, subject, spill_exported_at, created_at, updated_at, profile
                             FROM people WHERE username = ${username}`;
  if (!people.length) return null;
  const p = people[0];
  const profile = p.profile || {};

  await section("Your account", async () => {
    const out = [
      line("Email", p.username), line("Name", p.name), line("Permission", p.tier),
      line("Account made", p.created_at ? new Date(p.created_at).toISOString() : ""),
      line("Last changed", p.updated_at ? new Date(p.updated_at).toISOString() : ""),
    ];
    for (const f of FIELDS) {
      if (!f || f.profile === false || f.type === "secret") continue;
      const v = profile[f.key];
      if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
      out.push(line(f.label || f.key, Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : v));
    }
    counts.account = 1;
    return out.filter(Boolean).join("\n");
  });

  await section("Your stated preferences", async () => {
    const rows = await sql`SELECT prefs FROM prefs WHERE username = ${username}`;
    if (!rows.length) return "";
    counts.preferences = 1;
    return JSON.stringify(rows[0].prefs || {}, null, 1);
  });

  await section("Points, coins and badges", async () => {
    const sums = await sql`SELECT COALESCE(SUM(points),0)::int AS points, COALESCE(SUM(coins),0)::int AS coins, COUNT(*)::int AS n
                             FROM rewards WHERE username = ${username}`;
    const badges = await sql`SELECT badge, at FROM badge_awards WHERE username = ${username} ORDER BY at`;
    counts.rewards = sums[0].n; counts.badges = badges.length;
    const out = [`Points earned in total: ${sums[0].points}`, `Coins earned in total: ${sums[0].coins}`];
    for (const b of badges) out.push(line("Badge", `${b.badge} — ${new Date(b.at).toISOString()}`));
    return out.join("\n");
  });

  await section("Training progress", async () => {
    const rows = await sql`SELECT year, module_id, COUNT(*)::int AS n FROM progress
                             WHERE username = ${username} GROUP BY year, module_id ORDER BY year, module_id`;
    counts.progress = rows.reduce((a, r) => a + r.n, 0);
    return rows.map((r) => `${r.year} · ${r.module_id}: ${r.n} item(s) done`).join("\n");
  });

  await section("Volunteering", async () => {
    const s = await sql`SELECT COUNT(*)::int AS n FROM vol_signups WHERE username = ${username}`;
    const c = await sql`SELECT COUNT(*)::int AS n FROM vol_credits WHERE username = ${username} AND state = 'active'`;
    counts.volSignups = s[0].n; counts.volCredits = c[0].n;
    if (!s[0].n && !c[0].n) return "";
    const out = [`Sign-ups: ${s[0].n}`, `Volunteer credit records: ${c[0].n}`];
    const signups = await sql`SELECT event_id, role_name, date, start_time, end_time, status
                                 FROM vol_signups WHERE username = ${username} ORDER BY starts_at`;
    for (const r of signups) {
      out.push(`Sign-up · ${r.date} · ${r.role_name} · ${r.start_time}–${r.end_time} · ${r.status} · event ${r.event_id}`);
    }
    return out.join("\n");
  });

  await section("Forms you sent through the website", async () => {
    const rows = await sql`
      SELECT s.ref, s.form, s.status, s.received_at, s.answers
        FROM public_form_submissions s
       WHERE lower(btrim(s.answers->>'email')) = ${username}
          OR EXISTS (SELECT 1 FROM hiring_application_state h WHERE h.ref = s.ref AND h.account_username = ${username})
       ORDER BY s.received_at`;
    counts.submissions = rows.length;
    return rows.map((r) => {
      const answers = Object.entries(r.answers || {}).map(([k, v]) => `  ${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join("\n");
      return `${r.form} · ${new Date(r.received_at).toISOString()} · ${r.status}\n${answers}`;
    }).join("\n\n");
  });

  await section("Your onboarding answers", async () => {
    const rows = await sql`SELECT year, answers, submitted_at FROM onboarding_responses WHERE username = ${username} ORDER BY submitted_at`;
    counts.onboarding = rows.length;
    return rows.map((r) => `${r.year} · ${new Date(r.submitted_at).toISOString()}\n` +
      Object.entries(r.answers || {}).map(([k, v]) => `  ${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join("\n")).join("\n\n");
  });

  await section("Your exit survey", async () => {
    const rows = await sql`SELECT kind, state, answers, submitted_at FROM exit_surveys WHERE username = ${username} ORDER BY created_at`;
    counts.exitSurveys = rows.length;
    return rows.map((r) => `${r.kind} · ${r.state}` + (r.submitted_at ? ` · answered ${new Date(r.submitted_at).toISOString()}` : "") +
      (r.answers && Object.keys(r.answers).length ? "\n" + Object.entries(r.answers).map(([k, v]) => `  ${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join("\n") : "")).join("\n\n");
  });

  await section("Suggestions and reports you sent", async () => {
    const sug = await sql`SELECT words, status, at FROM resource_suggestions WHERE username = ${username} ORDER BY at`;
    const iss = await sql`SELECT words, status, at FROM issue_reports WHERE username = ${username} ORDER BY at`;
    counts.suggestions = sug.length; counts.issueReports = iss.length;
    const out = [];
    for (const r of sug) out.push(`Suggestion · ${new Date(r.at).toISOString()} · ${r.status}\n  ${r.words}`);
    for (const r of iss) out.push(`Issue report · ${new Date(r.at).toISOString()} · ${r.status}\n  ${r.words}`);
    return out.join("\n");
  });

  await section("Your RRR completions", async () => {
    const rows = await sql`SELECT year, source, created_at FROM rrr_completions WHERE username = ${username} ORDER BY created_at`;
    counts.rrr = rows.length;
    return rows.map((r) => `${r.year} · filed by ${r.source} · ${new Date(r.created_at).toISOString()}`).join("\n");
  });

  /* The stores the data map names that the first version of this copy left out
     (tier-2 review note N3, 6 December 2026): goals, Compass and quiz records,
     project assignments and requests, and the shoutouts the member authored.
     Every row below is the member's own — keyed by their username, or, for
     goal updates and shoutouts, by their authorship. A quiz game the member
     played is theirs; a game somebody else played about them is that player's
     record, and is not in this copy. */
  const day = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || "").slice(0, 10));

  await section("Your goals", async () => {
    const rows = await sql`SELECT id, title, info, due, pct, state, set_by FROM goals
                             WHERE username = ${username} ORDER BY due`;
    const ups = await sql`SELECT g.title AS title, u.body AS body, u.to_pct AS to_pct, u.at AS at
                             FROM goal_updates u JOIN goals g ON g.id = u.goal_id
                            WHERE u.author = ${username} ORDER BY u.at`;
    counts.goals = rows.length; counts.goalUpdates = ups.length;
    const out = rows.map((r) => `${r.title} — ${r.state}, ${r.pct}% · due ${day(r.due)} · set by ${r.set_by}` +
      (r.info ? `\n  ${r.info}` : ""));
    for (const u of ups) out.push(`Your update on ${u.title} · ${new Date(u.at).toISOString()} · now ${u.to_pct}%` + (u.body ? `\n  ${u.body}` : ""));
    return out.join("\n");
  });

  await section("Your Compass and quiz records", async () => {
    const self = await sql`SELECT rid, fam, exp FROM compass_self WHERE username = ${username} ORDER BY rid`;
    const att = await sql`SELECT obj, level, points, ok, at FROM compass_attempts WHERE player = ${username} ORDER BY at`;
    const quiz = await sql`SELECT level, mode, points, full_marks, at FROM people_quiz WHERE player = ${username} ORDER BY at`;
    counts.compassAnswers = self.length; counts.compassAttempts = att.length; counts.quizGames = quiz.length;
    const out = [];
    for (const r of self) out.push(`Compass familiarity · ${r.rid}: ${r.fam || "not answered"}` + (r.exp && r.exp.length ? ` · experience: ${r.exp.join(", ")}` : ""));
    for (const r of att) out.push(`Compass game · ${r.obj} · ${r.level} · ${r.points} points · ${r.ok ? "completed" : "not completed"} · ${new Date(r.at).toISOString()}`);
    for (const r of quiz) out.push(`People quiz · ${r.mode} · ${r.level} · ${r.points} points${r.full_marks ? " · full marks" : ""} · ${new Date(r.at).toISOString()}`);
    return out.join("\n");
  });

  await section("Your project assignments and requests", async () => {
    const asg = await sql`SELECT i.name AS name, i.status AS status, a.is_lead AS is_lead, a.assigned_at AS assigned_at
                            FROM proj_item_assignees a JOIN proj_items i ON i.id = a.item_id
                           WHERE a.username = ${username} ORDER BY a.assigned_at`;
    const req = await sql`SELECT answers, status, created_at FROM proj_requests
                            WHERE requester = ${username} ORDER BY created_at`;
    counts.projectAssignments = asg.length; counts.projectRequests = req.length;
    const out = [];
    for (const r of asg) out.push(`Assigned to: ${r.name} · ${r.status}${r.is_lead ? " · lead" : ""} · ${new Date(r.assigned_at).toISOString()}`);
    for (const r of req) {
      const answers = Object.entries(r.answers || {}).map(([k, v]) => `  ${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join("\n");
      out.push(`Project request · ${new Date(r.created_at).toISOString()} · ${r.status}` + (answers ? `\n${answers}` : ""));
    }
    return out.join("\n");
  });

  await section("Shoutouts you posted", async () => {
    const rows = await kvPrefix("shout:");
    const mine = rows.filter((r) => r.value && r.value.by === username)
      .sort((a, b) => String((a.value && a.value.ts) || "").localeCompare(String((b.value && b.value.ts) || "")));
    counts.shoutouts = mine.length;
    return mine.map((r) => `${r.value.ts || ""} · for ${r.value.who || ""}: ${r.value.text || ""}`).join("\n");
  });

  const text = sections.join("\n\n");
  return { text, counts, missing };
}

/* ---------------- DELETION — the purge ---------------- */

/* Run every purge step for one member, in the order the map states, ending at the husk.
   Answers { deleted: {step: count}, kept: [codes], failed: [steps], spill: bool }.
   The people row itself is deleted later, by recordsSweep, once the notice has settled. */
export async function purgeMember(username) {
  const deleted = {};
  const failed = [];
  const step = async (name, fn) => {
    try { deleted[name] = await fn(); }
    catch (e) { failed.push(name); console.error("records purge step failed", name, username, (e && e.message) || e); }
  };
  const n = (rows) => (Array.isArray(rows) ? rows.length : 0);

  const me = await sql`SELECT spill_exported_at FROM people WHERE username = ${username}`;
  const spill = !!(me.length && me[0].spill_exported_at);

  await step("mailUnsent", async () => n(await sql`
    UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = 'records-deletion', html = '', body = '', subject = ''
     WHERE to_addr = ${username} AND state IN ('pending', 'approved', 'failed') RETURNING id`));
  await step("submissions", async () => {
    const refs = await sql`
      SELECT ref FROM public_form_submissions WHERE lower(btrim(answers->>'email')) = ${username}
      UNION SELECT ref FROM hiring_application_state WHERE account_username = ${username}`;
    if (!refs.length) return 0;
    const list = refs.map((r) => r.ref);
    return n(await sql`DELETE FROM public_form_submissions WHERE ref = ANY(${list}) RETURNING ref`);
  });
  await step("onboarding", async () => n(await sql`DELETE FROM onboarding_responses WHERE username = ${username} RETURNING username`));
  await step("exitSurveys", async () => n(await sql`DELETE FROM exit_surveys WHERE username = ${username} RETURNING id`));
  await step("rrr", async () => n(await sql`DELETE FROM rrr_completions WHERE username = ${username} RETURNING id`));
  await step("problemReports", async () => n(await sql`DELETE FROM problem_reports WHERE username = ${username} RETURNING id`));
  await step("formSync", async () => {
    const a = await sql`DELETE FROM form_sync_events WHERE email = ${username} RETURNING source_event_id`;
    const b = await sql`DELETE FROM form_sync_queue WHERE username = ${username} OR email = ${username} RETURNING id`;
    return a.length + b.length;
  });
  await step("invites", async () => n(await sql`DELETE FROM account_invites WHERE username = ${username} RETURNING id`));
  await step("signinAttempts", async () => {
    const a = await sql`DELETE FROM google_signin_attempts WHERE entered_email = ${username} RETURNING state_hash`;
    const b = await sql`DELETE FROM auth0_signin_attempts WHERE username = ${username} RETURNING state_hash`;
    return a.length + b.length;
  });
  await step("photos", async () => {
    const a = await sql`DELETE FROM kv WHERE key = ${"photo:" + username} RETURNING key`;
    const b = await sql`DELETE FROM kv WHERE key = ${"portrait:" + username} RETURNING key`;
    return a.length + b.length;
  });
  await step("shoutouts", async () => {
    const rows = await kvPrefix("shout:");
    let gone = 0;
    for (const r of rows) {
      if (r.value && r.value.by === username) { await kvDel(r.key); gone++; }
    }
    return gone;
  });
  await step("projects", async () => {
    const a = await sql`DELETE FROM proj_item_assignees WHERE username = ${username} RETURNING item_id`;
    const b = await sql`DELETE FROM proj_requests WHERE requester = ${username} RETURNING id`;
    return a.length + b.length;
  });
  /* THE HUSK — last, and never skipped: whatever else failed, the account ends here
     unable to sign in and holding nothing, and the sweep finishes the deletion. */
  await step("husk", async () => {
    await sql`DELETE FROM sessions WHERE username = ${username}`;
    await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${username}`;
    const rows = await sql`UPDATE people SET active = false, name = '', profile = '{}'::jsonb, exit_kind = '', updated_at = NOW()
                             WHERE username = ${username} RETURNING username`;
    return rows.length;
  });

  const kept = ["audit", "acceptances", "signins", "actor", "sentmail", "events"];
  if (spill) kept.push("spill");
  return { deleted, kept, failed, spill };
}

/* The sweep: a deletion whose notice has settled loses its husk, and its request row is
   scrubbed. Run on the mail sender's beat (recordsClaimable) and on the admin pane's
   read, so it needs no clock of its own. Seven days is the backstop for a notice that
   never settles: the husk goes anyway, and the request records that the notice failed. */
export async function recordsSweep() {
  try {
    return await asMaintenance(async () => {
      const rows = await sql`
        SELECT id, username, created_at FROM records_requests
         WHERE kind = 'deletion' AND state = 'done' AND username <> ''
           AND (result ->> 'husk') = 'true'`;
      let swept = 0;
      for (const r of rows) {
        const mail = await sql`SELECT state FROM mail_outbox WHERE kind = 'rec_notice' AND meta ->> 'request' = ${String(r.id)} ORDER BY created_at DESC LIMIT 1`;
        const settled = !mail.length || ["sent", "removed", "failed"].includes(mail[0].state);
        const stale = Date.now() - new Date(r.created_at).getTime() > 7 * 86400000;
        if (!settled && !stale) continue;
        await sql`DELETE FROM people WHERE username = ${r.username}`;
        await sql`UPDATE records_requests
                     SET username = '', words = '',
                         result = (result - 'husk') || '{"husk":false,"purged":true}'::jsonb
                   WHERE id = ${r.id}`;
        swept++;
      }
      return swept;
    });
  } catch (e) {
    console.error("records sweep failed", (e && e.message) || e);
    return 0;
  }
}
