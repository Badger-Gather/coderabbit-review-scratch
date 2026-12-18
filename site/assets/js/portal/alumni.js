/* People › Membership › Alumni: who the public Alumni page lists, year by year, and the alumni who asked
 * to stay in touch. Earlier cohorts come from an uploaded file (a name, a role and an academic year per
 * row); SPILL's own Student Supporters join by themselves when their year ends. Anyone can be left off
 * the page. The server decides who is shown (netlify/lib/domain/alumni.mjs). */

import { call } from "../lib/api.js";
import { MAX_BYTES, parseTable, csvCell } from "/shared/roster-file.mjs";
import { MAX_ALUMNI_ROWS, ALUMNI_TEMPLATE_FILE, alumniTemplate, alumniColumns, alumniRows, yearLabel } from "/shared/alumni.mjs";
import { h, t, md, section, table, notice, showError, field, reqMark, whenBrief, downloadText, announce, helpTip, foldCard } from "./ui.js";
import { openWizard } from "./wizard.js";
import { iconSvg } from "/shared/icons.mjs";

let last = null;   // the last upload's result, shown once when the view opens again

const counted = (key, n, vars = {}) => t(n === 1 ? `${key}One` : key, { ...vars, n: String(n) });

export function alumniButton(ctx) {
  const b = h("button", { type: "button", class: "btn btn-secondary" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("upload", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("member.alumni.open")));
  b.addEventListener("click", () => openUpload(ctx));
  return b;
}

/* The view: every year (the one under way is listed but not on the page yet), then the sign-ups. */
export async function alumniView(ctx, params) {
  const r = await call("member.alumni");
  const out = h("div", { "aria-live": "polite" });
  const years = [...new Set(r.people.map((p) => p.year))].sort((a, b) => b - a);
  const result = params.get("alumni") && last ? (() => {
    const x = last;
    last = null;
    return notice(t("member.alumni.done", { added: String(x.added), updated: String(x.updated), same: String(x.same), skipped: String(x.skipped) }));
  })() : null;

  // Hide or show changes the row where it is: the year stays open, so a run of people can be hidden in turn
  // (the owner, 10 October 2026).
  const pageBadge = (p) => {
    p._badge = h("span", { class: `badge ${p.hidden ? "badge-warn" : "badge-ok"}` }, t(p.hidden ? "member.alumni.hidden" : "member.alumni.shown"));
    return p._badge;
  };
  const hideButton = (p) => {
    const word = h("span", {}, t(p.hidden ? "member.alumni.show" : "member.alumni.hide"));
    const b = h("button", { type: "button", class: "btn btn-secondary btn-small" }, word, h("span", { class: "visually-hidden", "data-data": "" }, `: ${p.name}`));
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await call("member.alumni.hide", { kind: p.kind, id: p.id, hidden: !p.hidden });
        p.hidden = !p.hidden;
        word.textContent = t(p.hidden ? "member.alumni.show" : "member.alumni.hide");
        if (p._badge) { p._badge.className = `badge ${p.hidden ? "badge-warn" : "badge-ok"}`; p._badge.textContent = t(p.hidden ? "member.alumni.hidden" : "member.alumni.shown"); }
        announce(`${p.name}: ${t(p.hidden ? "member.alumni.hidden" : "member.alumni.shown")}`);
      } catch (e) { showError(e, out); }
      b.disabled = false;
    });
    return b;
  };

  const yearSections = years.map((y) => {
    const people = r.people.filter((p) => p.year === y).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
    const label = yearLabel(y);
    const heading = y >= r.current ? t("member.alumni.yearNotYet", { year: label, from: `${y + 1}` }) : t("member.alumni.year", { year: label });
    // The fold head takes the Coverage treatment (the owner, 3 December 2026): the people icon leads
    // it and the year's count sits in a tinted chip (the badge recipe) instead of running on as prose.
    // The counted line is split around its own number, so every word survives in order.
    const countLine = counted("member.alumni.count", people.length);
    const num = String(people.length);
    const at = countLine.indexOf(num);
    const count = at < 0 ? [countLine] : [countLine.slice(0, at), h("span", { class: "badge badge-primary" }, num), countLine.slice(at + num.length)];
    const title = h("span", { class: "alumni-year-head" },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg("users", { size: 20, strokeWidth: 2 }) }),
      heading + " — ", ...count);
    return foldCard(title, years.length <= 2,
      table([
        { label: t("member.col.name"), sort: (p) => p.name, cell: (p) => h("span", { class: "cluster" }, h("span", { "data-data": "" }, p.name), " ", p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
        { label: t("member.alumni.col.role"), sort: (p) => p.role || "", cell: (p) => (p.role ? h("span", { "data-data": "" }, p.role) : h("span", { class: "muted" }, t("member.alumni.ownRole"))) },
        { label: t("member.alumni.col.source"), sort: (p) => t(p.kind === "alumni" ? "member.alumni.source.upload" : "member.alumni.source.spill"), cell: (p) => t(p.kind === "alumni" ? "member.alumni.source.upload" : "member.alumni.source.spill") },
        { label: t("member.alumni.col.page"), cell: pageBadge },
        { label: t("member.alumni.col.action"), cell: hideButton },
      ], people, { caption: heading }));
  });

  const download = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: !r.signups.length },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("download", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("member.alumni.signups.download")));
  download.addEventListener("click", () => downloadText("spill-alumni-signups.csv",
    `﻿${[[t("member.col.name"), t("member.col.email"), t("member.alumni.col.years"), t("member.alumni.col.at")],
      ...r.signups.map((s) => [s.name, s.email, s.years, s.at])].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`));

  return [
    result,
    h("div", { html: md("member.alumni.help") }),
    h("p", {}, h("a", { href: "/alumni/", target: "_blank", rel: "noopener" }, t("member.alumni.pageLink"))),
    out,
    section(t("member.alumni.list"), years.length ? yearSections : h("p", { class: "muted" }, t("member.alumni.empty"))),
    section(t("member.alumni.signups"), h("div", { html: md("member.alumni.signups.help") }),
      h("div", { class: "btn-row" }, download),
      table([
        { label: t("member.col.name"), sort: (s) => s.name, cell: (s) => h("span", { "data-data": "" }, s.name) },
        { label: t("member.col.email"), sort: (s) => s.email, cell: (s) => h("span", { "data-data": "" }, s.email) },
        { label: t("member.alumni.col.years"), sort: (s) => s.years || "", cell: (s) => (s.years ? h("span", { "data-data": "" }, s.years) : "—") },
        { label: t("member.alumni.col.at"), sort: (s) => s.at, cell: (s) => whenBrief(s.at) },
      ], r.signups, { caption: t("member.alumni.signups"), empty: t("member.alumni.signups.empty") })),
  ];
}

/* ---------------- the upload: a file, and what each row will do ---------------- */

function openUpload(ctx) {
  const testing = !!(ctx.me && ctx.me.testing);
  openWizard({
    title: () => t("member.alumni.upload.title"),
    steps: [
      { label: () => t("member.roster.step.file"), build: (s) => fileStep(s, testing), read: readFile },
      { label: () => t("member.roster.step.preview"), fresh: true, build: previewStep, ready: (s) => changes(s) > 0,
        read: (s) => (changes(s) ? null : t("member.alumni.preview.nothing")) },
    ],
    saveLabel: () => t("member.alumni.save"),
    save: (s) => call("member.alumni.import", { rows: s.rows, hash: s.preview.hash }),
    explain: (e) => (e && e.code === "alumni.preview_stale" ? h("p", { class: "help" }, t("member.alumni.stale")) : null),
    done: (res) => { last = res; ctx.navigate(`/membership?tab=alumni&alumni=${Date.now()}`); },
  });
}

const changes = (s) => (s.preview ? s.preview.counts.add + s.preview.counts.update : 0);

function fileStep(s, testing) {
  const file = h("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" });
  const paste = h("textarea", { rows: 6, spellcheck: "false", autocomplete: "off", wrap: "off", class: "roster-paste" });
  const said = h("p", { class: "help roster-read", "aria-live": "polite" });
  s.paste = paste;
  s.fileProblem = "";
  file.addEventListener("change", async () => {
    const readId = s.fileRead = (s.fileRead || 0) + 1;
    s.fileLoading = false;
    s.fileProblem = "";
    said.textContent = "";
    const f = file.files && file.files[0];
    if (!f) return;
    if (f.size > MAX_BYTES) { s.fileProblem = t("member.roster.file.tooBig"); said.textContent = s.fileProblem; return; }
    s.fileLoading = true;
    try {
      const text = await f.text(); if (readId !== s.fileRead) return; paste.value = text;
      said.textContent = counted("member.roster.file.read", parseTable(paste.value).rows.length, { name: f.name });
    } catch { if (readId !== s.fileRead) return; s.fileProblem = t("member.roster.file.unreadable"); said.textContent = s.fileProblem; } finally { if (readId === s.fileRead) s.fileLoading = false; }
  });
  paste.addEventListener("input", () => { s.fileRead = (s.fileRead || 0) + 1; s.fileLoading = false; s.fileProblem = ""; paste.setAttribute("aria-invalid", "false"); });
  const template = h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-describedby": "alumni-template-help" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("download", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("member.roster.template")));
  template.addEventListener("click", () => downloadText(ALUMNI_TEMPLATE_FILE, alumniTemplate()));
  return [
    h("h3", {}, t("member.roster.file.heading")),
    helpTip(md("member.alumni.file.help")),
    h("div", { class: "roster-template" }, template),
    h("p", { class: `alert ${testing ? "alert-warn" : "alert-info"}` }, t(testing ? "member.alumni.testing" : "member.alumni.live")),
    h("fieldset", { class: "roster-source" },
      h("legend", {}, t("member.roster.file.legend"), " ", reqMark(), h("span", { class: "visually-hidden" }, " ", t("forms.required"))),
      field("alumni-file", t("member.roster.file.label"), file),
      field("alumni-paste", t("member.roster.file.paste"), paste),
      said),
  ];
}

function readFile(s) {
  if (s.fileLoading) return t("portal.wizard.fileLoading");
  if (s.fileProblem) return s.fileProblem;
  const text = s.paste.value;
  s.paste.setAttribute("aria-invalid", text.trim() ? "false" : "true");
  if (!text.trim()) return t("member.upload.file.missing");
  const tbl = parseTable(text);
  if (!tbl.rows.length) return t("member.roster.file.noRows");
  if (tbl.rows.length > MAX_ALUMNI_ROWS) return t("member.roster.file.tooMany", { n: String(tbl.rows.length), max: String(MAX_ALUMNI_ROWS) });
  const cols = alumniColumns(tbl.headers);
  if (!cols) { s.paste.setAttribute("aria-invalid", "true"); return t("member.alumni.file.columns"); }
  s.rows = alumniRows(tbl, cols);
  return call("member.alumni.preview", { rows: s.rows }).then((p) => { s.preview = p; return null; });
}

function previewStep(s) {
  const p = s.preview;
  const c = p.counts;
  const tbl = h("table", { class: "roster-table roster-preview" },
    h("caption", { class: "visually-hidden" }, t("member.roster.preview.heading")),
    h("thead", {}, h("tr", {}, [t("member.roster.col.line"), t("member.col.name"), t("member.alumni.col.role"), t("member.alumni.col.year"), t("member.roster.col.action"), t("member.roster.col.details")]
      .map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", { "data-data": "" }, p.rows.map((r) => h("tr", { class: r.problems.length ? "has-problem" : "" },
      h("td", {}, String(r.line)),
      h("td", {}, r.name || "—"),
      h("td", {}, r.role || "—"),
      h("td", {}, r.year === null ? "—" : yearLabel(r.year)),
      h("td", {}, h("span", { class: `badge roster-${r.action}` }, t(`member.roster.action.${r.action}`))),
      h("td", {}, r.problems.length ? h("ul", { class: "roster-problems" }, r.problems.map((x) => h("li", {}, t(`member.alumni.problem.${x}`))))
        : r.shownFrom ? h("span", { class: "muted small" }, t("member.alumni.shownFrom", { year: String(r.shownFrom) })) : null)))));
  return [
    h("h3", {}, t("member.roster.preview.heading")),
    h("ul", { class: "roster-counts" }, ["add", "update", "same", "skip"].map((k) => h("li", { class: `roster-count roster-${k}` },
      h("strong", {}, String(c[k])), " ", t(`member.roster.count.${k}`)))),
    c.skip ? h("p", { class: "alert alert-warn" }, counted("member.roster.preview.skipped", c.skip)) : null,
    changes(s) ? null : h("p", { class: "alert alert-info" }, t("member.alumni.preview.nothing")),
    h("div", { class: "table-wrap roster-wrap", tabindex: "0", role: "region", "aria-label": t("member.roster.preview.heading") }, tbl),
  ];
}
