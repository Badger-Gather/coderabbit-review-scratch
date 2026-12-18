/* INBOUND MAIL — replies arriving at the shared SPILL mailbox, filed by the backend.
 *
 * Correlation, strongest first: the plus-address reply token, the Gmail thread of a message we sent,
 * In-Reply-To/References matching a Message-ID we sent, and the "Reference: OM-…" line. A typed
 * SPILL or assignment number is never enough on its own, and neither is the visible From address:
 * a supporter's reply is filed only when the sender is the assigned supporter AND the message passed
 * DMARC (or SPF and DKIM) for that domain. Anything uncertain goes to the exception queue.
 *
 * A reply is never forwarded to anyone. A SPILLer's address is used only to confirm the match and
 * is not stored. A reply about a flagged SPILL is kept for coordinators/leadership and never
 * progresses the supporter workflow.
 *
 * Replies & Exceptions shows only mail from a wisc.edu address (the owner, 16 October 2026). Anything
 * else that would have landed there is kept out: labelled Ignored in the mailbox, with no body, SPILL
 * or person stored. Mail filed automatically (a verified supporter's or trainee's reply, a verified
 * delivery notice) is unchanged, since it never appears there, and so is mail about a test SPILL, whose
 * designated test inboxes need not be wisc.edu.
 */

import { SpillError } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { matchesCase } from "../identity.mjs";
import { recordBounce } from "../mail/queue.mjs";
import { loadPrincipal } from "../people.mjs";
import { syncTouch } from "../outbox.mjs";
import * as assignments from "./assignments.mjs";
import { submitResponse } from "./responses.mjs";
import * as practice from "./practice.mjs";
import { bumpCase } from "./cases.mjs";
import { testingOn } from "../testing-flag.mjs";
import { isReplyAddress } from "../../../site/shared/address.mjs";

const lc = (s) => String(s || "").trim().toLowerCase();

/* The mailbox address of a From header. Quoted display names and comments are removed first, so
 * `"<victim@wisc.edu>" <sender@wisc.edu>` is the sender, not the victim; a header naming more than
 * one mailbox matches nobody. */
export function parseAddress(from) {
  const s = String(from || "").replace(/"(?:[^"\\]|\\.)*"/g, " ").replace(/\((?:[^()\\]|\\.)*\)/g, " ");
  const angles = [...s.matchAll(/<([^<>\s]+@[^<>\s]+)>/g)];
  if (angles.length > 1) return "";
  let a = angles.length ? angles[0][1] : "";
  if (!a) {
    const bare = s.trim().split(/[\s,;]+/).filter((x) => x.includes("@"));
    if (bare.length !== 1) return "";
    a = bare[0];
  }
  return lc(a.replace(/^mailto:/i, ""));
}

/* Authentication-Results: "mx.google.com; dkim=pass header.i=@wisc.edu …; spf=pass (…) smtp.mailfrom=…; dmarc=pass (p=…) header.from=wisc.edu"
 *
 * Read as RFC 8601 clauses, never searched as text: the comments and smtp.mailfrom repeat the envelope sender, which
 * the sender writes, so a "dmarc=pass header.from=wisc.edu" spelt there must count for nothing. Comments are dropped,
 * a quoted string matches nothing, and a header that does not parse cleanly, or that reports DMARC or SPF twice,
 * is not authenticated. When the receiver reports DMARC, its verdict stands; SPF and DKIM are consulted only when
 * the domain publishes no DMARC policy, and then both must be for the sender's domain. */
function authClauses(header) {
  let flat = ""; let depth = 0; let quoted = false;
  for (let i = 0; i < header.length; i++) {
    const ch = header[i];
    if (quoted) {
      if (ch === "\\") i++;
      else if (ch === '"') { quoted = false; flat += "\u0000"; }
    } else if (depth) {
      if (ch === "\\") i++;
      else if (ch === "(") depth++;
      else if (ch === ")" && !--depth) flat += " ";
    } else if (ch === "(") depth = 1;
    else if (ch === ")") return null;
    else if (ch === '"') quoted = true;
    else flat += ch;
  }
  if (depth || quoted) return null;
  const clauses = [];
  for (const part of flat.split(";")) {
    const words = part.trim().split(/\s+/);
    const head = /^([a-z0-9-]+)(?:\/[0-9]+)?=([a-z]+)$/.exec(words[0]);
    if (!head) continue; // the authserv-id, "none", or something that is not a result
    const props = {};
    for (const w of words.slice(1)) {
      const eq = w.indexOf("=");
      if (eq < 1) continue;
      const k = w.slice(0, eq);
      props[k] = k in props ? null : w.slice(eq + 1);
    }
    clauses.push({ method: head[1], result: head[2], props });
  }
  return clauses;
}

const domainOf = (v) => {
  const d = String(v ?? "").slice(String(v ?? "").lastIndexOf("@") + 1);
  return /^[a-z0-9.-]+$/.test(d) ? d : "";
};

export function senderAuthenticated(authResults, fromAddress) {
  const ar = String(authResults || "").toLowerCase();
  const domain = fromAddress.split("@")[1] || "";
  if (!ar || !domain) return { ok: false, detail: "no authentication results" };
  const no = { ok: false, detail: "sender not authenticated" };
  const clauses = authClauses(ar);
  if (!clauses) return no;
  const of = (method) => clauses.filter((c) => c.method === method);
  const aligned = (d) => !!d && (d === domain || d.endsWith("." + domain));
  const dmarc = of("dmarc"); const spf = of("spf");
  if (dmarc.length > 1 || spf.length > 1) return no;
  if (dmarc.length) {
    if (domainOf(dmarc[0].props["header.from"]) !== domain) return no;
    if (dmarc[0].result === "pass") return { ok: true, detail: "dmarc=pass" };
    if (dmarc[0].result !== "none") return no;
  }
  const spfOk = spf.length === 1 && spf[0].result === "pass" && aligned(domainOf(spf[0].props["smtp.mailfrom"]));
  const dkimOk = of("dkim").some((c) => c.result === "pass" && aligned(domainOf("header.d" in c.props ? c.props["header.d"] : c.props["header.i"])));
  if (spfOk && dkimOk) return { ok: true, detail: "spf+dkim pass" };
  return no;
}

/* Removes <script>, <style> and <head> elements; one that is never closed stays, as text. The HTML is the
 * sender's and is read before they are authenticated, so every search here runs forward once and the time is
 * linear in its length: no pattern may scan to the end again from each unclosed "<". */
function dropElements(html) {
  const open = /<(script|style|head)/gi;
  const unclosed = new Set();
  let out = ""; let from = 0; let m;
  while ((m = open.exec(html))) {
    const name = m[1].toLowerCase();
    if (unclosed.has(name)) continue;
    const close = new RegExp(`</${name}>`, "gi");
    close.lastIndex = open.lastIndex;
    const c = close.exec(html);
    if (!c) { unclosed.add(name); continue; }
    out += html.slice(from, m.index);
    from = open.lastIndex = c.index + c[0].length;
  }
  return out + html.slice(from);
}

export function htmlToText(html) {
  return dropElements(String(html || ""))
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^<>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n");
}

/* Keep only what the sender wrote: cut at the first quoted-reply marker or signature delimiter. */
export function extractReply(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const next = lines[i + 1] || "";
    if (/^\s*On .{0,300}wrote:\s*$/i.test(l)) break;
    if (/^\s*On .{0,300}$/i.test(l) && /^\s*.{0,200}wrote:\s*$/i.test(next) && l.length < 200) break;
    if (/^\s*-{2,}\s*Original Message\s*-{2,}/i.test(l)) break;
    if (/^\s*_{8,}\s*$/.test(l)) break;
    if (/^\s*From:\s.+/i.test(l) && /^\s*(Sent|Date|To):\s/i.test(next)) break;
    if (/^-- ?$/.test(l)) break;
    if (/^\s*Sent from my (iPhone|iPad|Android|phone)/i.test(l)) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function decisionKeyword(reply) {
  const first = String(reply || "").split("\n").map((s) => s.trim()).find(Boolean) || "";
  const m = /^(accept|decline)[.!]?$/i.exec(first);
  return m ? m[1].toLowerCase() : null;
}

async function findTarget(db, m) {
  const evidence = [];
  const targets = new Map();   // key "a:<id>" | "p:<id>" | "c:<id>" → {type, id, outbound}
  const add = (t, why) => { const k = `${t.type}:${t.id}`; if (!targets.has(k)) targets.set(k, { ...t, why: [] }); targets.get(k).why.push(why); evidence.push(why); };
  const fromOutbound = async (o, why) => {
    if (!o) return;
    if (o.assignment_id) add({ type: "a", id: o.assignment_id, outbound: o.id }, why);
    else if (o.practice_attempt_id) add({ type: "p", id: o.practice_attempt_id, outbound: o.id }, why);
    else if (o.case_id && o.recipient_kind === "submitter") add({ type: "c", id: o.case_id, outbound: o.id }, why);
  };
  const addrs = [...(m.to || []), ...(m.cc || []), ...(m.deliveredTo || [])].map(parseAddress);
  for (const a of addrs) {
    const t = /\+r([0-9a-z]{12})@/.exec(a);
    if (!t) continue;
    const asg = (await db.query(`SELECT id FROM assignments WHERE reply_token = $1`, [t[1]])).rows[0];
    if (asg) add({ type: "a", id: asg.id }, "reply token");
    const pr = (await db.query(`SELECT id FROM practice_attempts WHERE reply_token = $1`, [t[1]])).rows[0];
    if (pr) add({ type: "p", id: pr.id }, "reply token");
    const ob = (await db.query(`SELECT * FROM outbound_messages WHERE reply_token = $1 LIMIT 1`, [t[1]])).rows[0];
    if (!asg && !pr) await fromOutbound(ob, "reply token");
  }
  if (m.gmailThreadId) {
    const rows = (await db.query(`SELECT * FROM outbound_messages WHERE provider_thread_id = $1 AND status = 'sent'`, [m.gmailThreadId])).rows;
    for (const o of rows) await fromOutbound(o, "mail thread");
  }
  const refs = `${m.inReplyTo || ""} ${m.references || ""}`.match(/<[^<>\s]+>/g) || [];
  for (const ref of refs) {
    const o = (await db.query(`SELECT * FROM outbound_messages WHERE rfc_message_id = $1 OR rfc_message_id = $2`, [ref, ref.slice(1, -1)])).rows[0];
    await fromOutbound(o, "in-reply-to");
  }
  const refLine = /\bOM-[0-9A-HJKMNP-TV-Z]{10}\b/.exec(`${m.subject || ""}\n${m.plainBody || ""}`);
  if (refLine) {
    const o = (await db.query(`SELECT * FROM outbound_messages WHERE id = $1`, [refLine[0]])).rows[0];
    await fromOutbound(o, "reference line");
  }
  return { targets: [...targets.values()], evidence };
}

/* Within one run a message can be saved, then refused by the workflow and saved again as an
 * exception: the second save updates the first (a true redelivery is caught earlier, as a duplicate). */
async function save(db, m, fields) {
  const r = await db.query(
    `INSERT INTO inbound_messages (provider_message_id, provider_thread_id, rfc_message_id, received_at, subject, from_kind, from_person_id,
        case_id, assignment_id, practice_attempt_id, outbound_id, correlation, auth_result, body_text, classification, status, reason, is_test)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
     ON CONFLICT (provider_message_id) DO UPDATE SET from_kind = EXCLUDED.from_kind, from_person_id = EXCLUDED.from_person_id,
       classification = EXCLUDED.classification, status = EXCLUDED.status, reason = EXCLUDED.reason,
       is_test = inbound_messages.is_test OR EXCLUDED.is_test,
       body_text = CASE WHEN EXCLUDED.status = 'ignored' THEN '' ELSE inbound_messages.body_text END,
       case_id = CASE WHEN EXCLUDED.status = 'ignored' THEN NULL ELSE inbound_messages.case_id END
     RETURNING *`,
    [m.gmailMessageId, m.gmailThreadId || null, m.rfcMessageId || null, new Date(m.date || Date.now()), String(m.subject || "").slice(0, 300),
     fields.fromKind || "unknown", fields.fromPersonId || null, fields.caseId || null, fields.assignmentId || null, fields.practiceAttemptId || null,
     fields.outboundId || null, JSON.stringify(fields.correlation || {}), fields.auth || "", String(fields.body || "").slice(0, 12000),
     fields.classification, fields.status, String(fields.reason || "").slice(0, 300), !!fields.isTest]);
  await syncTouch(db, "inbound_report", r.rows[0].id);
  return r.rows[0];
}

const LABEL = { imported: "SPILL/Imported", duplicate: "SPILL/Imported", exception: "SPILL/Exception", triage: "SPILL/Triage", ignored: "SPILL/Ignored" };

/* Is this about test mail? A delivery notice, by the message it names; anything else, by the one SPILL or
 * assignment it is linked to. Practice SPILLs are never test mail. */
async function aboutTestMail(db, m) {
  const one = async (sql, params) => (await db.query(sql, params)).rows.length > 0;
  if (/^(mailer-daemon|postmaster)@/i.test(parseAddress(m.from))) {
    const ref = /\bOM-[0-9A-HJKMNP-TV-Z]{10}\b/.exec(`${m.plainBody || ""}\n${m.htmlBody || ""}`);
    return !!ref && one(`SELECT 1 FROM outbound_messages WHERE id = $1 AND is_test`, [ref[0]]);
  }
  const { targets } = await findTarget(db, m);
  if (targets.length !== 1) return false;
  const t = targets[0];
  if (t.type === "a") return one(`SELECT 1 FROM assignments a JOIN cases c ON c.id = a.case_id WHERE a.id = $1 AND c.is_test`, [t.id]);
  if (t.type === "c") return one(`SELECT 1 FROM cases WHERE id = $1 AND is_test`, [t.id]);
  return false;
}

/* `testOnly`: the mail came from a test transport, which reads a staff account's mailbox
 * (mail/transports.mjs). Only a reply or delivery notice about test mail is filed from it; anything else
 * is left alone (nothing stored, nothing counted) and labelled Ignored in that mailbox. */
export async function processInbound(db, m, { testOnly = false } = {}) {
  if (!m || !m.gmailMessageId) throw new SpillError("request.invalid", "message id required", { status: 400 });
  const dup = (await db.query(`SELECT status FROM inbound_messages WHERE provider_message_id = $1`, [m.gmailMessageId])).rows[0];
  if (dup) return { disposition: "duplicate", label: LABEL.duplicate };
  if (testOnly && !(await aboutTestMail(db, m))) return { disposition: "ignored", label: LABEL.ignored };

  /* The row's own test marker (migration 080): a message is fictional when it arrived on the
   * test transport, when it is about test mail, or when Development Mode is on — the mode's
   * mailbox and scenario seeds file nothing else, so a message stored while the mode is on is
   * the mode's data. A message with no link to any record (an unmatched one) can carry no
   * inherited mark, so this flag is the only thing that tells it from real mail. */
  const isTest = testOnly || (await testingOn(db)) || (await aboutTestMail(db, m));

  const from = parseAddress(m.from);
  // Everything that would land in Replies & Exceptions goes through file(): from outside wisc.edu it is ignored instead.
  const outside = !isReplyAddress(from) && !(await aboutTestMail(db, m));
  const file = (fields) => save(db, m, outside && ["triage", "exception"].includes(fields.status)
    ? { classification: fields.classification, status: "ignored", reason: "not from a wisc.edu address", isTest } : { ...fields, isTest });
  const result = (row) => ({ disposition: row.status, label: LABEL[row.status] });
  // A delivery notice counts only when it comes from a mail system AND passed authentication: a
  // look-alike subject or a forged mailer-daemon From goes to the exception queue and changes nothing.
  const daemon = /^(mailer-daemon|postmaster)@/i.test(from);
  const looksLikeBounce = daemon || /delivery status notification|undeliverable|delivery has failed|mail delivery failed/i.test(m.subject || "");
  if (looksLikeBounce) {
    if (!daemon || !senderAuthenticated(m.authenticationResults, from).ok) {
      return result(await file({ fromKind: "unknown", classification: "bounce", status: "exception", reason: "delivery notice could not be verified" }));
    }
    const ref = /\bOM-[0-9A-HJKMNP-TV-Z]{10}\b/.exec(`${m.plainBody || ""}\n${m.htmlBody || ""}`);
    const matched = await applyBounce(db, { reference: ref ? ref[0] : "", kind: /delay/i.test(m.subject || "") ? "delay" : "bounce", detail: m.subject });
    return result(await file({ fromKind: "system", classification: "bounce", status: matched ? "imported" : "exception", reason: matched ? "delivery failure recorded" : "delivery failure for an unknown message" }));
  }
  if (/auto-replied|auto-generated/i.test(String(m.autoSubmitted || "")) || /^(automatic reply|out of office)/i.test(m.subject || "")) {
    await save(db, m, { fromKind: "unknown", classification: "auto_reply", status: "ignored", reason: "automatic reply", isTest });
    return { disposition: "ignored", label: LABEL.ignored };
  }

  const body = extractReply(m.plainBody || htmlToText(m.htmlBody || ""));
  const auth = senderAuthenticated(m.authenticationResults, from);
  const { targets, evidence } = await findTarget(db, m);
  const correlation = { evidence, targets: targets.map((t) => ({ type: t.type, why: t.why })) };
  if (targets.length !== 1) {
    return result(await file({ classification: targets.length ? "ambiguous" : "unmatched", status: "exception", body, correlation, auth: auth.detail,
      reason: targets.length ? "more than one possible record" : "no reliable link to a SPILL, assignment or practice" }));
  }
  const t = targets[0];

  /* ---- a supporter's reply about a live assignment ---- */
  if (t.type === "a") {
    const a = (await db.query(`SELECT a.*, c.status AS case_status, p.email, p.aliases FROM assignments a JOIN cases c ON c.id = a.case_id JOIN people p ON p.id = a.person_id WHERE a.id = $1`, [t.id])).rows[0];
    const isAssignee = a && (lc(a.email) === from || (a.aliases || []).map(lc).includes(from));
    const base = { assignmentId: a.id, caseId: a.case_id, outboundId: t.outbound || null, correlation, auth: auth.detail, body };
    if (["flagged", "closed_flagged"].includes(a.case_status)) {
      const row = await file({ ...base, fromKind: isAssignee ? "supporter" : "unknown", fromPersonId: isAssignee ? a.person_id : null, classification: "flagged_case_mail", status: "triage", reason: "SPILL is in leadership review" });
      if (row.status === "triage") await db.query(`INSERT INTO triage_items (case_id, kind, inbound_id, body, restricted) VALUES ($1,'flagged_case_mail',$2,$3,TRUE)`, [a.case_id, row.id, body]);
      return result(row);
    }
    if (!isAssignee || !auth.ok) {
      return result(await file({ ...base, classification: "unauthorised_sender", status: "exception", reason: !isAssignee ? "sender is not the assigned supporter" : auth.detail }));
    }
    const principal = await loadPrincipal(db, a.person_id);
    const kw = decisionKeyword(body);
    try {
      if (kw === "accept") {
        await assignments.accept(db, principal, { assignmentId: a.id, via: "email", at: new Date(m.date || Date.now()) });
        await save(db, m, { ...base, isTest, fromKind: "supporter", fromPersonId: a.person_id, classification: "decision_accept", status: "imported" });
        return { disposition: "imported", label: LABEL.imported };
      }
      if (kw === "decline") {
        await assignments.decline(db, principal, { assignmentId: a.id, via: "email" });
        await save(db, m, { ...base, isTest, fromKind: "supporter", fromPersonId: a.person_id, classification: "decision_decline", status: "imported" });
        return { disposition: "imported", label: LABEL.imported };
      }
      if (["accepted", "revision_requested"].includes(a.status)) {
        const row = await save(db, m, { ...base, isTest, fromKind: "supporter", fromPersonId: a.person_id, classification: "response", status: "imported" });
        await submitResponse(db, { assignmentId: a.id, actorId: a.person_id, body, source: "email", inboundId: row.id, at: new Date(m.date || Date.now()) });
        return { disposition: "imported", label: LABEL.imported };
      }
    } catch (e) {
      if (!(e instanceof SpillError)) throw e;
      return result(await file({ ...base, fromKind: "supporter", fromPersonId: a.person_id, classification: "refused", status: "exception", reason: e.code }));
    }
    const why = a.status === "offered" ? "a response arrived before the offer was accepted"
      : ["submitted", "approved_response", "included"].includes(a.status) ? "a response for this assignment was already submitted"
      : "this assignment is no longer open";
    return result(await file({ ...base, fromKind: "supporter", fromPersonId: a.person_id, classification: a.status === "offered" ? "early_response" : "late_or_extra", status: "exception", reason: why }));
  }

  /* ---- a trainee's reply about a practice attempt ---- */
  if (t.type === "p") {
    const a = (await db.query(`SELECT a.*, p.email, p.aliases FROM practice_attempts a JOIN people p ON p.id = a.person_id WHERE a.id = $1`, [t.id])).rows[0];
    const isTrainee = a && (lc(a.email) === from || (a.aliases || []).map(lc).includes(from));
    const base = { practiceAttemptId: a.id, outboundId: t.outbound || null, correlation, auth: auth.detail, body };
    if (!isTrainee || !auth.ok) {
      return result(await file({ ...base, classification: "unauthorised_sender", status: "exception", reason: !isTrainee ? "sender is not the trainee" : auth.detail }));
    }
    const principal = await loadPrincipal(db, a.person_id);
    // Practice SPILL is Admin-only (the owner's ruling of 24 November 2026): a reply about an attempt
    // from someone without practice access changes nothing, however the attempt was offered.
    if (!principal.has("practice.own")) {
      return result(await file({ ...base, fromKind: "trainee", fromPersonId: a.person_id, classification: "refused", status: "exception", reason: "practice.closed" }));
    }
    const kw = decisionKeyword(body);
    try {
      if (kw === "accept") { await practice.accept(db, principal, { attemptId: a.id, at: new Date(m.date || Date.now()) }); }
      else if (kw === "decline") { await practice.decline(db, principal, { attemptId: a.id }); }
      else if (["accepted", "revision_requested"].includes(a.status)) {
        const row = await save(db, m, { ...base, isTest, fromKind: "trainee", fromPersonId: a.person_id, classification: "practice_response", status: "imported" });
        await practice.submit(db, { attemptId: a.id, actorId: a.person_id, body, source: "email", inboundId: row.id, at: new Date(m.date || Date.now()) });
        return { disposition: "imported", label: LABEL.imported };
      } else {
        return result(await file({ ...base, fromKind: "trainee", fromPersonId: a.person_id, classification: "practice_unexpected", status: "exception", reason: "this practice SPILL is no longer open" }));
      }
    } catch (e) {
      if (!(e instanceof SpillError)) throw e;
      return result(await file({ ...base, fromKind: "trainee", fromPersonId: a.person_id, classification: "refused", status: "exception", reason: e.code }));
    }
    await save(db, m, { ...base, isTest, fromKind: "trainee", fromPersonId: a.person_id, classification: kw === "accept" ? "practice_accept" : "practice_decline", status: "imported" });
    return { disposition: "imported", label: LABEL.imported };
  }

  /* ---- a SPILLer's reply (to the confirmation, a link email or the final response) ---- */
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1`, [t.id])).rows[0];
  const verified = await matchesCase(db, c.id, from).catch(() => false);
  const restricted = ["flagged", "closed_flagged"].includes(c.status);
  const kind = restricted ? "flagged_case_mail" : ["sent", "closed", "delivery_problem"].includes(c.status) ? "recipient_reply" : "intake_dispute";
  const row = await file({ fromKind: verified ? "recipient" : "unknown", caseId: c.id, outboundId: t.outbound || null, correlation, auth: auth.detail, body,
    classification: kind, status: "triage", reason: verified ? "" : "sender did not match the address on file" });
  if (row.status !== "triage") return result(row);
  await db.query(`INSERT INTO triage_items (case_id, kind, inbound_id, body, restricted) VALUES ($1,$2,$3,$4,$5)`, [c.id, kind, row.id, body, restricted]);
  await caseEvent(db, c.id, "reply_received", { actorKind: "recipient", details: { kind, verified } });
  return result(row);
}

/* Delivery evidence, and what it means for a SPILL: a bounced final response puts a sent or closed
 * case into delivery_problem (versioned, synced and in its history). Returns whether anything matched. */
export async function applyBounce(db, { reference, rfcMessageId = null, kind, detail }) {
  const rows = await recordBounce(db, { reference, rfcMessageId, kind, detail });
  for (const row of rows) {
    if (row.kind !== "final_response" || kind === "delay") continue;
    const c = (await db.query(`SELECT status FROM cases WHERE id = $1 FOR UPDATE`, [row.case_id])).rows[0];
    if (!c || !["sent", "closed"].includes(c.status)) continue;
    await bumpCase(db, row.case_id, { status: "delivery_problem" });
    await caseEvent(db, row.case_id, "final_bounced", { actorKind: "system", details: { message: row.id } });
  }
  return rows.length > 0;
}

/* Coordinator resolution of an exception: file it as the assignment's response, or close it. */
export async function resolveException(db, actor, { inboundId, action, assignmentId = null }) {
  const m = (await db.query(`SELECT * FROM inbound_messages WHERE id = $1 FOR UPDATE`, [inboundId])).rows[0];
  if (!m || m.status !== "exception") throw new SpillError("request.invalid", "not an open exception");
  if (action === "file_response") {
    const target = assignmentId || m.assignment_id;
    if (!target) throw new SpillError("request.invalid", "choose an assignment");
    // The coordinator may name the assignment by its display ID (e.g. SPILL-0042-3) for mail that
    // arrived with no reliable link.
    const a = (await db.query(`SELECT * FROM assignments WHERE id::text = $1 OR assignment_id = $1`, [String(target)])).rows[0];
    if (!a) throw new SpillError("assignment.not_found", "not found");
    if (a.status === "offered") {
      // The coordinator decides the early response counts as acceptance at the time it arrived.
      await assignments.accept(db, await loadPrincipal(db, a.person_id), { assignmentId: a.id, via: "coordinator", at: new Date(m.received_at) });
    }
    await submitResponse(db, { assignmentId: a.id, actorId: a.person_id, body: m.body_text, source: "email", inboundId: m.id, at: new Date(m.received_at) });
  } else if (action !== "dismiss") {
    throw new SpillError("request.invalid", "unknown resolution");
  }
  await db.query(`UPDATE inbound_messages SET status = 'resolved', resolved_by = $2, resolved_at = NOW(), resolution = $3 WHERE id = $1`,
    [m.id, actor.personId, action]);
  if (m.case_id) await caseEvent(db, m.case_id, "inbound_exception_resolved", { actorId: actor.personId, details: { action } });
  await syncTouch(db, "inbound_report", m.id);
}
