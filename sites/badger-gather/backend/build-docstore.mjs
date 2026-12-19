#!/usr/bin/env node
/* build-docstore.mjs — populate the document center's store
   (netlify/functions/_lib/docstore/) from the real documents, so the
   store never holds hand-copied content that can drift:
     node backend/build-docstore.mjs
   Sources, per file:
     mou.pdf                          copied from the document package's
     subscription-confirmation.pdf    sign-ready PDFs (the package in
     policy-*.pdf                     ~/workspace/badger-gather; override
                                      its root with $BG_PACKAGE_ROOT)
     invoice-bg-2027-0001.pdf         copied from the kit invoice
                                      generator's sample output
                                      (documents/invoice/sample/)
     invoice-bg-2026-0012.pdf         rendered by the kit invoice
                                      generator from
                                      docstore-sources/invoice-bg-2026-0012.json
     quote.pdf                        rendered from
                                      docstore-sources/quote-badger-supports.md
                                      in the package documents' house
                                      style (its document.css + the kit
                                      fonts), the quote document the
                                      kit's QUOTE.md proposed as a
                                      future build on that pattern.
   The script fails loudly on a missing source — a store file is never
   silently skipped. */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(here, "..");
const kitRoot = resolve(here, "..", "..", "..");
const storeDir = join(siteRoot, "netlify", "functions", "_lib", "docstore", "badger-supports");
const pkgRoot = process.env.BG_PACKAGE_ROOT || "/home/hatch/workspace/badger-gather/package/bss-badger-gather-package";
const signReady = join(pkgRoot, "sign-ready");

mkdirSync(storeDir, { recursive: true });
const done = [];
function place(name, produce) {
  const out = join(storeDir, name);
  produce(out);
  done.push(name);
  console.log(`docstore: ${name}`);
}

const copies = [
  ["01-mou.pdf", "mou.pdf"],
  ["02-subscription-confirmation.pdf", "subscription-confirmation.pdf"],
  ["04-public-website-policies.pdf", "policy-public-website.pdf"],
  ["05-connect-policies.pdf", "policy-connect.pdf"],
  ["06-spill-policies.pdf", "policy-spill.pdf"],
];
for (const [src, name] of copies) {
  place(name, (out) => copyFileSync(join(signReady, src), out));
}

place("invoice-bg-2027-0001.pdf", (out) =>
  copyFileSync(join(kitRoot, "documents", "invoice", "sample", "sample-invoice.pdf"), out));

place("invoice-bg-2026-0012.pdf", (out) =>
  execFileSync("node", [
    join(kitRoot, "documents", "invoice", "render.mjs"),
    join(here, "docstore-sources", "invoice-bg-2026-0012.json"),
    out,
  ], { stdio: "inherit" }));

/* Quote: render the committed Markdown source in the document
   package's house style. The converter covers the quote's own subset
   (headings, paragraphs, bullet lists, tables, bold). */
function mdToHtml(md) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  const lines = md.split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
      const cells = (r) => r.split("|").slice(1, -1).map((c) => c.trim());
      const [head, , ...body] = rows;
      out.push("<table><thead><tr>" + cells(head).map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>" +
        body.map((r) => "<tr>" + cells(r).map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>").join("") + "</tbody></table>");
    } else if (/^# /.test(line)) { out.push(`<h1>${inline(line.slice(2))}</h1>`); i++; }
    else if (/^## /.test(line)) { out.push(`<h2>${inline(line.slice(3))}</h2>`); i++; }
    else if (/^- /.test(line)) {
      const items = [];
      while (i < lines.length && /^- /.test(lines[i])) { items.push(lines[i].slice(2)); i++; }
      out.push("<ul>" + items.map((t) => `<li>${inline(t)}</li>`).join("") + "</ul>");
    } else if (line.trim() === "") { i++; }
    else {
      const para = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^(#|\||- )/.test(lines[i])) { para.push(lines[i]); i++; }
      out.push(`<p>${inline(para.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

const require = createRequire(join(kitRoot, "tests", "package.json"));
const { chromium } = require("playwright");
const fontBase = pathToFileURL(join(kitRoot, "tokens", "fonts") + "/").href;
const css = readFileSync(join(signReady, "document.css"), "utf8").split("{{FONT_BASE}}").join(fontBase);
const quoteMd = readFileSync(join(here, "docstore-sources", "quote-badger-supports.md"), "utf8");
const htmlPath = join(tmpdir(), "bg-quote.html");
writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${mdToHtml(quoteMd)}</body></html>`);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle" });
  await page.pdf({ path: join(storeDir, "quote.pdf"), format: "Letter", printBackground: true, preferCSSPageSize: true });
} finally {
  await browser.close();
}
done.push("quote.pdf");
console.log("docstore: quote.pdf");
console.log(`docstore built: ${done.length} file(s) in ${storeDir}`);
