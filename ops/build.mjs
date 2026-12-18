#!/usr/bin/env node
/* npm run build — what Netlify runs. First the campus module is generated from the campus config the build is for
 * (CAMPUS_CONFIG, default campus/badger.json; ops/gen-campus.mjs refuses a config with a P0 finding), then the
 * build stamp is written (ops/gen-build-info.mjs: the version, commit, build time and highest migration of this
 * build, into site/shared/build-info.generated.mjs), then the safety checks (ops/check.mjs; a failed check stops
 * the deploy), then the deployable site: dist/, a cleaned copy of site/ (ops/artifact.mjs), read back once more
 * before netlify.toml publishes it. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildArtifact, auditArtifact, OUT } from "./artifact.mjs";
import { fileURLToPath } from "node:url";
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const gen = spawnSync(process.execPath, ["ops/gen-campus.mjs"], { stdio: "inherit", env: process.env });
if (gen.status !== 0) process.exit(gen.status ?? 1);
const stamp = spawnSync(process.execPath, ["ops/gen-build-info.mjs"], { stdio: "inherit", env: process.env });
if (stamp.status !== 0) process.exit(stamp.status ?? 1);
const r = spawnSync(process.execPath, ["ops/check.mjs"], { stdio: "inherit" });
if (r.status !== 0) process.exit(r.status ?? 1);
try {
  // The portal's code travels with the functions, not the site (exposure fix 3, 30 November 2026):
  // buildArtifact writes it apart, and the router serves it to signed-in callers only.
  const gatedOut = path.join(ROOT_DIR, "netlify", "portal-assets");
  const built = await buildArtifact(OUT, { gatedOut });
  const leaks = await auditArtifact(OUT, undefined, { gatedDir: gatedOut });
  for (const l of leaks) console.error(`ERROR [artifact] ${l}`);
  if (leaks.length) process.exit(1);
  // A campus whose title font is not Lazy Dog neither preloads nor ships it (multi-campus Phase 1, W5).
  // The @font-face rule stays in the CSS, unused: a browser fetches a face only when text is set in it.
  const { CAMPUS } = await import("../site/shared/campus.generated.mjs");
  // A campus that is not UW–Madison gets its own names in the bundle's static text and its own
  // manifest (multi-campus Phase 1, W6): the authored HTML carries UW's name in titles and the
  // brand line the scripts then draw over from the content defaults, and the manifest is a static
  // file. UW's own bundle is left byte for byte as authored.
  if (CAMPUS.campus.id !== "uw-madison") {
    const { subCampusString } = await import("../site/shared/campus-defaults.mjs");
    for (const page of ["index.html", "info/index.html", "portal/index.html", "apply/index.html", "join/index.html", "response/index.html", "status/index.html", "explore/index.html", "get-involved/index.html", "404.html", "robots.txt"]) {
      const p = path.join(OUT, page);
      if (fs.existsSync(p)) fs.writeFileSync(p, subCampusString(fs.readFileSync(p, "utf8")));
    }
    const mp = path.join(OUT, "manifest.webmanifest");
    if (fs.existsSync(mp)) {
      const m = JSON.parse(fs.readFileSync(mp, "utf8"));
      m.name = CAMPUS.campus.programName;
      m.short_name = CAMPUS.campus.programShortName;
      m.description = `Confidential written peer support from trained ${CAMPUS.campus.institutionName} Student Supporters.`;
      m.icons = [{ purpose: "any", sizes: "512x512", src: CAMPUS.brand.logoSquare, type: "image/png" }];
      fs.writeFileSync(mp, JSON.stringify(m));
    }
    console.log(`build: bundle names and manifest written for ${CAMPUS.campus.id}`);
  }
  // The heading font's .otf is the owner's supplied original; the pages' @font-face loads the
  // .woff2 alone, so no page has ever fetched the .otf. It no longer ships in any campus's bundle
  // (the speed fixes, 2 December 2026); the file stays in site/assets/fonts as the original.
  { const p = path.join(OUT, "assets", "fonts", "lazydog.otf"); if (fs.existsSync(p)) fs.rmSync(p); }
  if (CAMPUS.brand.titleFont !== "Lazy Dog") {
    for (const page of ["index.html", "info/index.html"]) {
      const p = path.join(OUT, page);
      if (fs.existsSync(p)) fs.writeFileSync(p, fs.readFileSync(p, "utf8").split("\n").filter((l) => !l.includes("lazydog")).join("\n"));
    }
    for (const f of ["lazydog.woff2", "lazydog.otf"]) { const p = path.join(OUT, "assets", "fonts", f); if (fs.existsSync(p)) fs.rmSync(p); }
    console.log(`build: title font is ${CAMPUS.brand.titleFont}, so no Lazy Dog preload or font file is in this campus's bundle`);
  }
  console.log(`build: ${path.relative(process.cwd(), OUT)}/ holds ${built.files.length} files, ${built.sourceBytes} → ${built.outputBytes} bytes`);
} catch (e) {
  console.error(`ERROR [build] ${e.message}`);
  process.exit(1);
}
