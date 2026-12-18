/* Email rendering — one function, two outputs (HTML and plain text) from the same template, theme
 * and data, used by the server at send time and by the editor for previews.
 *
 * HTML is table-based with inline styles (what Gmail, Outlook and Apple Mail all honour), 600px max,
 * real text rather than text-in-images, alt text on every image, and links that are visible as
 * buttons or underlined text. No per-recipient link decoration; the one picture that counts opens is added when the
 * mail is handed to the sender, never here (netlify/lib/mail/opens.mjs).
 *
 * Every email is drawn in one of five formats (email-looks.mjs): its audience's, or the one an editor picked for it.
 * Each has a pastel band at the top whose lower edge is the website's waves (email-waves.mjs), lapping for a few
 * seconds or still; the logo and, in most, the first heading on the band; cards tinted or outlined; the footer on a
 * second band under still waves, or under a hairline. The Heartfelt format, the final response's, puts the
 * responses on tinted cards, each with its label on a coloured tab.
 */

import { TEMPLATES, LINK_VARS, DATA_BLOCKS, BLOCK_TYPES, EMAIL_SHARED, EMAIL_SHARED_LIMITS, CUSTOM_TEMPLATE_VARS, CUSTOM_BLOCK_TYPES, isCustomTemplateKey } from "./email-templates.mjs";
import { escapeHtml, fill, fillInert, settleHtml, toText, blocks as mdBlocks, safeHref, plainAddress, placeholdersIn, linksIn } from "./markup.mjs";
import { resolveTokens, contrast } from "./theme.mjs";
import { mix, waveColours, waveName, waveDataUri, waveUrl } from "./email-waves.mjs";
import { LOOKS, lookOf, lookSettings, validateLooks, cleanLooks } from "./email-looks.mjs";
import { validationWords } from "./registry.mjs";

export { validateLooks };

const FONT = "Arial, Helvetica, sans-serif";

/* A custom template's stored definition shaped as a template (email-templates.mjs › CUSTOM
 * TEMPLATES): the definition an admin saved in the published email content, with the fixed
 * variable list a from-scratch send supplies. Returns null when the stored entry is not a
 * custom definition. */
export function customBase(key, stored) {
  if (!isCustomTemplateKey(key) || !stored || stored.custom !== true) return null;
  return { label: typeof stored.label === "string" && stored.label.trim() ? stored.label : key, description: typeof stored.description === "string" ? stored.description : "",
    audience: typeof stored.audience === "string" ? stored.audience : "supporter", automatic: false, custom: true,
    variables: [...CUSTOM_TEMPLATE_VARS], required: [], requiredBlocks: [],
    subject: stored.subject || "", preheader: stored.preheader || "", blocks: Array.isArray(stored.blocks) ? stored.blocks : [], footer: stored.footer || "" };
}

/* The template a key names: a shipped one, or a custom definition stored in the email
 * content being read. Null when the key names neither. */
export function baseTemplate(key, emailData) {
  if (TEMPLATES[key]) return TEMPLATES[key];
  return customBase(key, emailData && emailData.templates && emailData.templates[key]);
}

/* Effective template = default overlaid with an edited version (whole-template replacement). */
export function effectiveTemplate(key, emailData) {
  const base = baseTemplate(key, emailData);
  if (!base) throw new Error(`unknown email template ${key}`);
  const edited = emailData && emailData.templates && emailData.templates[key];
  if (!edited) return base;
  return { ...base, subject: edited.subject ?? base.subject, preheader: edited.preheader ?? base.preheader,
    blocks: Array.isArray(edited.blocks) ? edited.blocks : base.blocks, footer: edited.footer ?? base.footer,
    textOverride: typeof edited.textOverride === "string" ? edited.textOverride : "",
    look: LOOKS.includes(edited.look) ? edited.look : base.look };
}

/* The shared text (the ID's label, the logo's description), edited or the default. */
export function sharedText(emailData) {
  const s = (emailData && emailData.shared) || {};
  const out = {};
  for (const k of Object.keys(EMAIL_SHARED)) out[k] = typeof s[k] === "string" && s[k].trim() ? s[k].trim() : EMAIL_SHARED[k];
  return out;
}
/* Every problem also carries a `message`: the same refusal in plain words for the person
 * fixing it — the item named as the editor names it, what is wrong, and what to do (the
 * owner, 22 November 2026). The editors show the message; key, code and detail stay for
 * the code that reads them. The messages themselves are website text (the editor.validate.*
 * registry keys, resolved by registry.mjs › validationWords): the callers that hold the
 * content under validation pass their own resolver; the default reads the registry's
 * starting words. */
const varWords = (v) => String(v).replace(/_/g, " ");
const aVar = (v) => `${/^[aeiou]/i.test(varWords(v)) ? "an" : "a"} ${varWords(v)}`;

const SHARED_NAME_KEYS = { idLabel: "editor.validate.sharedName.idLabel", logoAlt: "editor.validate.sharedName.logoAlt" };

export function validateShared(shared, words = validationWords(null)) {
  const problems = [];
  if (shared === undefined || shared === null) return problems;
  if (typeof shared !== "object" || Array.isArray(shared)) return [{ key: "email.shared", code: "content.invalid", detail: "must be an object",
    message: words("editor.validate.sharedShape") }];
  for (const [k, v] of Object.entries(shared)) {
    if (!(k in EMAIL_SHARED)) continue;   // a text for a field that doesn't exist: a stray, dropped with a warning by cleanEmailData on the publish path
    const name = words(SHARED_NAME_KEYS[k] || "editor.validate.sharedName.other");
    const s = String(v ?? "");
    if (typeof v !== "string" || !s.trim()) problems.push({ key: `email.shared.${k}`, code: "content.invalid", detail: words("editor.validate.detail.sharedEmpty"),
      message: words("editor.validate.sharedEmpty", { name }) });
    else if (s.length > EMAIL_SHARED_LIMITS[k]) problems.push({ key: `email.shared.${k}`, code: "content.invalid", detail: `longer than ${EMAIL_SHARED_LIMITS[k]} characters`,
      message: words("editor.validate.sharedTooLong", { name, max: EMAIL_SHARED_LIMITS[k] }) });
    else if (/[\r\n<>]|\{\{/.test(s)) problems.push({ key: `email.shared.${k}`, code: "content.invalid", detail: "plain text on one line, without {{ }}",
      message: words("editor.validate.sharedPlain", { name }) });
  }
  return problems;
}

/* What publishing refuses: lost required variables/sections, unknown variables, unsafe links.
 * `emailData` lets a custom template (stored in that data) be checked against its own
 * definition; without it only shipped templates resolve. */
export function validateTemplate(key, tpl, emailData, words = validationWords(null)) {
  const base = emailData ? baseTemplate(key, emailData) : TEMPLATES[key];
  const problems = [];
  const p = (code, detail, message) => problems.push({ key: `email.${key}`, code, detail, message });
  if (!base) return [{ key, code: "content.invalid", detail: words("editor.validate.detail.unknownTemplate"),
    message: words("editor.validate.unknownTemplate", { key }) }];
  const name = base.label;
  const allowed = new Set([...base.variables, "n"]);
  const used = new Set();
  const types = [];
  const texts = [tpl.subject, tpl.preheader, tpl.footer, tpl.textOverride || ""];
  if (!String(tpl.subject || "").trim()) p("content.invalid", words("editor.validate.detail.subjectEmpty"),
    words("editor.validate.subjectEmpty", { name }));
  /* A format that doesn't exist is not a refusal: the email is drawn in its base format
   * anyway (effectiveTemplate), and cleanEmailData drops the setting with a warning on
   * the publish path (the owner, 24 November 2026). */
  if (String(tpl.subject || "").length > 160) p("content.invalid", words("editor.validate.detail.subjectTooLong"),
    words("editor.validate.subjectTooLong", { name }));
  for (const b of tpl.blocks || []) {
    if (!BLOCK_TYPES.includes(b.type)) { p("content.invalid", `unknown section type ${b.type}`,
      words("editor.validate.unknownBlockType", { name, type: b.type })); continue; }
    if (base.custom && !CUSTOM_BLOCK_TYPES.includes(b.type)) { p("content.invalid", `section type ${b.type} is not available in a custom email`,
      words("editor.validate.customBlockType", { name, type: b.type })); continue; }
    types.push(b.type);
    for (const f of ["text", "label", "heading", "linkLabel", "alt"]) if (typeof b[f] === "string") texts.push(b[f]);
    if (b.type === "button") {
      const m = /^\{\{\s*([a-z_]+)\s*\}\}$/.exec(String(b.href || ""));
      if (m) { if (!LINK_VARS.includes(m[1]) || !allowed.has(m[1])) p("content.missing_variable", `button link ${b.href} is not available in this template`,
        words("editor.validate.buttonVarUnavailable", { name, href: `{{${m[1]}}}`, article: aVar(m[1]) })); else used.add(m[1]); }
      else if (!safeHref(b.href) || !/^https:/.test(b.href)) p("content.unsafe_link", String(b.href || ""),
        words("editor.validate.buttonUnsafeLink", { name, href: b.href || "" }));
    }
    if (b.type === "image") {
      if (!/^\/(assets\/img\/[a-z0-9._-]+|api\/public\/asset\/[a-f0-9]{64})$/i.test(String(b.src || ""))) p("content.image_invalid", String(b.src || ""),
        words("editor.validate.emailImageInvalid", { name }));
      if (typeof b.alt !== "string") p("content.alt_required", "image needs a description or an empty one if decorative",
        words("editor.validate.emailImageAlt", { name }));
    }
  }
  for (const t of texts) {
    for (const v of placeholdersIn(t)) { if (!allowed.has(v)) p("content.missing_variable", `{{${v}}} is not available in this template`,
      words("editor.validate.varUnavailable", { name, token: `{{${v}}}`, article: aVar(v) })); used.add(v); }
    for (const l of linksIn(t)) {
      const m = /^\{\{\s*([a-z_]+)\s*\}\}$/.exec(l.href);
      if (m && LINK_VARS.includes(m[1]) && allowed.has(m[1])) continue;
      if (!safeHref(l.href)) p("content.unsafe_link", l.href,
        words("editor.validate.emailUnsafeLink", { name, href: l.href }));
    }
    if (/<\s*\/?\s*[a-z]/i.test(String(t || ""))) p("content.invalid", "HTML tags are not allowed",
      words("editor.validate.emailHtmlTags", { name }));
  }
  /* A template's variables are optional (the owner, 17 November 2026): removing one - the SPILL
     ID included - is the editor's choice and is never a problem. The data sections below stay
     required: they carry records, not placeholders. */
  for (const b of base.requiredBlocks) if (!types.includes(b)) p("content.missing_variable", `required section “${b}” is missing`,
    words("editor.validate.requiredBlockMissing", { name, block: b }));
  for (const d of DATA_BLOCKS) if (types.filter((t) => t === d).length > 1) p("content.invalid", `section “${d}” appears more than once`,
    words("editor.validate.blockDuplicated", { name, block: d }));
  return problems;
}

/* Stray email settings (the owner, 24 November 2026; the same rule as the forms'
 * cleanFormDefinition): a shared text for a field that doesn't exist, and an email set
 * to a format that doesn't exist, can never take effect — the shared texts are read by
 * field name only, and a template with an unknown format is drawn in its base format —
 * so they must never stop a publish. Publishing drops each one and warns, naming it.
 * (The formats' own stray settings are cleanLooks', in email-looks.mjs.) Everything a
 * person wrote in a template that exists is untouched. Returns { data, warnings };
 * `data` is a cleaned copy — the input is never mutated. */
export function cleanEmailData(data, words = validationWords(null)) {
  const warnings = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) return { data, warnings };
  const out = JSON.parse(JSON.stringify(data));
  if (out.shared && typeof out.shared === "object" && !Array.isArray(out.shared)) {
    for (const k of Object.keys(out.shared)) if (!(k in EMAIL_SHARED)) {
      warnings.push({ key: `email.shared.${k}`, code: "content.warning", warning: true, detail: "unknown field",
        message: words("editor.validate.unknownSharedField", { key: k }) });
      delete out.shared[k];
    }
  }
  for (const [k, tpl] of Object.entries(out.templates || {})) {
    if (tpl && typeof tpl === "object" && tpl.look !== undefined && tpl.look !== null && tpl.look !== "" && !LOOKS.includes(tpl.look)) {
      const base = TEMPLATES[k] || customBase(k, tpl);
      warnings.push({ key: `email.${k}`, code: "content.warning", warning: true, detail: `unknown format ${tpl.look}`,
        message: words("editor.validate.unknownFormat", { name: base ? base.label : k, format: tpl.look }) });
      delete tpl.look;
    }
  }
  if (out.looks !== undefined) { const c = cleanLooks(out.looks); out.looks = c.looks; warnings.push(...c.warnings); }
  return { data: out, warnings };
}

/* ---------- HTML pieces ---------- */

function styles(t) {
  return {
    bg: t["color.background"], card: t["color.surface"], ink: t["color.ink"], muted: t["color.muted"],
    link: t["color.link"], primary: t["color.primary"], btnText: t["color.buttonText"], accent: t["color.accent"],
    danger: t["color.danger"], border: `${t["border.width"]}px solid ${t["color.ink"]}`,
    radius: t["radius.card"], btnRadius: Math.min(t["radius.button"], 28), size: Math.max(16, t["size.base"] - 1),
    borderWidth: Number(t["border.width"]) || 3, panel: t["color.panel"], success: t["color.success"],
  };
}

/* A band's colour: a light wash of the theme's colour over the panel colour (soft: just a whisper of the primary), kept
 * gentle so the message between the bands is what the eye goes to (the owner, 16 October 2026: "The colors should be
 * more subtle, the top and bottom overshadow the middle messgae which is the most important"). The footer's band is
 * lighter again (scale). If the text on a band would not read (4.5:1 for the ink and the muted footer text), it is
 * lightened until it does, whatever the theme. */
const BAND_SHARE = { primary: 0.3, accent: 0.28, success: 0.2, soft: 0.08 };
export function bandColour(s, name, scale = 1) {
  const base = name === "soft" ? s.primary : s[name] || s.primary;
  let p = (BAND_SHARE[name] ?? 0.3) * scale;
  let c = mix(base, s.panel, p);
  const reads = (x) => [s.ink, s.muted].filter(Boolean).every((fg) => contrast(fg, x) >= 4.5);
  while (p > 0.04 && !reads(c)) { p -= 0.04; c = mix(base, s.panel, p); }
  return c;
}

/* A format's colours: the top band, the footer's (or none), their waves, and the response cards' tabs and tints. Every
 * text on them is a pair the Theme editor already checks (theme.mjs › CONTRAST_PAIRS) or one bandColour makes sure of. */
export function lookColours(s, L) {
  const top = bandColour(s, L.band);
  const foot = L.foot === "none" ? null : bandColour(s, L.foot, 0.6);
  const tabs = [{ bg: s.primary, fg: s.btnText }, { bg: s.accent, fg: s.ink }, { bg: s.primary, fg: s.btnText }];
  const own = L.band === "soft" ? s.primary : s[L.band] || s.primary;
  return { top, foot, topWave: waveColours(top, s.card), footWave: foot ? waveColours(foot, s.card) : null,
    tabs: tabs.map((x) => ({ ...x, tint: mix(x.bg, s.card, 0.16) })),
    edge: mix(own, s.ink, 0.7), cardHead: readableOn(own, s.ink, [mix(own, s.card, 0.1), s.bg, s.card]), cardTint: mix(own, s.card, 0.1) };
}

/* A colour deepened toward the ink until text in it reads (4.5:1) on every one of the backgrounds it may sit on. */
function readableOn(colour, ink, bgs) {
  let p = 1, c = colour;
  while (p > 0 && bgs.some((bg) => contrast(c, bg) < 4.5)) { p -= 0.05; c = mix(colour, ink, Math.max(0, p)); }
  return c;
}
/* The Heartfelt format's colours as it comes (the final response's). */
export const waveLook = (s) => lookColours(s, lookSettings("waves"));

function mdHtml(text, vars, s) {
  const filled = fillInert(text, vars);   // a value (an applicant's name) is words, never a link or bold
  const linkStyle = ` style="color:${s.link};text-decoration:underline"`;
  const inlineFmt = (escaped) => escaped
    .replace(/\[([^\]]{1,200})\]\(([^)\s]{1,2000})\)/g, (m, label, href) => {
      const ok = safeHref(href.replace(/&amp;/g, "&"));
      return ok ? `<a href="${escapeHtml(ok)}"${linkStyle}>${label}</a>` : label;
    })
    .replace(/\*\*([^*]{1,500})\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]{1,500})\*(?!\*)/g, "$1<em>$2</em>");
  const p = `margin:0 0 16px 0;font-family:${FONT};font-size:${s.size}px;line-height:1.55;color:${s.ink}`;
  return mdBlocks(filled).map((b) => {
    if (b.type === "p") return `<p style="${p}">${b.lines.map((l) => inlineFmt(escapeHtml(l))).join("<br>")}</p>`;
    const tag = b.type;
    return `<${tag} style="${p};padding-left:22px">${b.lines.map((l) => `<li style="margin:0 0 6px 0">${inlineFmt(escapeHtml(l))}</li>`).join("")}</${tag}>`;
  }).map(settleHtml).join("");
}

/* Plain user text (responses, the SPILL, feedback): escaped, paragraphs preserved, no markup. */
function plainHtml(text, s) {
  const p = `margin:0 0 14px 0;font-family:${FONT};font-size:${s.size}px;line-height:1.6;color:${s.ink}`;
  return String(text || "").replace(/\r\n?/g, "\n").split(/\n{2,}/).map((para) => para.trim()).filter(Boolean)
    .map((para) => `<p style="${p}">${escapeHtml(para).replace(/\n/g, "<br>")}</p>`).join("");
}

/* Centred in every email (the owner, 16 October 2026: "On all of the emails center the button"): align for Outlook,
 * auto margins for everything else. */
function button(label, href, s) {
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 22px auto"><tr><td align="center" bgcolor="${s.primary}" style="border-radius:${s.btnRadius}px;background:${s.primary};border:${s.border}">` +
    `<a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:${s.size}px;font-weight:bold;color:${s.btnText};text-decoration:none;border-radius:${s.btnRadius}px">${escapeHtml(label)}</a></td></tr></table>`;
}

/* A card: tinted (on the page's colour) or outlined (a faint wash of the format's colour inside a line of it), as the
 * format says (s.cards); the SPILL, the scenario and the feedback stand out by it (the owner, 16 October 2026: "Try to
 * ahve this be more claled out more, either an outline, or a colored text, or both"). */
function card(inner, s, bg) {
  const outlined = s.cards === "outlined";
  const fill = outlined ? s.cardTint || s.card : bg || s.bg;
  const line = outlined ? `;border:2px solid ${s.edge || s.ink}` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;border-collapse:separate"><tr><td bgcolor="${fill}" style="background:${fill};border-radius:${s.radius}px;padding:18px 20px${line}">${inner}</td></tr></table>`;
}

/* A highlighted note: a soft tint inside a dotted line (the owner, 16 October 2026: "Have the attention call
 * out/highlighted note have a dotted line around the text box"). */
function callout(inner, s, tone) {
  const fill = tone === "alert" ? mix(s.accent, s.card, 0.14) : s.bg;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px 0;border-collapse:separate"><tr><td bgcolor="${fill}" style="background:${fill};border:2px dotted ${s.ink};border-radius:${Math.max(12, s.radius)}px;padding:16px 20px 2px 20px">${inner}</td></tr></table>`;
}

/* A response: its label on a coloured tab, the words on a tint of the same colour, or inside a line of it (outlined). */
function responseCard(label, body, s, tab) {
  const pill = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0"><tr><td bgcolor="${tab.bg}" style="background:${tab.bg};border-radius:999px;padding:5px 14px;font-family:${FONT};font-size:${s.size - 2}px;font-weight:bold;letter-spacing:0.02em;color:${tab.fg}">${escapeHtml(label)}</td></tr></table>`;
  const outlined = s.cards === "outlined";
  const fill = outlined ? s.card : tab.tint;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;border-collapse:separate"><tr><td bgcolor="${fill}" style="background:${fill};border-radius:${Math.max(14, s.radius)}px;padding:18px 22px 6px 22px${outlined ? `;border:2px solid ${tab.bg}` : ""}">${pill}${plainHtml(body, s)}</td></tr></table>`;
}

function resourceHtml(r, s, linkLabel, origin) {
  const d = r.snapshot || r;
  const line = (label, value) => value ? `<p style="margin:0 0 6px 0;font-family:${FONT};font-size:${s.size - 1}px;line-height:1.5;color:${s.ink}"><strong>${escapeHtml(label)}:</strong> ${value}</p>` : "";
  const href = safeHref((d.action && d.action.url) || d.url || "");
  const contact = [];
  if (d.contact && d.contact.phone) contact.push(`<a href="tel:${escapeHtml(String(d.contact.phone).replace(/[^0-9+]/g, ""))}" style="color:${s.link}">${escapeHtml(d.contact.phone)}</a>`);
  const email = plainAddress(d.contact && d.contact.email);
  if (email) contact.push(`<a href="mailto:${escapeHtml(email)}" style="color:${s.link}">${escapeHtml(email)}</a>`);
  if (d.contact && d.contact.text) contact.push(escapeHtml(d.contact.text));
  let inner = `<p style="margin:0 0 6px 0;font-family:${FONT};font-size:${s.size + 1}px;font-weight:bold;color:${s.ink}">${escapeHtml(d.name || "")}</p>`;
  if (d.summary) inner += `<p style="margin:0 0 8px 0;font-family:${FONT};font-size:${s.size - 1}px;line-height:1.5;color:${s.ink}">${escapeHtml(d.summary)}</p>`;
  inner += line("Good for", escapeHtml(d.bestFor || ""));
  inner += line("Next step", escapeHtml(d.nextStep || ""));
  inner += line("Contact", contact.join(" · "));
  inner += line("Hours", escapeHtml(d.hours || ""));
  inner += line("Cost", escapeHtml((d.cost && (d.cost.note || d.cost.code)) || ""));
  if (r.note) inner += `<p style="margin:8px 0 6px 0;font-family:${FONT};font-size:${s.size - 1}px;line-height:1.5;color:${s.muted};font-style:italic">${escapeHtml(r.note)}</p>`;
  if (href) inner += `<p style="margin:10px 0 0 0;font-family:${FONT};font-size:${s.size - 1}px"><a href="${escapeHtml(href)}" style="color:${s.link};font-weight:bold">${escapeHtml(linkLabel || "Visit")} ${escapeHtml(d.name || "")} →</a></p>`;
  return card(inner, s);
}

/* The card every format draws (see the top of this file). Its waves are pictures named by their colours
 * (email-waves.mjs): attached inline when the logo is (cid:), carried inside the page in a portal preview (data:), and
 * from the site's address, as the logo is, for a sender that doesn't attach pictures.
 * The headline on the band sits close under the logo, with the label over it and the flourish under it, so the band
 * is the logo, the words and the wave, without a gap (the owner, 16 October 2026: "Try to have the Final response
 * headline be more stylized, righ tnow there is too much awkard space"). */
const HEADLINE = { large: 15, medium: 9, small: 4 };
function headline(L, s, text, { tag = "h1", top = 6 } = {}) {
  return `<${tag} style="margin:${top}px 0 0 0;font-family:${FONT};font-size:${s.size + HEADLINE[L.headline]}px;line-height:1.15;font-weight:bold;letter-spacing:-0.01em;color:${s.ink}">${escapeHtml(text)}</${tag}>`;
}
function kickerHtml(L, s) {
  return L.kicker ? `<p style="margin:12px 0 0 0;font-family:${FONT};font-size:${s.size - 1}px;line-height:1.3;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:${s.ink}">${escapeHtml(L.kicker)}</p>` : "";
}
function flourishHtml(L, s) {
  if (L.flourish === "none") return "";
  const hearts = L.flourish === "hearts";
  const colour = mix(hearts ? s.accent : s.primary, s.ink, 0.55);
  return `<p aria-hidden="true" style="margin:8px 0 0 0;padding-left:${hearts ? 8 : 7}px;font-family:${FONT};font-size:${hearts ? 15 : 10}px;line-height:1;letter-spacing:${hearts ? 8 : 7}px;color:${colour}">${hearts ? "&#9829;&#9829;&#9829;" : "&#9679;&#9679;&#9679;"}</p>`;
}

function lookCard({ s, L, C, hero, logoUrl, logoAlt, body, footerText, ref, origin }) {
  const inner = 600 - 2 * s.borderWidth, r = Math.max(12, s.radius), ri = Math.max(0, r - s.borderWidth);
  const mode = logoUrl.startsWith("cid:") ? "cid" : logoUrl.startsWith("data:") ? "data" : "";
  const wave = (kind, colours) => {
    const name = waveName(kind, colours);
    const src = mode === "cid" ? `cid:${name}` : mode === "data" ? waveDataUri(name) : waveUrl(origin, name);
    return src ? `<tr><td style="padding:0;line-height:0;font-size:0;background:${s.card}"><img src="${escapeHtml(src)}" width="${inner}" alt="" style="display:block;width:100%;max-width:${inner}px;height:auto;border:0"></td></tr>` : "";
  };
  const al = L.align === "left" ? "left" : "center";
  // The logo is a 320px picture; drawn smaller than this it looked lost on the band (the owner, 16 October 2026). The
  // picture is cut close around the drawing, so the headline sits just under it (the owner, 17 October 2026: "I don't
  // like how much space there is between the logo and the headline").
  const logoW = L.logo === "small" ? 150 : 180;
  const words = (hero ? kickerHtml(L, s) + headline(L, s, hero, { top: L.kicker ? 4 : 10 }) + flourishHtml(L, s) : kickerHtml(L, s));
  const footer = `${escapeHtml(footerText)}${ref ? `<br>${escapeHtml(ref)}` : ""}`;
  const foot = C.foot
    ? `${wave("b", C.footWave)}
<tr><td align="center" bgcolor="${C.foot}" style="background:${C.foot};border-radius:0 0 ${ri}px ${ri}px;padding:4px 28px 22px 28px;font-family:${FONT};font-size:13px;line-height:1.5;color:${s.muted};text-align:center">${footer}</td></tr>`
    : `<tr><td align="${al}" style="padding:14px 28px 20px 28px;border-top:1px solid ${mix(s.ink, s.card, 0.15)};font-family:${FONT};font-size:13px;line-height:1.5;color:${s.muted};text-align:${al}">${footer}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${s.card};border:${s.border};border-radius:${r}px;border-collapse:separate">
<tr><td align="${al}" bgcolor="${C.top}" style="background:${C.top};border-radius:${ri}px ${ri}px 0 0;padding:${L.logo === "small" ? 24 : 30}px 28px ${words ? 4 : 8}px 28px;text-align:${al}"><img src="${escapeHtml(logoUrl)}" width="${logoW}" alt="${escapeHtml(logoAlt)}" style="display:block;width:${logoW}px;max-width:60%;height:auto;border:0;margin:${al === "center" ? "0 auto" : "0"}">${words}</td></tr>
${wave(L.motion === "still" ? "s" : "t", C.topWave)}
<tr><td style="padding:8px 28px 12px 28px">
${body}
</td></tr>
${foot}
</table>`;
}

/* ---------- the renderer ---------- */

/* The logo at the top of every email, a file on the site. A sent email shows it from there (origin +
 * path) unless the transport attaches it inline; a preview in the portal carries it inside the page
 * (netlify/lib/mail/logo.mjs), so it shows wherever SPILL is opened and whatever the domain serves. */
export const EMAIL_LOGO_PATH = "/assets/img/logo-email-320.png";

/**
 * @param templateKey  key in TEMPLATES
 * @param emailData    published email scope data ({templates:{...}})
 * @param themeData    published theme scope data
 * @param vars         scalar variables (strings), already formatted for display
 * @param data         structured data: { message, intro, feedback, responses:[{body}], resources:[...], note }
 * @param origin       absolute site origin for images and same-site links
 * @param logoSrc      where the logo comes from: a path on the site (EMAIL_LOGO_PATH by default, made
 *                     absolute with origin), "cid:…" for an image the transport attaches inline, or a
 *                     data:image URI for a preview shown inside the portal
 */
export function renderEmail({ templateKey, emailData, themeData, vars = {}, data = {}, origin = "https://badgerspill.org", logoSrc }) {
  const tpl = effectiveTemplate(templateKey, emailData);
  const t = resolveTokens(themeData, "email");
  const s = styles(t);
  const v = { ...vars };
  const subject = fill(tpl.subject, v).replace(/[\r\n]+/g, " ").replace(/\{\{\s*[a-z_]+\s*\}\}/gi, "").trim();
  const preheader = fill(tpl.preheader || "", v).replace(/\{\{\s*[a-z_]+\s*\}\}/gi, "").trim();
  const abs = (src) => (/^https:\/\//.test(src) ? src : origin.replace(/\/$/, "") + src);

  const L = lookSettings(lookOf(tpl), emailData && emailData.looks);
  const C = lookColours(s, L);
  Object.assign(s, { cards: L.cards, edge: C.edge, cardHead: C.cardHead, cardTint: C.cardTint });
  let hero = "";   // a first heading goes on the band, under the logo, when the format puts it there
  const html = [];
  const text = [];
  for (const [i, b] of tpl.blocks.entries()) {
    switch (b.type) {
      case "heading": {
        const h = fill(b.text, v);
        if (i === 0 && L.place === "band") hero = h;
        else if (i === 0) html.push(headline(L, s, h, { top: 8 }).replace(/margin:8px 0 0 0/, "margin:8px 0 16px 0"));
        else html.push(`<h2 style="margin:26px 0 12px 0;font-family:${FONT};font-size:${s.size + 5}px;line-height:1.3;color:${s.ink}">${escapeHtml(h)}</h2>`);
        text.push(h.toUpperCase());
        break;
      }
      case "paragraph":
        html.push(mdHtml(b.text, v, s));
        text.push(toText(b.text, v));
        break;
      case "callout": {
        html.push(callout(mdHtml(b.text, v, s), s, b.tone));
        text.push(toText(b.text, v));
        break;
      }
      case "button": {
        const href = fill(b.href, v);
        const ok = safeHref(href) || (href.startsWith("/") ? abs(href) : "");
        if (ok) { html.push(button(fill(b.label, v), ok.startsWith("/") ? abs(ok) : ok, s)); text.push(`${fill(b.label, v)}: ${ok.startsWith("/") ? abs(ok) : ok}`); }
        break;
      }
      case "divider":
        html.push(`<hr style="border:0;border-top:2px solid ${s.accent};margin:8px 0 20px 0">`);
        text.push("—");
        break;
      case "image":
        html.push(`<img src="${escapeHtml(abs(b.src))}" alt="${escapeHtml(b.alt || "")}" width="${Number(b.width) || 240}" style="display:block;max-width:100%;height:auto;margin:0 0 16px 0;border:0">`);
        if (b.alt) text.push(`[${b.alt}]`);
        break;
      case "message":
      case "intro":
      case "feedback": {
        const body = String(data[b.type] || "");
        if (!body || (b.type === "intro" && !fill(body, v))) break;
        const heading = b.heading ? fill(b.heading, v) : "";
        const inner = (heading ? `<p style="margin:0 0 10px 0;font-family:${FONT};font-size:${s.size + 1}px;font-weight:bold;color:${b.type === "intro" ? s.ink : s.cardHead}">${escapeHtml(heading)}</p>` : "") +
          (b.type === "intro" ? mdHtml(body, v, s) : plainHtml(body, s));
        html.push(b.type === "intro" ? inner : card(inner, s));
        text.push((heading ? heading + "\n" : "") + (b.type === "intro" ? toText(body, v) : body.trim()));
        break;
      }
      case "responses": {
        (data.responses || []).forEach((r, i) => {
          const label = fill(b.label || "Response {{n}}", { ...v, n: String(i + 1) });
          html.push(responseCard(label, r.body, s, C.tabs[i % C.tabs.length]));
          text.push(`${label.toUpperCase()}\n${String(r.body || "").trim()}`);
        });
        break;
      }
      case "resources": {
        const list = data.resources || [];
        if (!list.length) break;
        const heading = fill(b.heading || "", v);
        html.push(`<p style="margin:10px 0 12px 0;font-family:${FONT};font-size:${s.size + 2}px;font-weight:bold;color:${s.ink}">${escapeHtml(heading)}</p>`);
        const lines = [heading.toUpperCase()];
        for (const r of list) {
          html.push(resourceHtml(r, s, b.linkLabel, origin));
          const d = r.snapshot || r;
          const href = safeHref((d.action && d.action.url) || d.url || "");
          lines.push([`• ${d.name}`, d.summary, d.nextStep ? `Next step: ${d.nextStep}` : "",
            d.contact && d.contact.phone ? `Phone: ${d.contact.phone}` : "", plainAddress(d.contact && d.contact.email) ? `Email: ${plainAddress(d.contact.email)}` : "",
            href ? `Link: ${href}` : "", r.note ? `Note: ${r.note}` : ""].filter(Boolean).join("\n  "));
        }
        text.push(lines.join("\n\n"));
        break;
      }
      default:
        break;
    }
  }

  const footerText = fill(tpl.footer || "", v);
  const shared = sharedText(emailData);
  /* The email's own ID always prints under the footer. A SPILL ID rides beside it, on the same line and in the
   * same style, when this template is one that carries a SPILL ID (the owner, 17 November 2026: the ID belongs
   * next to the email ID, not in the subject line). */
  const refParts = [];
  if (v.reference) refParts.push(`${shared.idLabel}: ${v.reference}`);
  if (v.spill_id && (tpl.variables || []).includes("spill_id")) refParts.push(`SPILL ID: ${v.spill_id}`);
  const ref = refParts.join(" · ");
  const logo = logoSrc || EMAIL_LOGO_PATH;
  const logoUrl = /^(cid:[a-z0-9-]+|data:image\/png;base64,[A-Za-z0-9+/=]+)$/.test(logo) ? logo : abs(logo);
  const box = lookCard({ s, L, C, hero, logoUrl, logoAlt: shared.logoAlt, body: html.join("\n"), footerText, ref, origin });
  const doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${s.bg}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${s.bg}">${escapeHtml(preheader)}&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${s.bg}"><tr><td align="center" style="padding:24px 12px">
${box}
</td></tr></table>
</body></html>`;

  const plain = (tpl.textOverride ? fill(tpl.textOverride, v) : text.filter(Boolean).join("\n\n")) +
    `\n\n--\n${footerText}${ref ? `\n${ref}` : ""}\n`;

  return { subject, preheader, html: doc, text: plain.replace(/\n{3,}/g, "\n\n") };
}
