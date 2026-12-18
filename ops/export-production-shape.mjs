#!/usr/bin/env node
/* Export the SHAPE of production's stored content state, for the test rigs.
 *
 *   SPILL_SHAPE_DB_URL=<postgres url> node ops/export-production-shape.mjs [out.json]
 *
 * The rigs seed from code defaults; production faults have hidden in the gap between the
 * defaults and what production's store actually holds (25 November 2026). This export lets a
 * rig hold a store shaped like production's — which scopes have published versions, which
 * keys and fields the store carries, and which of them differ from the code defaults —
 * WITHOUT carrying any of production's content: no wording, no case text, no member data,
 * no submitter information is read into the output. Values are compared in memory and
 * discarded; only key names, field paths, types and differ flags are written.
 *
 * The database URL comes from the environment and is never printed. Point it at an
 * authorised read of the production database (or a restored copy of it). Read-only:
 * this script issues SELECTs only.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import pg from "pg";
import { FIELD_BY_KEY } from "../site/shared/registry.mjs";
import { TEMPLATES } from "../site/shared/email-templates.mjs";
import { DEFAULT_FORMS } from "../site/shared/forms.mjs";
import { DEFAULT_ANNOUNCEMENTS } from "../site/shared/announcements.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const OUT = process.argv[2] || path.join(HERE, "..", "test", "production-shape.json");
const DB_URL = process.env.SPILL_SHAPE_DB_URL;
if (!DB_URL) {
  console.error("SPILL_SHAPE_DB_URL is not set. Point it at an authorised read of the production database.");
  process.exit(2);
}

const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* Flatten an object to leaf paths ("blocks.0.text") with their leaf values. */
function leaves(value, prefix, out) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => leaves(v, prefix ? `${prefix}.${i}` : `${i}`, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) leaves(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out.set(prefix, value);
  }
  return out;
}

const db = new pg.Client({ connectionString: DB_URL });
await db.connect();
try {
  await db.query("SET TRANSACTION READ ONLY");
  const head = async (scope) => {
    const r = await db.query(
      `SELECT v.data FROM content_heads h JOIN content_versions v
         ON v.scope = h.scope AND v.version = h.version WHERE h.scope = $1`, [scope]);
    return r.rows[0]?.data ?? null;
  };

  // Site scope: the stored document is a flat {key: value} overlay on the registry defaults.
  const siteData = (await head("site")) || {};
  const siteDiffering = {};
  let identical = 0;
  for (const [key, value] of Object.entries(siteData)) {
    const field = FIELD_BY_KEY[key];
    if (!field) { siteDiffering[key] = { type: "unknown-to-registry", differs: true }; continue; }
    if (eq(value, field.default)) identical += 1;
    else siteDiffering[key] = { type: field.type, differs: true };
  }

  // Email scope: stored templates carry the editable fields only.
  const emailData = (await head("email")) || {};
  const storedTemplates = emailData.templates || {};
  const emailDiffering = {};
  for (const [id, stored] of Object.entries(storedTemplates)) {
    const shipped = TEMPLATES[id];
    if (!shipped) continue; // production-only templates are listed by name below
    const a = leaves(stored, "", new Map());
    const b = leaves(shipped, "", new Map());
    const fields = [];
    for (const p of new Set([...a.keys(), ...b.keys()])) {
      if (a.has(p) !== b.has(p) || !eq(a.get(p), b.get(p))) fields.push(p);
    }
    emailDiffering[id] = fields.sort();
  }
  const productionOnly = Object.keys(storedTemplates).filter((id) => !TEMPLATES[id]);

  // Forms scope: the stored document is { forms: { <id>: <definition> } }.
  const formsDoc = (await head("forms")) || {};
  const formsData = formsDoc.forms || {};
  const formsDiffering = {};
  for (const [id, stored] of Object.entries(formsData)) {
    const shipped = DEFAULT_FORMS[id];
    if (!shipped) continue;
    const a = leaves(stored, "", new Map());
    const b = leaves(shipped, "", new Map());
    const fields = [];
    for (const p of new Set([...a.keys(), ...b.keys()])) {
      if (a.has(p) !== b.has(p) || !eq(a.get(p), b.get(p))) fields.push(p);
    }
    formsDiffering[id] = fields.sort();
  }

  const themeData = await head("theme");
  const leadershipData = await head("leadership_apps");

  // Settings: announcements entry ids and which differ; text-bearing rows by name only.
  const settingsRows = (await db.query(`SELECT key, value FROM settings`)).rows;
  const byKey = new Map(settingsRows.map((r) => [r.key, r.value]));
  const announcements = byKey.get("announcements") || [];
  const defaultAnn = new Map(DEFAULT_ANNOUNCEMENTS.map((a) => [a.id, a]));
  const annDiffering = announcements
    .filter((a) => !defaultAnn.has(a.id) || !eq(a, defaultAnn.get(a.id)))
    .map((a) => a.id);
  const TEXT_BEARING = ["mail.sender", "safety.exit_url", "leadership.soc_form_url",
    "leadership.soc_guidance_url", "leadership.uhs_consult_url", "leadership.urgent_help_url",
    "leadership.uhs_advisors"];

  const shape = {
    kind: "production-shape",
    site: "badger-spill",
    generated: new Date().toISOString().slice(0, 10),
    source: "ops/export-production-shape.mjs against an authorised production read. "
      + "SHAPE ONLY: which keys and fields the store carries and which differ from the code "
      + "defaults. No stored or default value appears in this file.",
    scopes: {
      site: {
        storedKeyCount: Object.keys(siteData).length,
        identicalKeyCount: identical,
        differingKeyCount: Object.keys(siteDiffering).length,
        differing: siteDiffering,
      },
      email: {
        storedTemplateCount: Object.keys(storedTemplates).length,
        templates: Object.keys(storedTemplates).sort(),
        productionOnlyTemplates: productionOnly.sort(),
        differingFieldCount: Object.values(emailDiffering).reduce((n, f) => n + f.length, 0),
        differingFields: emailDiffering,
      },
      forms: {
        forms: Object.keys(formsData).sort(),
        differingFieldCount: Object.values(formsDiffering).reduce((n, f) => n + f.length, 0),
        differingFields: formsDiffering,
      },
      theme: { storedDiffers: themeData ? !eq(themeData, {}) : false, hasPublishedVersion: !!themeData },
      leadership_apps: { publishedVersion: !!leadershipData },
    },
    settings: {
      rowCount: settingsRows.length,
      announcements: { ids: announcements.map((a) => a.id), differing: annDiffering },
      textBearingRows: TEXT_BEARING.filter((k) => byKey.has(k)),
    },
  };

  fs.writeFileSync(OUT, JSON.stringify(shape, null, 1) + "\n");
  console.log(`Wrote ${OUT}: site ${shape.scopes.site.differingKeyCount} differing of `
    + `${shape.scopes.site.storedKeyCount} stored keys; email ${shape.scopes.email.differingFieldCount} `
    + `differing fields over ${shape.scopes.email.storedTemplateCount} templates; forms `
    + `${shape.scopes.forms.differingFieldCount} differing fields.`);
} finally {
  await db.end();
}
