/* ANNOUNCEMENTS — a banner across the top or a pop-up, on the website, in the portal or both, always or only while
 * Badger SPILL is (or isn't) on a break. The owner, 16 October 2026: "like Connect, to be able to deploy
 * announcements, either as a banner at the top, or as a pop up … customize these in settings", with three to start:
 * how Badger SPILL works (when it isn't on a break), one for a break with a link to resources, and one saying the site
 * is in development with a link to the live one.
 *
 * One list, the `announcements` setting (netlify/lib/settings.mjs; Tools › Announcements). Until
 * someone saves it, DEFAULT_ANNOUNCEMENTS below is the list. The server checks every save against annRefusals() and
 * sends each place only what shows there (showing()): the public bundle the website's, `me` the portal's, so nothing
 * meant for staff is ever public. The browser draws them (site/assets/js/lib/announcements.js). Shared by both.
 *
 * `who` (the owner, 19 October 2026: "a banner announcement or a pop up when Student supporters login in case there is
 * important information to distribute, they should also be able to view past announcements"): in the portal, everyone
 * signed in (the default, and what an announcement without `who` means), only Student Supporters, or only the
 * coordinators. The website can't tell who is reading, so anything not for everyone shows in the portal only. Past
 * announcements are read from the setting's own history (netlify/lib/announcements.mjs › pastAnnouncements). */

import { safeHref } from "./markup.mjs";
import { subCampusText } from "./campus-defaults.mjs";

export const ANN_MAX = 12;
export const ANN_STYLES = ["popup", "banner"];
export const ANN_WHERE = ["site", "portal", "both"];
export const ANN_WHEN = ["always", "not_break", "break"];
// plain: the words and a button. how: the steps of How It Works (home.process.steps) under the words. break: calm,
// with the heart-in-hand.
export const ANN_LOOKS = ["plain", "how", "break"];
// Who sees it in the portal: everyone signed in, Student Supporters (trainees too), or coordinators and leadership.
export const ANN_WHO = ["everyone", "supporters", "staff"];
export const ANN_LIMITS = { title: 80, body: 800, label: 40, href: 300 };

export const DEFAULT_ANNOUNCEMENTS = Object.freeze(subCampusText([
  { id: "in-development", on: true, style: "popup", where: "site", when: "always", look: "plain",
    title: "This Site Is Still in Development",
    body: "This new Badger SPILL site isn’t taking SPILLs yet. To send a SPILL today, use thebadgerspill.com!",
    link: { label: "SPILL!", href: "https://thebadgerspill.com/spill/" } },
  { id: "how-it-works", on: true, style: "popup", where: "site", when: "not_break", look: "how",
    title: "How Badger SPILL Works",
    body: "Write what’s on your mind. Trained UW–Madison students write back.",
    link: { label: "Read More", href: "/how-it-works/" } },
  { id: "on-break", on: false, style: "popup", where: "site", when: "break", look: "break",
    title: "We’re on a Break",
    body: "Badger SPILL isn’t taking messages right now. Support is still open: find campus and community resources here.",
    link: { label: "See Resources", href: "/resources/" } },
]));

const str = (v, max, { required = false } = {}) => typeof v === "string" && v.length <= max && (!required || v.trim().length > 0);

/* What is wrong with a list, in plain words; [] when it can be saved. */
export function annRefusals(list) {
  if (!Array.isArray(list)) return ["not a list"];
  if (list.length > ANN_MAX) return [`at most ${ANN_MAX} announcements`];
  const out = [];
  const ids = new Set();
  list.forEach((a, i) => {
    const n = `announcement ${i + 1}`;
    if (!a || typeof a !== "object" || Array.isArray(a)) { out.push(`${n}: not an announcement`); return; }
    const extra = Object.keys(a).filter((k) => !["id", "on", "style", "where", "when", "look", "who", "title", "body", "link"].includes(k));
    if (extra.length) out.push(`${n}: unknown ${extra.join(", ")}`);
    if (typeof a.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(a.id)) out.push(`${n}: id`);
    else if (ids.has(a.id)) out.push(`${n}: the same id twice`);
    else ids.add(a.id);
    if (typeof a.on !== "boolean") out.push(`${n}: on`);
    if (!ANN_STYLES.includes(a.style)) out.push(`${n}: style`);
    if (!ANN_WHERE.includes(a.where)) out.push(`${n}: where`);
    if (!ANN_WHEN.includes(a.when)) out.push(`${n}: when`);
    if (!ANN_LOOKS.includes(a.look)) out.push(`${n}: look`);
    if (a.who !== undefined && !ANN_WHO.includes(a.who)) out.push(`${n}: who`);
    else if (a.who && a.who !== "everyone" && a.where !== "portal") out.push(`${n}: only the portal knows who is reading, so choose the portal for it`);
    if (!str(a.title, ANN_LIMITS.title)) out.push(`${n}: title`);
    if (!str(a.body, ANN_LIMITS.body)) out.push(`${n}: text`);
    if (str(a.title, ANN_LIMITS.title) && str(a.body, ANN_LIMITS.body) && !a.title.trim() && !a.body.trim()) out.push(`${n}: a title or some text`);
    if (a.link !== null && a.link !== undefined) {
      const l = a.link;
      if (typeof l !== "object" || Array.isArray(l) || Object.keys(l).some((k) => !["label", "href"].includes(k))) out.push(`${n}: link`);
      else if (!str(l.href, ANN_LIMITS.href)) out.push(`${n}: link address`);
      else if (l.href && !safeHref(l.href)) out.push(`${n}: a link address must start with https:// or /`);
      else if (!str(l.label, ANN_LIMITS.label, { required: !!l.href })) out.push(`${n}: link words`);
    }
  });
  return out;
}

export const validAnnouncements = (list) => annRefusals(list).length === 0;

/* Whether `a` is for someone who is `audience` (["supporters"], ["staff"] or both; null on the website). */
export const forAudience = (a, audience) => !a.who || a.who === "everyone" || (Array.isArray(audience) && audience.includes(a.who));

/* What shows in one place right now, in order, without the fields only the editor needs. `audience`, in the portal:
 * who is signed in (netlify/lib/announcements.mjs › audienceOf). */
export function showing(list, { surface, onBreak, audience = null }) {
  return (Array.isArray(list) ? list : []).filter((a) => a && a.on
    && (a.where === "both" || a.where === surface)
    && (a.when === "always" || (a.when === "break" ? onBreak : !onBreak))
    && forAudience(a, surface === "portal" ? audience : null))
    .map(({ id, style, look, title, body, link }) => ({ id, style, look, title, body, link: link && link.href ? link : null }));
}

/* A short fingerprint of what an announcement says: a pop-up someone has seen shows again once its words change. */
export function annStamp(a) {
  const s = JSON.stringify([a.title, a.body, a.look, a.link ? [a.link.label, a.link.href] : null]);
  let x = 5381;
  for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0;
  return x.toString(36);
}
