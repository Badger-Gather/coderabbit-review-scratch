/* Portal search, the settings half (netlify/actions/work.mjs › portal.search): the settings a search
 * names, returned as results that land on the setting itself, ready to change. The catalogue is
 * SETTING_RULES (settings.mjs); this file adds where each setting is changed and who may open that
 * surface. A setting is offered only to someone who may open its surface — the same capabilities the
 * surface's own actions check — so the search never names a setting a person cannot reach, and it
 * widens nothing: whether the setting can actually be changed is still decided by the surface itself
 * (the settings list renders a setting read-only when its capability is missing).
 *
 * SETTING_SURFACES below is the one table of those surfaces: Search All Text's settings half
 * (settings-find.mjs) reads it too, so the two halves cannot drift apart. */

import { SETTING_RULES } from "./settings.mjs";

/* The capabilities that open each surface, mirroring the actions behind it:
 *   list          — ops.settings (admin.mjs: any settings.* capability)
 *   recruitment   — ops.recruitment (recruitment.manage or recruitment.approve)
 *   announcements — ops.announcements (settings.intake)
 *   ai-policy-check — ops.aiCheck (settings.program); a section of the settings page
 *   permissions   — ops.permissions (roles.view, roles.confirm or roles.permissions)
 *   testing       — the Testing tab's copies card (testing.manage)
 *   leadership-apps — the form editor's leadership applications (advancement.configure)
 * `where` is the surface's own name, as its tab shows it. */
export const SETTING_SURFACES = {
  list: { where: "Settings", view: ["settings.mail", "settings.intake", "settings.deadlines", "settings.workflow", "settings.leadership", "settings.membership", "settings.program"], href: (key) => `#/ops/settings?set=${key}` },
  recruitment: { where: "Recruitment", view: ["recruitment.manage", "recruitment.approve"], href: (key) => `#/ops/recruitment?set=${key}` },
  announcements: { where: "Announcements", view: ["settings.intake"], href: (key) => `#/ops/announcements?set=${key}` },
  "ai-policy-check": { where: "Settings", view: ["settings.program"], href: () => "#/ops/settings?set=policy.ai_check" },
  permissions: { where: "Roles & Permissions", view: ["roles.view", "roles.confirm", "roles.permissions"], href: () => "#/ops/roles?set=roles.permissions" },
  testing: { where: "Development", view: ["testing.manage"], href: () => "#/ops/testing?set=testing.mail_copies_to" },
  "leadership-apps": { where: "Forms", view: ["advancement.configure"], href: (key) => `#/content?tab=forms&form=leadership_${key.split(".")[1]}` },
  "mail-cadence": { where: "Settings", view: ["settings.mail"], href: () => "#/ops/settings?set=mail.send_cadence" },
};

/* Everyday words a setting's label and description do not carry, for the few settings people look
 * for by another name. Sign-in runs through Badger Supports Connect (settings.mjs, G1), so the
 * setting that decides whether a new supporter's Connect account is made for them is the sign-in
 * setting there is to change. The copies setting's own card is headed "Real Copies of Caught
 * Emails" (copy key testing.copies.heading), which its label "Test copy recipient" does not say.
 * Sending mode's text never says "email" either — its name for the subject is "mail". */
const ALSO = {
  "applications.connect_accounts": "sign in sign-in signin log in login google",
  "recipient.session_minutes": "session timeout",
  "testing.mail_copies_to": "real copies caught",
  "mail.mode": "email",
};

const wordsOf = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/* A query word matches a text word when they are the same word, or one is the start of the other
 * and long enough for that to mean something ("emails" finds "email"; "in" does not find "intake"). */
const hits = (token, word) => word === token || (token.length >= 4 && word.startsWith(token)) || (word.length >= 4 && token.startsWith(word));

const catalogue = (words) => Object.entries(SETTING_RULES).flatMap(([key, rule]) => {
  const surface = SETTING_SURFACES[rule.screen || "list"];
  /* A rule whose screen names no surface here has nowhere a result could land, so it is not
   * offered: editor.notes (Notes mode's data, changed in place on the pages themselves) is the
   * one such rule. Offering it would name a setting the search cannot take anyone to. */
  if (!surface) return [];
  const w = (words && words[key]) || { label: key, desc: "" };
  return [{
    key, label: w.label, surface,
    labelWords: wordsOf(w.label),
    words: [...wordsOf(w.label), ...wordsOf(w.desc), ...wordsOf(key), ...wordsOf(ALSO[key])],
    href: surface.href(key),
  }];
});

/* The settings matching q that this person may open, best first: a word in the setting's name counts
 * for more than a word only in its description. At most six, in catalogue order within a score.
 * `words` is every setting's label and description, resolved from the published text
 * (settings.mjs › allSettingWords) by the caller, which holds the database. */
export function searchSettings(principal, q, words) {
  const tokens = [...new Set(wordsOf(q))];
  if (!tokens.length) return [];
  const can = (c) => principal.has(c);
  const out = [];
  for (const entry of catalogue(words)) {
    if (!entry.surface.view.some(can)) continue;
    if (!tokens.every((tk) => entry.words.some((w) => hits(tk, w)))) continue;
    out.push({ key: entry.key, label: entry.label, href: entry.href, extra: entry.surface.where, score: tokens.filter((tk) => entry.labelWords.some((w) => hits(tk, w))).length });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6).map(({ score, ...row }) => row);
}
