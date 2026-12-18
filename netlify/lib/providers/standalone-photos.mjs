/* The standalone photos provider (multi-campus Phase 2, W6): profile photos are held in
 * this instance's own person_photos store — the same table, the same size and format
 * discipline (domain/photos.mjs: at most 64 KiB, a JPEG, PNG or WebP whose first bytes
 * match its label). There is no second service to fetch from or push to: the provider
 * reads and writes the store the portal already shows, so an upload a member makes here
 * is saved here, and the version discipline is the upload's own.
 *
 * profilePhotos answers from the store: the picture itself, a kept link, or version
 * null for no photo — the shapes photoSync already understands.
 * setProfilePhotos takes the uploads pushUploads offers: an offer whose picture is the
 * one already held is saved under its held version (no churn); a new picture is checked
 * and kept under the content version uploadOwnPhoto's rule mints. A subject this
 * instance doesn't hold is notOurs; a picture it won't show is refused — the outcomes
 * pushUploads already reads. */

import crypto from "node:crypto";

const MAX_BYTES = 65536;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/* The same first-bytes discipline as domain/photos.mjs › decodePhoto, kept beside the
 * store it guards: the enforcing check on an upload happens there, at uploadOwnPhoto;
 * this is the provider's own verification of what it is asked to keep. */
function sniff(bytes) {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(PNG)) return "image/png";
  if (bytes.length > 12 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function decode(dataUrl) {
  const s = typeof dataUrl === "string" ? dataUrl : "";
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) return null;
  const bytes = Buffer.from(m[2], "base64");
  if (!bytes.length || bytes.length > MAX_BYTES || sniff(bytes) !== m[1]) return null;
  return { contentType: m[1], bytes };
}

export async function profilePhotos(db, subjects) {
  const wanted = [...new Set((subjects || []).map(String).filter(Boolean))];
  if (!wanted.length) return [];
  const rows = (await db.query(
    `SELECT p.intranet_subject AS sub, f.version, f.content_type, f.bytes, f.link
       FROM people p LEFT JOIN person_photos f ON f.person_id = p.id
      WHERE p.account_kind = 'local' AND p.intranet_subject = ANY($1)`, [wanted])).rows;
  const bySub = new Map(rows.map((r) => [r.sub, r]));
  return wanted.filter((s) => bySub.has(s)).map((s) => {
    const r = bySub.get(s);
    if (!r.version) return { sub: s, version: null };
    if (r.link) return { sub: s, version: r.version, url: r.link };
    return { sub: s, version: r.version, dataUrl: `data:${r.content_type};base64,${Buffer.from(r.bytes).toString("base64")}` };
  });
}

export async function setProfilePhotos(db, offers) {
  const results = [];
  for (const o of offers || []) {
    const ref = String((o && o.ref) || "");
    const person = (await db.query(`SELECT id FROM people WHERE intranet_subject = $1 AND account_kind = 'local'`, [String((o && o.sub) || "")])).rows[0];
    if (!person) { results.push({ ref, outcome: "notOurs" }); continue; }
    const pic = decode(o && o.dataUrl);
    if (!pic) { results.push({ ref, outcome: "refused" }); continue; }
    const held = (await db.query(`SELECT version, bytes FROM person_photos WHERE person_id = $1`, [person.id])).rows[0];
    if (held && held.bytes && Buffer.from(held.bytes).equals(pic.bytes)) {
      results.push({ ref, outcome: "saved", photoVersion: held.version });
      continue;
    }
    const version = `spill-${crypto.createHash("sha256").update(String(o.dataUrl)).digest("hex").slice(0, 32)}`;
    await db.query(
      `INSERT INTO person_photos (person_id, version, content_type, bytes) VALUES ($1, $2, $3, $4)
       ON CONFLICT (person_id) DO UPDATE SET version = EXCLUDED.version, content_type = EXCLUDED.content_type,
         bytes = EXCLUDED.bytes, link = NULL, fetched_at = NOW()`,
      [person.id, version, pic.contentType, pic.bytes]);
    results.push({ ref, outcome: "saved", photoVersion: version });
  }
  return { results };
}
