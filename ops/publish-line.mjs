#!/usr/bin/env node
/* The publish record's append step (PUBLISHES.md): one line per publish, in the fixed form
 *
 *   2026-11-28 · SPILL v1.0.0 · commit 0dbba9f · Netlify deploy 6b0b7e10 · migrations to 077
 *
 * A publisher's closing step runs this with the facts the publisher itself verified — the
 * commit it published, the deploy it made, the migration high-water it read — and the line
 * lands in PUBLISHES.md in the form the versioning check (ops/check-versioning.mjs) reads.
 * A version or a commit already in the record is refused: one publish, one line.
 *
 *   node ops/publish-line.mjs --date 2026-11-28 --version 1.0.0 --commit 0dbba9f… \
 *     --deploy 6b0b7e10… --migrations 077 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

export function publishLine({ date, version, commit, deploy, migrations }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw new Error(`publish-line: date must be YYYY-MM-DD (got "${date}")`);
  if (!/^\d+\.\d+\.\d+$/.test(version || "")) throw new Error(`publish-line: version must be X.Y.Z (got "${version}")`);
  if (!/^[0-9a-f]{7,40}$/i.test(commit || "")) throw new Error(`publish-line: commit must be a hex sha (got "${commit}")`);
  if (!/^[0-9a-z]{8,}$/i.test(deploy || "")) throw new Error(`publish-line: deploy must be a Netlify deploy id (got "${deploy}")`);
  if (!/^\d{1,3}$/.test(String(migrations ?? ""))) throw new Error(`publish-line: migrations must be a number (got "${migrations}")`);
  return `${date} · SPILL v${version} · commit ${commit.slice(0, 7).toLowerCase()} · Netlify deploy ${deploy.slice(0, 8).toLowerCase()} · migrations to ${String(migrations).padStart(3, "0")}`;
}

export function appendPublishLine(root, facts) {
  const file = path.join(root, "PUBLISHES.md");
  const line = publishLine(facts);
  const text = fs.readFileSync(file, "utf8");
  const commitShort = facts.commit.slice(0, 7).toLowerCase();
  if (text.includes(`SPILL v${facts.version} ·`)) throw new Error(`publish-line: PUBLISHES.md already records v${facts.version}`);
  if (text.includes(`commit ${commitShort} ·`)) throw new Error(`publish-line: PUBLISHES.md already records commit ${commitShort}`);
  fs.writeFileSync(file, text.replace(/\s*$/, "\n") + line + "\n");
  return line;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  const line = appendPublishLine(ROOT, args);
  console.log(`PUBLISHES.md: ${line}`);
}
