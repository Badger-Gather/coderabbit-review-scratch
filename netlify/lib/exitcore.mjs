/* exitcore.mjs — THE EXIT SURVEY AND THE TWO EXIT STATUSES: WHAT THE SURVEY ASKS, WHAT ITS EMAIL SAYS,
 * AND HOW AN ANSWER IS CLEANED. 29 November 2026.
 *
 * His direction of 29 November 2026: besides "suspend account", Connect needs an option to mark a member
 * "graduated" and an ability to mark them "fired"; an exit survey (his PDF, the Badger Supports Exit
 * Survey) is sent to the person; sending always requires a confirmation prompt first; and because the
 * person will no longer have Connect access, the survey is filled through a unique per-person link that
 * identifies who is responding — no sign-in. The survey goes out as an automated email from Connect:
 * the admin confirms, and Connect itself emails the link to the person's address on file. The actions
 * are netlify/actions/exitsurvey.mjs (and adminSetExitStatus in netlify/actions/people.mjs), the table
 * is migration 074, the person's page is repo/exit-survey.html.
 *
 * ONE COPY, TWO PLACES. Everything between EXITCORE:START and EXITCORE:END is also in
 * repo/assets/js/app.js, character for character once that copy's two-space indent is taken off — the
 * INVITECORE and MAILKINDS rule, for the same reason: the Mock answers with it, and the word editor
 * previews the email with the function the server sends with. ops/suite_exitsurvey.mjs fails if the
 * two copies differ by a byte. So the block is written the way app.js is — var, function, no arrow, no
 * spread — and it reads only names the MAILTPL block declares, which sits before it in both files.
 *
 * THE WORDING IS THE FORM'S. Every question's words are the PDF's, exactly — a ported form carries the
 * original's language only, and nothing was added. The words are named lines (EXIT_WORDS) with the
 * PDF's text as the coded defaults, editable in-portal the way the invitation words are: only what was
 * changed is stored (kv `exit_survey_words`). The options a question offers are part of the form's
 * shape, not its wording, and stay in the definition. The email's words are Connect's own, in the same
 * store.
 *
 * WHAT IS DELIBERATELY NOT HERE. No token is made or kept here: the server makes it, keeps only its
 * hash, and hands the link to exactly two places, the admin's screen and the survey email's button.
 * There is no 'opened' state, because opening a link is being shown something (CLAUDE.md rule 5). The
 * link does not expire: it works until the person answers or a newer send replaces it.
 *
 * THE RETREAT TERM FILLS ITSELF IN (29 November 2026, later — his word on the preview: the date
 * "should be editable to automatically say January 202X or August 202X depending on when it is").
 * Where the printed form named one fixed retreat date, the training section's words now carry a
 * {retreat} fill-in, and the survey fills it when it is opened with the next retreat a departing
 * leader could support — exitRetreatTerm below states the rule. The line stays a named, editable
 * word like every other line; an editor who takes the fill-in out gets words with no term in them,
 * placeholders being optional everywhere. The not-interested answer carries the same fill-in, so
 * the words a person reads and the answer they pick name the same retreat; an answer is checked
 * against the terms of the cycles either side of the day it is sent, so a link opened in one cycle
 * and answered in the next is not refused for naming the retreat it was shown.
 *
 * THE LONG BLOCKS ARE BROKEN INTO PARAGRAPHS (29 November 2026, later still — his word on the step
 * screenshots: "there are still giant blocks of paragraphs"). The introduction and the training
 * question's text carry paragraph breaks in their coded defaults — a blank line between paragraphs,
 * stored in the word itself, at sentence boundaries that were already there; the words are
 * unchanged. A part marked `paras` in EXIT_TEXT is cleaned the way the mail words clean a
 * multi-line part (mailText, not mailOneLine), so the breaks survive an edit: both parts are
 * edited in multi-line boxes in the portal, and an editor keeps the breaks by leaving a blank
 * line between paragraphs. The page draws one paragraph per break, the introduction once, at the
 * head of the first step, and the training text with only its first paragraph set as the
 * question's line.
 */
import {
  MAIL_SITE, MAIL_FIXED, MAIL_COLOR, MAIL_FONT, MAIL_HEAD_FONT,
  mailEsc, mailFirstName, mailOneLine, mailParas, mailPic, mailLinkify, mailText,
} from "./mailtpl.mjs";

/* EXITCORE:START */
/* THE TWO EXIT STATUSES, beside plain suspension. Either one ends access exactly as suspension does;
   restoring clears it and the account is active again. */
var EXIT_KINDS = ["graduated", "fired"];
var EXIT_STATES = ["sent", "submitted", "replaced"];
var EXIT_MAIL_KINDS = ["exit_survey"];
var EXIT_PAGE = "/exit-survey.html";
/* 32 random bytes, written URL-safe: 43 characters, nothing else — the invitation token's shape. */
var EXIT_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
function exitSurveyLink(token, site) {
  return (site || MAIL_SITE) + EXIT_PAGE + "#t=" + String(token || "");
}
/* The status as it is named to people: in the email's box and on the person's record. */
function exitKindWord(kind, words) {
  var W = words || EXIT_WORDS;
  return kind === "graduated" ? W.statusGraduated : kind === "fired" ? W.statusFired : "";
}
/* THE RETREAT TERM, as the training section names it: the next training retreat a departing leader
   could support, from the day the survey is opened. Opened from February to July, that is the
   August retreat of the same year; opened from August to January, it is the January retreat —
   of that same January when opened in January, of the next year when opened from August to
   December. Stated in full so the rule can be corrected in one place. */
function exitRetreatTerm(when) {
  var d = when ? new Date(when) : new Date();
  var m = d.getMonth() + 1, y = d.getFullYear();
  if (m >= 2 && m <= 7) return "August " + y;
  if (m === 1) return "January " + y;
  return "January " + (y + 1);
}

/* THE SURVEY. Sections in the form's order; a section with `alumni` shows only to a graduating
   person's survey, and so does a question with `alumni`. Types: line (one line of text), long (a
   box), one (one oval), many (check all that apply). `other` adds the form's Other: with its own line
   of text. The label and help keys name lines in EXIT_WORDS; the words themselves are the PDF's. */
var EXIT_SECTIONS = [
  { id: "about", head: "secAbout" },
  { id: "reflections", head: "secReflections" },
  { id: "transitions", head: "secTransitions" },
  { id: "training", head: "secTraining", alumni: true },
  { id: "spotlight", head: "secSpotlight", intro: "spotlightIntro", alumni: true },
  { id: "final", head: "secFinal" }
];
var EXIT_QUESTIONS = [
  { key: "name", section: "about", type: "line", label: "nameLabel", required: true, max: 200 },
  { key: "email", section: "about", type: "line", label: "emailLabel", required: false, max: 320 },
  { key: "iam", section: "about", type: "one", label: "iamLabel", required: true, options: ["Graduating"], other: true },
  { key: "roles", section: "about", type: "many", label: "rolesLabel", required: true,
    options: ["Peer Facilitator", "Coordinator", "Director"], other: true },
  { key: "enjoyed", section: "reflections", type: "long", label: "enjoyedLabel", help: "enjoyedHelp", required: true, max: 10000 },
  { key: "better", section: "reflections", type: "long", label: "betterLabel", help: "betterHelp", required: true, max: 10000 },
  { key: "moment", section: "reflections", type: "long", label: "momentLabel", help: "momentHelp", required: true, max: 10000 },
  { key: "supported", section: "reflections", type: "long", label: "supportedLabel", help: "supportedHelp", required: true, max: 10000 },
  { key: "responsibilities", section: "transitions", type: "one", label: "responsibilitiesLabel", help: "responsibilitiesHelp",
    required: true, options: ["Yes", "No – I need help finalizing a few things", "Not applicable"], other: true },
  { key: "stayConnected", section: "transitions", type: "one", label: "stayConnectedLabel", required: true, options: ["Yes", "No"] },
  { key: "contactFuture", section: "transitions", type: "one", label: "contactFutureLabel", required: true, options: ["Yes", "No"] },
  { key: "trainingInterest", section: "training", type: "one", label: "trainingInterestLabel", required: true, alumni: true,
    options: ["Yes, I am definitely interested. Please tell me more!",
      "I might be interested, but I have some questions or would like to learn more.",
      "I am not interested / I will not be in Madison in {retreat}."], other: true },
  { key: "majors", section: "spotlight", type: "line", label: "majorsLabel", required: false, alumni: true, max: 400 },
  { key: "plans", section: "spotlight", type: "line", label: "plansLabel", required: false, alumni: true, max: 400 },
  { key: "prepared", section: "spotlight", type: "line", label: "preparedLabel", required: false, alumni: true, max: 400 },
  { key: "photo", section: "spotlight", type: "one", label: "photoLabel", help: "photoHelp", required: false, alumni: true,
    options: ["Done!"] },
  { key: "anythingElse", section: "final", type: "long", label: "anythingElseLabel", required: false, max: 10000 }
];
function exitQuestion(key) {
  for (var i = 0; i < EXIT_QUESTIONS.length; i++) if (EXIT_QUESTIONS[i].key === key) return EXIT_QUESTIONS[i];
  return null;
}
/* The questions a survey of this kind holds: the graduating-alumni sections and questions ride only
   on a graduated person's link. */
function exitQuestionsFor(kind) {
  return EXIT_QUESTIONS.filter(function (q) { return !q.alumni || kind === "graduated"; });
}
function exitSectionsFor(kind) {
  return EXIT_SECTIONS.filter(function (s) { return !s.alumni || kind === "graduated"; });
}

/* THE WORDS. Every line of the survey page and of the email, named. The page's lines are the PDF's
   text; the email's are Connect's own. A super admin may change any of them (kv `exit_survey_words`);
   only what was changed is stored, and every part not changed is EXIT_WORDS. `first` is the person's
   first name and `status` the status word (Graduated or Fired); each part says which it may carry. */
var EXIT_WORDS = {
  /* the email */
  mailSubject: "Your Badger Supports exit survey",
  mailHead: "Your exit survey",
  mailIntro: "Badger Supports asks departing leaders to complete an exit survey. Yours is ready: the link below is yours alone, and it works without signing in.",
  mailLabelAddress: "Email",
  mailLabelStatus: "Account status",
  mailLabelLink: "Survey link",
  mailLinkState: "Open until you submit it, or a newer link replaces it",
  mailButton: "Open My Exit Survey",
  mailPasteLine: "Or copy this link into your browser:",
  mailClosing: "Keep your link private — it answers as you. If you weren’t expecting this, you can ignore it.",
  mailSignoff: "Badger Supports Operations",
  statusGraduated: "Graduated",
  statusFired: "Fired",
  /* the page */
  pageTitle: "Badger Supports Exit Survey",
  pageIntro: "Thank you for being part of the Badger Supports community.\n\nWhether you’re graduating or moving on to a new adventure, the Badger Supports leadership team, our campus partners, and our UHS advisors appreciate the time, effort, and heart you’ve contributed to this student-led initiative.\n\nThis exit survey helps us reflect, improve, and ensure that transitions are smooth and respectful. It also gives you a space to wrap up your involvement and settle any outstanding responsibilities.\n\nExit surveys are provided to all leaders who have participated for at least one full semester. We genuinely value your perspective. Your honest feedback helps shape a better experience for future leaders, and we look forward to learning from what you share.",
  requiredNote: "* Indicates required question",
  secAbout: "About You",
  secReflections: "Reflections",
  secTransitions: "Transitions",
  secTraining: "GRADUATING ALUMNI ONLY: Training Support Interest",
  secSpotlight: "GRADUATING ALUMNI ONLY: Alumni Spotlight Information",
  spotlightIntro: "This summer, we will be sharing Instagram spotlights of our recent alumni! Please complete the brief questions below so that we can feature ALL graduates!",
  secFinal: "Final Thoughts",
  pageClosing: "Thank you again for your time, care, and leadership. You’ve helped shape this organization in ways that matter, and we wish you all the best in what comes next. — The Badger Supports Leadership Team",
  submitButton: "Submit",
  backButton: "Back",
  nextButton: "Next",
  stepOf: "Step {step} of {total}",
  stepUnanswered: "Some required questions on this step still need an answer.",
  submittedHead: "Your exit survey has been submitted",
  submittedText: "Thank you. Your answers have been recorded.",
  alreadyHead: "This survey has already been submitted",
  alreadyText: "Your answers have been recorded. Thank you.",
  badLinkHead: "This link is not working",
  badLinkText: "It may have been replaced by a newer one — use the newest email or link you were sent, or ask a Badger Supports director.",
  incompleteHead: "This link is incomplete",
  incompleteText: "Open the newest exit survey email or link you were sent, or ask a Badger Supports director.",
  /* the questions — the PDF's words */
  nameLabel: "Your Name:",
  emailLabel: "Personal / After-Graduation Email:",
  iamLabel: "I am:",
  rolesLabel: "Role(s) held in Badger Supports:",
  enjoyedLabel: "What was something you enjoyed or found meaningful during your time here?",
  enjoyedHelp: "(Was there a project, conversation, or part of your role that made you feel connected, motivated, or proud?)",
  betterLabel: "Was there anything that could have made your experience better?",
  betterHelp: "(Were there times when you felt stuck, unsure what to do, or like something was missing? What would have helped?)",
  momentLabel: "What’s one moment, event, or interaction you’ll remember?",
  momentHelp: "(It could be something small or big -- maybe something that made you laugh, changed your perspective, or left an impression.)",
  supportedLabel: "Did you feel supported in your role?",
  supportedHelp: "(Did you feel clear on expectations, able to ask for help, or connected to others on the team? What worked well, and what could we improve?)",
  responsibilitiesLabel: "Have you completed all responsibilities related to your role?",
  responsibilitiesHelp: "(Examples: signed out of systems, updated group sign-ups, passed along any notes or projects)",
  stayConnectedLabel: "Would you like to stay connected to Badger Supports (receive updates, invitations, or occasional check-ins)?",
  contactFutureLabel: "Are you open to being contacted by a future leader with questions about your role?",
  trainingInterestLabel: "GRADUATING ALUMNI ONLY: Badger Supports is hosting a training retreat for incoming staff and volunteers in {retreat}.\n\nWe are seeking a limited number of alumni to support training and share their peer support experiences. To recognize your time, preparation, and unique insights, a modest honorarium may be provided to eligible alumni.\n\nMany different levels of involvement will be welcomed. Please indicate your interest below:",
  majorsLabel: "Major(s) / Certificate(s) I graduated with:",
  plansLabel: "Share your post-grad plans! (~1 sentence)",
  preparedLabel: "What is one way your Badger Supports leadership experience has prepared you for what you hope to do after graduation? (~1 sentence)",
  photoLabel: "Share a photo of you in your graduation gown/regalia!",
  photoHelp: "Please text or email the photo to Lucy: (414)-758-5306 / ljheideman@wisc.edu",
  anythingElseLabel: "Is there anything else you’d like to share? Feedback, ideas, or notes for the team?"
};
/* Each part's limit and the placeholders it may carry. `blank` marks a part the page or email can go
   without (the questions' help lines). `paras` marks a part that may carry paragraph breaks — a
   blank line between paragraphs — and is cleaned with mailText so the breaks survive an edit, the
   mail words' own rule for a multi-line part. */
var EXIT_VARS = ["first", "status"];
var EXIT_TEXT = {
  mailSubject: { max: 150, vars: ["first"] },
  mailHead: { max: 80 },
  mailIntro: { max: 900, vars: EXIT_VARS, blank: true },
  mailLabelAddress: { max: 30 }, mailLabelStatus: { max: 30 },
  mailLabelLink: { max: 30 }, mailLinkState: { max: 120 },
  mailButton: { max: 40 },
  mailPasteLine: { max: 120 },
  mailClosing: { max: 400, vars: EXIT_VARS },
  mailSignoff: { max: 120 },
  statusGraduated: { max: 40 }, statusFired: { max: 40 },
  pageTitle: { max: 120 },
  pageIntro: { max: 3000, blank: true, paras: true },
  requiredNote: { max: 80 },
  secAbout: { max: 80 }, secReflections: { max: 80 }, secTransitions: { max: 80 },
  secTraining: { max: 120 }, secSpotlight: { max: 120 }, spotlightIntro: { max: 400, blank: true },
  secFinal: { max: 80 },
  pageClosing: { max: 600, blank: true },
  submitButton: { max: 40 },
  backButton: { max: 40 }, nextButton: { max: 40 },
  stepOf: { max: 40, vars: ["step", "total"] }, stepUnanswered: { max: 200 },
  submittedHead: { max: 80 }, submittedText: { max: 300 },
  alreadyHead: { max: 80 }, alreadyText: { max: 300 },
  badLinkHead: { max: 80 }, badLinkText: { max: 300 },
  incompleteHead: { max: 80 }, incompleteText: { max: 300 },
  nameLabel: { max: 200 }, emailLabel: { max: 200 }, iamLabel: { max: 200 }, rolesLabel: { max: 200 },
  enjoyedLabel: { max: 300 }, enjoyedHelp: { max: 400, blank: true },
  betterLabel: { max: 300 }, betterHelp: { max: 400, blank: true },
  momentLabel: { max: 300 }, momentHelp: { max: 400, blank: true },
  supportedLabel: { max: 300 }, supportedHelp: { max: 400, blank: true },
  responsibilitiesLabel: { max: 300 }, responsibilitiesHelp: { max: 400, blank: true },
  stayConnectedLabel: { max: 300 }, contactFutureLabel: { max: 300 },
  trainingInterestLabel: { max: 1200, vars: ["retreat"], paras: true },
  majorsLabel: { max: 300 }, plansLabel: { max: 300 }, preparedLabel: { max: 300 },
  photoLabel: { max: 300 }, photoHelp: { max: 300, blank: true },
  anythingElseLabel: { max: 300 }
};
function exitFill(tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
}
function exitOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function exitWordVars(s) {
  var out = [], re = /\{(\w+)\}/g, m;
  while ((m = re.exec(String(s)))) if (out.indexOf(m[1]) === -1) out.push(m[1]);
  return out;
}
/* One part as it would be stored, or { problem, name } — the invitation words' rules, unchanged.
   A `paras` part is cleaned with mailText instead of mailOneLine, so its paragraph breaks are
   kept; every other part is one line, as before. */
function exitCleanWord(key, v) {
  var f = EXIT_TEXT[key];
  if (typeof v !== "string") return { problem: "type", name: "" };
  var t = f.paras ? mailText(v) : mailOneLine(v);
  if (t.length > f.max) return { problem: "long", name: "" };
  var used = exitWordVars(t), may = f.vars || [];
  for (var i = 0; i < used.length; i++) if (may.indexOf(used[i]) === -1) return { problem: "var", name: used[i] };
  return { value: t };
}
function exitCleanWords(raw) {
  var r = raw && typeof raw === "object" && Object.prototype.toString.call(raw) !== "[object Array]" ? raw : {}, out = {};
  for (var k in EXIT_TEXT) {
    if (!exitOwn(EXIT_TEXT, k) || !exitOwn(r, k) || r[k] == null) continue;
    var c = exitCleanWord(k, r[k]);
    if (!c.problem && (c.value !== "" || EXIT_TEXT[k].blank) && c.value !== EXIT_WORDS[k]) out[k] = c.value;
  }
  return out;
}
function exitMergeWords(stored, change) {
  if (!change || typeof change !== "object" || Object.prototype.toString.call(change) === "[object Array]") return { problem: "empty", key: "", name: "" };
  var keys = Object.keys(change);
  if (!keys.length) return { problem: "empty", key: "", name: "" };
  var next = exitCleanWords(stored);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i], v = change[k];
    if (!exitOwn(EXIT_TEXT, k)) return { problem: "key", key: k, name: "" };
    if (v == null || (v === "" && !EXIT_TEXT[k].blank)) { delete next[k]; continue; }
    var c = exitCleanWord(k, v);
    if (c.problem) return { problem: c.problem, key: k, name: c.name };
    if ((c.value === "" && !EXIT_TEXT[k].blank) || c.value === EXIT_WORDS[k]) delete next[k];
    else next[k] = c.value;
  }
  return { words: exitCleanWords(next) };
}
function exitWordsLog(was, now, change) {
  var prev = {}, next = {};
  Object.keys(change).forEach(function (k) {
    prev[k] = exitOwn(was, k) ? was[k] : null;
    next[k] = exitOwn(now, k) ? now[k] : null;
  });
  return { prev: prev, next: next };
}
function exitEffectiveWords(stored) {
  var s = exitCleanWords(stored), out = {};
  for (var k in EXIT_WORDS) if (exitOwn(EXIT_WORDS, k)) out[k] = exitOwn(s, k) ? s[k] : EXIT_WORDS[k];
  return out;
}
/* The survey as the person's page and the answers view draw it: sections in order, each with its
   questions, every label and help filled from the effective words, and the {retreat} fill-in in the
   training section's words and answers filled with the term of `when` — the day the survey is
   opened, or, for the answers view, the day the person answered. The step words ride along: the
   page walks one section at a time, as the intranet's wizards do. */
function exitSurveyShape(kind, stored, when) {
  var W = exitEffectiveWords(stored);
  var fill = { retreat: exitRetreatTerm(when) };
  var sections = exitSectionsFor(kind).map(function (s) {
    return {
      id: s.id, head: W[s.head] || "", intro: s.intro ? (W[s.intro] || "") : "",
      questions: exitQuestionsFor(kind).filter(function (q) { return q.section === s.id; }).map(function (q) {
        return { key: q.key, type: q.type, label: exitFill(W[q.label] || "", fill), help: q.help ? exitFill(W[q.help] || "", fill) : "",
          required: !!q.required, options: (q.options || []).map(function (o) { return exitFill(o, fill); }),
          other: !!q.other, max: q.max || 0 };
      })
    };
  });
  return { title: W.pageTitle, intro: W.pageIntro, requiredNote: W.requiredNote, closing: W.pageClosing,
    submitButton: W.submitButton, backButton: W.backButton, nextButton: W.nextButton,
    stepOf: W.stepOf, stepUnanswered: W.stepUnanswered, sections: sections };
}
/* A question's answers as they can read on the day `when` is in: the definition's own words, with
   the {retreat} fill-in — where a question carries it — filled for that day's cycle and for the
   cycles either side of it, so an answer picked from the survey as it was shown is accepted even
   when the person sends it after the cycle has turned. */
function exitOptionsFor(q, when) {
  var d = when ? new Date(when) : new Date();
  var back = new Date(d.getTime()); back.setMonth(back.getMonth() - 6);
  var fwd = new Date(d.getTime()); fwd.setMonth(fwd.getMonth() + 6);
  var terms = [];
  [exitRetreatTerm(d), exitRetreatTerm(back), exitRetreatTerm(fwd)].forEach(function (t) {
    if (terms.indexOf(t) === -1) terms.push(t);
  });
  var out = [];
  (q.options || []).forEach(function (o) {
    terms.forEach(function (t) {
      var f = exitFill(o, { retreat: t });
      if (out.indexOf(f) === -1) out.push(f);
    });
  });
  return out;
}
/* AN ANSWER SET, CLEANED. Only the questions this kind's survey holds are kept; a value of the wrong
   shape, an option the question does not offer, or text over its limit refuses the whole submission,
   as does a required question left blank. Other: travels as `<key>Other`. Answers { answers } or
   { problem, key } with problem "required" | "shape" | "option" | "long". */
function exitCleanAnswers(kind, raw, when) {
  var r = raw && typeof raw === "object" && Object.prototype.toString.call(raw) !== "[object Array]" ? raw : {};
  var out = {};
  var qs = exitQuestionsFor(kind);
  for (var i = 0; i < qs.length; i++) {
    var q = qs[i], v = r[q.key];
    var offered = q.type === "one" || q.type === "many" ? exitOptionsFor(q, when) : [];
    if (q.type === "line" || q.type === "long") {
      if (v != null && typeof v !== "string") return { problem: "shape", key: q.key };
      var t = String(v == null ? "" : v).trim();
      if (t.length > (q.max || 400)) return { problem: "long", key: q.key };
      if (q.required && !t) return { problem: "required", key: q.key };
      if (t) out[q.key] = t;
    } else if (q.type === "one") {
      if (v != null && typeof v !== "string") return { problem: "shape", key: q.key };
      var c = String(v == null ? "" : v).trim();
      if (!c) { if (q.required) return { problem: "required", key: q.key }; continue; }
      if (c === "Other" && q.other) {
        var ot = String(r[q.key + "Other"] == null ? "" : r[q.key + "Other"]).trim();
        if (ot.length > 400) return { problem: "long", key: q.key };
        if (!ot) return { problem: "required", key: q.key };
        out[q.key] = "Other"; out[q.key + "Other"] = ot;
      } else if (offered.indexOf(c) !== -1) out[q.key] = c;
      else return { problem: "option", key: q.key };
    } else if (q.type === "many") {
      if (v != null && Object.prototype.toString.call(v) !== "[object Array]") return { problem: "shape", key: q.key };
      var list = (v || []).map(function (x) { return String(x == null ? "" : x).trim(); }).filter(function (x) { return !!x; });
      var picked = [], hasOther = false;
      for (var j = 0; j < list.length; j++) {
        if (list[j] === "Other" && q.other) { hasOther = true; continue; }
        if (offered.indexOf(list[j]) === -1) return { problem: "option", key: q.key };
        if (picked.indexOf(list[j]) === -1) picked.push(list[j]);
      }
      if (hasOther) {
        var mo = String(r[q.key + "Other"] == null ? "" : r[q.key + "Other"]).trim();
        if (mo.length > 400) return { problem: "long", key: q.key };
        if (!mo) return { problem: "required", key: q.key };
        picked.push("Other"); out[q.key + "Other"] = mo;
      }
      if (q.required && !picked.length) return { problem: "required", key: q.key };
      if (picked.length) out[q.key] = picked;
    }
  }
  return { answers: out };
}
/* One answer as words, for the answers view: the option chosen, or the lines of text. */
function exitAnswerText(q, answers) {
  var a = answers || {}, v = a[q.key];
  if (v == null || v === "") return "";
  var parts = Object.prototype.toString.call(v) === "[object Array]" ? v.slice() : [String(v)];
  var ot = a[q.key + "Other"];
  return parts.map(function (p) { return p === "Other" && ot ? "Other: " + ot : p; }).join(", ");
}
/* THE SAMPLE the word editor previews and a test is drawn from: the person looking at it, as a
   graduated leaver, and a button that goes to the survey page with no survey in it, so a test email
   can never answer one. */
function exitSample(me) {
  var who = me || {};
  return { person: { name: who.name || "", address: who.address || "" }, kind: "graduated", link: MAIL_SITE + EXIT_PAGE };
}
/* THE EMAIL, drawn in the welcome's look, as the invitation email is: banner, heading, the cream box
   with the red edge, the red button. `d` is { person: { name, address }, kind, link }; `opts.words`
   the stored words, `opts.test` marks the subject. The link is written only into the button and the
   line under it. Answers { subject, html, text }. */
function exitMailRender(d, opts) {
  var o = opts || {}, W = o.words ? exitEffectiveWords(o.words) : EXIT_WORDS, C = MAIL_COLOR, F = MAIL_FIXED;
  var person = d.person || {}, addr = mailOneLine(person.address), link = String(d.link || "");
  var first = mailFirstName(person.name);
  var status = exitKindWord(d.kind, W);
  var vars = { first: first, status: status };
  var greet = first ? F.greeting.replace("{first}", first) : F.greetingNoName;
  var subject = (o.test ? F.testPrefix : "") + exitFill(W.mailSubject, vars);
  var intro = mailParas(exitFill(W.mailIntro, vars));
  var closing = exitFill(W.mailClosing, vars);
  var replyTo = mailOneLine(d.replyTo);
  var P = 'style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:16px;line-height:26px;color:' + C.ink + ';"';
  var h = [], t = [];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';">');
  var b = mailPic("banner");
  h.push('<tr><td style="padding:0;"><img src="' + mailEsc(b.src) + '" width="' + b.w + '" height="' + b.h + '" alt="' +
    mailEsc(b.alt) + '" style="display:block;width:100%;max-width:100%;height:auto;border:0;"></td></tr>');
  h.push('<tr><td style="padding:34px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">');
  h.push('<h1 style="margin:0 0 18px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:33px;line-height:41px;font-weight:700;' +
    'color:' + C.ink + ';">' + mailEsc(W.mailHead) + "</h1>");
  h.push("<p " + P + ">" + mailEsc(greet) + "</p>");
  t.push(greet, "");
  intro.forEach(function (p) { h.push("<p " + P + ">" + mailLinkify(p, C.link) + "</p>"); t.push(p, ""); });
  var lab = 'width="96" valign="top" style="padding:5px 0;font-family:' + MAIL_FONT + ';font-size:11px;line-height:20px;' +
    'letter-spacing:.08em;text-transform:uppercase;color:' + C.muted + ';"';
  var val = 'valign="top" style="padding:5px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:20px;' +
    'color:' + C.ink + ';"';
  /* WF265-72: the box states whether and when the survey link stops working, on the
     invitation box's pattern. Exit links carry no expiry: a link works until the
     survey is submitted or a newer send replaces it. */
  var rows = [[W.mailLabelAddress, addr], [W.mailLabelStatus, status], [W.mailLabelLink, W.mailLinkState]];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.box + '" ' +
    'style="background-color:' + C.box + ';border-left:4px solid ' + C.accent + ';margin:4px 0 0 0;"><tr>' +
    '<td style="padding:14px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
  rows.forEach(function (r) {
    if (!r[1]) return;
    h.push("<tr><td " + lab + ">" + mailEsc(r[0]) + "</td><td " + val + ">" + mailEsc(r[1]) + "</td></tr>");
    t.push(r[0] + ": " + r[1]);
  });
  h.push("</table></td></tr></table>");
  t.push("");
  h.push('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 10px 0;"><tr>' +
    '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border-radius:4px;padding:15px 30px;">' +
    '<a href="' + mailEsc(link) + '" style="font-family:' + MAIL_FONT + ';font-size:15px;line-height:18px;font-weight:700;' +
    'color:' + C.white + ';text-decoration:none;display:inline-block;">' + mailEsc(W.mailButton) + " &#8250;</a></td></tr></table>");
  h.push('<p style="margin:0 0 4px 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
    mailEsc(W.mailPasteLine) + "</p>" +
    '<p style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;word-break:break-all;">' +
    '<a href="' + mailEsc(link) + '" style="color:' + C.link + ';text-decoration:underline;">' + mailEsc(link) + "</a></p>");
  t.push(W.mailButton + ": " + link, "");
  h.push("</td></tr>");
  h.push('<tr><td style="padding:4px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
    '<p style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:24px;color:' + C.ink + ';">' +
    mailLinkify(closing, C.link) + "</p></td></tr>");
  t.push(closing, "");
  h.push('<tr><td style="padding:8px 40px 34px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'border="0"><tr><td style="border-top:2px solid ' + C.ink + ';padding:22px 0 0 0;font-family:' + MAIL_FONT + ';">' +
    '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:14px;line-height:22px;font-weight:700;color:' + C.ink + ';">' +
    mailEsc(W.mailSignoff) + "</p>" +
    '<p style="margin:6px 0 0 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
    mailEsc(F.questions) + " " + (replyTo ? mailLinkify(replyTo, C.link) + " &middot; " : "") +
    '<a href="https://badgersupports.org" style="color:' + C.link + ';text-decoration:underline;">' +
    mailEsc(F.website) + "</a></p>" +
    "</td></tr></table></td></tr>");
  t.push(W.mailSignoff);
  if (replyTo) t.push(F.questions + " " + replyTo);
  t.push(F.website, "");
  h.push('<tr><td bgcolor="' + C.foot + '" align="center" style="background-color:' + C.foot + ';padding:22px 40px;' +
    'font-family:' + MAIL_FONT + ';font-size:12px;line-height:19px;color:' + C.pale + ';text-align:center;">' +
    '<p style="margin:0 0 4px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:18px;line-height:24px;font-weight:700;' +
    'color:' + C.white + ';">' + mailEsc(F.orgName) + "</p>" +
    '<p style="margin:0;">' + mailEsc(F.orgAddress) + "</p>" +
    '<p style="margin:0;"><a href="mailto:' + mailEsc(F.orgEmail) + '" style="color:' + C.pale + ';text-decoration:underline;">' +
    mailEsc(F.orgEmail) + "</a></p></td></tr>");
  h.push("</table></td></tr></table>");
  t.push("---", "", F.orgPlace, F.orgAddress, F.orgEmail);
  return { subject: subject, html: h.join(""), text: t.join("\n") };
}
/* EXITCORE:END */

export {
  EXIT_KINDS, EXIT_STATES, EXIT_MAIL_KINDS, EXIT_PAGE, EXIT_TOKEN_RE, exitSurveyLink, exitKindWord,
  EXIT_SECTIONS, EXIT_QUESTIONS, exitQuestion, exitQuestionsFor, exitSectionsFor, exitRetreatTerm,
  EXIT_WORDS, EXIT_VARS, EXIT_TEXT, exitFill, exitWordVars, exitCleanWord, exitCleanWords,
  exitMergeWords, exitWordsLog, exitEffectiveWords, exitSurveyShape, exitOptionsFor, exitCleanAnswers, exitAnswerText,
  exitSample, exitMailRender,
};
