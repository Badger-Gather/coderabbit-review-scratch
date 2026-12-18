/* The portal's destinations, as the public site's search may offer them to a signed-in supporter
 * (the portal.destinations action, actions/work.mjs). The public pages themselves hold none of
 * this: the list is built here, from the caller's own capabilities, and a signed-out visitor is
 * refused the action, so nothing about the portal reaches the public search until someone with
 * portal access is signed in.
 *
 * Each entry names the portal address (a hash route under /portal/), the copy key the portal
 * itself labels it with (portal/shell.js › pagesIndex and the bars it draws), and the
 * capabilities that open it — any one is enough, the portal's own rule (ctx.can). `find` carries
 * the plain words a supporter types for the place ("mailbox" for Mail, "training" for Practice),
 * so a search for the word finds the destination, not only a search for its name. Mail's three
 * views keep the capability sets of portal/mail-tabs.js (MAIL_TABS); Operations keeps
 * OPERATIONS_CAPS from site/shared/operations.mjs. */
import { OPERATIONS_CAPS } from "../../site/shared/operations.mjs";

const DESTINATIONS = [
  { href: "#/", key: "portal.nav.today", caps: [], find: "home today start readiness onboarding steps" },
  { href: "#/assignments", key: "portal.nav.assignments", caps: ["assignment.own"], find: "my spills assigned replies write" },
  { href: "#/practice", key: "portal.nav.practice", caps: ["practice.own"], find: "training practice practise" },
  { href: "#/myforms", key: "myforms.heading", caps: ["forms.own"], find: "onboarding forms training agreement" },
  { href: "#/queue", key: "portal.nav.queue", caps: ["case.queue"], find: "screening screen new spills unscreened" },
  { href: "#/triage", key: "portal.nav.triage", caps: ["case.triage"], find: "replies exceptions" },
  { href: "#/leadership", key: "portal.nav.leadership", caps: ["leadership.read"], find: "flagged review safety reports" },
  { href: "#/people", key: "portal.nav.people", caps: ["applicants.read", "membership.read"], find: "supporters people overview" },
  { href: "#/applicants", key: "portal.nav.applicants", caps: ["applicants.read"], find: "applications applicants apply" },
  { href: "#/membership", key: "portal.nav.membership", caps: ["membership.read"], find: "supporters members roster" },
  { href: "#/practice-review", key: "portal.nav.practiceAdmin", caps: ["practice.review", "practice.send"], find: "practice review send training" },
  { href: "#/coverage", key: "portal.nav.coverage", caps: ["case.match", "roles.confirm"], find: "coverage availability offers" },
  { href: "#/mail", key: "portal.nav.mail", caps: ["ops.queue"], find: "mailbox mail queue email" },
  { href: "#/held", key: "portal.nav.held", caps: ["ops.queue", "applicants.manage", "membership.year"], find: "held mail mailbox" },
  { href: "#/reminders", key: "portal.nav.reminders", caps: ["applicants.manage", "membership.year", "practice.send", "case.dispatch"], find: "reminders mail mailbox" },
  { href: "#/directory", key: "portal.nav.directory", caps: ["directory.read"], find: "directory contacts people" },
  { href: "#/content", key: "portal.nav.content", caps: ["content.edit", "practice.library"], find: "website email text editor admin settings words" },
  { href: "#/ops", key: "portal.nav.ops", caps: OPERATIONS_CAPS, find: "operations admin administration settings health" },
  { href: "#/concern", key: "portal.nav.concern", caps: [], find: "concern confidential report advisor leadership problem" },
  { href: "#/help", key: "portal.help.center", caps: [], find: "help tutorials training guides how to learn" },
  { href: "#/announcements", key: "portal.announcements.heading", caps: [], find: "announcements news updates" },
  { href: "#/account", key: "portal.account.page", caps: [], find: "account profile photo password my settings" },
];

/* The destinations this person may open, labelled in the site's current words (`words` is the
 * resolved content: registry defaults overlaid with the published overrides, as the pages draw). */
export function portalDestinationsFor(principal, words) {
  return DESTINATIONS
    .filter((d) => !d.caps.length || d.caps.some((c) => principal.has(c)))
    .map((d) => ({ href: `/portal/${d.href}`, label: words[d.key] || d.key, find: d.find }));
}
