#!/usr/bin/env node
/* validate-config.mjs — validates a site.config.json against the kit
   schema (a small JSON-Schema subset: required, type, enum, pattern,
   minLength, minItems, items, additionalProperties). Facts only: a config
   carrying anything that looks like a secret is a finding, not a pass.
   Reports; exit code is for scripts — gates decide what blocks (L-12). */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const schema = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "site-config.schema.json"), "utf8"));
const SECRET_KEY = /(secret|password|passwd|token|api[-_]?key|private[-_]?key|credential)/i;

export function validateConfig(cfg, schemaNode = schema, path = "") {
  const errors = [];
  const t = schemaNode.type;
  if (t === "object") {
    if (typeof cfg !== "object" || cfg === null || Array.isArray(cfg)) return [`${path || "<root>"}: expected object`];
    for (const req of schemaNode.required || []) if (!(req in cfg)) errors.push(`${path}${req}: missing required field — add it to site.config.json (see builder/site-config.schema.json).`);
    for (const [k, v] of Object.entries(cfg)) {
      if (SECRET_KEY.test(k)) errors.push(`${path}${k}: looks like a secret — site.config.json holds facts only, never secrets. Remove it and store the value in the deployment environment.`);
      const sub = (schemaNode.properties || {})[k];
      if (!sub) { if (schemaNode.additionalProperties === false) errors.push(`${path}${k}: not in the schema — remove it, or extend the schema deliberately in the kit.`); continue; }
      errors.push(...validateConfig(v, sub, path + k + "."));
    }
  } else if (t === "array") {
    if (!Array.isArray(cfg)) return [`${path.slice(0, -1)}: expected array`];
    if (schemaNode.minItems && cfg.length < schemaNode.minItems) errors.push(`${path.slice(0, -1)}: needs at least ${schemaNode.minItems} item(s).`);
    if (schemaNode.items) cfg.forEach((item, i) => errors.push(...validateConfig(item, schemaNode.items, `${path.slice(0, -1)}[${i}].`)));
  } else if (t === "string") {
    if (typeof cfg !== "string") return [`${path.slice(0, -1)}: expected string`];
    if (schemaNode.minLength && cfg.length < schemaNode.minLength) errors.push(`${path.slice(0, -1)}: must not be empty.`);
    if (schemaNode.pattern && !(new RegExp(schemaNode.pattern)).test(cfg)) errors.push(`${path.slice(0, -1)}: "${cfg}" does not match ${schemaNode.pattern}.`);
  } else if (t === "integer") {
    if (!Number.isInteger(cfg)) return [`${path.slice(0, -1)}: expected integer`];
  }
  if (schemaNode.enum && !schemaNode.enum.includes(cfg)) errors.push(`${path.slice(0, -1)}: "${cfg}" is not one of: ${schemaNode.enum.join(", ")}.`);
  return errors;
}

if (process.argv[1] && process.argv[1].endsWith("validate-config.mjs")) {
  const file = process.argv[2];
  if (!file) { console.log("validate-config: usage — node validate-config.mjs <site.config.json>"); process.exit(0); }
  let cfg;
  try { cfg = JSON.parse(readFileSync(file, "utf8")); }
  catch (e) { console.log(`validate-config: ${file} is not valid JSON — ${e.message}`); process.exit(0); }
  const errors = validateConfig(cfg);
  console.log(`validate-config: ${file}`);
  if (errors.length) { console.log(`FINDINGS (${errors.length}) — reported, not blocking:`); errors.forEach((e) => console.log("  - " + e)); }
  else console.log("Valid. No findings.");
  process.exit(0);
}
