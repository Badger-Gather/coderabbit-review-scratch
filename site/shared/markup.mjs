/* The editable-text markup: a deliberately tiny subset, safe by construction.
 *
 *   paragraphs      separated by a blank line
 *   - item          a bulleted list (consecutive lines)
 *   1. item         a numbered list
 *   **bold**  *emphasis*  [label](https://…)  [label](mailto:…)  [label](tel:+1…)  [label](sms:…)
 *   {{name}}        a placeholder filled from the variables the screen supplies
 *
 * Every character an editor types is escaped before any tag is added, so there is no way to write
 * raw HTML, an event handler, a style or a javascript: link. Links are limited to https, mailto,
 * tel and sms (a number to text: digits only, as tel). The same parser produces web HTML, email HTML
 * (with inline styles) and plain text.
 */

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function safeHref(url) {
  const u = String(url || "").trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s"'<>]*)?$/i.test(u)) return u;   // local development only
  if (/^mailto:[^\s"'<>@]+@[^\s"'<>]+$/i.test(u)) return u;
  if (/^tel:\+?[0-9().\- ]{3,20}$/i.test(u)) return u.replace(/\s/g, "");
  if (/^sms:\+?[0-9().\- ]{3,20}$/i.test(u)) return u.replace(/\s/g, "");
  if (/^\/(?![\/\\])[^\s"'<>\\]*$/.test(u)) return u;          // same-site path (not //host or /\host)
  if (/^#[a-z][a-z0-9-]{0,40}$/i.test(u)) return u;                   // same-page anchor
  return "";
}

/* A bare mailbox address with nothing after it — no ?subject=, ?bcc=, & or second address — for
 * contact details that come from outside SPILL (the intranet resource catalog). "" if not. */
export function plainAddress(value) {
  const a = String(value || "").trim();
  return a.length <= 254 && /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(a) ? a : "";
}

export function fill(template, vars = {}) {
  return String(template ?? "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) =>
    Object.prototype.hasOwnProperty.call(vars, k) && vars[k] !== null && vars[k] !== undefined ? String(vars[k]) : m);
}

/* A filled value is words, never markup: until the markup has been read its [ ] and * stand in as private characters, so
 * a name typed as "[Open your page](https://…)" or "**urgent**" reaches the page or email exactly as typed, not as a link
 * or bold. `settle` puts them back afterwards, as entities in HTML and as themselves in plain text. */
const INERT = { "[": "\uE000", "]": "\uE001", "*": "\uE002" };
export function fillInert(template, vars) {
  const safe = {};
  for (const [k, v] of Object.entries(vars || {})) safe[k] = v === null || v === undefined ? v : String(v).replace(/[[\]*]/g, (c) => INERT[c]);
  return fill(template, safe);
}
const settle = (s, html) => s.replace(/[\uE000-\uE002]/g, (c) => (html ? ["&#91;", "&#93;", "&#42;"] : ["[", "]", "*"])[c.charCodeAt(0) - 0xE000]);
export const settleHtml = (s) => settle(s, true);

/* Inline formatting on ALREADY-ESCAPED text. */
function inline(escaped, linkAttrs = "") {
  let s = escaped;
  // [label](href) — the href was escaped with the rest, so unescape &amp; only inside it for validation.
  s = s.replace(/\[([^\]]{1,200})\]\(([^)\s]{1,2000})\)/g, (m, label, href) => {
    const raw = href.replace(/&amp;/g, "&");
    const ok = safeHref(raw);
    if (!ok) return label;
    const external = /^https:/i.test(ok);
    return `<a href="${escapeHtml(ok)}"${external ? ' rel="noopener noreferrer" target="_blank"' : ""}${linkAttrs}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]{1,500})\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]{1,500})\*(?!\*)/g, "$1<em>$2</em>");
  return s;
}

/* Parse into blocks: { type: 'p'|'ul'|'ol', lines: [...] } */
export function blocks(text) {
  const out = [];
  const chunks = String(text ?? "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
  for (const chunk of chunks) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== "");
    if (!lines.length) continue;
    if (lines.every((l) => /^\s*[-•]\s+/.test(l))) out.push({ type: "ul", lines: lines.map((l) => l.replace(/^\s*[-•]\s+/, "")) });
    else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) out.push({ type: "ol", lines: lines.map((l) => l.replace(/^\s*\d+[.)]\s+/, "")) });
    else out.push({ type: "p", lines });
  }
  return out;
}

/* Web HTML. `vars` are filled BEFORE escaping, and inert to the markup, so a value can never inject a tag or a link. */
export function toHtml(text, vars = {}, { inlineOnly = false } = {}) {
  const filled = fillInert(text, vars);
  if (inlineOnly) return settleHtml(inline(escapeHtml(filled).replace(/\n/g, "<br>")));
  return settleHtml(blocks(filled).map((b) => {
    if (b.type === "p") return `<p>${b.lines.map((l) => inline(escapeHtml(l))).join("<br>")}</p>`;
    const tag = b.type;
    return `<${tag}>${b.lines.map((l) => `<li>${inline(escapeHtml(l))}</li>`).join("")}</${tag}>`;
  }).join("\n"));
}

/* Plain text: links become "label (url)", emphasis markers drop. */
export function toText(text, vars = {}) {
  const filled = fillInert(text, vars);
  const strip = (l) => l
    .replace(/\[([^\]]{1,200})\]\(([^)\s]{1,2000})\)/g, (m, label, href) => {
      const ok = safeHref(href);
      if (!ok) return label;
      const shown = ok.replace(/^(mailto|tel|sms):/i, "");
      return label === shown ? label : `${label} (${shown})`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2");
  return blocks(filled).map((b) => {
    if (b.type === "p") return b.lines.map(strip).join("\n");
    if (b.type === "ul") return b.lines.map((l) => `• ${strip(l)}`).join("\n");
    return b.lines.map((l, i) => `${i + 1}. ${strip(l)}`).join("\n");
  }).map((t) => settle(t, false)).join("\n\n");
}

/* Every link an editor wrote, for validation. */
export function linksIn(text) {
  const out = [];
  String(text ?? "").replace(/\[([^\]]{1,200})\]\(([^)\s]{1,2000})\)/g, (m, label, href) => { out.push({ label, href }); return m; });
  return out;
}

/* Placeholders used in a text, for required-variable validation. */
export function placeholdersIn(text) {
  const out = new Set();
  String(text ?? "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) => { out.add(k); return m; });
  return [...out];
}
