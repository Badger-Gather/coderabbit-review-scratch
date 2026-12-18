/* Campus content defaults (multi-campus Phase 1, W6).
 *
 * Effective content is registry default → campus overlay → the instance's own published
 * overrides. The overlay exists only for the `empty` content profile: a campus that is not
 * UW–Madison starts with its own names and none of UW's content. The `badger` profile's overlay
 * is empty — UW's defaults are the registry defaults, untouched.
 *
 * Two moves, both driven by the campus config (campus.generated.mjs):
 *   1. Name substitution (subCampusText): the campus's own program, operator and institution
 *      names, its domains and its time-zone label take the place of UW's in any default that
 *      carries them. “Badger Supports Connect” becomes the settled short name “Connect”: a
 *      campus's own identity provider is Phase 2, and the word Connect is what the portal
 *      already calls it among staff.
 *   2. Explicit replacements (EXPLICIT below) for the defaults substitution must not carry
 *      across: UW's history and testimonials, its crisis line and health-service facts, its
 *      legal texts (kept as structure, their substance a template the campus replaces with its
 *      own approved text — see HELP_NOTES), and the brand images.
 *
 * ops/scan-residue.mjs proves no UW term survives in a non-badger campus's resolved defaults.
 */

import { CAMPUS } from "./campus.generated.mjs";

/* The terms that mark a default as UW's. The residue scan (ops/scan-residue.mjs) uses the same
 * list over the resolved defaults, the email templates and the built site. */
export const UW_TERMS = /Badger|Madison|UW|wisc\.edu|UHS|badgersupports|badgerspill|thebadgerspill|608-265/;

const senderDomain = CAMPUS.mail.defaultSenderAddress.split("@")[1];
const originHost = (() => { try { return new URL(CAMPUS.site.origin).host; } catch { return CAMPUS.site.origin; } })();
const domainList = CAMPUS.intake.domains.map((d) => `@${d}`).join(" or ");
const labelCap = CAMPUS.campus.timeZoneLabel.charAt(0).toUpperCase() + CAMPUS.campus.timeZoneLabel.slice(1);

const PAIRS = [
  /* The templates' crisis line names UW's crisis phone; a campus's own services stand in its
   * place until it writes its own line. Before the UHS pairs below, which would leave the
   * number behind. */
  ["call the UHS 24/7 crisis line at **608-265-5600, option 9**", "contact your campus’s crisis services"],
  /* The same line as the built HTML pages bake it, without the markdown. */
  ["call UHS 24/7 at 608-265-5600, option 9", "contact your campus’s crisis services"],
  /* The footer funding line as the pages bake it; the registry default itself is replaced
   * outright in EXPLICIT below. */
  ["Funded in part by the Associated Students of Madison", "A student-run peer support program"],
  ["Badger Supports Connect", "Connect"],
  ["Friends of Badger Supports", CAMPUS.campus.operatorName],
  ["Badger SPILL", CAMPUS.campus.programName],
  ["Badger Supports", CAMPUS.campus.operatorName],
  ["University of Wisconsin–Madison", CAMPUS.campus.institutionName],
  ["UW–Madison", CAMPUS.campus.institutionShortName],
  ["UW-Madison", CAMPUS.campus.institutionShortName],
  ["University Health Services", "campus health services"],
  ["UHS Advisors", "Campus Advisors"],
  ["UHS advisors", "campus advisors"],
  ["UHS Consultation Guidance", "Campus Consultation Guidance"],
  ["UHS Urgent Help Guidance", "Campus Urgent Help Guidance"],
  ["UHS consultation guidance", "campus consultation guidance"],
  ["UHS urgent help guidance", "campus urgent help guidance"],
  ["UHS Consultation", "Campus Consultation"],
  ["UHS consultation", "campus consultation"],
  ["UHS advisor(s)", "campus advisor(s)"],
  ["UHS", "campus"],
  ["hiring@badgersupports.org", `hiring@${senderDomain}`],
  ["admin@badgersupports.org", `admin@${senderDomain}`],
  ["https://home.badgersupports.org", CAMPUS.site.origin],
  ["https://badgersupports.org", CAMPUS.site.origin],
  ["home.badgersupports.org", originHost],
  ["badgersupports.org", originHost],
  ["badgerspill.org", originHost],
  /* The development copy's announcement points at the live site; a campus's live site is its own. */
  ["https://thebadgerspill.com/spill/", CAMPUS.site.origin + "/"],
  ["thebadgerspill.com", originHost],
  ["@wisc.edu or @badgersupports.org", domainList],
  ["@wisc.edu", `@${CAMPUS.intake.domains[0]}`],
  ["wisc.edu", CAMPUS.intake.domains[0]],
  ["Madison Time", labelCap],
  ["Madison time", CAMPUS.campus.timeZoneLabel],
  ["In Madison", "Near Campus"],
  ["fellow Badgers", "fellow students"],
  ["fellow Badger", "fellow student"],
  ["Badgers", "students"],
  ["Badger", "student"],
  ["UW", CAMPUS.campus.institutionShortName],
];

function subString(s) {
  let out = s;
  for (const [from, to] of PAIRS) out = out.split(from).join(to);
  return out;
}

/* The same substitution for a whole text file: ops/build.mjs runs it over a non-UW campus's
 * built HTML pages, whose baked-in fallback text is the registry defaults written out. */
export const subCampusString = subString;

/* Deep name substitution over a default value (strings inside arrays and objects included).
 * The identity for the badger profile: UW's words are UW's own. */
export function subCampusText(value) {
  if (CAMPUS.content.profile !== "empty") return value;
  if (typeof value === "string") return subString(value);
  if (Array.isArray(value)) return value.map(subCampusText);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = subCampusText(v);
    return out;
  }
  return value;
}

const c = CAMPUS.campus;
const TEMPLATE_BODY = "Template — this section is replaced with the campus’s own approved text before the site opens.";

const EXPLICIT = {
  /* UW's history is UW's: a new campus starts with a stub it writes itself. */
  "panel.history.timeline": [
    { title: "A new program", text: `${c.programName} is a new program at ${c.institutionName}. Its history will be written here as it is made.` },
  ],
  "panel.history.intro": `${c.operatorName} is home to ${c.programName}, a program built on a simple idea: students can make a meaningful difference by listening to one another. ${c.programName} is new at ${c.institutionName}; its story starts now.`,
  "panel.about.history": `${c.programName} is a new peer-support program at ${c.institutionName}.`,
  /* UW's testimonials stay at UW (the owner's ruling keeps them word for word, there). */
  "panel.testimonials.items": [],
  /* The old site's address is UW's; a campus on a break simply says so. */
  "home.break.body": "This website isn’t taking SPILLs yet. Please check back soon.",
  /* Crisis lines name the campus's own services; until it writes them, the national lines stand. */
  "home.crisis.body": `${c.programName} isn’t a crisis service. If you’re in crisis, call **911** or call or text **988**.`,
  "panel.resources.crisis": "**In an emergency, call 911.** Call or text **988** for the Suicide & Crisis Lifeline, or contact your campus’s crisis services.",
  "response.crisis": "If you are in crisis please call **911** or call or text **988**.",
  "home.process.safety": `${c.programName} works with campus health services to best support our fellow students.`,
  /* Legal texts: the structure stands, the substance is the campus's own to approve. */
  "panel.privacy.sections": [
    { title: "", text: `This Privacy Policy is a template. ${c.operatorName} replaces it with its own approved policy before this site opens.` },
    { title: "1. Information Collected", text: TEMPLATE_BODY },
    { title: "2. Use and Disclosure", text: TEMPLATE_BODY },
    { title: "3. Other Uses", text: TEMPLATE_BODY },
    { title: "4. Security and Retention", text: TEMPLATE_BODY },
    { title: "5. Requests and Changes", text: TEMPLATE_BODY },
    { title: "6. The Safety Exit Button", text: "Every page of this site has a Safety Exit button at the bottom right. Pressing it, or pressing the Shift key three times, opens Google in a new tab at once — or a different website, if we have set one instead — and replaces this page with that same website in this tab, so pressing the Back button does not bring you back here.\n\nThe button cannot erase this site from your browser’s history, and it cannot hide your visit from your internet provider or from anyone who can use your device. If that worries you, a private (incognito) window leaves less behind, and your browser’s own settings are where its history is cleared." },
  ],
  "panel.terms.sections": [
    { title: "1. Scope and Acceptance", text: TEMPLATE_BODY },
    { title: "2. Eligibility and Nature of the Service", text: TEMPLATE_BODY },
    { title: "3. Acceptable Use", text: TEMPLATE_BODY },
    { title: "4. Submitted Content", text: TEMPLATE_BODY },
    { title: "5. Disclaimer and Limitation of Liability", text: TEMPLATE_BODY },
    { title: "6. Changes and Governing Law", text: TEMPLATE_BODY },
  ],
  "panel.accessibility.statement": `${c.operatorName} is committed to providing access to the ${c.programName} website and service. Our accessibility target is the Web Content Accessibility Guidelines (WCAG) 2.2, Level AA.\n\nThe website has not been fully evaluated, and full conformance has not been established.\n\nAccessibility concerns and requests for accessible alternatives may be directed to [admin@${senderDomain}](mailto:admin@${senderDomain}). We will work with you to address barriers and identify an appropriate accessible alternative.`,
  /* UW's funding line is UW's fact. */
  "home.footer.funding": "A student-run peer support program",
  "panel.alumni.popup.intro": `Did you take part in ${c.programName}? Fill this out to stay connected`,
  /* Madison Metro is UW's bus system. */
  "panel.explore.referral.bus.text": "Compare which bus routes connect an address with the campus buildings you choose.",
  "lead.urgentNote": "Consult campus advisors if appropriate",
  "help.tut.flag.review.body": "A reviewer is assigned, consults campus advisors, decides on a student-of-concern report, and records what happened.",
  /* Brand images: the campus's own files from its config; a campus with no mascot gets a
   * transparent placeholder, so the homepage renders with nothing in the mascot's place. */
  "home.brandImage": { src: CAMPUS.brand.logoWide, alt: "" },
  "home.footerImage": { src: CAMPUS.brand.logoWide, alt: "" },
  "portal.brandImage": { src: CAMPUS.brand.logoWide, alt: "" },
  "home.cow": { src: CAMPUS.brand.mascot || "/assets/img/campus-blank.png", alt: "" },
};

/* Editor notes for the fields whose defaults are templates: the note is what an editor sees,
 * never public wording. Applied to the field definitions by the registries when the profile
 * is `empty`. */
const HELP_NOTES = {
  "panel.privacy.sections": "Template text (multi-campus Phase 1): this campus’s own approved Privacy Policy replaces it before the site opens. Do not publish the template as the campus’s policy.",
  "panel.terms.sections": "Template text (multi-campus Phase 1): this campus’s own approved Terms replace it before the site opens. Do not publish the template as the campus’s terms.",
  "panel.accessibility.statement": "Template text (multi-campus Phase 1): this campus’s own approved accessibility statement replaces it before the site opens.",
};

/* The overlay for one registry's field set: { values: {key: default}, helpNotes: {key: note} }.
 * Empty for the badger profile. A key the explicit map names wins over substitution; any other
 * default carrying a UW term is substituted. */
export function campusOverlay(fieldByKey) {
  if (CAMPUS.content.profile !== "empty") return { values: {}, helpNotes: {} };
  const values = {};
  for (const [key, f] of Object.entries(fieldByKey)) {
    if (Object.prototype.hasOwnProperty.call(EXPLICIT, key)) { values[key] = EXPLICIT[key]; continue; }
    if (UW_TERMS.test(JSON.stringify(f.default))) values[key] = subCampusText(f.default);
  }
  for (const key of Object.keys(EXPLICIT)) if (fieldByKey[key] && !(key in values)) values[key] = EXPLICIT[key];
  return { values, helpNotes: HELP_NOTES };
}
