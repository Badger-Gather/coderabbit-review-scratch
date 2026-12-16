/* netlify.toml parses — the file Netlify reads before it builds anything.
 *
 * This exists because of Badger SPILL's lost day, 21–22 November 2026. Three header
 * values in SPILL's netlify.toml stood unquoted, so the file was not valid TOML, and
 * Netlify refused every deploy at the "Reading and parsing configuration files"
 * stage — while the previous deploy kept answering every health check, so three
 * publishes were recorded as live that never served. Nothing in SPILL's gate read
 * the file the way Netlify reads it. Connect's netlify.toml is read by the same
 * platform in the same way: a parse error refuses the deploy of whatever push
 * carries it, the push is this site's whole publish (docs/BUILD-AND-DEPLOY.md §2),
 * and the local check run is the only proof there is before it. So the parse
 * happens here, in tier 1, where a refusal still costs nothing.
 *
 * The parse is smol-toml's — a real TOML parser, held as a devDependency for this
 * suite — not a pattern match. The platform's complaint is about the whole
 * grammar, so the check speaks the whole grammar. It reads one file: no database,
 * no rig, no network.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { parse } from "smol-toml";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const TOML_FILE = path.join(ROOT, "netlify.toml");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nnetlify.toml — the file Netlify parses before it builds\n${"=".repeat(62)}\n`);

const text = fs.existsSync(TOML_FILE) ? fs.readFileSync(TOML_FILE, "utf8") : null;
check("netlify.toml is where this suite expects it", text !== null, TOML_FILE);

let parsed = null, error = null;
if (text !== null) {
  try { parsed = parse(text); } catch (e) { error = e; }
}
check("netlify.toml parses as TOML — a value without its quotes refuses the whole deploy",
  error === null,
  error ? String(error.message || error) : "");

check("the parse produced the file's tables, not an empty read",
  !!parsed && typeof parsed === "object" && Object.keys(parsed).length > 0);

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
