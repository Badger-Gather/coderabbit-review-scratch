/* Every tutorial (Help & Tutorials, help.js): who it is for, and its stops. A stop names the screen it is shown on (a
 * scene of the practice copy, ops/tutorial-scenes.mjs; the screen stays the same until a stop names another), its
 * words (help.tut.<tutorial>.<stop>.heading/.body, or `words` for keys of its own) and what it points at (`find`;
 * none: the card waits in the middle of the screen). What a stop points at is found by its words where it can be
 * (a heading or button reads the same as its text key, edited or not), so an edit to the page's text doesn't lose it.
 * `act` names a button the stop presses first, in the practice copy, to show what it opens (it must only show
 * something: anything that would save or send is refused there).
 *
 * `pages`: the addresses (path and query, without the #) it is about, so the floating ? on one of them offers it
 * (help-fab.js); ops/tutorial-gates.mjs checks each matches one of its own screens.
 *
 * `caps`: anyone holding one of them sees the tutorial; an Associate Director or an Admin sees every one (help.js).
 * Everything else about a tutorial is editable text in the registry (copy/portal-help.mjs): its words, its card's icon,
 * whether it is listed, and the order of the list. */

import { t } from "../lib/content.js";

const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
const lead = (key) => norm(t(key).split("{{")[0]);
const all = (sel) => [...document.querySelectorAll(`#main ${sel}`)];
const css = (sel) => () => document.querySelector(`#main ${sel}`);
const coach = (name) => css(`[data-coach="${name}"]`);
// The card (or section) a heading starts.
const head = (key) => () => {
  const el = all("h2, h3, summary").find((x) => norm(x.textContent).startsWith(lead(key)));
  return el ? el.closest("details, section, .card") || el.parentElement : null;
};
const btn = (key) => () => all("button, a.btn").find((x) => norm(x.textContent).startsWith(lead(key))) || null;
const around = (sel, wrap) => () => { const el = document.querySelector(`#main ${sel}`); return el ? el.closest(wrap) || el : null; };
const stepNow = css('.stepper[data-area="coord"] .step-panel.step-now .btn-glow');

export const GROUPS = ["everyone", "response", "membership", "leadership", "operations", "supporter"];

export const TUTORIALS = [
  { id: "tour", pages: [/^\/$/], group: "everyone", live: true },
  { id: "concern", pages: [/^\/concern(\?|$)/], group: "everyone", stops: [
    { scene: "concern", key: "raise", find: css("#page-title") },
    { key: "about", find: css("#concern-about") },
    { key: "describe", find: css("#concern-description") },
    { key: "followup", find: css("#concern-followup") },
    { key: "send", find: btn("concern.send") },
  ] },
  { id: "directory", pages: [/^\/directory(\?|$)/], group: "everyone", caps: ["directory.read"], stops: [
    { scene: "directory", key: "everyone", find: css("#page-title") },
    { key: "find", find: css("#dir-q") },
    { key: "card", find: css(".person-card") },
    { key: "views", find: css(".segmented.dir-layout") },
  ] },

  // ---- Response Coordinators. The SPILL tutorial keeps the walkthrough's words (coord.coach.*).
  { id: "spill", pages: [/^\/cases\/[^/?]+/], group: "response", caps: ["case.read", "case.screen"], title: "coord.coach.title", summary: "coord.coach.promptBody", stops: [
    { scene: "case-screen", key: "intro", words: "coord.coach.intro" },
    { key: "steps", words: "coord.coach.steps", find: css('.stepper[data-area="coord"] .stepper-nav') },
    { key: "glow", words: "coord.coach.glow", find: stepNow },
    { key: "read", words: "coord.coach.read", find: coach("original") },
    { key: "decide", words: "coord.coach.decide", find: coach("screen-fields") },
    { key: "redact", words: "coord.coach.redact", find: coach("screen-text") },
    { scene: "case-offer", key: "offer", words: "coord.coach.offer", find: coach("offer") },
    { scene: "case-track", key: "track", words: "coord.coach.track", find: coach("track") },
    { scene: "case-review", key: "review", words: "coord.coach.review", find: coach("review") },
    { scene: "case-package", key: "package", words: "coord.coach.package", find: coach("package") },
    { scene: "case-preview", key: "preview", act: btn("coord.package.preview"), find: css(".package-preview:not(:empty)") },
    { scene: "case-approved", key: "send", words: "coord.coach.send", find: coach("send") },
    { scene: "case-screen", key: "flag", words: "coord.coach.flag", find: coach("flag") },
    { key: "end", find: () => document.getElementById("help-btn") },
  ] },
  { id: "queue", pages: [/^\/(queue|cases)(\?|$)/], group: "response", caps: ["case.queue"], stops: [
    { scene: "queue", key: "tabs", find: css(".tabbar") },
    { key: "list", find: css("table") },
    { key: "test", find: css(".test-case-btn") },
    { scene: "rc-today", key: "today", find: around("#today-spills", "section") },
    { scene: "case-screen", key: "claim", find: around('[data-coach="junk"]', "section.card") },
  ] },
  { id: "flag", pages: [/^\/cases\/[^/?]+/], group: "response", caps: ["case.flag"], stops: [
    { scene: "case-screen", key: "urgency", find: coach("screen-fields") },
    { key: "button", find: coach("flag") },
    { key: "junk", find: coach("junk") },
    { scene: "lead-list", key: "list", find: css("table") },
    { scene: "lead-case", key: "review", find: head("lead.case.reviewer") },
  ] },
  { id: "triage", pages: [/^\/triage(\?|$)/], group: "response", caps: ["case.triage"], stops: [
    { scene: "triage", key: "intro", find: css("#page-title") },
    { key: "replies", find: head("coord.triage.itemsHeading") },
    { key: "errors", find: head("coord.triage.exceptionsHeading") },
  ] },
  { id: "practiceSend", pages: [/^\/practice-send(\/|\?|$)/], group: "response", caps: ["practice.send"], stops: [
    { scene: "rc-today", key: "today", find: around("#today-people", "section") },
    { scene: "practice-send", key: "form", find: head("coord.practice.send.choose") },
    { key: "send", find: btn("coord.practice.send.send") },
    { scene: "trainee-practice", key: "trainee", find: css(".stepper-nav") },
  ] },
  { id: "practiceReview", pages: [/^\/practice-review(\/|\?|$)/], group: "response", caps: ["practice.review"], stops: [
    { scene: "practice-review", key: "list", find: css("table") },
    { scene: "practice-attempt", key: "scenario", find: head("coord.practice.scenario") },
    { key: "responses", find: head("coord.practice.responses") },
    { key: "review", find: head("coord.practice.reviewHeading") },
  ] },
  { id: "coverage", pages: [/^\/coverage(\?|$)/], group: "response", caps: ["case.match", "roles.confirm"], stops: [
    { scene: "rc-coverage", key: "where", find: css("#page-title") },
    { key: "week", find: head("coord.coverage.thisWeek") },
    { key: "away", find: css('[data-coverage="away"]') },
  ] },

  // ---- Membership Coordinators
  { id: "applicants", pages: [/^\/applicants(\/|\?|$)/], group: "membership", caps: ["applicants.read"], stops: [
    { scene: "applicants", key: "funnel", find: head("applicants.funnel.heading") },
    { key: "sessions", find: css('.view-tabs a[href="#/applicants?tab=checkin"]') },
    { key: "remind", find: css(".reminder-bulk-btn") },
    { scene: "applicant", key: "application", find: head("applicants.application.heading") },
    { key: "decide", find: btn("applicants.decide.invite") },
    { key: "journey", find: head("portal.journey.heading") },
    { scene: "applicant-unproved", key: "unproved", find: css('[data-applicant="unproved-next"]') },
  ] },
  { id: "activate", pages: [/^\/membership(\/|\?|$)/], group: "membership", caps: ["membership.activate"], stops: [
    { scene: "membership", key: "list", find: css("table") },
    { scene: "member-person", key: "journey", find: head("portal.journey.heading") },
    { key: "activate", find: head("member.activate.heading") },
    { key: "record", find: css("details.fold-card") },
  ] },
  { id: "roster", pages: [/^\/membership(\?|$)/], group: "membership", caps: ["membership.roster", "membership.year"], stops: [
    { scene: "membership", key: "upload", find: btn("member.upload.menu") },
    { key: "year", find: css(".tool-btn.menu-btn") },
    { key: "list", find: css("table") },
  ] },
  { id: "reminders", pages: [/^\/reminders(\?|$)/], group: "membership", caps: ["applicants.manage", "membership.year", "practice.send", "case.dispatch"], stops: [
    { scene: "reminders", key: "intro", find: css("#page-title") },
    { key: "send", find: css(".reminder-bulk-btn") },
  ] },
  { id: "held", pages: [/^\/held(\?|$)/], group: "membership", caps: ["ops.queue", "applicants.manage", "membership.year"], stops: [
    { scene: "held", key: "intro", find: css("#page-title") },
    { key: "release", find: btn("portal.held.release") },
  ] },
  { id: "suspend", pages: [/^\/membership\/[^/?]+/], group: "membership", caps: ["membership.suspend"], stops: [
    { scene: "member-person", key: "record", find: css("#page-title") },
    { key: "suspend", find: head("member.suspend.heading") },
  ] },

  // ---- Associate Directors
  { id: "leadership", pages: [/^\/leadership(\/|\?|$)/], group: "leadership", caps: ["leadership.read"], stops: [
    { scene: "lead-list", key: "list", find: css("table") },
    { scene: "lead-case", key: "why", find: head("lead.case.summary") },
    { key: "reviewer", find: head("lead.case.reviewer") },
    { key: "consult", find: head("lead.step.consult") },
    { key: "soc", find: head("lead.step.soc") },
    { key: "close", find: head("lead.step.disposition") },
  ] },
  { id: "confirm", pages: [/^\/ops\/roles(\?|$)/], group: "leadership", caps: ["roles.confirm"], stops: [
    { scene: "roles", key: "confirm", find: head("ops.roles.heading") },
    { key: "matrix", find: head("ops.perm.heading") },
    { key: "find", find: head("ops.find.heading") },
  ] },
  { id: "purge", pages: [/^\/purge(\?|$)/], group: "leadership", caps: ["purge.preview"], stops: [
    { scene: "purge", key: "choose", find: head("purge.filter.heading") },
    { key: "preview", find: css("form.stack .btn-primary") },
    { key: "records", find: head("purge.ledger.heading") },
  ] },

  // ---- Technical and Operations Coordinators
  { id: "health", pages: [/^\/ops\/health(\?|$)/], group: "operations", caps: ["ops.health"], stops: [
    { scene: "ops", key: "sending", find: head("ops.health.mailHeading") },
    { key: "queue", find: head("ops.health.queueHeading") },
    { key: "parts", find: head("ops.health.components") },
    { key: "sync", find: btn("ops.sync.now") },
  ] },
  { id: "settings", pages: [/^\/ops(\/settings)?(\?|$)/], group: "operations", caps: ["settings.intake", "settings.workflow", "settings.deadlines", "settings.mail", "settings.membership", "settings.program", "settings.leadership"], stops: [
    { scene: "ops-settings", key: "guided", find: around("#wz-heading", "section") },
    { key: "groups", find: css(".wizard-group") },
    { key: "all", find: css("#all-settings") },
  ] },
  { id: "recruitmentSettings", pages: [/^\/ops\/recruitment(\?|$)/], group: "membership", caps: ["recruitment.manage","recruitment.approve"], stops: [
    { scene: "ops-recruitment", key: "current", find: css(".recruit-current h3") },
    { key: "contact", find: btn("member.recruit.contactConfig") },
    { key: "availability", find: btn("ops.recruit.availability") },
    { key: "approval", find: btn("member.recruit.review") },
  ] },
  { id: "mailQueue", pages: [/^\/mail(\?|$)/], group: "operations", caps: ["ops.queue"], stops: [
    { scene: "ops-queue", key: "list", find: () => document.querySelector("#main table") || document.querySelector("#main .tabbar, #main .tab-bar") },
    { key: "send", find: btn("ops.queue.sendAll") },
  ] },
  { id: "signins", pages: [/^\/ops\/signins(\?|$)/], group: "operations", caps: ["ops.signins"], stops: [
    { scene: "ops-signins", key: "last", find: head("ops.signins.last.heading") },
    { key: "log", find: head("ops.signins.log.heading") },
  ] },
  { id: "siteText", pages: [/^\/content(\?(?!.*\btab=(?!site\b))|$)/], group: "operations", caps: ["content.edit"], stops: [
    { scene: "content-site", key: "fields", find: around('[id^="fld-"]', "details, fieldset, section, .card") },
    { key: "save", find: btn("editor.saveLive") },
    { key: "pencil" },
  ] },
  { id: "emails", pages: [/^\/content\?(.*&)?tab=email\b/], group: "operations", caps: ["content.edit"], stops: [
    { scene: "content-email", key: "browse", find: css(".tpl-browse") },
    { key: "preview", find: around("#tpl-preview-h", "section, .card") },
    { key: "sections", find: around("#tpl-blocks-h", "section, .card") },
    { key: "test", find: around("#tpl-test-h", "section, .card") },
  ] },

  // ---- Student Supporters
  { id: "assignment", pages: [/^\/assignments(\/|\?|$)/], group: "supporter", caps: ["assignment.own"], stops: [
    { scene: "sup-list", key: "list", find: css("table") },
    { scene: "sup-offer", key: "read", find: css(".step-panel.step-now") },
    { scene: "sup-write", key: "write", find: head("supporter.response.heading") },
    { key: "resources", find: head("supporter.resources.heading") },
    { key: "submit", find: css("#step-submit") },
  ] },
  { id: "practice", pages: [/^\/practice(\/|\?|$)/], group: "supporter", caps: ["practice.own"], stops: [
    { scene: "trainee-practice", key: "steps", find: css(".stepper-nav") },
    { key: "read", find: css(".step-panel.step-now") },
  ] },
  { id: "away", pages: [/^\/account(\?|$)/], group: "supporter", caps: ["availability.own"], stops: [
    { scene: "sup-account", key: "where", find: head("portal.home.away.heading") },
    { key: "add", find: css('[data-away="form"]') },
    { key: "list", find: css('[data-away="list"]') },
  ] },
];

export const tutorialById = (id) => TUTORIALS.find((x) => x.id === id) || null;
export const titleKey = (x) => x.title || `help.tut.${x.id}.title`;
export const summaryKey = (x) => x.summary || `help.tut.${x.id}.summary`;
export const wordsKey = (x, s) => s.words || `help.tut.${x.id}.${s.key}`;
