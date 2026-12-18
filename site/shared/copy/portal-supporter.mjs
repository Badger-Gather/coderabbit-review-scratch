/* Additional editable portal copy (supporter screens). Same format as portal.mjs:
 * [key, default, type, options]. Keys must use a screen prefix listed in SCREENS_PORTAL. */

const T = (key, text, max = 120, vars = []) => [key, text, "text", { label: key.split(".").slice(1).join(" › "), max, vars }];
const P = (key, text, max = 800, vars = []) => [key, text, "para", { label: key.split(".").slice(1).join(" › "), max, vars }];

export const PORTAL_SUPPORTER_FIELDS = [
  T("practice.instructions", "Once you accept, you’ll have {{hours}} hours to send your practice response.", 160, ["hours"]),
  // The Badger SPILL AI Policy (portal/ai-policy.js). The policy's own text is fixed (site/shared/ai-policy.mjs).
  P("supporter.aiPolicy.intro", "Read and accept this policy before accepting a real or practice SPILL. Acceptance also satisfies this requirement in Badger Supports Connect.", 400),
  T("supporter.aiPolicy.version", "Version {{version}} · {{updated}}", 80, ["version", "updated"]),
  T("supporter.aiPolicy.agreeHeading", "Your Agreement", 40),
  T("supporter.aiPolicy.statement", "I have read the Badger SPILL AI Policy (Version {{version}}) and I agree to follow it.", 140, ["version"]),
  T("supporter.aiPolicy.agree", "I Agree", 30),
  T("supporter.aiPolicy.thanks", "Thank you. You’ve agreed to the Badger SPILL AI Policy.", 100),
  T("supporter.aiPolicy.agreedHeading", "You’ve Agreed", 40),
  T("supporter.aiPolicy.agreedOn", "You agreed on {{at}}.", 80, ["at"]),
  T("supporter.aiPolicy.onIntranet", "Badger Supports Connect has this agreement too.", 100),
  T("supporter.aiPolicy.toIntranet", "Badger Supports Connect gets this agreement within a few minutes.", 120),
  T("supporter.aiPolicy.bannerTitle", "Agree to the Badger SPILL AI Policy.", 60),
  T("supporter.aiPolicy.bannerBody", "You’ll need to before you can accept a SPILL or a practice SPILL.", 120),
  T("supporter.aiPolicy.bannerGo", "Read and Agree", 30),
  // The understanding check (portal/ai-policy.js): the questions' own words are data (site/shared/ai-check.mjs).
  T("supporter.aiPolicy.checkHeading", "Check Your Understanding", 40),
  P("supporter.aiPolicy.checkIntro", "Answer these questions about the policy. Every answer has to be right; you can try again as often as you need.", 400),
  T("supporter.aiPolicy.checkChooseOne", "Choose one.", 30),
  T("supporter.aiPolicy.checkAllThatApply", "Select all that apply.", 40),
  T("supporter.aiPolicy.checkSubmit", "Check My Answers", 30),
  P("supporter.aiPolicy.checkFailed", "Some answers need another look — they're marked under each question.", 400),
  T("supporter.aiPolicy.checkWrong", "Not quite — reconsider this one.", 60),
  T("supporter.aiPolicy.checkPassed", "You answered every question correctly. You can agree below.", 120),
  T("supporter.aiPolicy.checkDone", "Check passed on {{at}}.", 80, ["at"]),
  P("supporter.aiPolicy.checkFirst", "Answer all check questions correctly to enable agreement.", 200),
];

void T; void P;
