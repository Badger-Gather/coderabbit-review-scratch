/* Colours & type: every theme token for all surfaces or one surface, a live readability table and a
 * live preview styled with the proposed values. Publishing is refused while any pair is unreadable. */

import { TOKENS, SURFACES, CONTRAST_PAIRS, resolveTokens, cssVariables, contrast, contrastProblems } from "/shared/theme.mjs";
import { h, clear, t } from "../ui.js";

/* A token's or a contrast pair's name is a field (meta.theme.*, on the Field Names and Help
 * screen); the editor shows the published name and falls back to the definition's. */
const tokLabel = (tok) => t(`meta.theme.${tok.key}.label`) || tok.label;
const pairLabel = (p) => t(`meta.theme.${p.fg}.on.${p.bg}.label`) || p.label;

const SCOPES = ["all", ...SURFACES];

function applyVars(el, cssText) {
  for (const decl of cssText.split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) el.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
  }
}

export function renderThemeEditor(session, params, navigate) {
  const scope = SCOPES.includes(params.get("surface")) ? params.get("surface") : "all";
  const surface = scope === "all" ? null : scope;
  const keyFor = (tokenKey) => (surface ? `surfaces.${surface}.${tokenKey}` : `tokens.${tokenKey}`);

  const scopeSel = h("select", { id: "theme-scope" }, SCOPES.map((s) => h("option", { value: s, selected: s === scope }, t(`editor.theme.surface.${s}`))));
  scopeSel.addEventListener("change", () => navigate(`/content?tab=theme&surface=${scopeSel.value}`));

  const controls = h("div", { class: "token-list" });
  const contrastBox = h("div", { class: "contrast-box" });
  const preview = h("div", { class: "theme-preview" });

  let stateFns = [];
  function drawControls() {
    clear(controls);
    stateFns = [];
    const effective = resolveTokens(session.proposed(), surface);
    const inherited = resolveTokens({ ...session.proposed(), surfaces: {} }, null);
    for (const tok of TOKENS) {
      const key = keyFor(tok.key);
      const val = effective[tok.key];
      const id = `tok-${tok.key.replace(/\./g, "-")}`;
      let ctl;
      if (tok.type === "color") {
        const picker = h("input", { type: "color", id, value: val });
        const hex = h("input", { type: "text", id: `${id}-hex`, value: val, maxlength: 7, pattern: "#[0-9a-fA-F]{6}", "aria-label": `${tokLabel(tok)} — ${t("editor.theme.hex")}`, class: "hex-input" });
        picker.addEventListener("input", () => { hex.value = picker.value; session.set(key, picker.value.toLowerCase()); });
        hex.addEventListener("change", () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) { picker.value = hex.value; session.set(key, hex.value.toLowerCase()); } else hex.value = picker.value; });
        ctl = h("div", { class: "cluster" }, picker, " ", hex);
      } else if (tok.type === "font") {
        ctl = h("select", { id }, tok.options.map((o) => h("option", { value: o, selected: o === val }, o)));
        ctl.addEventListener("change", () => session.set(key, ctl.value));
      } else {
        ctl = h("input", { type: "number", id, value: val, min: tok.min, max: tok.max, step: tok.step || 1 });
        ctl.addEventListener("change", () => { const n = Number(ctl.value); if (Number.isFinite(n)) session.set(key, Math.min(tok.max, Math.max(tok.min, n))); });
      }
      const stateBox = h("div", { class: "cluster token-state" });
      const drawState = () => {
        clear(stateBox);
        const mine = session.current(key);
        if (mine !== undefined && mine !== null) {
          stateBox.appendChild(h("span", { class: `badge ${session.pending.has(key) ? "badge-accent" : ""}` },
            session.pending.has(key) ? t("editor.site.unsavedOne") : t("editor.site.overridden")));
          const reset = h("button", { type: "button", class: "btn btn-link btn-small" }, surface ? t("editor.theme.inherit") : t("editor.reset"));
          reset.addEventListener("click", () => { session.set(key, null); drawControls(); });
          stateBox.appendChild(reset);
        } else {
          stateBox.appendChild(h("span", { class: "muted small" }, surface ? `${t("editor.theme.inherited")}: ${inherited[tok.key]}` : `${t("editor.default")}: ${tok.default}`));
          if (session.pending.has(key)) stateBox.appendChild(h("span", { class: "badge badge-warn" }, t("editor.site.resetPending")));
        }
      };
      stateFns.push(drawState);
      drawState();
      controls.appendChild(h("div", { class: "token-row", "data-tooling": "" },
        h("label", { for: id, class: "field-label" }, tokLabel(tok)),
        ctl, stateBox));
    }
  }

  function drawContrast() {
    clear(contrastBox);
    const data = session.proposed();
    const all = contrastProblems(data);
    const tokens = resolveTokens(data, surface);
    contrastBox.appendChild(all.length
      ? h("p", { class: "alert alert-error", role: "status" }, t("editor.contrast.bad", { count: String(all.length) }))
      : h("p", { class: "alert alert-success", role: "status" }, t("editor.contrast.ok")));
    const rows = CONTRAST_PAIRS.map((p) => {
      const ratio = contrast(tokens[p.fg], tokens[p.bg]);
      const ok = ratio >= p.min;
      return h("tr", { "data-tooling": "" },
        h("td", {}, pairLabel(p)),
        h("td", {}, h("span", { class: "swatch-pair", "data-data": "", style: { background: tokens[p.bg], color: tokens[p.fg] } }, "Aa")),
        h("td", {}, `${ratio.toFixed(2)}:1`), h("td", {}, `${p.min}:1`),
        h("td", {}, h("span", { class: `badge ${ok ? "badge-ok" : "badge-danger"}` }, ok ? t("editor.theme.pass") : t("editor.theme.fail"))));
    });
    contrastBox.appendChild(h("div", { class: "table-wrap" }, h("table", {},
      h("caption", { class: "visually-hidden" }, t("editor.theme.contrastHeading")),
      h("thead", {}, h("tr", {}, [t("editor.theme.pair"), t("editor.theme.sample"), t("editor.theme.ratio"), t("editor.theme.needs"), t("editor.theme.result")].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", {}, rows))));
    if (all.length && !surface) {
      const elsewhere = all.filter((p) => p.surface !== "all");
      if (elsewhere.length) contrastBox.appendChild(h("ul", { class: "small", "data-tooling": "" }, elsewhere.map((p) => h("li", {}, `${t(`editor.theme.surface.${p.surface}`)} — ${p.pair}: ${p.ratio}:1`))));
    }
  }

  function drawPreview() {
    clear(preview);
    const card = h("div", { class: "theme-preview-card" },
      h("p", { class: "theme-preview-title" }, t("editor.theme.sampleTitle")),
      h("p", {}, t("editor.theme.sampleBody")),
      h("p", {}, h("a", { href: "#", onclick: (e) => e.preventDefault() }, t("editor.theme.sampleLink"))),
      h("p", { class: "theme-preview-error" }, t("editor.theme.sampleError")),
      h("div", { class: "theme-preview-bubble" }, h("span", {}, t("editor.theme.sampleBubble"))),
      h("button", { type: "button", class: "btn btn-primary", tabindex: "-1" }, t("editor.theme.sampleButton")));
    applyVars(card, cssVariables(session.proposed(), surface === "email" ? "email" : surface));
    preview.appendChild(card);
  }

  const redraw = () => { drawContrast(); drawPreview(); for (const f of stateFns) f(); };
  session.on(() => { redraw(); });
  drawControls();
  redraw();

  return h("div", { class: "split admin-split" },
    h("div", {},
      h("div", { class: "card card-quiet" }, h("div", { class: "field" }, h("label", { for: "theme-scope" }, t("editor.theme.scope")), scopeSel),
        surface ? h("p", { class: "help" }, t("editor.theme.surfaceHelp")) : null),
      h("div", { class: "card" }, controls)),
    h("div", { class: "theme-side" },
      h("section", { class: "card", "aria-labelledby": "theme-preview-h" }, h("h2", { id: "theme-preview-h" }, t("editor.theme.previewHeading")), preview),
      h("section", { class: "card", "aria-labelledby": "theme-contrast-h" }, h("h2", { id: "theme-contrast-h" }, t("editor.theme.contrastHeading")), contrastBox)));
}
