/* Mail: the mail queue, held mail and reminders as one tool (the owner, 20 October 2026: "Have reminders, held mail, and
 * mail queue all just be it's own tool, 3 in one"). One entry in Tools, opening on Mail Queue; each view is a tab, shown
 * to whoever may use it, so Membership still reaches Reminders without Operations. The views themselves are
 * ops.js › renderQueue (#/mail) and reminders.js (#/reminders). Held mail is not a tab any more (the combine,
 * 3 December 2026): it is a fold of the Mail Queue, and #/held — where the held-mail email links — lands on that
 * fold for whoever may open the queue and draws the same Held view (held-view.js) on its own for everyone else. */

import { h, t } from "./ui.js";
import { tabsMore } from "./menus.js";
import { iconSvg } from "/shared/icons.mjs";

export const REMIND_CAPS = ["applicants.manage", "membership.year", "practice.send", "case.dispatch"];
/* Write an Email (the owner, 23 November 2026): the tab shows to whoever may send one of the
 * sends it writes to (the same list the reminder sender shows to); the server checks the
 * chosen audience's own permission at the send. */
export const WRITE_CAPS = ["case.dispatch", "case.send", "case.review", "practice.send", "applicants.manage", "recruitment.approve", "membership.year"];
export const MAIL_TABS = [
  { id: "queue", key: "ops.tab.queue", href: "#/mail", caps: ["ops.queue"] },
  { id: "reminders", key: "portal.nav.reminders", href: "#/reminders", caps: REMIND_CAPS },
  { id: "write", key: "portal.mail.write", href: "#/write", caps: WRITE_CAPS },
];
export const MAIL_CAPS = [...new Set(MAIL_TABS.flatMap((x) => x.caps))];
export const MAIL_MATCH = /^\/(mail|held|reminders|write)$/;

// Where Tools › Mail goes: its first view this person can use.
export const mailHome = (ctx) => (MAIL_TABS.find((x) => ctx.can(...x.caps)) || MAIL_TABS[0]).href;

/* Email Templates at the strip's end, on every Mail view (the owner, 24 October 2026: "an option in Mail to go to email
 * templates"): a link to Website & Email's Email Templates tab, for whoever may edit them. Not a Mail view itself, so
 * it stays out of MAIL_TABS, Tools › Mail and search. */
export function mailTabs(ctx, active, { extra = [] } = {}) {
  const templates = ctx.can("content.edit") ? h("a", { class: "btn btn-secondary mail-templates-link", href: "#/content?tab=email" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("portal.mail.templates"))) : null;
  return tabsMore({ label: t("portal.mail.tabs"), active, extra: [...extra, templates],
    tabs: MAIL_TABS.filter((x) => ctx.can(...x.caps)).map((x) => ({ id: x.id, label: t(x.key), href: x.href })) });
}
