#!/usr/bin/env node
/* The campus config validator (multi-campus Phase 1, W1).
 *
 * A campus config (campus/*.json) holds only public, non-secret facts about one campus's SPILL
 * instance: its names, its site origin, the domains its addresses may use, its time zone and its
 * brand starting points. Secrets never go in one (campus/README.md). This validator is the gate:
 * a P0 finding stops the build (ops/build.mjs runs the generator, which refuses on a P0, and
 * ops/check.mjs runs this over both shipped configs). Notes never block; they flag a policy
 * choice a person should see.
 *
 *   node ops/check-campus-config.mjs [config.json ...]   (default: every campus/*.json)
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

/* Must match the title-font options in site/shared/theme.mjs (font.title). A campus font file of
 * its own is a provisioning step (Phase 3), never a config invention. */
export const TITLE_FONTS = ["Lazy Dog", "Atkinson Hyperlegible", "system-ui"];
export const CONTENT_PROFILES = ["badger", "empty"];
/* The five provider services and their kinds (multi-campus Phase 2, W1), mirrored in
 * ops/gen-campus.mjs and netlify/lib/providers/index.mjs. */
export const PROVIDER_SERVICES = ["identity", "roster", "resources", "training", "photos"];
export const PROVIDER_KINDS = ["connect", "standalone"];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DOMAIN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const ASCII = /^[\x21-\x7e]+$/;
const ADDRESS = /^[a-z0-9](?:[a-z0-9._+-]*[a-z0-9])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

const isText = (v) => typeof v === "string" && v.trim().length > 0;

export function validTimeZone(tz) {
  if (!isText(tz)) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

function siteFileExists(rel) {
  if (typeof rel !== "string" || !rel.startsWith("/assets/")) return false;
  return fs.existsSync(path.join(ROOT, "site", rel));
}

/* validateCampusConfig(cfg, { exists }) -> { p0: [msg], notes: [msg] } */
export function validateCampusConfig(cfg, opts = {}) {
  const exists = opts.exists || siteFileExists;
  const p0 = [];
  const notes = [];
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return { p0: ["the config is not a JSON object"], notes };

  const c = cfg.campus || {};
  if (!SLUG.test(String(c.id || ""))) p0.push("campus.id: missing or not a slug (lowercase letters, digits, hyphens)");
  for (const k of ["institutionName", "institutionShortName", "programName", "programShortName", "operatorName", "timeZoneLabel"])
    if (!isText(c[k])) p0.push(`campus.${k}: missing or empty`);
  if (isText(c.programName) && !c.programName.endsWith("SPILL")) p0.push("campus.programName: must end in SPILL (the licensed program name)");

  const s = cfg.site || {};
  let originOk = false;
  try { const u = new URL(String(s.origin || "")); originOk = u.protocol === "https:" && !String(s.origin).endsWith("/"); } catch { originOk = false; }
  if (!originOk) p0.push("site.origin: must be an https address with no trailing slash");
  if (!Array.isArray(s.retiredOrigins)) p0.push("site.retiredOrigins: must be a list (possibly empty)");
  else for (const o of s.retiredOrigins) {
    let ok = false;
    try { ok = new URL(String(o)).protocol === "https:"; } catch { ok = false; }
    if (!ok) p0.push(`site.retiredOrigins: ${o} is not an https address`);
  }

  const intake = cfg.intake || {};
  const domains = Array.isArray(intake.domains) ? intake.domains : null;
  if (!domains || domains.length < 1 || domains.length > 5) p0.push("intake.domains: must list 1 to 5 domains");
  else {
    for (const d of domains) {
      if (typeof d !== "string" || !ASCII.test(d)) p0.push(`intake.domains: ${d} is not plain ASCII`);
      else if (!DOMAIN.test(d)) p0.push(`intake.domains: ${d} is not an exact domain (no subdomains unless listed)`);
    }
    if (new Set(domains).size !== domains.length) p0.push("intake.domains: a domain is listed twice");
    if (domains.length > 1) notes.push(`intake.domains: ${domains.length} domains accepted — a policy choice, recorded here so it is seen`);
  }
  if (intake.replyDomain !== null && intake.replyDomain !== undefined && !(domains || []).includes(intake.replyDomain))
    p0.push("intake.replyDomain: must be one of intake.domains, or null");
  const appDomains = cfg.applications && cfg.applications.domains;
  if (appDomains !== undefined) {
    if (!Array.isArray(appDomains) || appDomains.length < 1 || appDomains.length > 10 || !appDomains.every((d) => typeof d === "string" && DOMAIN.test(d)))
      p0.push("applications.domains: must be a list of 1 to 10 exact domains");
  }

  const m = cfg.mail || {};
  if (!isText(m.defaultSenderAddress) || !ADDRESS.test(m.defaultSenderAddress)) p0.push("mail.defaultSenderAddress: missing or not an address");
  else if (domains && !domains.includes(m.defaultSenderAddress.split("@")[1])) p0.push("mail.defaultSenderAddress: its domain is not one of intake.domains");
  if (!isText(m.defaultSenderName)) p0.push("mail.defaultSenderName: missing or empty");
  if (m.route !== undefined && m.route !== "campus" && m.route !== "central") p0.push('mail.route: must be "campus" or "central"');
  if (m.route === "central" && !isText(m.centralService)) p0.push("mail.centralService: a central mail route names the central mail service");
  if (m.route !== "central" && m.centralService !== undefined) p0.push("mail.centralService: named, but mail.route is not central");
  else if (m.defaultSenderName.length > 60) p0.push("mail.defaultSenderName: longer than 60 characters (the sender validator's limit)");

  if (!validTimeZone(cfg.timeZone)) p0.push(`timeZone: ${cfg.timeZone} is not an IANA time zone name`);
  if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(String(cfg.academicYearStart || ""))) p0.push("academicYearStart: must be MM-DD");

  const b = cfg.brand || {};
  for (const k of ["logoWide", "logoSquare", "favicon"]) {
    if (!isText(b[k])) p0.push(`brand.${k}: missing`);
    else if (!exists(b[k])) p0.push(`brand.${k}: ${b[k]} is not a file under site/`);
  }
  if (b.mascot !== null && b.mascot !== undefined) {
    if (!isText(b.mascot)) p0.push("brand.mascot: must be a site image path or null");
    else if (!exists(b.mascot)) p0.push(`brand.mascot: ${b.mascot} is not a file under site/`);
  }
  if (!TITLE_FONTS.includes(b.titleFont)) p0.push(`brand.titleFont: must be one of ${TITLE_FONTS.join(", ")} (the theme system's options)`);

  const profile = cfg.content && cfg.content.profile;
  if (!CONTENT_PROFILES.includes(profile)) p0.push(`content.profile: must be one of ${CONTENT_PROFILES.join(", ")}`);
  if (profile === "badger" && c.id !== "uw-madison") p0.push("content.profile: the badger profile is UW–Madison's own content and may not be selected by another campus");
  if (!cfg.leadership || typeof cfg.leadership.defaultsIncluded !== "boolean") p0.push("leadership.defaultsIncluded: must be true or false");

  /* Providers (Phase 2, W1): each of the five services runs on Connect or standalone. The
   * block is optional — an unnamed service runs on Connect — but a named one must name a
   * real service and a real kind. UW–Madison's instance is served by Connect for every
   * service: naming a standalone provider for it would take the live site off Connect, so
   * the build refuses. That refusal is what makes the standalone code paths unreachable on
   * the UW instance. */
  const providers = cfg.providers;
  if (providers !== undefined) {
    if (!providers || typeof providers !== "object" || Array.isArray(providers)) p0.push("providers: must be an object naming a provider per service");
    else {
      for (const k of Object.keys(providers)) if (!PROVIDER_SERVICES.includes(k)) p0.push(`providers.${k}: not a service (${PROVIDER_SERVICES.join(", ")})`);
      for (const s of PROVIDER_SERVICES) if (providers[s] !== undefined && !PROVIDER_KINDS.includes(providers[s])) p0.push(`providers.${s}: must be "connect" or "standalone"`);
      if (c.id === "uw-madison") for (const s of PROVIDER_SERVICES)
        if (providers[s] !== undefined && providers[s] !== "connect") p0.push(`providers.${s}: UW–Madison's instance is served by Connect for every service; a standalone provider here would take the live site off Connect`);
    }
  }

  /* Central disable (Phase 2, W7; the pin became the centre's own key on
   * 21 November 2026): the centre's one Ed25519 public key. Public only — a
   * private key here is a build failure. */
  const cd = cfg.centralDisable;
  if (cd !== undefined) {
    if (!cd || typeof cd !== "object" || Array.isArray(cd)) p0.push("centralDisable: must be an object");
    else {
      if (typeof cd.centreKey !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(cd.centreKey)) p0.push("centralDisable.centreKey: must be the centre's raw Ed25519 public key, base64url (43 characters)");
      if (cd.privateKey !== undefined || cd.secret !== undefined || cd.keys !== undefined) p0.push("centralDisable: only centreKey belongs here — private key material never belongs in a campus config, and per-admin key pins were retired on 21 November 2026");
    }
  }

  /* Platform admins (Phase 2, W8): named individuals only — a shared or role
   * address here would defeat the naming, so each entry is one person's own. */
  const pa = cfg.platformAdmins;
  if (pa !== undefined) {
    if (!Array.isArray(pa)) p0.push("platformAdmins: must be an array");
    else {
      const seen = new Set();
      for (const a of pa) {
        if (!a || typeof a !== "object" || Array.isArray(a)) { p0.push("platformAdmins: each entry must be an object"); continue; }
        if (!isText(a.name) || a.name.length > 120) p0.push("platformAdmins: each entry needs the admin's own name");
        if (!isText(a.email) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) p0.push("platformAdmins: each entry needs the admin's own email address");
        else if (seen.has(a.email.toLowerCase())) p0.push(`platformAdmins: ${a.email} is named twice`);
        else seen.add(a.email.toLowerCase());
      }
    }
  }

  /* Identity (Phase 2, W2): the standalone identity provider's public facts — which IdP,
   * which client, which tenant. The client secret is never here; it is an environment
   * value (SPILL_OIDC_CLIENT_SECRET). Google's issuer is fixed and Microsoft's is its
   * tenant's, so a config can't re-point either at another provider; a custom provider
   * names its own issuer, https, or http on a loopback address (a local test provider). */
  const idn = cfg.identity;
  if (idn !== undefined) {
    if (!idn || typeof idn !== "object" || Array.isArray(idn)) p0.push("identity: must be an object");
    else {
      if (idn.localAccounts !== undefined && typeof idn.localAccounts !== "boolean") p0.push("identity.localAccounts: must be true or false");
      /* The backup sign-in door (23 November 2026): a second door beside the primary
       * provider, never a replacement — it needs the OIDC client to run, and on
       * UW–Madison it is the only thing an identity block may name: Connect stays the
       * primary provider for every service (the providers rule above), and the
       * standalone provider's own doors stay off. */
      if (idn.backup !== undefined && typeof idn.backup !== "boolean") p0.push("identity.backup: must be true or false");
      if (idn.backup === true && idn.oidc === undefined) p0.push("identity.backup: the backup sign-in door needs the identity.oidc client");
      if (c.id === "uw-madison") {
        if (idn.backup !== true) p0.push("identity: on UW–Madison an identity block may only name the backup sign-in door (identity.backup: true); the standalone identity provider stays off");
        if (idn.localAccounts === true) p0.push("identity.localAccounts: local accounts stay off on UW–Madison; its roster is Connect's");
      }
      const o = idn.oidc;
      if (o !== undefined) {
        if (!o || typeof o !== "object" || Array.isArray(o)) p0.push("identity.oidc: must be an object");
        else {
          if (!["google", "microsoft", "custom"].includes(o.provider)) p0.push("identity.oidc.provider: must be \"google\", \"microsoft\" or \"custom\"");
          if (!isText(o.clientId) || o.clientId.length > 200) p0.push("identity.oidc.clientId: missing or too long");
          if (o.provider === "google" && o.issuer !== undefined && o.issuer !== "https://accounts.google.com")
            p0.push("identity.oidc.issuer: Google's issuer is https://accounts.google.com");
          if (o.provider === "microsoft") {
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(o.tenantId || "")))
              p0.push("identity.oidc.tenantId: must be the campus's Microsoft tenant id (a GUID)");
            else if (o.issuer !== undefined && o.issuer !== `https://login.microsoftonline.com/${o.tenantId}/v2.0`)
              p0.push("identity.oidc.issuer: must be the tenant's v2.0 issuer");
          }
          if (o.provider === "custom") {
            let ok = false;
            try { const u = new URL(String(o.issuer || "")); ok = u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)); } catch { ok = false; }
            if (!ok) p0.push("identity.oidc.issuer: a custom provider's issuer must be an https address (http only on a loopback address, for a local test provider)");
          }
        }
      }
    }
  }

  return { p0, notes };
}

export function loadCampusConfig(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const named = process.argv.slice(2);
  const files = named.length ? named : fs.readdirSync(path.join(ROOT, "campus")).filter((f) => f.endsWith(".json") && f !== "campus.config.schema.json").sort().map((f) => path.join(ROOT, "campus", f));
  let bad = 0;
  for (const file of files) {
    let cfg;
    try { cfg = loadCampusConfig(file); } catch (e) { console.log(`P0 [campus] ${path.relative(ROOT, file)}: not readable JSON (${e.message})`); bad++; continue; }
    const { p0, notes } = validateCampusConfig(cfg);
    for (const msg of p0) { console.log(`P0 [campus] ${path.relative(ROOT, file)}: ${msg}`); bad++; }
    for (const msg of notes) console.log(`note [campus] ${path.relative(ROOT, file)}: ${msg}`);
    if (!p0.length) console.log(`campus: ${path.relative(ROOT, file)} valid (${notes.length} note(s))`);
  }
  process.exit(bad ? 1 : 0);
}
