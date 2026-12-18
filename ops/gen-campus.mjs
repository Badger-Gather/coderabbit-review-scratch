#!/usr/bin/env node
/* Generates site/shared/campus.generated.mjs from a campus config (multi-campus Phase 1, W1).
 *
 *   node ops/gen-campus.mjs [config.json]     (default: $CAMPUS_CONFIG, else campus/badger.json)
 *
 * The generated module is the one place client and server code read campus facts from
 * (site/shared/address.mjs, site/shared/time.mjs, the content overlay, the mail defaults).
 * It is a build artefact: ops/build.mjs regenerates it for the campus being built, and
 * ops/check.mjs proves the committed copy matches the config it names. Never edit it by hand.
 * A config with a P0 finding (ops/check-campus-config.mjs) generates nothing.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { validateCampusConfig } from "./check-campus-config.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
export const GENERATED = path.join(ROOT, "site", "shared", "campus.generated.mjs");
export const DEFAULT_CONFIG = path.join(ROOT, "campus", "badger.json");

/* The five provider services (multi-campus Phase 2, W1), mirrored in
 * ops/check-campus-config.mjs and netlify/lib/providers/index.mjs. */
export const PROVIDER_SERVICES = ["identity", "roster", "resources", "training", "photos"];

/* The config as code consumes it: applications.domains is always present (the campus's own list,
 * or its intake domains when it sets none), so no consumer re-derives it. providers is always
 * complete too: a service the config does not name runs on Connect, the original behaviour,
 * so a config written before providers existed builds the same instance. An invalid value is
 * carried through untouched — the validator P0s it and the generator refuses to build. */
export function normaliseCampusConfig(cfg) {
  const out = JSON.parse(JSON.stringify(cfg));
  out.applications = { domains: (cfg.applications && cfg.applications.domains) || cfg.intake.domains };
  const named = (cfg.providers && typeof cfg.providers === "object" && !Array.isArray(cfg.providers)) ? cfg.providers : {};
  out.providers = Object.fromEntries(PROVIDER_SERVICES.map((s) => [s, typeof named[s] === "string" ? named[s] : "connect"]));
  /* identity is always complete too (Phase 2, W2): localAccounts defaults off, and an OIDC
   * provider's issuer is filled from the provider kind — Google's is fixed, Microsoft's is
   * its tenant's — so consumers read one shape. A config with no identity block keeps none. */
  const idn = (cfg.identity && typeof cfg.identity === "object" && !Array.isArray(cfg.identity)) ? cfg.identity : null;
  if (idn) {
    const filled = { localAccounts: idn.localAccounts === true, backup: idn.backup === true };
    if (idn.oidc && typeof idn.oidc === "object" && !Array.isArray(idn.oidc)) {
      const o = { provider: idn.oidc.provider, clientId: idn.oidc.clientId };
      if (idn.oidc.tenantId) o.tenantId = idn.oidc.tenantId;
      o.issuer = (typeof idn.oidc.issuer === "string" && idn.oidc.issuer) ? idn.oidc.issuer
        : idn.oidc.provider === "google" ? "https://accounts.google.com"
        : (idn.oidc.provider === "microsoft" && idn.oidc.tenantId) ? `https://login.microsoftonline.com/${idn.oidc.tenantId}/v2.0`
        : idn.oidc.issuer;
      filled.oidc = o;
    }
    out.identity = filled;
  }
  /* centralDisable (Phase 2, W7; the pin became the centre's own key on
   * 21 November 2026): the pinned public key of the SPILL centre, whose
   * signed instructions this instance honours — one public key for the
   * whole channel. A config with no block keeps none, and the channel
   * stays closed. */
  const cd = (cfg.centralDisable && typeof cfg.centralDisable === "object" && !Array.isArray(cfg.centralDisable)) ? cfg.centralDisable : null;
  if (cd && typeof cd.centreKey === "string" && cd.centreKey) {
    out.centralDisable = { centreKey: cd.centreKey };
  }
  /* mail route (Phase 3, W3): filled only when the config names routing, so a
   * config written before routes existed builds the same instance. The route
   * itself defaults to the campus's own transport everywhere it is read. */
  const mail = (cfg.mail && typeof cfg.mail === "object" && !Array.isArray(cfg.mail)) ? cfg.mail : null;
  if (mail && (mail.route !== undefined || mail.centralService !== undefined)) {
    out.mail = { ...out.mail, route: mail.route === "central" ? "central" : "campus" };
    if (mail.centralService !== undefined) out.mail.centralService = String(mail.centralService);
  }
  /* platformAdmins (Phase 2, W8): the named individuals with platform-admin access
   * to this instance — names and emails only, no accounts, no secrets. */
  if (Array.isArray(cfg.platformAdmins)) {
    out.platformAdmins = cfg.platformAdmins.filter((a) => a && typeof a === "object").map((a) => ({ name: String(a.name || ""), email: String(a.email || "") }));
  }
  return out;
}

export function renderCampusModule(cfg, sourceName) {
  const data = normaliseCampusConfig(cfg);
  return `/* GENERATED by ops/gen-campus.mjs from ${sourceName} — do not edit by hand.
 * Regenerate with: node ops/gen-campus.mjs ${sourceName}
 * The campus config holds public facts only; secrets live in the environment (netlify/lib/config.mjs). */

function deepFreeze(v) {
  if (v && typeof v === "object") { for (const x of Object.values(v)) deepFreeze(x); Object.freeze(v); }
  return v;
}

export const CAMPUS = deepFreeze(${JSON.stringify(data, null, 2)});
`;
}

export function generateCampusModule(configFile = process.env.CAMPUS_CONFIG || DEFAULT_CONFIG, outFile = GENERATED) {
  const cfg = JSON.parse(fs.readFileSync(configFile, "utf8"));
  const { p0 } = validateCampusConfig(cfg);
  if (p0.length) throw new Error(`campus config ${path.relative(ROOT, configFile)} has P0 findings: ${p0.join("; ")}`);
  const text = renderCampusModule(cfg, path.relative(ROOT, configFile));
  fs.writeFileSync(outFile, text);
  return { configFile, outFile, text };
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  try {
    const named = process.argv[2] ? path.resolve(process.argv[2]) : undefined;
    const { configFile, outFile } = generateCampusModule(named);
    console.log(`campus: generated ${path.relative(ROOT, outFile)} from ${path.relative(ROOT, configFile)}`);
  } catch (e) { console.error(`ERROR [campus] ${e.message}`); process.exit(1); }
}
