/* The auto-fill bar for a shaded editor: an optional tool that runs only when its button is
 * pressed. Pressing it replaces the highlighted identifying details in the textarea's text
 * with the stand-ins site/shared/autofill.mjs chooses, paints the changed regions in the
 * "changed" style, and reports the counts. The original text is held untouched in memory
 * until the coordinator submits; Revert all puts it back exactly, and any single change can
 * be restored on its own. A definite detail can be kept instead — one click on the detail —
 * and kept details are outlined and reported to the caller for the audit record (kinds only,
 * never a reason). Possible (tier 2) details stay as written unless one is filled on its
 * own. Without a press, nothing here changes anything: the
 * editor behaves exactly as the shading editor alone does. */
import { h } from "./dom.js";
import { t } from "./content.js";
import { highlightSpans } from "/shared/highlight.mjs";
import { fillText, spanKind } from "/shared/autofill.mjs";

const key = (s) => `${s.start}:${s.end}`;

function editRegion(a, b) {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p += 1;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s += 1;
  if (p + s >= a.length && p + s >= b.length) return null;
  return { start: p, endA: a.length - s, delta: (b.length - s) - (a.length - s) };
}

/* Move an item past an edit; an item the edit touches comes back null (no longer tracked). */
function shifted(item, region) {
  if (item.end <= region.start) return item;
  if (item.start >= region.endA) return { ...item, start: item.start + region.delta, end: item.end + region.delta };
  return null;
}

export function autofillEditor(ta, shade, { names = [], runLabel } = {}) {
  let decisions = new Map();        // pre-fill keep/fill choices, keyed by span coordinates
  let session = null;               // { original, changes, kept, left, unfilled } in current-text coordinates
  let selected = null;              // { type: "change" | "span", ref }
  let ring = null;                  // { start, end } currently ringed in the backdrop
  let lastEmpty = false;            // the last run found nothing at all
  let prevValue = ta.value;
  const audit = { ran: false, replaced: 0, keptKinds: new Set(), couldNotFill: 0, possibleLeft: 0, tier2Included: false };

  const keptRanges = () => session
    ? session.kept
    : [...decisions.entries()].filter(([, v]) => v === "keep").map(([k]) => { const [start, end] = k.split(":").map(Number); return { start, end }; });
  const isKept = (s) => keptRanges().some((k) => k.start === s.start && k.end === s.end);
  const inList = (list, s) => !!list && list.some((k) => k.start === s.start && k.end === s.end);

  /* The marks the shading editor paints: tier shading, the kept outline, the changed style. */
  function marks(text) {
    const spans = highlightSpans(text, { names });
    const changes = session ? session.changes : [];
    const kept = keptRanges();
    const out = [];
    for (const s of spans) {
      if (changes.some((c) => s.start < c.end && c.start < s.end)) continue;
      out.push({ start: s.start, end: s.end, cls: `hl-${s.tier}` + (kept.some((k) => k.start === s.start && k.end === s.end) ? " hl-kept" : "") });
    }
    for (const c of changes) if (c.end > c.start) out.push({ start: c.start, end: c.end, cls: "hl-changed" });
    out.sort((a, b) => a.start - b.start);
    if (ring) for (const m of out) if (m.start === ring.start && m.end === ring.end) m.cls += " hl-ring";
    return out;
  }

  function runFill(onlySpan = null) {
    const text = ta.value;
    const spans = highlightSpans(text, { names });
    const dec = new Map(decisions);
    if (session) for (const k of session.kept) dec.set(key(k), "keep");
    if (onlySpan) dec.set(key(onlySpan), "fill");
    const res = fillText(text, spans, { names, decisions: dec });
    const shift = (x) => { let d = 0; for (const c of res.changes) if (c.end <= x) d += c.replacement.length - (c.end - c.start); return x + d; };
    const mapList = (list) => list.map((i) => ({ start: shift(i.start), end: shift(i.end), tier: i.tier, kind: i.kind }));
    session = {
      original: text,
      changes: res.changes.map((c) => ({ start: shift(c.start), end: shift(c.start) + c.replacement.length, original: c.original, replacement: c.replacement, tier: c.tier, kind: c.kind })),
      kept: mapList(res.kept), left: mapList(res.possibleLeft), unfilled: mapList(res.unfilled),
    };
    audit.ran = true;
    audit.replaced += res.changes.length;
    for (const k of res.kept) audit.keptKinds.add(k.kind);
    audit.couldNotFill += res.unfilled.length;
    audit.possibleLeft = res.possibleLeft.length;
    lastEmpty = spans.length === 0;
    decisions = new Map();
    selected = null; ring = null;
    ta.value = res.text;
    prevValue = ta.value;
    renderLine(); renderPanel(); shade.repaint();
  }

  function revertAll() {
    if (!session) return;
    ta.value = session.original;
    prevValue = ta.value;
    session = null; decisions = new Map(); selected = null; ring = null; lastEmpty = false;
    renderLine(); renderPanel(); shade.repaint();
  }

  function restoreOne(c) {
    const cur = ta.value;
    const restored = cur.slice(0, c.start) + c.original + cur.slice(c.end);
    const delta = c.original.length - (c.end - c.start);
    const sh = (i) => (i.start >= c.end ? { ...i, start: i.start + delta, end: i.end + delta } : i);
    session.changes = session.changes.filter((x) => x !== c).map(sh);
    session.kept = session.kept.map(sh);
    session.left = session.left.map(sh);
    session.unfilled = session.unfilled.map(sh);
    ta.value = restored;
    prevValue = restored;
    selected = null; ring = null;
    renderLine(); renderPanel(); shade.repaint();
  }

  function keepSpan(s) {
    if (session) {
      if (!isKept(s)) session.kept.push({ start: s.start, end: s.end, tier: s.tier, kind: spanKind(ta.value, s, { names }) });
      session.left = session.left.filter((k) => !(k.start === s.start && k.end === s.end));
      session.unfilled = session.unfilled.filter((k) => !(k.start === s.start && k.end === s.end));
      audit.keptKinds.add(spanKind(ta.value, s, { names }));
    } else {
      decisions.set(key(s), "keep");
    }
    selected = null; ring = null;
    renderLine(); renderPanel(); shade.repaint();
  }

  function cycle(kindName, items) {
    if (!items.length) return;
    const cur = ring ? items.findIndex((i) => i.start === ring.start && i.end === ring.end) : -1;
    const next = items[(cur + 1) % items.length];
    ring = { start: next.start, end: next.end };
    ta.focus();
    ta.setSelectionRange(next.start, next.end);
    if (kindName === "changed") {
      selected = { type: "change", ref: next };
    } else {
      const s = highlightSpans(ta.value, { names }).find((x) => x.start === next.start && x.end === next.end);
      selected = s ? { type: "span", ref: s } : null;
    }
    renderPanel(); shade.repaint();
  }

  const countBtn = (label, kindName, items) =>
    h("button", { type: "button", class: "btn-link", onclick: () => cycle(kindName, items) }, label);
  const countLabel = (one, many, n) => (n === 1 ? t(one) : t(many, { n: String(n) }));

  function renderLine() {
    const parts = [];
    if (session) {
      if (session.changes.length) parts.push(countBtn(countLabel("portal.autofill.replacedOne", "portal.autofill.replaced", session.changes.length), "changed", session.changes));
      if (session.kept.length) parts.push(countBtn(countLabel("portal.autofill.keptOne", "portal.autofill.kept", session.kept.length), "kept", session.kept));
      if (session.left.length) parts.push(countBtn(countLabel("portal.autofill.leftOne", "portal.autofill.left", session.left.length), "left", session.left));
      if (session.unfilled.length) parts.push(countBtn(countLabel("portal.autofill.unfilledOne", "portal.autofill.unfilled", session.unfilled.length), "unfilled", session.unfilled));
      if (session.changes.length) parts.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: revertAll }, t("portal.autofill.revert")));
      if (session.changes.length) parts.push(h("span", {}, h("span", { class: "hl-swatch hl-changed" }), " ", t("portal.autofill.changed")));
      if (session.kept.length) parts.push(h("span", {}, h("span", { class: "hl-swatch hl-kept" }), " ", t("portal.autofill.keptTag")));
      if (!parts.length && lastEmpty) parts.push(h("span", {}, t("portal.autofill.none")));
    } else {
      const kept = keptRanges();
      if (kept.length) {
        parts.push(countBtn(countLabel("portal.autofill.keptOne", "portal.autofill.kept", kept.length), "kept", kept));
        parts.push(h("span", {}, h("span", { class: "hl-swatch hl-kept" }), " ", t("portal.autofill.keptTag")));
      } else if (lastEmpty) parts.push(h("span", {}, t("portal.autofill.none")));
    }
    line.replaceChildren(...parts);
    line.hidden = parts.length === 0;
  }

  function renderPanel() {
    if (!selected) { panel.replaceChildren(); panel.hidden = true; return; }
    const kids = [];
    if (selected.type === "change") {
      const c = selected.ref;
      kids.push(h("span", {}, h("span", { class: "hl-swatch hl-changed" }), " ", t("portal.autofill.changed")));
      if (c.replacement) kids.push(h("strong", {}, c.replacement));
      kids.push(h("span", { class: "small" }, `${t("portal.autofill.originally")} ${c.original}`));
      kids.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => restoreOne(c) }, t("portal.autofill.restore")));
    } else {
      const s = selected.ref;
      const kept = isKept(s);
      kids.push(h("span", {}, h("span", { class: `hl-swatch hl-${s.tier}` + (kept ? " hl-kept" : "") }), " ",
        kept ? t("portal.autofill.keptTag") : t(s.tier === 1 ? "portal.highlight.matched" : "portal.highlight.maybe")));
      kids.push(h("strong", {}, ta.value.slice(s.start, s.end)));
      if (kept) kids.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => runFill(s) }, t("portal.autofill.fill")));
      else {
        kids.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => keepSpan(s) }, t("portal.autofill.keep")));
        if (!inList(session && session.unfilled, s)) kids.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => runFill(s) }, t("portal.autofill.fill")));
      }
    }
    panel.replaceChildren(...kids);
    panel.hidden = false;
  }

  function pickAt(pos) {
    if (session) {
      const c = session.changes.find((c) => pos >= c.start && pos <= c.end && (c.end > c.start ? pos < c.end || pos === c.start : pos === c.start))
        || session.changes.find((c) => c.end > c.start && pos === c.end);
      if (c) { selected = { type: "change", ref: c }; ring = { start: c.start, end: c.end }; renderPanel(); shade.repaint(); return; }
    }
    const spans = highlightSpans(ta.value, { names });
    const s = spans.find((x) => pos >= x.start && pos < x.end) || (pos > 0 ? spans.find((x) => pos === x.end) : null);
    selected = s ? { type: "span", ref: s } : null;
    ring = s ? { start: s.start, end: s.end } : null;
    renderPanel(); shade.repaint();
  }

  ta.addEventListener("click", () => { if (ta.selectionStart != null) pickAt(ta.selectionStart); });
  ta.addEventListener("input", () => {
    const v = ta.value;
    if (v === prevValue) return;
    const region = editRegion(prevValue, v);
    prevValue = v;
    lastEmpty = false;
    if (!region) return;
    const move = (list) => list.map((i) => shifted(i, region)).filter(Boolean);
    decisions = new Map([...decisions.entries()].map(([k, val]) => {
      const [start, end] = k.split(":").map(Number);
      const m = shifted({ start, end }, region);
      return m ? [key(m), val] : null;
    }).filter(Boolean));
    if (session) {
      session.changes = move(session.changes);
      session.kept = move(session.kept);
      session.left = move(session.left);
      session.unfilled = move(session.unfilled);
    }
    selected = null; ring = null;
    renderLine(); renderPanel();
  });

  const line = h("p", { class: "autofill-line small", "aria-live": "polite", hidden: true });
  const panel = h("div", { class: "autofill-panel", hidden: true });
  const el = h("div", { class: "autofill" },
    h("div", { class: "btn-row autofill-bar" },
      h("button", { type: "button", class: "btn btn-secondary", onclick: () => runFill() }, runLabel)),
    line, panel);
  renderLine();

  function auditSummary() {
    if (!audit.ran) return null;
    return {
      replaced: audit.replaced,
      keptKinds: [...audit.keptKinds],
      couldNotFill: audit.couldNotFill,
      possibleLeft: session ? session.left.length : audit.possibleLeft,
      tier2Included: audit.tier2Included,
    };
  }

  return { el, marks, auditSummary };
}
