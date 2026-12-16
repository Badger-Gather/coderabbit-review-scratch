#!/usr/bin/env node
/* The organisation config validator (multi-organisation Phase 1, W1).
 *
 * An org config (org/*.json) holds only public, non-secret facts about one organisation's
 * Connect instance: its names, its domains, the domains a Google account may prove at
 * sign-in, its operator account, its time zone and year boundary, its taxonomy, its mail
 * identity and its door pairings. Secrets never go in one (org/README.md). This validator
 * is the gate: a P0 finding stops the build (ops/gen-org-config.mjs refuses on a P0, and
 * ops/org-config.test.mjs runs this over both shipped configs). Notes never block; they
 * flag a policy choice a person should see.
 *
 *   node ops/check-org-config.mjs [config.json ...]   (default: every org/*.json)
 *
 * House convention: a check's result is its stdout. This prints findings and exits 0;
 * the stopping happens in the generator and in the suite.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

export const CONTENT_PROFILES = ["badger", "empty"];
/* The instance whose coded defaults are the home organisation's content. Only this id may
 * select the badger profile: the home organisation's content may not be cloned by
 * choosing its profile. */
export const HOME_INSTANCE_ID = "badger-supports";
/* The doors the code ships (netlify/lib/spill-service.mjs, public-service.mjs,
 * form-sync-service.mjs). The config's door block may name exactly these. */
export const DOORS = ["spill", "public", "formSync"];

const ID_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STORAGE_SLUG = /^[a-z][a-z0-9]{1,11}$/;
const UNIT_ID = /^[a-z][a-z0-9]*$/;
const DOMAIN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const HOSTNAME = /^[a-z0-9.-]+\.[a-z]{2,}$/;
const ASCII = /^[\x21-\x7e]+$/;
const ADDRESS = /^[a-z0-9](?:[a-z0-9._+-]*[a-z0-9])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const COUNTRY = /^[A-Z]{2}$/;
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isText = (v) => typeof v === "string" && v.trim().length > 0;

const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, "org", "org.config.schema.json"), "utf8"));

/* Every key the config carries must be a key the schema knows, at every level. The config
 * is the one file this programme tells an operator to edit and commit, and the generator
 * copies it whole into the generated module — so an unrecognised field (a credential
 * pasted into the config, say) is refused here rather than shipped there. Found by the
 * Phase 1 fresh-context security verification, 29 November 2026. */
function resolveRef(node) {
  while (node && node.$ref) node = SCHEMA.$defs[node.$ref.replace("#/$defs/", "")];
  return node;
}
function checkKnownKeys(p0, schemaNode, value, keyPath) {
  const node = resolveRef(schemaNode);
  if (!node || typeof value !== "object" || value === null) return;
  if (Array.isArray(value)) {
    if (node.items) value.forEach((v, i) => checkKnownKeys(p0, node.items, v, `${keyPath}.${i}`));
    return;
  }
  if (!node.properties) return;
  for (const k of Object.keys(value)) {
    const p2 = keyPath ? `${keyPath}.${k}` : k;
    if (!(k in node.properties)) {
      p0.push(`${p2}: is not a field the schema knows — the config carries only the fields in org/org.config.schema.json, so a value the code never reads is refused, not copied into the generated module`);
      continue;
    }
    checkKnownKeys(p0, node.properties[k], value[k], p2);
  }
}

export function validTimeZone(tz) {
  if (!isText(tz)) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

function checkDomainList(p0, notes, label, list, { min = 0, max = Infinity } = {}) {
  if (!Array.isArray(list)) { p0.push(`${label}: must be a list of exact domains`); return []; }
  if (list.length < min) p0.push(`${label}: must list at least ${min} domain(s)`);
  if (list.length > max) p0.push(`${label}: must list at most ${max} domains`);
  for (const d of list) {
    if (typeof d !== "string" || !ASCII.test(d)) p0.push(`${label}: ${d} is not plain ASCII`);
    else if (!DOMAIN.test(d)) p0.push(`${label}: ${d} is not an exact domain (no subdomains unless listed)`);
  }
  if (new Set(list).size !== list.length) p0.push(`${label}: a domain is listed twice`);
  if (list.length > 1) notes.push(`${label}: ${list.length} domains accepted — a policy choice, recorded here so it is seen`);
  return list;
}

function checkOrigin(p0, label, origin) {
  let ok = false;
  try { const u = new URL(String(origin || "")); ok = u.protocol === "https:" && !String(origin).endsWith("/"); } catch { ok = false; }
  if (!ok) p0.push(`${label}: must be an https address with no trailing slash`);
}

/* validateOrgConfig(cfg) -> { p0: [msg], notes: [msg] } */
export function validateOrgConfig(cfg) {
  const p0 = [];
  const notes = [];
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return { p0: ["the config is not a JSON object"], notes };

  const o = cfg.org || {};
  if (!ID_SLUG.test(String(o.id || ""))) p0.push("org.id: missing or not a slug (lowercase letters, digits, hyphens)");
  if (!isText(o.name)) p0.push("org.name: missing or empty");
  if (!isText(o.programName)) p0.push("org.programName: missing or empty");
  if (!STORAGE_SLUG.test(String(o.slug || ""))) p0.push("org.slug: must be lowercase letters and digits starting with a letter, 2-12 characters (it becomes a storage prefix, a CSS prefix and part of asset filenames)");

  const w = cfg.web || {};
  if (typeof w.memberDomain !== "string" || !HOSTNAME.test(w.memberDomain)) p0.push("web.memberDomain: missing or not a hostname (no scheme, no path)");
  if (w.publicDomain !== undefined && w.publicDomain !== "" && !HOSTNAME.test(String(w.publicDomain))) p0.push("web.publicDomain: not a hostname");
  if (!Array.isArray(w.redirectFrom)) p0.push("web.redirectFrom: must be a list (possibly empty)");
  else for (const h of w.redirectFrom) if (typeof h !== "string" || !HOSTNAME.test(h)) p0.push(`web.redirectFrom: ${h} is not a hostname`);

  const idn = cfg.identity || {};
  const googleDomains = checkDomainList(p0, notes, "identity.googleDomains", idn.googleDomains, { min: 1, max: 5 });
  const emailDomains = checkDomainList(p0, notes, "identity.emailDomains", idn.emailDomains === undefined ? [] : idn.emailDomains, { max: 10 });
  if (Array.isArray(idn.emailDomains) && idn.emailDomains.length === 0)
    notes.push("identity.emailDomains: empty — any address may hold an account; a policy choice, recorded here so it is seen");
  if (!Array.isArray(idn.signinCountries) || idn.signinCountries.length < 1) p0.push("identity.signinCountries: must list at least one country");
  else for (const c of idn.signinCountries) if (typeof c !== "string" || !COUNTRY.test(c)) p0.push(`identity.signinCountries: ${c} is not a two-letter country code`);
  if (idn.storagePrefix !== undefined && idn.storagePrefix !== (o.slug ? `${o.slug}_` : undefined))
    notes.push(`identity.storagePrefix is "${idn.storagePrefix}" but org.slug is "${o.slug}". They are allowed to differ, but nothing will remind you again.`);
  if (idn.storagePrefix !== undefined && !/^[a-z][a-z0-9]*_$/.test(String(idn.storagePrefix))) p0.push("identity.storagePrefix: must be lowercase letters and digits ending in an underscore");

  const op = cfg.operator || {};
  if (!isText(op.account) || !ADDRESS.test(String(op.account || "").toLowerCase()) || String(op.account) !== String(op.account).toLowerCase())
    p0.push("operator.account: missing or not a lower-case email address");
  else {
    const dom = op.account.split("@")[1];
    if (![...googleDomains, ...emailDomains].includes(dom))
      p0.push(`operator.account: its domain (${dom}) is in neither identity.googleDomains nor identity.emailDomains — the operator could never sign in`);
  }

  const y = cfg.year || {};
  if (!Number.isInteger(y.boundaryMonth) || y.boundaryMonth < 1 || y.boundaryMonth > 12) p0.push("year.boundaryMonth: must be an integer 1-12");
  else if (!Number.isInteger(y.boundaryDay) || y.boundaryDay < 1 || y.boundaryDay > DAYS_IN_MONTH[y.boundaryMonth - 1])
    p0.push(`year.boundaryDay: not a day of month ${y.boundaryMonth}`);
  if (!validTimeZone(y.timezone)) p0.push(`year.timezone: ${y.timezone} is not an IANA time zone name`);

  const t = cfg.taxonomy || {};
  const units = Array.isArray(t.units) ? t.units : null;
  if (!units || units.length < 1) p0.push("taxonomy.units: must list at least one unit");
  else {
    const seen = new Set();
    for (const u of units) {
      if (!u || !UNIT_ID.test(String(u.id || ""))) p0.push(`taxonomy.units: ${u && u.id} is not a usable unit id (lowercase letters and digits, starting with a letter)`);
      else if (seen.has(u.id)) p0.push(`taxonomy.units: the id ${u.id} is listed twice`);
      seen.add(u && u.id);
      if (!u || !isText(u.title)) p0.push(`taxonomy.units: ${u && u.id} has no title`);
    }
  }
  if (t.eventTypes !== undefined && (!Array.isArray(t.eventTypes) || !t.eventTypes.every((e) => typeof e === "string" && UNIT_ID.test(e))))
    p0.push("taxonomy.eventTypes: must be a list of lowercase ids");
  if (t.spill !== undefined && t.spill !== null) {
    const roles = Array.isArray(t.spill.roles) ? t.spill.roles : null;
    if (!roles || roles.length < 1 || !roles.every(isText)) p0.push("taxonomy.spill.roles: must list at least one role label");
    else {
      if (new Set(roles).size !== roles.length) p0.push("taxonomy.spill.roles: a label is listed twice");
      if (!roles.includes(t.spill.supporterRole)) p0.push("taxonomy.spill.supporterRole: must be one of taxonomy.spill.roles (it is read by name in code)");
      if (!roles.includes(t.spill.responseRole)) p0.push("taxonomy.spill.responseRole: must be one of taxonomy.spill.roles (it is read by name in code)");
    }
  }

  const d = cfg.doors || {};
  for (const k of Object.keys(d)) if (!DOORS.includes(k)) p0.push(`doors.${k}: not a door the code ships (${DOORS.join(", ")})`);
  for (const k of ["spill", "public"]) {
    const door = d[k];
    if (door === undefined) continue;
    if (typeof door.paired !== "boolean") p0.push(`doors.${k}.paired: must be true or false`);
    else if (door.paired) checkOrigin(p0, `doors.${k}.origin`, door.origin);
    else if (door.origin !== undefined) notes.push(`doors.${k}: an origin is recorded but paired is false — the door is closed and the origin is unused`);
  }
  if (d.formSync !== undefined && typeof d.formSync.paired !== "boolean") p0.push("doors.formSync.paired: must be true or false");

  const ce = cfg.centre || {};
  if (cfg.centre !== undefined && (typeof cfg.centre !== "object" || cfg.centre === null || Array.isArray(cfg.centre)))
    p0.push("centre: must be an object holding the centre public key the instance pins");
  else if (ce.publicKey !== undefined && ce.publicKey !== "" &&
           (typeof ce.publicKey !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(ce.publicKey)))
    p0.push("centre.publicKey: must be empty (the channel is closed) or the centre's Ed25519 public key as raw base64url (43 characters) — a malformed key is refused here rather than silently closing the channel at verify time");

  const m = cfg.mail || {};
  if (m.domain !== undefined && m.domain !== "" && !DOMAIN.test(String(m.domain))) p0.push("mail.domain: not an exact domain");
  if (m.transport !== undefined && m.transport !== "apps-script") p0.push('mail.transport: must be "apps-script" (the only transport the code ships)');

  const c = cfg.content || {};
  if (!CONTENT_PROFILES.includes(c.profile)) p0.push(`content.profile: must be one of ${CONTENT_PROFILES.join(", ")}`);
  else if (c.profile === "badger" && o.id !== HOME_INSTANCE_ID)
    p0.push(`content.profile: "badger" is instance #1's own content and may not be selected by ${o.id || "another instance"}`);

  checkKnownKeys(p0, SCHEMA, cfg, "");

  return { p0, notes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const named = process.argv.slice(2);
  const files = named.length ? named : fs.readdirSync(path.join(ROOT, "org"))
    .filter((f) => f.endsWith(".json") && f !== "org.config.schema.json")
    .map((f) => path.join(ROOT, "org", f)).sort();
  let bad = 0;
  for (const f of files) {
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(f, "utf8")); }
    catch (e) { console.log(`P0  ${path.relative(ROOT, f)} could not be read as JSON: ${e.message}`); bad++; continue; }
    const { p0, notes } = validateOrgConfig(cfg);
    for (const msg of p0) { console.log(`P0    ${path.relative(ROOT, f)} — ${msg}`); bad++; }
    for (const msg of notes) console.log(`note  ${path.relative(ROOT, f)} — ${msg}`);
    if (!p0.length) console.log(`ok    ${path.relative(ROOT, f)} — no P0 findings${notes.length ? ` (${notes.length} note(s))` : ""}`);
  }
  if (!bad) console.log("\norg config: every shipped config is valid.");
}
