/* Pasted image links (S1 amendment, 5 November 2026): only Google Drive and Badger Supports hosts,
 * Drive links normalised to the address that serves the picture, everything else refused — at the
 * paste, and again by the registry when an image value is saved. Fictional links only; nothing here
 * is fetched. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeImageLink, isLinkedImage } from "../site/shared/image-link.mjs";
import { FIELD_BY_KEY, validateField } from "../site/shared/registry.mjs";

const FILE_ID = "1AbC_dEfGhIjKlMnOpQrStUv";
const LH3 = `https://lh3.googleusercontent.com/d/${FILE_ID}=w1200`;

test("a Drive sharing link normalises to the address that serves the picture", () => {
  for (const raw of [
    `https://drive.google.com/file/d/${FILE_ID}/view?usp=sharing`,
    `https://drive.google.com/open?id=${FILE_ID}`,
    `https://drive.google.com/uc?export=download&id=${FILE_ID}`,
    `https://lh3.googleusercontent.com/d/${FILE_ID}=w640`,
  ]) assert.deepEqual(normalizeImageLink(raw), { ok: true, src: LH3 }, raw);
});

test("a Badger Supports link is kept as it is", () => {
  const raw = "https://badgersupports.org/assets/team.jpg";
  assert.deepEqual(normalizeImageLink(raw), { ok: true, src: raw });
  assert.deepEqual(normalizeImageLink("https://home.badgersupports.org/img/x.png"),
    { ok: true, src: "https://home.badgersupports.org/img/x.png" });
});

test("anything else is refused, with the reason the editor shows", () => {
  assert.equal(normalizeImageLink("").why, "empty");
  assert.equal(normalizeImageLink("not a link").why, "not-a-link");
  assert.equal(normalizeImageLink(`http://drive.google.com/file/d/${FILE_ID}/view`).why, "not-a-link", "https only");
  assert.equal(normalizeImageLink("https://example.org/pic.jpg").why, "host");
  assert.equal(normalizeImageLink("https://notbadgersupports.org/pic.jpg").why, "host", "a look-alike host is not the organisation's");
  assert.equal(normalizeImageLink("https://badgersupports.org.evil.example/pic.jpg").why, "host");
  assert.equal(normalizeImageLink("https://drive.google.com/drive/folders/" + FILE_ID).why, "drive", "a folder link names no file");
});

test("the registry saves a linked image and refuses a foreign one", () => {
  const field = Object.values(FIELD_BY_KEY).find((f) => f.type === "image");
  assert.ok(field, "an image field exists");
  const codes = (v) => validateField(field, v).map((p) => p.code);
  assert.deepEqual(codes({ src: LH3, alt: "The team" }), []);
  assert.deepEqual(codes({ src: "https://badgersupports.org/assets/team.jpg", alt: "" }), []);
  assert.ok(codes({ src: "https://example.org/pic.jpg", alt: "x" }).includes("content.image_invalid"));
  assert.ok(codes({ src: `https://drive.google.com/file/d/${FILE_ID}/view`, alt: "x" }).includes("content.image_invalid"),
    "the un-normalised sharing page is not a stored image");
  assert.equal(isLinkedImage(LH3), true);
  assert.equal(isLinkedImage("/assets/img/cow-480.png"), false);
});
