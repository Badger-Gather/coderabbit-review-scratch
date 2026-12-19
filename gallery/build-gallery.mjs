#!/usr/bin/env node
/* build-gallery.mjs — generates the gallery pages from the REAL component
   files (component.html markup, component.css, component.js), so the
   gallery can never drift from the library. Run after any component change:
     node gallery/build-gallery.mjs
   The gallery is also the Playwright test fixture (tests/). */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadOrder } from "../builder/dependencies.mjs";

const kit = join(dirname(fileURLToPath(import.meta.url)), "..");
const compDir = join(kit, "components");
const names = readdirSync(compDir, { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name).sort();

function readmeField(readme, label) {
  const m = readme.match(new RegExp("\\*\\*" + label + ":\\*\\*\\s*([\\s\\S]*?)(?=\\n\\n|\\n\\*\\*|$)"));
  return m ? m[1].trim() : "";
}

const bar = (title) => `
<header class="g-bar">
  <h1>${title}</h1>
  <div class="g-controls">
    <button class="k-btn k-btn--quiet" type="button" data-g-theme aria-pressed="false">Toggle dark</button>
    <button class="k-btn k-btn--quiet" type="button" data-g-focus aria-pressed="false">Show focus</button>
    <button class="k-btn k-btn--quiet" type="button" data-g-brand aria-pressed="false">Brand: Corporate theme</button>
    <a class="k-btn k-btn--quiet" href="index.html">All components</a>
  </div>
</header>`;

const head = (title, extraCss) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — badger-gather-kit gallery</title>
<link rel="stylesheet" href="../tokens/tokens.css">
<link rel="stylesheet" href="../tokens/base.css">
<link rel="stylesheet" id="g-brand-theme" href="../tokens/themes/corporate.css">
<link rel="stylesheet" href="../components/buttons-links/component.css">
${extraCss}<link rel="stylesheet" href="gallery.css">
</head>
<body>`;

let indexItems = "";
for (const name of names) {
  const dir = join(compDir, name);
  const html = readFileSync(join(dir, "component.html"), "utf8");
  const readme = readFileSync(join(dir, "README.md"), "utf8");
  const hasCss = existsSync(join(dir, "component.css"));
  const hasJs = existsSync(join(dir, "component.js"));
  const purpose = readmeField(readme, "Purpose");
  const states = readmeField(readme, "States");
  const a11y = readmeField(readme, "Accessibility duties");
  indexItems += `      <li><a class="k-link" href="${name}.html">${name}</a><br>${purpose}</li>\n`;
  /* Stylesheets in registry load order: the component's declared
     dependencies first (the head already carries buttons-links), then
     the component's own — a composite component's exhibits must render
     styled in the gallery exactly as they do on a built site. */
  const cssLinks = loadOrder(name)
    .filter((n) => n !== "buttons-links" && existsSync(join(compDir, n, "component.css")))
    .map((n) => `<link rel="stylesheet" href="../components/${n}/component.css">`)
    .join("\n");
  const page = `${head(name, cssLinks ? cssLinks + "\n" : "")}
${bar("Gallery — " + name)}
<main class="g-main">
  <div class="g-stage">
${html}
  </div>
  <div class="g-notes">
    <h2>About this component</h2>
    <p><strong>Purpose:</strong> ${purpose}</p>
    <p><strong>States:</strong> ${states}</p>
    <p><strong>Accessibility duties:</strong> ${a11y}</p>
    <p>Full contract: <code>components/${name}/README.md</code>. Resize the window to check mobile behaviour; use “Show focus” to see the focus treatment without a keyboard.</p>
  </div>
</main>
<script src="gallery.js"></script>
${hasJs ? `<script src="../components/${name}/component.js"></script>\n` : ""}</body>
</html>
`;
  writeFileSync(join(kit, "gallery", name + ".html"), page);
  console.log("gallery: built " + name + ".html");
}

/* tokens page — the palette, inspectable visually */
const tokenRows = [
  ["--color-bg", "Page background"], ["--color-surface", "Panel surface"], ["--color-surface-muted", "Muted surface"],
  ["--color-text", "Body text"], ["--color-heading", "Headings"], ["--color-action", "Primary action"],
  ["--color-link", "Links"], ["--color-border", "Borders"], ["--color-edge", "Structural ink edge"], ["--color-action-tint", "Action tint"], ["--color-focus", "Focus outline"],
  ["--color-error", "Error"], ["--color-success", "Success"], ["--color-warning", "Warning"], ["--color-info", "Information"],
  ["--accent-1", "Programme accent 1"], ["--accent-2", "Programme accent 2"], ["--accent-3", "Programme accent 3"],
].map(([t, job]) => `      <tr><td><span class="g-swatch" style="background: var(${t})"></span><code>${t}</code></td><td>${job}</td></tr>`).join("\n");
writeFileSync(join(kit, "gallery", "tokens.html"), `${head("tokens", "")}
${bar("Gallery — tokens")}
<main class="g-main">
  <div class="g-notes"><h2>Semantic tokens (Layer 2)</h2>
  <p>Components consume these names only. Toggle dark or switch the brand theme above — the swatches follow, which is the layering working. Full contract: <code>tokens/tokens.md</code>.</p></div>
  <table class="g-table">
    <thead><tr><th scope="col">Token</th><th scope="col">Job</th></tr></thead>
    <tbody>
${tokenRows}
    </tbody>
  </table>
</main>
<script src="gallery.js"></script>
</body>
</html>
`);
console.log("gallery: built tokens.html");

writeFileSync(join(kit, "gallery", "index.html"), `${head("component gallery", "")}
${bar("badger-gather-kit — component gallery")}
<main class="g-main">
  <div class="g-notes">
    <h2>Every kit component, in its documented states</h2>
    <p>One page per component, rendered from the component's real files — this gallery is also the Playwright test fixture. Use the controls above for theme and focus inspection; resize for mobile behaviour.</p>
  </div>
  <ul class="g-list">
${indexItems}      <li><a class="k-link" href="tokens.html">tokens</a><br>The semantic token palette, inspectable visually.</li>
  </ul>
</main>
<script src="gallery.js"></script>
</body>
</html>
`);
console.log("gallery: built index.html (" + names.length + " components)");
