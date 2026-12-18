/* The tutorials' recorded scenes, served by the tutorial.scenes action (the split,
 * 15 November 2026). The recording itself stays at site/assets/tutorial/scenes.json, where
 * ops/tutorial-scenes.mjs writes it and ops/tutorial-gates.mjs reads it; it is no longer part
 * of the published files, so the portal's recorded answer shapes are not a public download.
 * The recording's `code` manifest (source paths and hashes, a maintainer's map) is stripped
 * here: the browser needs the scenes and the capture time, nothing else.
 * The file is re-read when it changes on disk, so a fresh recording is what the next tutorial
 * gets without a restart; in production the file never changes under a running function, so
 * the parsed copy is simply reused.
 *
 * One tutorial at a time, under a version stamp (the speed fix, 26 November 2026). The
 * whole recording is 4.25 MB, most of it the one shared editor.definitions answer; a
 * caller naming the scenes its tutorial walks (the stops' scene ids) is served only those
 * scenes, every scene of the same fictional people (the player falls back to any scene of
 * the person it is walking as, so the whole person's set travels together), their roles,
 * and — only for a tutorial that walks the Website & Email screens, whose pages ask for
 * them — the shared answers. The stamp is a hash of the stripped recording: it moves
 * only when the recording does, and a caller whose held copy carries the current stamp
 * is answered "unchanged", the way portal.content is answered. A caller naming no scenes
 * gets the whole recording, as before the split. */

import fs from "node:fs";
import crypto from "node:crypto";

const FILE = new URL("../../site/assets/tutorial/scenes.json", import.meta.url);
let cached = null;
let cachedMtime = -1;
let cachedVersion = null;

function recording() {
  let mtime = 0;
  try { mtime = fs.statSync(FILE).mtimeMs; } catch { /* no file: serve what we have */ }
  if (!cached || mtime !== cachedMtime) {
    const { code: _manifest, ...served } = JSON.parse(fs.readFileSync(FILE, "utf8"));
    cached = served;
    cachedMtime = mtime;
    cachedVersion = crypto.createHash("sha256").update(JSON.stringify(served)).digest("hex").slice(0, 16);
  }
  return cached;
}

export function tutorialScenes(body = {}) {
  const all = recording();
  const version = cachedVersion;
  if (body.knownVersion && body.knownVersion === version) return { unchanged: true, version };
  const ids = Array.isArray(body.scenes) ? body.scenes.filter((id) => typeof id === "string" && all.scenes[id]) : null;
  if (!ids) return { version, ...all };
  const roles = new Set(ids.map((id) => all.scenes[id].role));
  const scenes = {};
  for (const [id, s] of Object.entries(all.scenes)) if (roles.has(s.role)) scenes[id] = s;
  const rolesOut = {};
  for (const role of roles) if (all.roles[role]) rolesOut[role] = all.roles[role];
  const out = { version, capturedAt: all.capturedAt, roles: rolesOut, scenes };
  // The recording's stored words (the People heading, ops/tutorial-scenes.mjs) ride
  // with every tutorial: any screen a tutorial draws can read them.
  if (all.content) out.content = all.content;
  if (ids.some((id) => { const h = String(all.scenes[id].hash || ""); return h.startsWith("#/content") || h.startsWith("#/mail"); })) out.shared = all.shared;
  return out;
}
