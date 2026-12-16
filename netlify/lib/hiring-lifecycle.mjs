/* Applicant lifecycle rules are separate from roster membership and review bookkeeping. */
import crypto from "node:crypto";
import { MAIL_COLOR, MAIL_FONT, MAIL_SITE, mailShell } from "./mailtpl.mjs";

export const HIRING_APPLICATION_FORMS = ["staff-application", "volunteer-application"];
export const HIRING_MAIL_KINDS = ["hir_receipt", "hir_accept", "hir_reject", "hir_access", "hir_training", "hir_training_remind", "hir_missed_remind", "hir_transition", "hir_volunteer"];
export const HIRING_DECISIONS = ["pending", "accepted", "rejected", "volunteer"];
/* THE PIPELINE STAGES (Stage 1 of the SPILL-to-Connect hiring plan, 23 November 2026).
 *
 * SPILL works an applicant's stage out from the evidence on their record and stores no stage
 * label; this pipeline does the same, so a stage can never go stale. The stages are the path
 * an applicant walks here:
 *
 *   applied -> review -> decided -> invited -> account -> training -> onboarded
 *
 * with `rejected` as the exit beside them, as SPILL's declined and withdrawn are exits beside
 * its stages. The evidence is what Connect already holds, read the way the lifecycle itself
 * reads it:
 *
 *   applied    the decision is pending and the answer is still `new` in the forms inbox —
 *              nobody has picked it up.
 *   review     the decision is pending and the answer has been seen (its inbox status moved
 *              off `new`): review is under way, no decision recorded.
 *   decided    accepted, with no account bound and no open invitation. This is the gap the
 *              form sync's sweep used to file by hand — a decision that granted nothing yet,
 *              with nobody watching. Here it is a stage with a count, so it cannot sit unseen.
 *   invited    accepted, an invitation is open (sent or held — the two states the decision
 *              preview treats as outstanding) and no account is bound yet. An invitation being
 *              finished (finishing_invite_id) is still this stage: the account exists only
 *              when the binding lands in account_username.
 *   account    the account is bound (account_username set, by a finished invitation or a
 *              director's explicit bind) and training is still ahead: no session of their own
 *              assigned, and no completed attendance.
 *   training   the account is bound and the applicant has a training session of their own
 *              (training_event_id — never the cycle's default, which the review pane must not
 *              draw as an assignment), not yet attended.
 *   onboarded  the account is bound and attendance for the effective session — their own
 *              assignment, or the cycle's session where they have none — is completed,
 *              and the Leadership Onboarding form is in, where the cycle requires it
 *              (the onboarding port, 23 November 2026: the form gates `onboarded`,
 *              never training — a person may train with the form still outstanding,
 *              and stands at `training` (or `account`, with no session of their own)
 *              until it lands).
 *
 * The order of the checks is the order of the path, and it is deliberate where the account
 * and training threads cross: training completed with no account bound does NOT read as
 * onboarded. The account step is the earlier gate, so the applicant stands at `decided` or
 * `invited` and the gap stays visible; the attendance is not lost, it is read again the
 * moment the account lands. A decision reversed later re-derives like everything else. A volunteer award (the hiring import set, 23 November 2026) stands on the accepted path: an awarded applicant derives the same account, training and onboarded stages an accepted one does. */
export const HIRING_STAGES = ["applied", "review", "decided", "invited", "account", "training", "onboarded"];
export const HIRING_STAGE_ORDER = [...HIRING_STAGES, "rejected"];
export function hiringStage(evidence) {
  const e = evidence || {};
  if (e.decision === "rejected") return "rejected";
  if (e.decision !== "accepted" && e.decision !== "volunteer") {
    return e.submissionStatus && e.submissionStatus !== "new" ? "review" : "applied";
  }
  if (!e.accountUsername) return e.openInvite ? "invited" : "decided";
  if (e.trainingCompleted) return (e.onboardingRequired && !e.onboardingComplete) ? (e.ownTraining ? "training" : "account") : "onboarded";
  return e.ownTraining ? "training" : "account";
}
/* THE VOLUNTEER AWARD'S LEVELS (23 November 2026): an award is memberType Volunteer at one of
   these role levels. The level is stored on the application's state row and becomes the
   person's roleLevel only when an invitation is created from the award. */
export const VOLUNTEER_LEVELS = ["Volunteer", "Peer Facilitator", "Coordinator"];
export const HIRING_COOKIE = "__Host-bss_hiring";
export const HIRING_SESSION_SECONDS = 30 * 60;
export const HIRING_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const HIRING_PROGRESS_PATH = "/application-status.html";
/* The words a new cycle starts with are Nicholas's supplied texts of 13 November 2026 (EMAIL-TEMPLATES
   items 11–16), set line for line. The receipt's recommendation paragraph is one of them: it is drawn
   only when the cycle's recommendation settings say a letter is required, its deadline is still ahead
   and no completed letter is linked (renderHiringMail's `recommendation` input, computed by the queueing
   caller in netlify/actions/hiring.mjs); {recommendationDeadline} and {recommendationUrl} may appear in
   the receipt body only, like {link}. The three recommendation settings are the cycle's own: whether a
   recommendation is required for the cycle, the intake deadline (a date, or "" for none), and the
   submission address. */
export const HIRING_SETTINGS_DEFAULTS = Object.freeze({
  /* reminderHours 24: a new cycle's training reminder defaults to One Day Before (EMAIL-TEMPLATES
     Phase 2); the cycle owner can change the lead time or turn it off (0) in the cycle's setup. */
  enabled: false, actor: "", tokenDays: 30, trainingEventId: "", reminderHours: 24,
  recommendationRequired: false, recommendationDeadline: "", recommendationUrl: "",
  /* The Leadership Onboarding form (netlify/lib/onboarding.mjs): a cycle that turns
     this on does not count an accepted applicant as onboarded until their filing for
     the form's year is complete. Off until a cycle's owner turns it on. */
  onboardingRequired: false,
  /* REVIEW MODE (Stage 5 of the hiring plan, 23 November 2026): "manual" is the
     standing behaviour — a director reviews each application and assigns the
     training session by hand. "auto-invite" sends a complete pending application
     the cycle's training invitation from the sender sweep (netlify/actions/
     hiring.mjs); the decision itself stays manual either way. */
  reviewMode: "manual",
  receiptSubject: "We received your Badger Supports application",
  receiptBody: "Hi {name},\n\nThank you for applying to Badger Supports. We received your {application} for {cycle}, including any files you uploaded.\n\nYour application reference is {reference}.\n\nUse this private, single-use link to check your application status.\n\n{link}\n\nIf your recommender still needs to submit a letter, please ask them to submit it by {recommendationDeadline} at {recommendationUrl}.\n\nYou can request a new link from the application status page. We’ll be in touch as the review moves forward.",
  acceptedSubject: "Your Badger Supports application decision",
  acceptedBody: "Hi {name},\n\nYour {application} for {cycle} has been accepted. Your application reference is {reference}.\n\nThe hiring team will follow up with your next steps. If you have questions, please reply to this email.",
  rejectedSubject: "Update on your Badger Supports application",
  rejectedBody: "Hi {name},\n\nThank you for applying to Badger Supports. We’re unable to offer you a position for {cycle}. We appreciate the time you put into your application and your interest in supporting fellow students.\n\nYour application reference is {reference}.",
  trainingSubject: "Your Badger Supports training session",
  trainingBody: "Hi {name},\n\nPlease plan to attend your assigned Badger Supports training session.\n\n{training}\n\nIf you can’t attend or have questions, please reply to this email.",
  volunteerSubject: "Your Badger Supports application decision",
  volunteerBody: "Hi {name},\n\nThank you for applying to Badger Supports. We are glad to offer you a volunteer place on the Badger Supports team for {cycle}, at the {level} level. Your application reference is {reference}.\n\nThe hiring team will follow up with your next steps, including your required training session. If you have questions, please reply to this email.",
  reminderSubject: "Reminder to attend Badger Supports training",
  reminderBody: "Hi {name},\n\nThis is a reminder to attend your required Badger Supports training session.\n\n{training}\n\nIf you can’t attend or have questions, please reply to this email.",
});
export const HIRING_WORD_KEYS = ["receiptSubject", "receiptBody", "acceptedSubject", "acceptedBody", "rejectedSubject", "rejectedBody", "trainingSubject", "trainingBody", "reminderSubject", "reminderBody", "volunteerSubject", "volunteerBody"];
/* THE TRANSITION EMAIL'S WORDS ARE BUILT IN, NOT A CYCLE'S — the hir_access pattern: the email
   tells an applicant whose application arrived on paper that the record now lives in Connect,
   and carries the private progress link. PROPOSED wording, 23 November 2026. */
export const HIRING_TRANSITION_WORDS = Object.freeze({
  subject: "Your Badger Supports application has moved to Connect",
  body: "Hi {name},\n\nBadger Supports now keeps application records in Connect, our member site. Your {application} for {cycle} is on file there.\n\nUse this private, single-use link to check your application status.\n\n{link}\n\nYour application reference is {reference}. You can request a new link from the application status page."
});
const escapeHtml = s => String(s ?? "").replace(/[&<>\"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const hiringHash = value => crypto.createHash("sha256").update(String(value)).digest("hex");
export const hiringToken = () => crypto.randomBytes(32).toString("base64url");
export const hiringId = () => "m-" + crypto.randomBytes(6).toString("hex");
/* A receipt's words are its subject and message together; this hash names them exactly, whatever cycle they belong to. */
export const RECEIPT_VERSION_PREFIX = "ver:hiring-receipt:";
export const receiptWordsSha = settings => hiringHash(JSON.stringify([String(settings.receiptSubject), String(settings.receiptBody)]));
export const hiringSettings = row => ({ version: row?.version || 0, ...HIRING_SETTINGS_DEFAULTS, ...(row?.settings || {}), enabledSince: row?.enabled_since ? new Date(row.enabled_since).toISOString() : null });
export function cleanHiringSettings(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const keys = ["enabled", "actor", "tokenDays", "trainingEventId", "reminderHours", "recommendationRequired", "recommendationDeadline", "recommendationUrl", "onboardingRequired", "reviewMode", ...HIRING_WORD_KEYS];
  if (Object.keys(raw).some(k => !keys.includes(k) && !["version", "enabledSince"].includes(k))) return null;
  if (typeof raw.enabled !== "boolean" || typeof raw.actor !== "string" || !Number.isInteger(raw.tokenDays) || raw.tokenDays < 1 || raw.tokenDays > 90 || typeof raw.trainingEventId !== "string" || !Number.isInteger(raw.reminderHours) || raw.reminderHours < 0 || raw.reminderHours > 168) return null;
  if (typeof raw.recommendationRequired !== "boolean" || typeof raw.onboardingRequired !== "boolean" || typeof raw.recommendationDeadline !== "string" || typeof raw.recommendationUrl !== "string") return null;
  if (!["manual", "auto-invite"].includes(raw.reviewMode)) return null;
  if (raw.recommendationDeadline !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(raw.recommendationDeadline)) return null;
  if (raw.recommendationUrl.length > 500 || /\s/.test(raw.recommendationUrl)) return null;
  const out = { enabled: raw.enabled, actor: raw.actor.trim().toLowerCase(), tokenDays: raw.tokenDays, trainingEventId: raw.trainingEventId.trim(), reminderHours: raw.reminderHours,
    recommendationRequired: raw.recommendationRequired, recommendationDeadline: raw.recommendationDeadline.trim(), recommendationUrl: raw.recommendationUrl.trim(),
    onboardingRequired: raw.onboardingRequired, reviewMode: raw.reviewMode };
  for (const k of HIRING_WORD_KEYS) {
    if (typeof raw[k] !== "string" || !raw[k].trim() || raw[k].length > (k.endsWith("Subject") ? 200 : 6000) || (k.endsWith("Subject") && /[\r\n]/.test(raw[k]))) return null;
    const variables = [...raw[k].matchAll(/\{([^{}]+)\}/g)].map(m => m[1]);
    if (variables.some(v => !["name", "application", "link", "training", "reference", "cycle", "recommendationDeadline", "recommendationUrl", "level"].includes(v))) return null;
    if (variables.includes("level") && !["volunteerSubject", "volunteerBody"].includes(k)) return null;
    if (variables.includes("link") && k !== "receiptBody") return null;
    if ((variables.includes("recommendationDeadline") || variables.includes("recommendationUrl")) && k !== "receiptBody") return null;
    out[k] = raw[k].trim();
  }
  return out;
}
export function trainingEvent(event) {
  if (!event) return null;
  const out = { eventId: String(event.id || ""), name: String(event.name || ""), date: String(event.date || ""), endDate: String(event.endDate || event.date || ""), start: String(event.start || ""), end: String(event.end || ""), where: String(event.location || event.where || ""), status: String(event.status || "published") };
  return { ...out, revision: hiringHash(JSON.stringify(out)) };
}
/* A recommendation deadline as the receipt names it: "Friday, November 20, 2026". */
function recDateWords(ymd) {
  const p = String(ymd || "").split("-").map(Number);
  if (p.length !== 3 || p.some((n) => !Number.isFinite(n))) return String(ymd || "");
  return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString("en-US",
    { timeZone: "America/Chicago", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}
/* A stored "10:00" as the training emails name it: "10:00 AM". */
function timeWords(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));
  if (!m) return String(t || "");
  let h = Number(m[1]);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
}
/* {training} is built from the saved event alone (EMAIL-TEMPLATES Phase 2): its title, its date in
   words (both dates for a multi-day session), its start and end times in Central Time, and where it
   meets. The event link is added only when the caller passes account — the recipient has a Connect
   account that can open it; everyone else reaches the same details through the private application
   status page. */
function trainingWords(event, account) {
  if (!event) return "A required training session has not been configured yet. The hiring team will provide the session details.";
  const date = String(event.date || ""), endDate = String(event.endDate || event.date || "");
  const dates = endDate && endDate !== date ? `${recDateWords(date)} – ${recDateWords(endDate)}` : recDateWords(date);
  const times = event.start && event.end ? `${timeWords(event.start)} – ${timeWords(event.end)}` : event.start ? timeWords(event.start) : "";
  const lines = [event.name, [dates, times ? `${times} Central Time` : ""].filter(Boolean).join(" · "), event.where].filter(Boolean);
  if (account && event.eventId) lines.push(`${MAIL_SITE}/#/events/${encodeURIComponent(event.eventId)}`);
  return lines.join("\n");
}
export function renderHiringMail(kind, settings, application, { link = "", event = null, recommendation = null, account = false, level = "" } = {}) {
  /* The status-link email's words are built in, not a cycle's (his note to item 12: "built-in copy,
     code update") — Nicholas's supplied text of 13 November 2026, set line for line. */
  if (kind === "hir_access") {
    /* The built-in words name the day the link stops working, counted from the cycle's own
       tokenDays, so an applicant who files the email away can tell when it will be dead. */
    const days = Number.isInteger(settings.tokenDays) && settings.tokenDays > 0 ? settings.tokenDays : 30;
    const expYmd = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    settings = { ...settings, receiptSubject: "Your Badger Supports application status link", receiptBody: "Hi {name},\n\nUse this private, single-use link to check your application status for {cycle}.\n\n{link}\n\nThis link stops working on " + recDateWords(expYmd) + ". You can request a new link from the application status page.\n\nYour application reference is {reference}." };
  }
  /* The missed-session reminder's words are built in too (Stage 3 of the hiring plan,
     23 November 2026): the step has no words of a cycle's own — it is drawn from the
     missed session and points the applicant back to their status page to choose another. */
  if (kind === "hir_missed_remind") settings = { ...settings, receiptSubject: "You missed your Badger Supports training session", receiptBody: "Hi {name},\n\nOur records show that you did not attend your required Badger Supports training session.\n\n{training}\n\nIf your private link has expired, you can request a new one from that page.\n\nYour application reference is {reference}." };
  if (kind === "hir_transition") settings = { ...settings, receiptSubject: HIRING_TRANSITION_WORDS.subject, receiptBody: HIRING_TRANSITION_WORDS.body };
  const prefix = kind === "hir_reject" ? "rejected" : kind === "hir_accept" ? "accepted" : kind === "hir_volunteer" ? "volunteer" : kind === "hir_training" ? "training" : kind === "hir_training_remind" ? "reminder" : "receipt";
  const training = trainingWords(event, account);
  const eventLink = account && event && event.eventId ? `${MAIL_SITE}/#/events/${encodeURIComponent(event.eventId)}` : "";
  /* THE RECEIPT'S RECOMMENDATION PARAGRAPH is the one paragraph of a cycle's words that is conditional:
     any paragraph naming {recommendationDeadline} or {recommendationUrl} is drawn only when the caller
     passes recommendation.show — the caller has already settled that a letter is required for the cycle,
     the configured deadline is still ahead, and no completed letter is linked to the application. */
  let bodySrc = settings[prefix + "Body"];
  if (kind === "hir_receipt" && !(recommendation && recommendation.show)) {
    bodySrc = String(bodySrc).split(/\n\s*\n/).filter((p) => !/\{recommendation(Deadline|Url)\}/.test(p)).join("\n\n");
  }
  /* An acceptance or a volunteer offer that issues a status link carries the receipt's
     status-link paragraph, so the decision email keeps the one private route back to the
     application it announces. */
  if ((kind === "hir_accept" || kind === "hir_volunteer") && link && !/\{link\}/.test(String(bodySrc || ""))) {
    bodySrc = String(bodySrc || "") + "\n\nUse this private, single-use link to check your application status.\n\n{link}";
  }
  const vars = { name: String(application.answers?.name || "Applicant"), application: application.form_title || application.formTitle || application.form, reference: application.ref || "", cycle: application.cycle_label || "Unassigned", link, training, level: String(level || ""),
    recommendationDeadline: recommendation ? recDateWords(recommendation.deadline) : "", recommendationUrl: recommendation ? String(recommendation.url || "") : "" };
  const merge = value => String(value).replace(/\{(name|application|link|training|reference|cycle|recommendationDeadline|recommendationUrl|level)\}/g, (_, key) => vars[key]);
  const subject = merge(settings[prefix + "Subject"]);
  /* WF200 item 136: the missed-session reminder carries the Training page link under its body,
     drawn as the frame's button like this renderer's other bare-link paragraphs — for a reader
     with a Connect account, the same condition as the event link in {training} above; a reader
     without one is pointed to their status page by the body itself, as before. */
  const trainingPage = kind === "hir_missed_remind" && account ? MAIL_SITE + "/#/training" : "";
  const text = merge(bodySrc) + (trainingPage ? "\n\n" + trainingPage : "");
  const linkLabel = kind === "hir_access" ? "View Application Status" : "Check Your Application Status";
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the words are the cycle's, unchanged — the same
     merged text, the same link labels — drawn in the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs, at its full weight: the banner, the heading, the Resources band and
     the footer band), where this email used to go out as unstyled paragraphs under no frame at
     all. A paragraph that is the status link on its own becomes the frame's red button, its
     label the same words; a link inside a paragraph stays a link in the line, in the frame's
     link colour. The plain-text half is the merged text, as before. */
  const C = MAIL_COLOR, F = MAIL_FONT;
  const linkStyle = 'style="color:' + C.link + ';font-weight:700;text-decoration:underline;"';
  const button = (href, label) => '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 10px 0;"><tr>' +
    '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border-radius:4px;padding:15px 30px;">' +
    '<a href="' + escapeHtml(href) + '" style="font-family:' + F + ';font-size:15px;line-height:18px;font-weight:700;' +
    'color:' + C.white + ';text-decoration:none;display:inline-block;">' + escapeHtml(label) + " &#8250;</a></td></tr></table>";
  const P = 'style="margin:0 0 14px 0;font-family:' + F + ';font-size:16px;line-height:26px;color:' + C.ink + ';"';
  const body = text.split(/\n\s*\n/).map(p => {
    const bare = p.trim();
    if (link && bare === link) return button(link, linkLabel);
    if (trainingPage && bare === trainingPage) return button(trainingPage, "Training");
    if (eventLink && bare === eventLink) return button(eventLink, "View the Event");
    let safe = escapeHtml(p).replace(/\n/g, "<br>");
    if (link && /^https:\/\/home\.badgersupports\.org\/application-status\.html#t=[A-Za-z0-9_-]{43}$/.test(link)) safe = safe.split(escapeHtml(link)).join('<a href="' + escapeHtml(link) + '" ' + linkStyle + '>' + linkLabel + "</a>");
    if (eventLink) safe = safe.split(escapeHtml(eventLink)).join('<a href="' + escapeHtml(eventLink) + '" ' + linkStyle + '>View the Event</a>');
    if (vars.recommendationUrl) safe = safe.split(escapeHtml(vars.recommendationUrl)).join('<a href="' + escapeHtml(vars.recommendationUrl) + '" ' + linkStyle + '>' + escapeHtml(vars.recommendationUrl) + "</a>");
    safe = safe.split(MAIL_SITE + ".").join('<a href="' + MAIL_SITE + '/" ' + linkStyle + '>Badger Supports Connect</a>.');
    return "<p " + P + ">" + safe + "</p>";
  }).join("");
  const html = mailShell(subject, body, "", true);
  return { subject, html, text };
}
export function hiringPreviewKey(row, state, settings, decision, mail, eventId = "", inviteSnapshot = []) {
  return hiringHash(JSON.stringify({ ref: row.ref, updatedAt: new Date(row.updated_at).toISOString(), cycle: row.cycle_id, revision: state?.revision || 0, settings: settings.version, decision, eventId, inviteSnapshot, to: String(row.answers?.email || "").toLowerCase(), mail }));
}
export function hiringCookie(value = "") {
  return `${HIRING_COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${value ? HIRING_SESSION_SECONDS : 0}`;
}
