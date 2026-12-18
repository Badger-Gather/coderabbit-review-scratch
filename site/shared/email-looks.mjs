/* The five ways an email is drawn (render-email.mjs), each with the website's waves (the owner, 16 October 2026: "let's
 * have the waves in all of the emails … I also want 5 different types of formating for the emails, let me toggle
 * betweenn all of them, the mor eplayful heart warming ones like the one in Final Response should be for SPILLers, there
 * should be one for student supporters, and one for internal notifications … I also want greater customizable of the
 * different stylized template formatting").
 *
 *   waves    Heartfelt — for SPILLers. A soft blue band with the logo and a large headline, little hearts under it,
 *            waves that lap for a few seconds; the responses on tinted cards with coloured tabs.
 *   team     Team — for Student Supporters and trainees. A pink band, left-aligned, a small label over the headline;
 *            outlined cards.
 *   welcome  Welcome — for applicants. A green band, a large centred headline with dots under it; tinted cards.
 *   notice   Notice — for staff and internal notifications. A slim soft band with a smaller logo and a "Staff
 *            Notice" label; still waves; compact.
 *   letter   Letter — the classic card: the headline in the body, still waves top and bottom on a soft band.
 *
 * Each email takes its audience's format unless an editor picks another for it (its template's `look`); each format's
 * options are edited once for every email that uses it (the email scope's `looks`). Every option is a choice from a
 * list, except the label, which is short plain text. Whatever the theme, text on a band stays readable: a band too
 * dark for the ink is lightened until it is (render-email.mjs › bandColour). The editor's words for the formats and
 * their options are copy (editor.email.look.*). Every format uses the emails' one typeface (render-email.mjs › FONT):
 * a second one looked like a different website (the owner, 16 October 2026). */

export const LOOKS = ["waves", "team", "welcome", "notice", "letter"];
export const AUDIENCE_LOOK = { submitter: "waves", supporter: "team", trainee: "team", applicant: "welcome", staff: "notice" };

/* Every option and its choices, in the order the editor shows them. */
export const LOOK_OPTIONS = {
  band: ["primary", "accent", "success", "soft"],
  foot: ["accent", "primary", "success", "soft", "none"],
  motion: ["lap", "still"],
  place: ["band", "body"],
  headline: ["large", "medium", "small"],
  align: ["center", "left"],
  flourish: ["hearts", "dots", "none"],
  cards: ["tinted", "outlined"],
  logo: ["large", "small"],
};
export const KICKER_MAX = 40;

export const LOOK_DEFAULTS = {
  waves: { band: "primary", foot: "accent", motion: "lap", place: "band", headline: "large", align: "center", flourish: "hearts", cards: "tinted", logo: "large", kicker: "" },
  team: { band: "accent", foot: "primary", motion: "lap", place: "band", headline: "medium", align: "left", flourish: "none", cards: "outlined", logo: "large", kicker: "Student Supporters" },
  welcome: { band: "success", foot: "accent", motion: "lap", place: "band", headline: "large", align: "center", flourish: "dots", cards: "tinted", logo: "large", kicker: "" },
  notice: { band: "soft", foot: "none", motion: "still", place: "band", headline: "small", align: "left", flourish: "none", cards: "outlined", logo: "small", kicker: "Coordinator Notice" },
  letter: { band: "soft", foot: "soft", motion: "still", place: "body", headline: "medium", align: "center", flourish: "none", cards: "tinted", logo: "large", kicker: "" },
};

/* The format an email is drawn in: its own pick, else its audience's. */
export function lookOf(tpl) {
  if (tpl && LOOKS.includes(tpl.look)) return tpl.look;
  return AUDIENCE_LOOK[tpl && tpl.audience] || "letter";
}

const cleanKicker = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

/* One format's settings: its defaults with whatever valid choices the editors made. */
export function lookSettings(id, looks) {
  const base = LOOK_DEFAULTS[LOOKS.includes(id) ? id : "letter"];
  const mine = (looks && typeof looks === "object" && looks[id] && typeof looks[id] === "object") ? looks[id] : {};
  const out = { id: LOOKS.includes(id) ? id : "letter", ...base };
  for (const [k, choices] of Object.entries(LOOK_OPTIONS)) if (choices.includes(mine[k])) out[k] = mine[k];
  if (typeof mine.kicker === "string" && !validKickerProblem(mine.kicker)) out.kicker = cleanKicker(mine.kicker);
  return out;
}

function validKickerProblem(v) {
  if (typeof v !== "string") return "must be text";
  if (v.length > KICKER_MAX) return `longer than ${KICKER_MAX} characters`;
  if (/[\r\n<>]|\{\{/.test(v)) return "plain text on one line, without {{ }}";
  return "";
}

/* What publishing refuses in the email scope's `looks`. Each problem carries a plain
 * `message` for the person fixing it (the owner, 22 November 2026), like the template
 * checks in render-email.mjs. */
export function validateLooks(looks) {
  const problems = [];
  if (looks === undefined || looks === null) return problems;
  if (typeof looks !== "object" || Array.isArray(looks)) return [{ key: "email.looks", code: "content.invalid", detail: "must be an object",
    message: "The email formats' settings aren't in the shape the editor expects. Reload the editor and try again." }];
  for (const [id, o] of Object.entries(looks)) {
    if (!LOOKS.includes(id)) continue;   // a format that doesn't exist: a stray entry, dropped with a warning by cleanLooks on the publish path
    const fname = id.charAt(0).toUpperCase() + id.slice(1);
    if (!o || typeof o !== "object" || Array.isArray(o)) { problems.push({ key: `email.looks.${id}`, code: "content.invalid", detail: "must be an object",
      message: `The ${fname} format's settings aren't in the shape the editor expects. Reload the editor and try again.` }); continue; }
    for (const [k, v] of Object.entries(o)) {
      if (k === "kicker") { const p = validKickerProblem(v); if (p) problems.push({ key: `email.looks.${id}.kicker`, code: "content.invalid", detail: p,
        message: `The ${fname} format's top line ${p === "must be text" ? "has to be text" : p.startsWith("longer") ? `is ${p}` : "has to be plain text on one line, without {{ }} placeholders"}. Fix it, then publish again.` }); continue; }
      if (!LOOK_OPTIONS[k]) continue;   // a setting that doesn't exist: a stray, dropped with a warning by cleanLooks on the publish path
      if (!LOOK_OPTIONS[k].includes(v)) problems.push({ key: `email.looks.${id}.${k}`, code: "content.invalid", detail: `must be one of ${LOOK_OPTIONS[k].join(", ")}`,
        message: `The ${fname} format's "${k}" setting has to be one of: ${LOOK_OPTIONS[k].join(", ")}. Pick one, then publish again.` });
    }
  }
  return problems;
}

/* Stray format settings (the owner, 24 November 2026; the same rule as the forms'
 * cleanFormDefinition): settings for a format that doesn't exist, and settings a format
 * doesn't have, can never take effect — lookSettings reads only the formats and options
 * that exist — so they must never stop a publish. Publishing drops each one and warns,
 * naming it. A real option with a bad value still refuses (validateLooks above).
 * Returns { looks, warnings }; `looks` is a cleaned copy. */
export function cleanLooks(looks) {
  const warnings = [];
  if (!looks || typeof looks !== "object" || Array.isArray(looks)) return { looks, warnings };
  const out = JSON.parse(JSON.stringify(looks));
  for (const [id, o] of Object.entries(out)) {
    if (!LOOKS.includes(id)) {
      warnings.push({ key: `email.looks.${id}`, code: "content.warning", warning: true, detail: "unknown format",
        message: `There's a setting here for an email format that doesn't exist ("${id}"). It was removed.` });
      delete out[id];
      continue;
    }
    if (!o || typeof o !== "object" || Array.isArray(o)) continue;
    const fname = id.charAt(0).toUpperCase() + id.slice(1);
    for (const k of Object.keys(o)) if (k !== "kicker" && !LOOK_OPTIONS[k]) {
      warnings.push({ key: `email.looks.${id}.${k}`, code: "content.warning", warning: true, detail: "unknown option",
        message: `The ${fname} format had a setting that doesn't exist ("${k}"). It was removed.` });
      delete o[k];
    }
  }
  return { looks: out, warnings };
}
