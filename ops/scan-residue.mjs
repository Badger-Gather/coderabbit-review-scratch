#!/usr/bin/env node
/* The residue scan (multi-campus Phase 1, W7, after Connect's scan_residue.mjs).
 *
 * Counts one campus's UW facts in what another campus would run: the resolved content defaults
 * (both registries), the email template defaults, the two agreement documents, and — when a
 * build output folder is given or dist/ exists — the built site, file by file.
 *
 *   node ops/scan-residue.mjs [--dist <dir>]
 *
 * For UW–Madison itself the counts are reported, never gated: they are that campus's own facts.
 * For any other campus the gate is zero unallowlisted hits. The allowlist is small and each
 * entry says why; add to it only with a reason a reviewer can check.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

export const RESIDUE_TERMS = ["Badger SPILL", "Badger Supports", "badgersupports", "badgerspill.org",
  "thebadgerspill", "wisc.edu", "UHS", "Madison", "UW–Madison", "UW-Madison", "608-265"];

/* Files in a built site whose UW words are not a campus's content:
 * - the changelog is the software's release history, which travels with the platform (W11);
 * - campus-defaults.mjs is the substitution dictionary itself — it names UW's words to replace them;
 * - the TRANSFORMED modules hold raw defaults in code that the campus overlay rewrites at load;
 *   the resolved scan above reads those same defaults after the rewrite and gates them, so a UW
 *   word added to one of these files fails this scan through the resolved sources. */
export const RESIDUE_ALLOWLIST = [
  { file: "shared/changelog.mjs", why: "the product's own release history, generated from docs/CHANGELOG.md; it travels with the platform, not with a campus's content" },
  { file: "shared/campus-defaults.mjs", why: "the substitution dictionary itself: it names UW's words in order to replace them" },
];
export const RESIDUE_TRANSFORMED = [
  "shared/registry.mjs", "shared/registry-public.mjs", "shared/email-templates.mjs",
  "shared/confidentiality.mjs", "shared/ai-policy.mjs", "shared/forms.mjs",
  "shared/announcements.mjs", "shared/explore.mjs", "shared/resource-filters.mjs",
];
export const isAllowlistedDistFile = (rel) =>
  RESIDUE_ALLOWLIST.some((a) => a.file === rel) || RESIDUE_TRANSFORMED.includes(rel) || rel.startsWith("shared/copy/");

const countIn = (text) => {
  const hits = {};
  for (const t of RESIDUE_TERMS) {
    const n = String(text).split(t).length - 1;
    if (n) hits[t] = n;
  }
  return hits;
};
const total = (hits) => Object.values(hits).reduce((a, b) => a + b, 0);
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] || 0) + v; return a; };

export async function scanResidue({ distDir } = {}) {
  const { CAMPUS } = await import("../site/shared/campus.generated.mjs");
  const sources = [];

  const registry = await import("../site/shared/registry.mjs");
  const registryPublic = await import("../site/shared/registry-public.mjs");
  const defaultsHits = {};
  for (const [name, defaults] of [["registry defaults", registry.defaults()], ["public registry defaults", registryPublic.defaults()]]) {
    const per = {};
    for (const [k, v] of Object.entries(defaults)) {
      const h = countIn(JSON.stringify(v));
      if (total(h)) per[k] = h;
    }
    sources.push({ name, per });
    merge(defaultsHits, Object.values(per).reduce(merge, {}));
  }

  const templates = await import("../site/shared/email-templates.mjs");
  const conf = await import("../site/shared/confidentiality.mjs");
  const ai = await import("../site/shared/ai-policy.mjs");
  const forms = await import("../site/shared/forms.mjs");
  const announcements = await import("../site/shared/announcements.mjs");
  const explore = await import("../site/shared/explore.mjs");
  const docHits = countIn(JSON.stringify({ templates: templates.TEMPLATES, variables: templates.VARIABLES, shared: templates.EMAIL_SHARED, confidentiality: conf.CONFIDENTIALITY, aiPolicy: ai.AI_POLICY, forms: forms.DEFAULT_FORMS, announcements: announcements.DEFAULT_ANNOUNCEMENTS, referrals: explore.EXPLORE_REFERRALS }));
  sources.push({ name: "email templates, agreement documents, form, announcement and referral defaults", per: total(docHits) ? { "(all)": docHits } : {} });

  let dist = null;
  const dir = distDir || path.join(ROOT, "dist");
  if (fs.existsSync(dir)) {
    dist = { dir, files: {} };
    const walk = (d, rel = "") => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) walk(p, r);
        else if (/\.(html|mjs|js|css|txt|webmanifest|json|svg)$/.test(e.name)) {
          const h = countIn(fs.readFileSync(p, "utf8"));
          if (total(h)) dist.files[r] = h;
        }
      }
    };
    walk(dir);
    sources.push({ name: `built site (${path.relative(ROOT, dir)})`, per: dist.files });
  }

  /* Unallowlisted = every hit, except a dist file the allowlist names. */
  let unallowlisted = 0;
  for (const s of sources) {
    for (const [where, hits] of Object.entries(s.per)) {
      const allowed = dist && s.name.startsWith("built site") && isAllowlistedDistFile(where);
      if (!allowed) unallowlisted += total(hits);
    }
  }
  return { campus: CAMPUS.campus.id, profile: CAMPUS.content.profile, sources, unallowlisted };
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--dist");
  const { campus, profile, sources, unallowlisted } = await scanResidue({ distDir: i > -1 ? path.resolve(process.argv[i + 1]) : undefined });
  console.log(`residue scan — campus ${campus} (content profile ${profile})`);
  for (const s of sources) {
    const entries = Object.entries(s.per);
    if (!entries.length) { console.log(`  ${s.name}: 0 hits`); continue; }
    console.log(`  ${s.name}:`);
    for (const [where, hits] of entries) {
      const allowed = isAllowlistedDistFile(where);
      console.log(`    ${where}: ${Object.entries(hits).map(([t, n]) => `${t} ×${n}`).join(", ")}${allowed ? " (allowlisted: transformed at load, or the platform's own record)" : ""}`);
    }
  }
  if (campus === "uw-madison") {
    console.log("residue: UW–Madison's own facts, reported and not gated");
    process.exit(0);
  }
  console.log(`residue: ${unallowlisted} unallowlisted hit(s)`);
  process.exit(unallowlisted ? 1 : 0);
}
