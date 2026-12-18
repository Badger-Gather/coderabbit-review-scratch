/* The registry's row builder, shared by the full registry (registry.mjs, server-side) and the
 * public registry (registry-public.mjs, published with the site). Rows are
 * [key, default, type, options]; the builder derives the screen, the label and whether the text
 * is required (see registry.mjs for the required/optional rule). */

/* WHAT HAPPENS WHEN TEXT IS REMOVED. Every text field is either
 *   required  a label, button, heading, error or status message, a sentence that carries a value
 *             (a deadline, a count, a name) or copy the owner approves (crisis, confidentiality,
 *             service promises). It can't be published empty. If an empty
 *             value ever reaches a page anyway, the page shows the original wording.
 *             Placeholders are optional in every text, required or not (the owner, 17 November
 *             2026): a rewrite may drop any {{placeholder}} its original has - removing one is the
 *             editor's choice, never an error - and the editors list a field's placeholders as
 *             ones that can be added.
 *   optional  help lines, notes, introductions and most paragraphs. Publishing it empty removes it:
 *             the element it fills disappears from the page (no empty box or gap is left).
 * The rule below decides by the key's role; a row can say { required: true } or { optional: true }. */
const OPTIONAL_SUFFIX = /(help|Help|HelpShort|hint|Hint|placeholder|Placeholder|tagline|description)$/;

function isRequired(key, def, type, opts) {
  if (type !== "text" && type !== "para") return false;
  if (opts.required !== undefined) return !!opts.required;
  if (opts.optional) return false;
  if (typeof def !== "string" || !def.trim()) return false;
  if (opts.approve) return true;
  if (key.startsWith("errors.") || key.startsWith("status.")) return true;
  if (type === "para") return false;
  return !OPTIONAL_SUFFIX.test(key.split(".").pop());
}

export function buildFields(rows) {
  const out = [];
  const seen = new Set();
  for (const [key, def, type = "text", opts = {}] of rows) {
    if (seen.has(key)) throw new Error(`content registry: duplicate key ${key}`);
    seen.add(key);
    const screen = opts.screen || key.split(".")[0];
    const required = isRequired(key, def, type, opts);
    /* keepVars stays in the field's shape for the editors that read it, always empty since
       17 November 2026: no placeholder has to stay in a text any more (see the note above). */
    const keepVars = [];
    out.push({ key, default: def, type, screen, label: opts.label || key, help: opts.help || "",
      max: opts.max || 0, vars: opts.vars || [], options: opts.options || null, labels: opts.labels || null, item: opts.item || null, itemMax: opts.itemMax || 0,
      approve: !!opts.approve, required, keepVars });
  }
  return out;
}

/* NAMES FOR THE NAMES — one level only (S1 amendment, 5 November 2026: the EDITABILITY-SWEEP).
 * Every field's name and help, every screen's name, every icon's name, the theme tokens' and
 * contrast pairs' names, and the email templates' names and descriptions are fields themselves,
 * on the Field Names and Help screen. Their own names are generated from the name they describe
 * and are not fields. The full registry passes the email templates and variables; the public
 * registry passes neither (email wording is internal), so its meta rows cover public names only. */
export function buildMetaRows(baseFields, screens, { icons = {}, tokens = [], contrastPairs = [], templates = {}, variables = {} } = {}) {
  const rows = [];
  const seenMeta = new Set();
  const meta = (key, def, type, label, max, vars = []) => {
    if (seenMeta.has(key)) throw new Error(`content registry: duplicate meta key ${key}`);
    seenMeta.add(key);
    rows.push([key, def, type, { screen: "meta", label, max, vars }]);
  };
  for (const f of baseFields) {
    // A name can itself carry a {{placeholder}} (a heading the page fills in); the name's field
    // declares the same variables, so the placeholder rules hold for it as for the field.
    meta(`meta.${f.key}.label`, f.label, "text", `Name of: ${f.label}`, 300, f.vars);
    if (f.help) meta(`meta.${f.key}.help`, f.help, "para", `Help for: ${f.label}`, 1200, f.vars);
  }
  for (const s of screens) meta(`meta.screen.${s.id}.label`, s.label, "text", `Screen name: ${s.label}`, 120);
  for (const [k, icon] of Object.entries(icons)) meta(`meta.icon.${k}.label`, icon.label, "text", `Icon name: ${icon.label}`, 80);
  for (const tok of tokens) meta(`meta.theme.${tok.key}.label`, tok.label, "text", `Colours and type: ${tok.label}`, 120);
  for (const p of contrastPairs) meta(`meta.theme.${p.fg}.on.${p.bg}.label`, p.label, "text", `Contrast pair: ${p.label}`, 120);
  for (const [k, tpl] of Object.entries(templates)) {
    meta(`meta.email.${k}.label`, tpl.label, "text", `Email name: ${tpl.label}`, 120);
    if (tpl.description) meta(`meta.email.${k}.description`, tpl.description, "para", `Email description: ${tpl.label}`, 600);
  }
  for (const [name, desc] of Object.entries(variables)) meta(`meta.emailvar.${name}.description`, desc, "text", `Email variable: {{${name}}}`, 300);
  return rows;
}
