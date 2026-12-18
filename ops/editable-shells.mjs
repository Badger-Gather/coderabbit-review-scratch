#!/usr/bin/env node
/* The static half of the editability guard (3 December 2026): the parts of a page the
 * JavaScript crawl (ops/editable.mjs) cannot see, because they are read with JavaScript
 * off or before any script runs — each shell's <noscript> paragraph, the Safety Exit
 * label, the <title> a browser tab shows before the page's own script replaces it, the
 * meta description a search engine or a link preview reads, and the web app manifest.
 * Every one of those words is website text: it lives in the copy registry (the panel.*,
 * home.meta.* and per-page meta keys), and this scan holds the shipped shells to the
 * registry's own starting words, so a shell that drifts from the text the editor edits
 * is reported here. Report only — like every gate in this repo, it never blocks a
 * publish or a landing (owner ruling, 3 December 2026): the findings go to the next
 * builder, who fixes them with immediate effect.
 *
 * Run it directly (node ops/editable-shells.mjs) to see the findings on their own;
 * npm run check runs it as part of its editability step. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

/* Each shell: its file, the registry key its <title> must equal, the key its meta
 * description must equal (null where the shell carries none), and the key its
 * <noscript> paragraph must equal (null where it carries none). The embed shell's
 * title is its own key (home.meta.embedTitle): the embed page's script replaces the
 * tab title with home.meta.title once it runs, but the title shipped in the shell is
 * the one a slow or scriptless load shows, and it is edited as its own text. */
const SHELLS = [
  { file: "site/index.html", title: "home.meta.title", description: "home.meta.description", noscript: "panel.noscript.submit" },
  { file: "site/info/index.html", title: "home.meta.title", description: "home.meta.description", noscript: "panel.noscript.page" },
  { file: "site/apply/index.html", title: "apply.meta.title", description: "apply.meta.description", noscript: null },
  { file: "site/join/index.html", title: "join.meta.title", description: null, noscript: null },
  { file: "site/response/index.html", title: "response.meta.title", description: null, noscript: null },
  { file: "site/status/index.html", title: "uptime.meta.title", description: "uptime.meta.description", noscript: "panel.noscript.page" },
  { file: "site/platform/index.html", title: "platform.meta.title", description: "platform.meta.description", noscript: "panel.noscript.page" },
  { file: "site/portal/index.html", title: "portal.meta.title", description: null, noscript: null },
  { file: "site/embed/index.html", title: "home.meta.embedTitle", description: "home.meta.description", noscript: "panel.noscript.submit" },
];

const text = (html, re) => {
  const m = re.exec(html);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
};

export async function shellFindings(root = ROOT) {
  const { defaults } = await import("../site/shared/registry.mjs");
  const { CAMPUS } = await import("../site/shared/campus.generated.mjs");
  const words = defaults();
  const findings = [];
  for (const shell of SHELLS) {
    const file = path.join(root, shell.file);
    if (!fs.existsSync(file)) { findings.push(`${shell.file}: the shell is missing`); continue; }
    const html = fs.readFileSync(file, "utf8");
    const title = text(html, /<title>([^<]*)<\/title>/);
    if (title !== words[shell.title]) findings.push(`${shell.file}: its title reads "${title}" but the editable text ${shell.title} reads "${words[shell.title]}"`);
    if (shell.description) {
      const desc = text(html, /<meta name="description" content="([^"]*)"/);
      if (desc !== words[shell.description]) findings.push(`${shell.file}: its meta description reads "${desc}" but the editable text ${shell.description} reads "${words[shell.description]}"`);
    }
    if (shell.noscript) {
      const para = text(html, /<noscript>\s*<p[^>]*>([\s\S]*?)<\/p>/);
      if (para !== words[shell.noscript]) findings.push(`${shell.file}: its no-JavaScript paragraph reads "${para}" but the editable text ${shell.noscript} reads "${words[shell.noscript]}"`);
    }
    /* The Safety Exit label: every shell that carries the exit link carries it as the
     * panel.safetyExit text (the embed shell carries no exit link at all — it is a bare
     * form frame — so it is checked for its absence staying an absence only by the
     * crawl's page furniture rules, not here). */
    const exit = text(html, /<span data-copy="panel\.safetyExit">([^<]*)<\/span>/);
    if (html.includes("safety-exit") && exit !== words["panel.safetyExit"])
      findings.push(`${shell.file}: its Safety Exit label reads "${exit}" but the editable text panel.safetyExit reads "${words["panel.safetyExit"]}"`);
  }
  const manifestPath = path.join(root, "site/manifest.webmanifest");
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (manifest.name !== words["home.meta.title"]) findings.push(`site/manifest.webmanifest: its name reads "${manifest.name}" but the editable text home.meta.title reads "${words["home.meta.title"]}"`);
      if (manifest.short_name !== CAMPUS.campus.programShortName) findings.push(`site/manifest.webmanifest: its short name reads "${manifest.short_name}" but the campus's program short name reads "${CAMPUS.campus.programShortName}"`);
      if (manifest.description !== words["home.meta.description"]) findings.push(`site/manifest.webmanifest: its description reads "${manifest.description}" but the editable text home.meta.description reads "${words["home.meta.description"]}"`);
    } catch (e) { findings.push(`site/manifest.webmanifest: it does not parse (${e.message})`); }
  }
  return findings;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const found = await shellFindings();
  for (const f of found) console.log(`UNEDITABLE SHELL ${f}`);
  console.log(`editable-shells: ${found.length} finding(s)`);
}
