/* Brand and theme tokens — shared by the website, the portal, the email renderer and the editor.
 *
 * The four supplied brand colours are the starting defaults. Editors change any token in the
 * Theme editor; a token can be overridden for one surface (home, portal, response, email) and
 * reset back to the inherited value. Contrast is checked before anything can be published.
 */

export const BRAND = Object.freeze({
  primary: "#7aaac6",   // supplied primary
  ink: "#2a374b",       // supplied dark text and contrast
  pink: "#e6a0ca",      // supplied pink accent
  cream: "#f2ebe1",     // supplied warm background
});

export const SURFACES = ["home", "portal", "response", "email"];

/* Each token: key, label, type, default, and (for colours) what it is used for. */
export const TOKENS = [
  { key: "color.primary", label: "Primary", type: "color", default: BRAND.primary },
  { key: "color.ink", label: "Text and outlines", type: "color", default: BRAND.ink },
  { key: "color.accent", label: "Pink accent", type: "color", default: BRAND.pink },
  { key: "color.background", label: "Page background", type: "color", default: BRAND.cream },
  { key: "color.surface", label: "Cards and message bubble", type: "color", default: "#ffffff" },
  { key: "color.muted", label: "Secondary text", type: "color", default: "#4a5568" },
  { key: "color.link", label: "Links", type: "color", default: "#1f5a80" },
  { key: "color.buttonText", label: "Button text", type: "color", default: BRAND.ink },
  { key: "color.focus", label: "Keyboard focus ring", type: "color", default: "#1f5a80" },
  { key: "color.danger", label: "Errors", type: "color", default: "#a1262b" },
  { key: "color.success", label: "Success", type: "color", default: "#256a46" },
  { key: "color.panel", label: "Panel background", type: "color", default: "#fffaf3" },
  { key: "font.title", label: "Title and heading font", type: "font", default: "Lazy Dog",
    options: ["Lazy Dog", "Atkinson Hyperlegible", "system-ui"] },
  { key: "font.body", label: "Body font", type: "font", default: "Atkinson Hyperlegible",
    options: ["Atkinson Hyperlegible", "system-ui", "Georgia"] },
  { key: "size.base", label: "Body text size (px)", type: "number", default: 18, min: 16, max: 22 },
  { key: "size.title", label: "Title size (rem)", type: "number", default: 3.6, min: 2.2, max: 6, step: 0.1 },
  { key: "size.heading", label: "Heading size (rem)", type: "number", default: 1.6, min: 1.1, max: 3, step: 0.1 },
  { key: "radius.bubble", label: "Message bubble corner radius (px)", type: "number", default: 36, min: 8, max: 64 },
  { key: "radius.card", label: "Card corner radius (px)", type: "number", default: 18, min: 0, max: 40 },
  { key: "radius.button", label: "Button corner radius (px)", type: "number", default: 999, min: 0, max: 999 },
  { key: "border.width", label: "Outline width (px)", type: "number", default: 3, min: 1, max: 6 },
  { key: "space.unit", label: "Spacing unit (px)", type: "number", default: 8, min: 4, max: 12 },
  { key: "layout.maxWidth", label: "Content width (px)", type: "number", default: 760, min: 560, max: 1100 },
];

export const TOKEN_KEYS = TOKENS.map((t) => t.key);
const BY_KEY = Object.fromEntries(TOKENS.map((t) => [t.key, t]));

/* Which pairs must stay readable, and how readable. Large = 3:1, body text = 4.5:1. */
export const CONTRAST_PAIRS = [
  { fg: "color.ink", bg: "color.background", min: 4.5, label: "Text on page background" },
  { fg: "color.ink", bg: "color.surface", min: 4.5, label: "Text in the message bubble and cards" },
  { fg: "color.muted", bg: "color.background", min: 4.5, label: "Secondary text on page background" },
  { fg: "color.muted", bg: "color.surface", min: 4.5, label: "Secondary text on cards" },
  { fg: "color.link", bg: "color.background", min: 4.5, label: "Links on page background" },
  { fg: "color.link", bg: "color.surface", min: 4.5, label: "Links on cards" },
  { fg: "color.buttonText", bg: "color.primary", min: 4.5, label: "Button text on primary buttons" },
  { fg: "color.ink", bg: "color.accent", min: 4.5, label: "Text on pink accents" },
  { fg: "color.danger", bg: "color.surface", min: 4.5, label: "Error text" },
  { fg: "color.success", bg: "color.surface", min: 4.5, label: "Success text" },
  { fg: "color.ink", bg: "color.panel", min: 4.5, label: "Text in homepage panels" },
  { fg: "color.focus", bg: "color.background", min: 3, label: "Focus ring against page background" },
  { fg: "color.ink", bg: "color.primary", min: 3, label: "Outlines against primary fills" },
];

export function defaultTokens() {
  return Object.fromEntries(TOKENS.map((t) => [t.key, t.default]));
}

/* data = { tokens: {key: value}, surfaces: { home: {key: value}, ... } } */
export function resolveTokens(data, surface) {
  const d = data || {};
  const base = { ...defaultTokens(), ...cleanTokens(d.tokens) };
  if (surface && d.surfaces && d.surfaces[surface]) Object.assign(base, cleanTokens(d.surfaces[surface]));
  return base;
}

export function cleanTokens(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const t = BY_KEY[k];
    if (!t) continue;
    if (t.type === "color" && /^#[0-9a-f]{6}$/i.test(String(v))) out[k] = String(v).toLowerCase();
    else if (t.type === "font" && t.options.includes(String(v))) out[k] = String(v);
    else if (t.type === "number" && Number.isFinite(Number(v))) out[k] = Math.min(t.max, Math.max(t.min, Number(v)));
  }
  return out;
}

/* WCAG 2.x relative luminance and contrast ratio. */
function channel(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
export function luminance(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex));
  if (!m) return 0;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/* Every pair below its minimum on any surface. Empty means publishable. */
export function contrastProblems(data) {
  const problems = [];
  for (const surface of [null, ...SURFACES]) {
    const t = resolveTokens(data, surface);
    for (const p of CONTRAST_PAIRS) {
      const ratio = contrast(t[p.fg], t[p.bg]);
      if (ratio < p.min) problems.push({ surface: surface || "all", pair: p.label, fg: t[p.fg], bg: t[p.bg],
        ratio: Math.round(ratio * 100) / 100, min: p.min });
    }
  }
  return problems;
}

const FONT_STACKS = {
  "Lazy Dog": "'Lazy Dog', 'Atkinson Hyperlegible', system-ui, sans-serif",
  "Atkinson Hyperlegible": "'Atkinson Hyperlegible', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  "system-ui": "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  "Georgia": "Georgia, 'Times New Roman', serif",
};
export function fontStack(name) {
  return FONT_STACKS[name] || FONT_STACKS["system-ui"];
}

/* CSS custom properties for one surface. The stylesheets read only these variables. */
export function cssVariables(data, surface) {
  const t = resolveTokens(data, surface);
  const lines = [
    `--c-primary:${t["color.primary"]}`, `--c-ink:${t["color.ink"]}`, `--c-accent:${t["color.accent"]}`,
    `--c-bg:${t["color.background"]}`, `--c-surface:${t["color.surface"]}`, `--c-muted:${t["color.muted"]}`,
    `--c-link:${t["color.link"]}`, `--c-button-text:${t["color.buttonText"]}`, `--c-focus:${t["color.focus"]}`,
    `--c-danger:${t["color.danger"]}`, `--c-success:${t["color.success"]}`, `--c-panel:${t["color.panel"]}`,
    `--f-title:${fontStack(t["font.title"])}`, `--f-body:${fontStack(t["font.body"])}`,
    `--s-base:${t["size.base"]}px`, `--s-title:${t["size.title"]}rem`, `--s-heading:${t["size.heading"]}rem`,
    `--r-bubble:${t["radius.bubble"]}px`, `--r-card:${t["radius.card"]}px`, `--r-button:${t["radius.button"]}px`,
    `--b-width:${t["border.width"]}px`, `--sp:${t["space.unit"]}px`, `--w-max:${t["layout.maxWidth"]}px`,
  ];
  return lines.join(";");
}

export function themeCss(data) {
  const out = [`:root{${cssVariables(data, null)}}`];
  for (const s of SURFACES) {
    if (s === "email") continue;
    if (data && data.surfaces && data.surfaces[s] && Object.keys(data.surfaces[s]).length) {
      out.push(`body[data-surface="${s}"]{${cssVariables(data, s)}}`);
    }
  }
  return out.join("\n");
}
