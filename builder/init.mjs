#!/usr/bin/env node
/* init.mjs — initialises a new website from the kit.
   Usage: node builder/init.mjs <spec.json> <target-dir>
   The spec is a site.config.json (see site-config.schema.json). The builder:
     1. validates the spec (invalid specs are reported and nothing is built),
     2. assembles the chosen page templates with the site's facts filled in —
        including the spec's own content: its copy (by edit key), its people,
        its events, its form fields, its images, and its brand colour, so
        what the spec supplies is what renders,
     3. vendors the pinned kit files via sync.mjs (KIT-VERSION record),
     4. writes the site's AGENTS.md, README, placeholder inventory, and —
        at editing Tier 1+ — a central content source,
     5. scaffolds the site's tests (Playwright, wired to the kit harness).
   The generated site has NO build step and no runtime dependency on the kit. */
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { validateConfig } from "./validate-config.mjs";
import { expandComponents } from "./dependencies.mjs";

const kitRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const [specPath, target] = process.argv.slice(2);
if (!specPath || !target) { console.log("init: usage — node builder/init.mjs <spec.json> <target-dir>"); process.exit(0); }
const cfg = JSON.parse(readFileSync(specPath, "utf8"));
const errors = validateConfig(cfg);
if (errors.length) {
  console.log(`init: spec has ${errors.length} problem(s) — nothing built:`);
  errors.forEach((e) => console.log("  - " + e));
  process.exit(0);
}
if (existsSync(join(target, "site.config.json"))) { console.log(`init: ${target} already holds a site — refusing to overwrite. Choose a new directory.`); process.exit(0); }

const version = readFileSync(join(kitRoot, "VERSION"), "utf8").trim();
const specDir = dirname(specPath);
/* Components the builder itself composes into pages (the funder
   dialog, the error reference on error and sign-in pages, the sealed
   panel, the directory's two components, the events list, the hero)
   are recorded in the site's own config, so sync vendors them and a
   later re-sync keeps them. Before this, init linked their CSS/JS
   while sync never copied the files — every such link 404'd
   (found in the 1.2.0 re-proof, 4 Dec 2026). */
const autoComps = new Set();
if (cfg.funder) { autoComps.add("dialog"); autoComps.add("footer"); }
if ((cfg.pages || []).some((p) => ["404", "signin", "form", "confidential-form"].includes(p))) autoComps.add("error-reference");
if ((cfg.pages || []).includes("confidential-form")) autoComps.add("sealed-panel");
if ((cfg.pages || []).includes("directory")) { autoComps.add("team-directory"); autoComps.add("segmented-control"); }
if ((cfg.pages || []).includes("events")) autoComps.add("event-list");
if (cfg.images && cfg.images.hero) autoComps.add("hero-media");
if ((cfg.pages || []).includes("member-home")) autoComps.add("empty-state");
for (const sp of cfg.sectionPages || []) if ((sp.sections || []).includes("choir-people")) autoComps.add("team-directory");
for (const sp of cfg.sectionPages || []) for (const s of sp.sections || []) if (existsSync(join(kitRoot, "components", s))) autoComps.add(s);
cfg.components = [...new Set([...(cfg.components || []), ...autoComps])];
mkdirSync(target, { recursive: true });
writeFileSync(join(target, "site.config.json"), JSON.stringify(cfg, null, 2) + "\n");

/* --- banned-asset list (present but empty): every site keeps one, so
   the photo gate's banned-asset half can fire. Format, read by
   gates/check-photos.mjs: { "banned": [ { "file": "name.jpg",
   "reason": "…", "ruled": "YYYY-MM-DD" }, { "sha256": "<hex of the
   file's contents>", "reason": "…" } ] } — an entry names a banned
   photograph by file name, by sha256, or both; a banned photograph
   is never used anywhere on the site. A missing file switches that
   half of the gate off, so the scaffold ships the file even with
   an empty list. --- */
writeFileSync(join(target, "banned-assets.json"), JSON.stringify({
  _about: "Banned-asset list for this site, read by the kit photo gate (gates/check-photos.mjs). Format: \"banned\" is a list of entries, each naming a photograph by \"file\" (its file name), by \"sha256\" (the hex sha256 of its contents), or both, with a \"reason\" and optionally the date \"ruled\" (YYYY-MM-DD). A banned photograph is never used anywhere on this site. Keep this file present even when the list is empty — a missing file switches the banned-asset check off.",
  banned: []
}, null, 2) + "\n");

/* --- vendor the kit files (pinned, checksummed) --- */
execFileSync("node", [join(kitRoot, "builder", "sync.mjs"), target], { stdio: "inherit" });

/* --- supplied images (kit 1.2.0): the spec names image files relative
   to itself; the builder copies them into the site and the templates
   use them. Before 1.2.0 the spec had no image field at all and every
   supplied photograph was silently ignored (proof 2, gap P-1). --- */
const imagePaths = {};
const copyImage = (key, rel) => {
  if (!rel) return;
  const src = join(specDir, rel);
  if (!existsSync(src)) { console.log(`init: image "${rel}" for "${key}" not found beside the spec — skipped.`); return; }
  mkdirSync(join(target, "assets", "images"), { recursive: true });
  const name = basename(rel);
  copyFileSync(src, join(target, "assets", "images", name));
  imagePaths[key] = "assets/images/" + name;
};
for (const [k, v] of Object.entries(cfg.images || {})) {
  if (Array.isArray(v)) v.forEach((rel, i) => copyImage(`${k}-${i + 1}`, rel));
  else copyImage(k, v);
}
if (cfg.funder && cfg.funder.logo) copyImage("funder-logo", cfg.funder.logo);

/* --- brand colour (kit 1.2.0): a colour given as a value, not only a
   theme chosen from a list (proof 2, gap P-2). The builder writes one
   small stylesheet that points the action/link/focus tokens at it;
   the hover shade is the same colour mixed toward black, so a spec
   needs to name only the one colour. --- */
if (cfg.brandColor) {
  mkdirSync(join(target, "assets"), { recursive: true });
  writeFileSync(join(target, "assets", "brand.css"), `/* Brand colour for ${cfg.name} — generated by the kit builder from
   site.config.json "brandColor" (${cfg.brandColor}). The theme's other
   tokens stand; this file only re-points the action family. */
:root {
  --color-action: ${cfg.brandColor};
  --color-action-hover: color-mix(in srgb, ${cfg.brandColor} 76%, black);
  --color-action-tint: color-mix(in srgb, ${cfg.brandColor} 12%, white);
  --color-focus: ${cfg.brandColor};
}
`);
}

/* --- the funder footer (footer component, funder variant): the
   funding sentence with both organisations linked, and the funder's
   logo in a pop-up — never displayed in the footer. Emitted on every
   page when the spec names a funder (proof 2, gaps P-5/S-5). --- */
const funderBlock = cfg.funder ? `
  <p class="k-footer__funding"><span data-edit-key="footer-funding">${cfg.funder.orgName || cfg.name} is funded in part by <button class="k-footer__funder" type="button" data-dialog-open="funder-logo">${cfg.funder.name}</button></span>.</p>
  <dialog class="k-dialog" id="funder-logo" aria-label="${cfg.funder.name}">
    ${imagePaths["funder-logo"] ? `<img src="${imagePaths["funder-logo"]}" alt="${cfg.funder.name} logo">` : ""}
    <p><a class="k-link" href="${cfg.funder.url}">${cfg.funder.name}</a></p>
    <p class="k-dialog__actions"><button class="k-btn k-btn--quiet" type="button" data-dialog-close>Close</button></p>
  </dialog>` : "";

/* --- spec-data renderers: people, events, form fields, member home,
   admin groups. Each renders the kit components' own markup with
   edit keys, from the spec's data — the spec's component choices and
   content compose into pages here (proof 2, gaps A-3/A-4). --- */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

function peopleCards(people) {
  return people.map((p, i) => {
    const n = i + 1;
    const photo = p.photo && imagePaths[p.photo] ? `<img class="k-person__avatar" src="${imagePaths[p.photo]}" alt="">` : `<span class="k-person__avatar" aria-hidden="true">${esc(initials(p.name))}</span>`;
    return `    <article class="k-person">
      ${photo}
      <h3 data-edit-key="person-${n}-name">${esc(p.name)}</h3>
      <p class="k-person__role" data-edit-key="person-${n}-role">${esc(p.role)}</p>
      <p data-edit-key="person-${n}-line">${esc(p.line)}</p>
      ${p.email ? `<p><a class="k-link" href="mailto:${esc(p.email)}">Email the ${esc(p.role)}</a></p>` : ""}
    </article>`;
  }).join("\n");
}

/* Treatment 8: rows grouped under a heading naming the role; the role
   colour is a transparent tint behind the photo only. */
function peopleList(people) {
  const groups = new Map();
  for (const p of people) { const g = p.group || p.role; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  let n = 0;
  return [...groups.entries()].map(([g, members]) => `  <h3 class="k-directory__group" data-edit-key="directory-group-${esc(g.toLowerCase().replace(/[^a-z0-9]+/g, "-"))}">${esc(g)}</h3>
  <ul class="k-people-list">
${members.map((p) => {
    n += 1;
    const photo = p.photo && imagePaths[p.photo] ? `<img src="${imagePaths[p.photo]}" alt="">` : esc(initials(p.name));
    return `    <li class="k-person-row k-person-row--accent-${p.accent || ((n - 1) % 3) + 1}">
      <span class="k-person-row__photo" aria-hidden="true">${photo}</span>
      <div>
        <h3 data-edit-key="list-person-${n}-name">${esc(p.name)}</h3>
        <p data-edit-key="list-person-${n}-line">${esc(p.line)}</p>
      </div>
      ${p.email ? `<p class="k-person-row__contact"><a class="k-link" href="mailto:${esc(p.email)}">Email the ${esc(p.role)}</a></p>` : ""}
    </li>`;
  }).join("\n")}
  </ul>`).join("\n");
}

/* The directory: Treatment 1 Cards/List switch (one shared pill, icon
   beside the word, chosen side in the deeper shade — the segmented-
   control component's tabs pattern) over the team-directory's two
   forms. */
function directoryBody(people) {
  if (!people.length) return `  <p data-edit-key="directory-empty">No people are listed yet.</p>`;
  return `<div class="k-tabs" data-directory>
    <div role="tablist" aria-label="Directory view">
      <button class="k-tab" role="tab" id="dir-tab-cards" aria-controls="dir-panel-cards" aria-selected="true" type="button"><svg class="k-icon" aria-hidden="true"><use href="kit/assets/icons.svg#i-grid"/></svg> Cards</button>
      <button class="k-tab" role="tab" id="dir-tab-list" aria-controls="dir-panel-list" aria-selected="false" tabindex="-1" type="button"><svg class="k-icon" aria-hidden="true"><use href="kit/assets/icons.svg#i-list"/></svg> List</button>
    </div>
    <div class="k-tabpanel" role="tabpanel" id="dir-panel-cards" aria-labelledby="dir-tab-cards" tabindex="0">
      <div class="k-team">
${peopleCards(people)}
      </div>
    </div>
    <div class="k-tabpanel" role="tabpanel" id="dir-panel-list" aria-labelledby="dir-tab-list" tabindex="0" hidden>
${peopleList(people)}
    </div>
  </div>`;
}

function eventsBody(events) {
  if (!events.length) return `  <p data-edit-key="events-empty">No events are listed yet.</p>`;
  const groups = new Map();
  for (const e of events) { const d = e.day || "Coming up"; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(e); }
  let n = 0;
  return `  <div class="k-events">
${[...groups.entries()].map(([day, items]) => `    <div class="k-events__day">
      <h3 class="k-events__date"><span class="k-events__dow">${esc(day)}</span></h3>
      <ul class="k-events__list">
${items.map((e) => {
    n += 1;
    return `        <li class="k-events__item">
          <p class="k-events__time" data-edit-key="event-${n}-when">${esc(e.when)}</p>
          <div class="k-events__what">
            <p class="k-events__name" data-edit-key="event-${n}-title">${esc(e.title)}</p>
            ${e.where ? `<p class="k-events__place" data-edit-key="event-${n}-where">${esc(e.where)}</p>` : ""}
            ${e.line ? `<p data-edit-key="event-${n}-line">${esc(e.line)}</p>` : ""}
          </div>
          ${e.status ? `<span class="k-events__status">${esc(e.status)}</span>` : ""}
        </li>`;
  }).join("\n")}
      </ul>
    </div>`).join("\n")}
  </div>`;
}

const DEFAULT_FIELDS = [
  { name: "organisation", label: "Organisation", type: "text", autocomplete: "organization" },
  { name: "email", label: "Email address", type: "email", required: true, hint: "We reply to this address.", autocomplete: "email" },
  { name: "message", label: "What are you looking for?", type: "textarea", required: true, rows: 5 }
];
function formFields(def, pageKey) {
  const fields = def.fields && def.fields.length ? def.fields : DEFAULT_FIELDS;
  return fields.map((f, i) => {
    const id = `f-${pageKey}-${f.name}`;
    const label = f.required ? esc(f.label) : `${esc(f.label)} <span class="k-field__optional">(optional)</span>`;
    const hint = f.hint ? `<p class="k-field__hint" id="${id}-hint" data-edit-key="form-${pageKey}-${f.name}-hint">${esc(f.hint)}</p>` : "";
    const described = f.hint ? ` aria-describedby="${id}-hint"` : "";
    const req = f.required ? " required" : "";
    let control;
    if (f.type === "textarea") control = `<textarea id="${id}" name="${esc(f.name)}" rows="${f.rows || 5}"${described}${req}></textarea>`;
    else if (f.type === "select") control = `<select id="${id}" name="${esc(f.name)}"${described}${req}>${(f.options || []).map((o) => `<option>${esc(o)}</option>`).join("")}</select>`;
    else if (f.type === "checkbox") control = `<input id="${id}" name="${esc(f.name)}" type="checkbox"${described}>`;
    else control = `<input id="${id}" name="${esc(f.name)}" type="${esc(f.type || "text")}"${f.autocomplete ? ` autocomplete="${esc(f.autocomplete)}"` : ""}${described}${req}>`;
    return `      <div class="k-field"><label for="${id}">${label}</label>${hint}${control}</div>`;
  }).join("\n");
}

/* A real form scaffold: the spec's fields, the spec's action. With an
   action, the form posts there; without one it is an honest scaffold —
   the runtime validates in the browser, ties errors to fields, and
   says plainly that nothing was sent (with the client-only form of
   the error reference: the E-number alone, per the pattern). */
function formBlock(pageKey, def) {
  const action = def.action || "#";
  return `    <div class="k-form__summary" data-form-summary role="alert" hidden></div>
    <form class="k-form" method="post" action="${esc(action)}" data-kit-form="${esc(pageKey)}" novalidate>
${formFields(def, pageKey)}
      <button class="k-btn" type="submit">${esc(def.submitLabel || "Send")}</button>
    </form>
    ${def.action ? "" : `<p data-edit-key="form-${pageKey}-note">This form is not connected yet — nothing you send here reaches anyone. The site wires it to its approved route before launch.</p>`}`;
}

function memberHomeBody(mh) {
  const todos = mh.todos || [], shifts = mh.shifts || [], training = mh.training || [];
  const list = (items, key, render) => items.length
    ? `<ul class="k-member__list">${items.map((it, i) => `<li>${render(it, i)}</li>`).join("")}</ul>`
    : `<p data-edit-key="member-${key}-empty">Nothing here right now.</p>`;
  return `  <section class="k-section" aria-labelledby="member-todo-h">
    <h2 id="member-todo-h" data-edit-key="member-todo-title">To do</h2>
    ${list(todos, "todo", (t) => `${t.count != null ? `<span class="k-count">${esc(t.count)}</span> ` : ""}<a class="k-link" href="${esc(t.href || "#")}">${esc(t.label)}</a>`)}
  </section>
  <section class="k-section" aria-labelledby="member-shifts-h">
    <h2 id="member-shifts-h" data-edit-key="member-shifts-title">Your next shifts</h2>
    ${list(shifts, "shifts", (s) => `<strong>${esc(s.label)}</strong> — ${esc(s.when)}`)}
  </section>
  <section class="k-section" aria-labelledby="member-training-h">
    <h2 id="member-training-h" data-edit-key="member-training-title">Training</h2>
    ${list(training, "training", (t) => `${esc(t.label)} — ${esc(t.state)}`)}
  </section>`;
}

/* Admin groups: the spec's own groups and cards when it gives them;
   otherwise one neutral card per named feature — the site's facts,
   never another organisation's sample data (proof 2, gap C-3). */
function adminBody() {
  const groups = cfg.adminGroups && cfg.adminGroups.length ? cfg.adminGroups
    : (cfg.adminFeatures || []).map((f) => ({ title: f[0].toUpperCase() + f.slice(1), cards: [{ title: f[0].toUpperCase() + f.slice(1), line: `The ${f} tools for ${cfg.name}.`, href: `#${f}`, search: f }] }));
  if (!groups.length) return `  <p data-edit-key="admin-empty">No admin tools are configured for this site yet.</p>`;
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const rail = groups.map((g, i) => `        <li><a href="#${slug(g.title)}"${i === 0 ? ' aria-current="page"' : ""}>${esc(g.title)}</a></li>`).join("\n");
  const body = groups.map((g) => `      <div class="k-admin__group" id="${slug(g.title)}" data-admin-group>
        <h3 data-edit-key="admin-${slug(g.title)}-title">${esc(g.title)}</h3>
        <div class="k-admin__cards">
${(g.cards || []).map((c, ci) => `          <article class="k-admin__card" data-admin-card data-search="${esc(c.search || c.title)}">
            <h4><a class="k-link" href="${esc(c.href || "#")}" data-edit-key="admin-${slug(g.title)}-${ci + 1}-title">${esc(c.title)}</a></h4>
            <p data-edit-key="admin-${slug(g.title)}-${ci + 1}-line">${esc(c.line || "")}</p>
            ${c.state ? `<p class="k-admin__state" data-edit-key="admin-${slug(g.title)}-${ci + 1}-state">${esc(c.state)}</p>` : ""}
          </article>`).join("\n")}
        </div>
      </div>`).join("\n");
  return `  <div class="k-admin">
    <nav class="k-admin__rail" aria-label="Admin sections">
      <h2 class="k-admin__railtitle" data-edit-key="admin-rail-title">Admin</h2>
      <ul>
${rail}
      </ul>
    </nav>
    <div class="k-admin__main">
      <form class="k-admin__search" role="search">
        <label for="admin-q" data-edit-key="admin-search-label">Find in Admin</label>
        <input id="admin-q" type="search" data-admin-search placeholder="Type a tool's name">
      </form>
${body}
      <p class="k-admin__noresults" data-admin-noresults hidden data-edit-key="admin-noresults">No tool matches that search. Try a shorter word, or browse the sections on the left.</p>
    </div>
  </div>`;
}

/* --- assemble pages --- */
const TITLES = { home: "Home", product: "Product", info: "Information", plans: "Plans", form: "Register interest", "confidential-form": "Write to us", billing: "Pay an invoice", "legal-centre": "Legal", "legal-doc": "Legal document", about: "About", contact: "Contact", "404": "Page not found", admin: "Admin", signin: "Sign in", directory: "Directory", events: "Events", "member-home": "Member home" };
const usedComps = new Set(["buttons-links", "programme-panels", "section-shell", "schema-form"]);
if (cfg.funder) { usedComps.add("dialog"); usedComps.add("footer"); }
if (cfg.pages.some((p) => ["404", "signin", "form", "confidential-form"].includes(p))) usedComps.add("error-reference");
if (cfg.pages.includes("confidential-form")) usedComps.add("sealed-panel");
if (cfg.pages.includes("directory")) { usedComps.add("team-directory"); usedComps.add("segmented-control"); }
if (cfg.pages.includes("events")) usedComps.add("event-list");
if (cfg.images && cfg.images.hero) usedComps.add("hero-media");
if (cfg.pages.includes("member-home")) usedComps.add("empty-state");
for (const sp of cfg.sectionPages || []) for (const s of sp.sections) {
  if (s === "choir-people") { usedComps.add("team-directory"); }
}
const comps = expandComponents([...(cfg.components || []), ...usedComps]);
const cssLinks = [...comps].sort().map((c) => `<link rel="stylesheet" href="kit/components/${c}/component.css">`).join("\n");
const jsTags = [...comps].sort()
  .filter((c) => existsSync(join(kitRoot, "components", c, "component.js")))
  .map((c) => `<script src="kit/components/${c}/component.js"></script>`).join("\n");
const navItems = cfg.navigation.map((n) => `<li><a class="k-nav__link" href="${n.href}">${n.label}</a></li>`).join("");
const navItemsMobile = cfg.navigation.map((n) => `<li><a class="k-mnav__link" href="${n.href}">${n.label}</a></li>`).join("");
const footerNavItems = cfg.navigation.map((n) => `<li><a href="${n.href}">${n.label}</a></li>`).join("");
/* The footer template appends ". All rights reserved." after the
   entity; an entity that already ends in a full stop rendered a
   doubled one ("Inc.. All rights reserved.") on every page
   (proof 2, gap P-6). Normalise the fact, not the template. */
const legalEntity = (cfg.legalEntity || cfg.name).replace(/\.$/, "");
const themeLinkFor = (theme) => (theme === "none" || !theme ? "" : `<link rel="stylesheet" href="kit/tokens/themes/${theme}.css">\n`) +
  (cfg.brandColor ? `<link rel="stylesheet" href="assets/brand.css">\n` : "");
const fill = (tpl, page, extra = {}) => tpl
  .replaceAll("{{title}}", extra.title || TITLES[page] || page)
  .replaceAll("{{announce}}", extra.announce || "")
  .replaceAll("{{sections}}", extra.sections || "")
  .replaceAll("{{name}}", cfg.name)
  .replaceAll("{{legalEntity}}", legalEntity)
  .replaceAll("{{purpose}}", cfg.purpose)
  .replaceAll("{{audience}}", cfg.audience)
  .replaceAll("{{contactEmail}}", cfg.contactEmail || "hello@example.org")
  .replaceAll("{{year}}", String(new Date().getFullYear()))
  .replaceAll("{{themeLink}}", themeLinkFor(extra.theme || cfg.theme))
  .replaceAll("{{componentCss}}", cssLinks + "\n")
  .replaceAll("{{componentJs}}", jsTags)
  .replaceAll("{{funderBlock}}", funderBlock)
  .replaceAll("{{directoryBody}}", extra.directoryBody || "")
  .replaceAll("{{eventsBody}}", extra.eventsBody || "")
  .replaceAll("{{formBlock}}", extra.formBlock || "")
  .replaceAll("{{memberBody}}", extra.memberBody || "")
  .replaceAll("{{adminBody}}", extra.adminBody || "")
  .replaceAll("{{aboutImage}}", extra.aboutImage || "")
  .replaceAll("{{homeSection}}", extra.homeSection || "")
  .replaceAll("{{extraCss}}", extra.extraCss || "")
  .replaceAll("{{navItemsMobile}}", navItemsMobile)
  .replaceAll("{{footerNavItems}}", footerNavItems)
  .replaceAll("{{navItems}}", navItems);

/* Spec copy (kit 1.2.0): the spec's own words for a page's edit keys,
   substituted into the rendered page — so spec-supplied content is
   what renders and what the Tier 1 content source seeds (gap A-3). */
const applyCopy = (html) => {
  let out = html;
  for (const [key, value] of Object.entries(cfg.copy || {})) {
    const re = new RegExp(`(data-edit-key="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>)[^<]*(</)`, "g");
    out = out.replace(re, (m, open, close) => open + esc(value) + close);
  }
  return out;
};

const built = [];
const pageFile = (page) => {
  if (page === "home") return "index.html";
  if (page === "signin" && !cfg.pages.includes("home")) return "index.html";
  if (page === "admin" && !cfg.pages.includes("home") && !cfg.pages.includes("signin")) return "index.html";
  return page + ".html";
};
const extrasFor = (page) => {
  const extra = {};
  if (page === "home" && imagePaths.hero) {
    extra.heroMedia = `<section class="k-hero-media">
  <div class="k-hero-media__words">
    <p class="k-hero__kicker" data-edit-key="hero-kicker">${esc(cfg.audience)}</p>
    <h1 data-edit-key="hero-title">${esc(cfg.name)}</h1>
    <p class="k-hero__lede" data-edit-key="hero-lede">${esc(cfg.purpose)}</p>
  </div>
  <div class="k-hero-media__collage">
    <img class="k-hero-media__photo k-hero-media__photo--a" src="${imagePaths.hero}" alt="" data-edit-key="hero-image-alt">
    ${imagePaths["hero-2"] ? `<img class="k-hero-media__photo k-hero-media__photo--b" src="${imagePaths["hero-2"]}" alt="">` : ""}
    ${imagePaths["hero-3"] ? `<img class="k-hero-media__photo k-hero-media__photo--c" src="${imagePaths["hero-3"]}" alt="">` : ""}
  </div>
</section>`;
  }
  if (page === "home" && (cfg.homeCards || []).length) {
    /* The "What we do" cards are the spec's facts. Until this change
       the template carried placeholder cards ("First thing / Replace
       with a verified fact…") that shipped as the site's copy
       (proof 2, gap A-3); with no cards in the spec, no card section
       renders at all. */
    extra.homeSection = `  <section class="k-section" aria-labelledby="home-cards-h">
    <h2 id="home-cards-h" data-edit-key="home-cards-title">What we do</h2>
    <div class="k-card-grid">
${cfg.homeCards.map((c, i) => `      <article class="k-card k-card--accent-${(i % 3) + 1}"><h3 data-edit-key="card-${i + 1}-title">${esc(c.title)}</h3><p data-edit-key="card-${i + 1}-body">${esc(c.line)}</p>${c.href ? `<p><a class="k-link" href="${esc(c.href)}">In full</a></p>` : ""}</article>`).join("\n")}
    </div>
  </section>`;
  }
  if (page === "directory") extra.directoryBody = directoryBody(cfg.people || []);
  if (page === "events") extra.eventsBody = (imagePaths.programmes ? `<figure class="k-events__figure"><img src="${imagePaths.programmes}" alt="" data-edit-key="events-image-alt"></figure>\n` : "") + eventsBody(cfg.events || []);
  if (page === "form") extra.formBlock = formBlock("form", (cfg.forms || {}).form || { fields: [] });
  if (page === "confidential-form") extra.formBlock = formBlock("confidential-form", (cfg.forms || {})["confidential-form"] || { fields: [] });
  if (page === "member-home") { extra.memberBody = memberHomeBody(cfg.memberHome || {}); extra.extraCss = `<link rel="stylesheet" href="assets/member-home.css">\n`; }
  if (page === "admin") extra.adminBody = adminBody();
  if (page === "about" && imagePaths.about) extra.aboutImage = `<figure class="k-about__figure"><img src="${imagePaths.about}" alt="" data-edit-key="about-image-alt"></figure>`;
  return extra;
};
for (const page of cfg.pages) {
  const tpl = readFileSync(join(kitRoot, "builder", "templates", page + ".html"), "utf8");
  const out = pageFile(page);
  const extras = extrasFor(page);
  let html = fill(tpl, page, extras);
  /* With a supplied hero photograph, the home page's text hero is
     replaced by the hero-media split (the photograph the brief
     supplied, in Public's manner) — the template's text hero stands
     when no image is supplied. */
  if (page === "home" && extras.heroMedia) html = html.replace(/<section class="k-hero">[\s\S]*?<\/section>/, extras.heroMedia);
  writeFileSync(join(target, out), applyCopy(html));
  built.push(out);
}
if (cfg.pages.includes("member-home")) {
  mkdirSync(join(target, "assets"), { recursive: true });
  writeFileSync(join(target, "assets", "member-home.css"), `/* Member home — generated by the kit builder for ${cfg.name}.
   The member home's own furniture (to-do counts, shift and training
   lists), drawn with the kit's tokens. Urgency counts take the danger
   fill with white numbers (the count-badge rule). */
.k-member__list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.k-count { display: inline-flex; align-items: center; justify-content: center; min-width: 1.75rem; height: 1.75rem; padding: 0 var(--space-1); border-radius: var(--radius-pill); background: var(--color-error); color: var(--palette-white); font-weight: 700; }
`);
}

/* --- section-composed pages (refinement Pass 2): a page is an ordered
   list of named section fragments from builder/sections/. Each fragment
   is wrapped in a [data-k-section] element — that wrapper is what the
   Tier 2 editor addresses. A fragment
   name may also name a COMPONENT: the component's own markup is then
   composed into the page (kit 1.2.0, gap A-4 — before this, a spec's
   component list was vendored and linked but composed nothing). --- */
const sectionsTpl = readFileSync(join(kitRoot, "builder", "templates", "sections-page.html"), "utf8");
const composedComps = new Set();
for (const sp of cfg.sectionPages || []) {
  const body = sp.sections.map((name) => {
    const fragPath = join(kitRoot, "builder", "sections", name + ".html");
    if (existsSync(fragPath)) {
      let frag = readFileSync(fragPath, "utf8");
      if (name === "choir-people") frag = frag.replaceAll("{{peopleCards}}", peopleCards(cfg.people || []));
      return `<div data-k-section="${name}">\n${frag}\n</div>`;
    }
    const compPath = join(kitRoot, "components", name, "component.html");
    if (existsSync(compPath)) { composedComps.add(name); return `<div data-k-section="${name}">\n${readFileSync(compPath, "utf8")}\n</div>`; }
    console.log(`init: section "${name}" is neither a fragment in builder/sections/ nor a component — page ${sp.file} skips it.`);
    return "";
  }).join("\n");
  const announce = sp.announce ? `<div class="k-announce k-announce--demo" role="region" aria-label="Demonstration notice"><p>${sp.announce}</p></div>\n` : "";
  writeFileSync(join(target, sp.file), applyCopy(fill(sectionsTpl, "sections", { title: sp.title, sections: body, announce, theme: sp.theme || (cfg.pageThemes || {})[sp.file] })));
  built.push(sp.file);
}

/* Per-page themes (the mesh mechanism, kit 1.2.0): a page named in the
   spec's pageThemes is re-filled with that theme's stylesheet instead
   of the site theme. A theme is a page-global token layer, so a mesh
   combines the types page by page inside one navigation and one
   site — two identities cannot blend inside a single page. */
for (const [key, theme] of Object.entries(cfg.pageThemes || {})) {
  /* Keys may name the page ("member-home") or its file
     ("member-home.html"); both are accepted. */
  const file = key.endsWith(".html") ? key : pageFile(key);
  if (!built.includes(file)) continue;
  const page = file === "index.html" ? (cfg.pages.includes("home") ? "home" : "signin") : file.replace(/\.html$/, "");
  const tplPath = join(kitRoot, "builder", "templates", page + ".html");
  if (!existsSync(tplPath)) continue;
  const tpl = readFileSync(tplPath, "utf8");
  const extras = extrasFor(page);
  let html = fill(tpl, page, { ...extras, theme });
  if (page === "home" && extras.heroMedia) html = html.replace(/<section class="k-hero">[\s\S]*?<\/section>/, extras.heroMedia);
  writeFileSync(join(target, file), applyCopy(html));
}

/* --- the form runtime: copied (not vendored) when a form page exists.
   It validates in the browser, ties errors to fields per the
   schema-form pattern, and renders the client-only error reference. --- */
if (cfg.pages.some((p) => ["form", "confidential-form", "signin"].includes(p))) {
  mkdirSync(join(target, "assets"), { recursive: true });
  copyFileSync(join(kitRoot, "builder", "form-runtime.js"), join(target, "assets", "form-runtime.js"));
  for (const f of built) {
    const p = join(target, f);
    writeFileSync(p, readFileSync(p, "utf8").replace("</body>", `<script src="assets/form-runtime.js"></script>\n</body>`));
  }
}

/* Report the spec components no page composed (gap A-4's other half:
   vendored and linked is not the same as used). */
{
  const pageText = built.map((f) => readFileSync(join(target, f), "utf8")).join("\n");
  const classUse = { "hero-media": "k-hero-media", "event-list": "k-events", "team-directory": "k-person", "segmented-control": "k-tabs", "sealed-panel": "k-sealed-panel", "error-reference": "k-error-reference", "dialog": "k-dialog", "footer": "k-footer", "empty-state": "k-empty" };
  for (const c of cfg.components || []) {
    const marker = classUse[c];
    if (marker && !pageText.includes(marker) && !composedComps.has(c))
      console.log(`init: component "${c}" is vendored and linked but no built page composes it — name it as a section of a sectionPage, or use a page template that composes it.`);
  }
}

/* --- editing: there is no demonstration surface to switch on. The
   builder shipped one until 9 December 2026 (the `editorDemo` spec flag);
   Nicholas retired it the same day (ADR-009): the kit's Tier 2 editor is
   the production editor ported from SPILL (editing/edit-layer/), adopted
   by a site with its own backend under editing/EDIT-LAYER-CONTRACT.md —
   it is vendored by sync like the rest of editing/, never generated here.
   A spec naming `editorDemo` now fails validation (the schema's property
   set is closed), so the demonstration cannot be switched on again. --- */

/* --- Tier 1+: central content source, seeded from the pages' edit keys ---
   Every string is born classified (text provenance, Nicholas's ruling
   9 Dec 2026): the `sources` map records, per key, owner (his words),
   approved (a named record), or kit-draft (builder/fragment wording —
   unfinished). Text a fragment carried in is kit-draft by construction;
   only the spec's own copy and the spec's recorded facts classify as
   approved at birth, with site.config.json named as their record. A
   string whose classification cannot be proven falls to kit-draft —
   visibly a draft, never silently finished (gates/check-text-provenance.mjs
   lists every kit-draft string at handover). */
if (cfg.editingTier >= 1) {
  mkdirSync(join(target, "content"), { recursive: true });
  const keys = {};
  for (const f of built) {
    for (const m of readFileSync(join(target, f), "utf8").matchAll(/data-edit-key="([^"]+)"[^>]*>([^<]*)</g)) keys[m[1]] = m[2].trim();
  }
  const specFacts = [cfg.name, cfg.purpose, cfg.audience, cfg.contactEmail].filter((x) => typeof x === "string" && x.trim());
  const sources = {};
  for (const [k, v] of Object.entries(keys)) {
    if (cfg.copy && typeof cfg.copy[k] === "string" && cfg.copy[k].trim() === v)
      sources[k] = { source: "approved", record: "site.config.json — the spec's copy for this key" };
    else if (specFacts.includes(v))
      sources[k] = { source: "approved", record: "site.config.json — the spec's recorded facts (name, purpose, audience, contact)" };
    else sources[k] = { source: "kit-draft" };
  }
  writeFileSync(join(target, "content", "content.json"), JSON.stringify({ _about: "Tier 1 content source: the single home for this site's editable text. Keys match data-edit-key attributes in the pages. `sources` records each string's provenance — owner (Nicholas's words), approved (a named record), or kit-draft (builder/fragment wording, unfinished). See the kit's editing/ guide and gates/check-text-provenance.mjs.", values: keys, sources }, null, 2) + "\n");
}

/* --- site instructions + readme + placeholder inventory --- */
writeFileSync(join(target, "AGENTS.md"), `# ${cfg.name} — site instructions

- Purpose: ${cfg.purpose}
- Audience: ${cfg.audience}
- Built from badger-gather-kit ${version} (vendored under \`kit/\`, record in \`KIT-VERSION\`). The kit's AGENTS.md is the map for shared standards; this file holds only what is specific to this site.
- Editing tier: ${cfg.editingTier} (0 = config only · 1 = content source in \`content/\` · 2 = in-browser edit layer, needs this site's own backend).
- Accessibility target: ${cfg.accessibilityTarget || "WCAG 2.2 AA"}. Deployment: ${cfg.deployment}.
- Rules that bind here: tokens only (no raw values in page CSS); every user-visible text carries a \`data-edit-key\` at Tier 1+; every string in \`content/content.json\` carries a source (owner / approved with its record / kit-draft) and kit-draft text is unfinished — replace it with verified wording and record the new source, or have the survivor named with the owner's approval, before the site is presented as done; no secrets in front-end code or in \`site.config.json\`; visual baselines are never auto-approved.
- Checks: \`node kit/gates/run-gates.mjs .\` from this directory. Tests: see \`tests/\`.
`);
writeFileSync(join(target, "README.md"), `# ${cfg.name}

A static website generated by the badger-gather-kit builder (kit ${version}). No build step: open the HTML files, or serve the folder (\`python3 -m http.server\`).

- Facts about the site: \`site.config.json\` (schema-validated; facts only, never secrets).
- Vendored kit files: \`kit/\` with the pinned record in \`KIT-VERSION\`. Update deliberately: \`node <kit>/builder/sync.mjs .\` — locally modified vendored files are reported, not overwritten.
- Checks: \`node kit/gates/run-gates.mjs .\` (reports; never blocks).
- Tests: \`tests/\` — Playwright journeys and axe scans for this site's pages.
`);
writeFileSync(join(target, "PLACEHOLDERS.md"), `# Placeholder and incomplete-item inventory — ${cfg.name}

Generated ${new Date().toISOString()} by the kit builder. Every item below is template text or an unwired flow; nothing here is a finished claim about the organisation. Content the spec supplied (its copy, people, events, and form fields) renders as given and is recorded as approved-from-the-spec in the content source.

| Item | State | What finishes it |
|---|---|---|
| Body copy | measured by the provenance gate | \`content/content.json\` records a source per string (owner / approved / kit-draft). Run \`node kit/gates/check-text-provenance.mjs .\`: this item is finished when the report shows zero kit-draft strings, or each survivor is named in the handover with the owner's approval. The list is checked and must shrink — it is not an inventory to keep current. |
| Form submissions | scaffold | Each form carries the spec's fields and posts to the spec's action where one is named; a form with no action validates in the browser and says plainly that nothing was sent. |
| Sign-in (if built) | demonstration surface | The sign-in page is the kit's auth pattern as a page: it demonstrates the surface and its error reference. A live site wires it to its real sign-in backend. |
| Invoice lookup (if the billing page was chosen) | demonstration | Connect to the billing backend; amounts come from the server, payment on the provider's hosted page only. |
| Logo / brand mark | placeholder | Add the real mark; the header brand is text until then. |
`);
mkdirSync(join(target, "tests"), { recursive: true });
writeFileSync(join(target, "tests", "site.spec.mjs"), `// Site tests scaffold — copied from the kit harness pattern (tests/ in the kit).
// Journeys for THIS site's real workflows belong here; the kit's gallery
// suite covers the components. Run: npx playwright test (see kit tests/README.md).
import { test, expect } from "@playwright/test";
test("home page loads and has one h1", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator("h1")).toHaveCount(1);
});
`);
console.log(`init: built ${cfg.name} at ${target} — pages: ${built.join(", ")}; editing tier ${cfg.editingTier}; kit ${version} vendored.`);
console.log("init: next — replace placeholder copy (PLACEHOLDERS.md; the provenance gate lists the kit-draft strings), run the gates, and do the visual self-review before showing anyone.");
