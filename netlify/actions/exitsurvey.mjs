/* exitsurvey.mjs — THE EXIT SURVEY: SENDING IT, THE PERSON ANSWERING IT, AND ADMINS READING THE
 * ANSWERS. 29 November 2026.
 *
 * His direction of 29 November 2026: when a member is marked graduated or fired (adminSetExitStatus,
 * netlify/actions/people.mjs), an exit survey — his PDF's form, its wording carried whole — is offered
 * to them. The person has no Connect access any more, so the survey is a link: one per person,
 * unguessable, identifying who answers by where it came from, never by a typed name and never by a
 * sign-in. The rules both halves share are netlify/lib/exitcore.mjs; the table is migration 074; the
 * person's page is repo/exit-survey.html. The Mock's twin of every admin action here is in
 * repo/assets/js/app.js under the same names; the two public actions have no twin, as inviteOpen and
 * inviteFinish have none — they are the person's page, which never runs against the demo.
 *
 * SENDING ALWAYS ASKS FIRST. The confirmation is not only the screen's prompt: this action refuses
 * any send that does not carry `confirm: true`, so no caller, screen or script can send around it.
 * The prompt names the person and the address; on confirm, Connect itself emails the link to the
 * address on file — the person's username, when it is an address. The email is queued approved (the
 * confirmation is the approval, so the kind's mode in the registry is `automatic`) and the sender
 * takes it under the invitation rule: it runs as directors@, and the survey must still be open.
 * A person with no address on file is not a silent failure: the email send is refused in plain
 * words, and Copy the Link — the same row, no email — is the offered path.
 *
 * ONLY THE HASH IS STORED. The token is 32 random bytes in the link's #t=; exit_surveys keeps its
 * SHA-256, so a copy of the table opens nothing. The link itself appears in exactly two places: the
 * admin's screen, in the reply to the press that made it, and the survey email's button. It is never
 * in `_log`, so Change History never holds one.
 *
 * ONE ANSWER PER LINK. A submission closes the row; the link then shows the already-submitted words
 * and accepts nothing more. A re-send makes a new row and marks the open one replaced — its link
 * dies and any of its email still queued is removed. A submitted row is never replaced.
 */

import crypto from "node:crypto";
import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { kvGet, kvSet, shortId, shownName, isSuperTier } from "../lib/store.mjs";
import { mailIsAddress } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import {
  EXIT_KINDS, EXIT_STATES, EXIT_MAIL_KINDS, EXIT_TOKEN_RE, exitSurveyLink, exitKindWord,
  EXIT_TEXT, exitCleanWords, exitMergeWords, exitWordsLog, exitEffectiveWords, exitSurveyShape,
  exitCleanAnswers, exitAnswerText, exitQuestion, exitMailRender,
} from "../lib/exitcore.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv;
const iso = (v) => (v ? new Date(v).toISOString() : "");
const hashOf = (t) => crypto.createHash("sha256").update("exit-survey:" + t).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");

const MSG = {
  noAccount: () => fmt("srv:exit:no-account", "That account is not on the site. Reload the page."),
  notExited: () => fmt("srv:exit:not-exited", "Unable to Send the Exit Survey. This account is not marked Graduated or Fired."),
  confirm: () => fmt("srv:exit:confirm", "Unable to Send the Exit Survey. Sending always asks for confirmation first."),
  noAddress: () => fmt("srv:exit:no-address", "Unable to Email the Exit Survey. There is no email address on file for this account. Copy the link instead."),
  answered: () => fmt("srv:exit:answered", "Unable to Send the Exit Survey. This exit survey has already been answered."),
  how: () => fmt("srv:exit:how", "Unable to Send the Exit Survey. Choose Email the Survey or Copy the Link."),
  none: () => fmt("srv:exit:none", "No exit survey has been sent to this account."),
  words: (p, n, tag) => ({
    empty: fmt("srv:exit:w-empty", "Unable to Save. Nothing was changed."),
    key: fmt("srv:exit:w-key", "Unable to Save. That is not part of the exit survey words."),
    type: fmt("srv:exit:w-type", "Unable to Save. Enter words."),
    long: fmt("srv:exit:w-long", "Unable to Save. That part can be at most {n} characters.", { n }),
    var: fmt("srv:exit:w-var", "Unable to Save. {tag} cannot be filled in there.", { tag }),
    need: fmt("srv:exit:w-need", "Unable to Save. That part has to keep {tag}.", { tag }),
  }[p] || fmt("srv:exit:w-other", "Unable to Save. Check the exit survey words and try again.")),
  /* Said to the person the survey is for. */
  badLink: () => fmt("srv:exit:bad-link", "This link is not working. It may have been replaced by a newer one — use the newest email or link you were sent, or ask a Badger Supports director."),
  already: () => fmt("srv:exit:already", "This survey has already been submitted. Thank you."),
  required: (label) => fmt("srv:exit:required", "Unable to Submit. {label} needs an answer.", { label }),
  option: (label) => fmt("srv:exit:option", "Unable to Submit. {label} does not offer that answer.", { label }),
  long: (label, n) => fmt("srv:exit:long", "Unable to Submit. {label} can be at most {n} characters.", { label, n }),
  shape: () => fmt("srv:exit:shape", "Unable to Submit. Check your answers and try again."),
};

export async function exitWords() { return exitCleanWords(await kvGet("exit_survey_words", null)); }

function wordsProblem(m) {
  return MSG.words(m.problem, EXIT_TEXT[m.key] ? EXIT_TEXT[m.key].max : 0, "{" + m.name + "}");
}

/* The address a survey email goes to: the account's own address, when the username is one. An
   account whose username is not an address has no email on file, and the send says so. */
export function exitAddressOf(username) {
  const u = String(username || "").trim().toLowerCase();
  return mailIsAddress(u) ? u : "";
}

/* A survey row as both admin surfaces answer it. */
function shown(r, names) {
  return {
    id: r.id, username: r.username, name: names.get(r.username) || "", kind: r.kind,
    how: r.how, emailTo: r.email_to || "", state: r.state,
    sentBy: r.created_by || "", sentByName: names.get(r.created_by) || "",
    sentAt: iso(r.sent_at), submittedAt: iso(r.submitted_at),
  };
}
async function nameMap(usernames) {
  const want = [...new Set(usernames.filter(Boolean))];
  const out = new Map();
  if (!want.length) return out;
  for (const r of await sql`SELECT username, name FROM people WHERE username = ANY(${want})`) out.set(r.username, shownName(r.name || ""));
  return out;
}

/* Queued survey email for a survey that closed before it went: removed, and its words cleared, as
   an invitation's is. */
async function closeExitMail(surveyId, why) {
  return sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why}, html = '', body = '',
    meta = meta || '{"removedBy":"system"}'::jsonb
    WHERE meta ->> 'survey' = ${surveyId} AND kind = 'exit_survey' AND state IN ('pending', 'approved', 'failed') RETURNING id`;
}

/* THE SENDER'S HALF. Only the Apps Script sender that runs as directors@ (version 2 or later, the
   invitation rule) takes a survey email. Approved rows whose survey is still open on the same send;
   one whose survey was answered or replaced is removed and its words cleared; one whose sending
   admin is no longer active waits. */
export function exitSenderOk(who) {
  return !!who && Number(who.version) >= 2 && String(who.account || "").trim().toLowerCase() === VOL_SENDER;
}
export async function exitClaimable(max) {
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  return asMaintenance(async () => {
    const rows = await sql`SELECT o.id, s.state AS sstate, p.active
      FROM mail_outbox o JOIN exit_surveys s ON s.id = o.meta ->> 'survey'
      LEFT JOIN people p ON p.username = o.username
      WHERE o.kind = 'exit_survey' AND o.state = 'approved' AND o.held_at IS NULL
        AND COALESCE(o.send_after, o.created_at) <= NOW()
      ORDER BY COALESCE(o.send_after, o.created_at) LIMIT ${lim * 4}`;
    const keep = [], dead = [];
    for (const r of rows) {
      if (r.sstate !== "sent") dead.push(r.id);
      else if (r.active !== false) keep.push(r.id);
    }
    if (dead.length) {
      await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = 'survey closed', html = '', body = '',
        meta = meta || '{"removedBy":"system"}'::jsonb WHERE id = ANY(${dead}) AND state = 'approved'`;
    }
    return keep.slice(0, lim);
  });
}

/* The test email the Exit Surveys pane sends a super admin (adminExitWords with `test`): the sample
   is the person looking at it, and its button carries no survey, so it can never answer one. */
export async function exitTestEmail(body, me) {
  let words = await exitWords();
  if (body && body.words) {
    const m = exitMergeWords(words, body.words);
    if (m.problem) return { error: wordsProblem(m) };
    words = m.words;
  }
  const mail = exitMailRender(
    { person: { name: (me && me.name) || "", address: (me && me.address) || "" }, kind: "graduated",
      link: exitSurveyLink(""), replyTo: VOL_SENDER },
    { words, test: true });
  return { mail, replyTo: VOL_SENDER, fromName: VOL_FROM_NAME };
}

export const exitSurveyRoutes = {
  /* THE SURVEY'S AND THE EMAIL'S WORDS. Read with no `words`; a super admin's save otherwise. */
  adminExitWords: {
    tier: "super", async run({ body }) {
      const was = await exitWords();
      if (!body || body.words == null) return ok({ stored: was });
      const m = exitMergeWords(was, body.words);
      if (m.problem) return no(wordsProblem(m));
      await kvSet("exit_survey_words", m.words);
      const log = exitWordsLog(was, m.words, body.words);
      return ok({ stored: m.words, _log: { target: "exit_survey_words", prev: log.prev, next: log.next } });
    },
  },

  /* SEND THE SURVEY. The confirmation is in the payload or nothing happens — see the header. The
     reply carries the link, so the admin can copy it whatever they chose; the email, when there is
     one, is queued approved in the same press. */
  adminExitSurveySend: {
    tier: "admin", async run({ body, session }) {
      const b = body || {};
      const u = String(b.username || "").trim().toLowerCase();
      const [person] = await sql`SELECT username, name, active, exit_kind, updated_at FROM people WHERE username = ${u}`;
      if (!person) return no(MSG.noAccount());
      if (EXIT_KINDS.indexOf(person.exit_kind) === -1) return no(MSG.notExited());
      if (b.confirm !== true) return no(MSG.confirm());
      const how = String(b.how || "email");
      if (["email", "link"].indexOf(how) === -1) return no(MSG.how());
      const address = exitAddressOf(u);
      if (how === "email" && !address) return no(MSG.noAddress());
      /* An answer already given for this exit stands: a survey answered since the status was last
         written is this exit's answer, and a second send is refused. One answered before a restore
         and a fresh marking belongs to the earlier exit, and a new send is allowed. */
      const [latest] = await sql`SELECT * FROM exit_surveys WHERE username = ${u} ORDER BY created_at DESC LIMIT 1`;
      if (latest && latest.state === "submitted" && latest.kind === person.exit_kind &&
          new Date(latest.submitted_at).getTime() > new Date(person.updated_at).getTime()) {
        return no(MSG.answered());
      }
      /* A live link is replaced, and its queued email removed, before the new one is made. */
      const open = await sql`SELECT id FROM exit_surveys WHERE username = ${u} AND state = 'sent'`;
      for (const r of open) {
        await sql`UPDATE exit_surveys SET state = 'replaced' WHERE id = ${r.id} AND state = 'sent'`;
        await closeExitMail(r.id, "survey replaced");
      }
      const token = newToken();
      const id = "exs-" + shortId(12);
      const [row] = await sql`INSERT INTO exit_surveys (id, username, kind, token_hash, email_to, how, created_by)
        VALUES (${id}, ${u}, ${person.exit_kind}, ${hashOf(token)}, ${how === "email" ? address : ""}, ${how}, ${session.u})
        RETURNING *`;
      const link = exitSurveyLink(token);
      if (how === "email") {
        const words = await exitWords();
        const m = exitMailRender(
          { person: { name: person.name || "", address }, kind: person.exit_kind, link, replyTo: VOL_SENDER },
          { words });
        const mailId = "m-" + shortId(12);
        await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
            meta, dedupe_key, reply_to, from_name, subject, html, body)
          VALUES (${mailId}, 'exit_survey', ${session.u}, ${address}, 'approved', ${session.u}, ${session.u}, NOW(), NOW(),
            ${JSON.stringify({ survey: id })}::jsonb, ${"exit:" + id}, ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text})
          ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`;
        await wakeMailSender();
      }
      const names = await nameMap([u, session.u]);
      return ok({ survey: shown(row, names), link, emailed: how === "email", address,
        _log: { target: u, summary: how === "email" ? "sent the exit survey by email" : "made an exit survey link",
          next: { kind: person.exit_kind, how } } });
    },
  },

  /* EVERY CURRENT EXIT, WITH ITS SURVEY'S STATE: not sent, sent (when, how, to where), or
     submitted (when). People who were restored are not here; their answers stay readable through
     adminExitSurveyView. */
  adminExitSurveys: {
    tier: "admin", async run() {
      const people = await sql`SELECT username, name, exit_kind FROM people WHERE exit_kind <> '' ORDER BY name, username`;
      const surveys = people.length
        ? await sql`SELECT DISTINCT ON (username) * FROM exit_surveys
            WHERE username = ANY(${people.map((p) => p.username)}) ORDER BY username, created_at DESC`
        : [];
      const byUser = new Map(surveys.map((r) => [r.username, r]));
      const names = await nameMap([...people.map((p) => p.username), ...surveys.map((r) => r.created_by)]);
      return ok({ exits: people.map((p) => ({
        username: p.username, name: names.get(p.username) || "", kind: p.exit_kind,
        address: exitAddressOf(p.username),
        survey: byUser.has(p.username) ? shown(byUser.get(p.username), names) : null,
      })) });
    },
  },

  /* ONE PERSON'S ANSWERS, labelled from the survey's own definition. The latest submitted survey is
     the answer of record; with none submitted, the latest send and its state. */
  adminExitSurveyView: {
    tier: "admin", async run({ body }) {
      const u = String((body && body.username) || "").trim().toLowerCase();
      const [person] = await sql`SELECT username, name, exit_kind FROM people WHERE username = ${u}`;
      if (!person) return no(MSG.noAccount());
      const rows = await sql`SELECT * FROM exit_surveys WHERE username = ${u} ORDER BY created_at DESC`;
      if (!rows.length) return no(MSG.none());
      const names = await nameMap([u, ...rows.map((r) => r.created_by)]);
      const answered = rows.find((r) => r.state === "submitted") || null;
      const words = await exitWords();
      const shape = answered ? exitSurveyShape(answered.kind, words, answered.submitted_at) : null;
      const answers = answered
        ? shape.sections.flatMap((s) => s.questions.map((q) => ({
            key: q.key, label: q.label, text: exitAnswerText(exitQuestion(q.key), answered.answers || {}),
          }))).filter((a) => a.text !== "")
        : [];
      return ok({ person: { username: u, name: names.get(u) || "", kind: person.exit_kind },
        survey: shown(rows[0], names),
        answered: answered ? { ...shown(answered, names), answers } : null });
    },
  },

  /* THE PERSON OPENING THEIR LINK. Writes nothing: the row's state and the survey's shape, with the
     words the page draws by — including the words for a link that no longer works, so the page never
     carries wording of its own. */
  exitSurveyOpen: {
    tier: "public", async run({ body }) {
      const words = await exitWords();
      const W = exitEffectiveWords(words);
      const page = { title: W.pageTitle, badLinkHead: W.badLinkHead, badLinkText: W.badLinkText,
        incompleteHead: W.incompleteHead, incompleteText: W.incompleteText,
        alreadyHead: W.alreadyHead, alreadyText: W.alreadyText,
        submittedHead: W.submittedHead, submittedText: W.submittedText };
      const token = String((body && body.token) || "");
      if (!EXIT_TOKEN_RE.test(token)) return no(MSG.badLink(), { state: "bad", page });
      const [row] = await sql`SELECT * FROM exit_surveys WHERE token_hash = ${hashOf(token)}`;
      if (!row || row.state === "replaced") return no(MSG.badLink(), { state: "bad", page });
      const [person] = await sql`SELECT name FROM people WHERE username = ${row.username}`;
      if (row.state === "submitted") return ok({ state: "submitted", page });
      return ok({ state: "open", page, name: (person && person.name) || "",
        kind: row.kind, kindWord: exitKindWord(row.kind, W),
        survey: exitSurveyShape(row.kind, words),
        nameAnswer: (person && person.name) || "" });
    },
  },

  /* THE PERSON ANSWERING. The row closes in the same statement that stores the answers, so a second
     submission — a double press, a reopened page — finds no open row and is refused. */
  exitSurveySubmit: {
    tier: "public",
    shape(body) {
      return EXIT_TOKEN_RE.test(String((body && body.token) || "")) ? null : no(MSG.badLink());
    },
    async run({ body }) {
      const token = String((body && body.token) || "");
      if (!EXIT_TOKEN_RE.test(token)) return no(MSG.badLink());
      const [row] = await sql`SELECT * FROM exit_surveys WHERE token_hash = ${hashOf(token)}`;
      if (!row || row.state === "replaced") return no(MSG.badLink());
      if (row.state === "submitted") return no(MSG.already());
      const words = await exitWords();
      const W = exitEffectiveWords(words);
      const clean = exitCleanAnswers(row.kind, (body && body.answers) || {});
      if (clean.problem) {
        const q = exitQuestion(clean.key);
        const label = q ? (W[q.label] || q.key) : "";
        if (clean.problem === "required") return no(MSG.required(label));
        if (clean.problem === "option") return no(MSG.option(label));
        if (clean.problem === "long") return no(MSG.long(label, q ? (q.max || 400) : 400));
        return no(MSG.shape());
      }
      const wrote = await sql`UPDATE exit_surveys SET state = 'submitted', answers = ${JSON.stringify(clean.answers)}::jsonb,
          submitted_at = NOW()
        WHERE id = ${row.id} AND state = 'sent' RETURNING id`;
      if (!wrote.length) return no(MSG.already());
      await closeExitMail(row.id, "survey answered");
      return ok({ state: "submitted" });
    },
  },
};

export { EXIT_MAIL_KINDS as EXIT_SURVEY_MAIL_KINDS };
