/* The Badger SPILL confidentiality document after the agreement's retirement (4 December 2026):
 * the click-to-agree page and gate are gone, but the document itself stands — it is SPILL's
 * confidentiality design statement, read in Setup, and its words are docs/CONFIDENTIALITY.md.
 * This test, carried over from the retired agreement's test file, holds the module and the
 * document together: same words, and the hash of the document as it stands. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { CONFIDENTIALITY } from "../site/shared/confidentiality.mjs";

test("the module is the document: same words, and the hash of the document as it stands", async () => {
  assert.equal(CONFIDENTIALITY.docId, "spill-confidentiality");
  assert.match(CONFIDENTIALITY.docSha256, /^[0-9a-f]{64}$/);
  assert.ok(CONFIDENTIALITY.sections.length >= 10);
  const doc = await readFile(new URL("../docs/CONFIDENTIALITY.md", import.meta.url));
  assert.equal(createHash("sha256").update(doc).digest("hex"), CONFIDENTIALITY.docSha256,
    "docs/CONFIDENTIALITY.md changed without the module's version and hash moving with it");
  for (const s of CONFIDENTIALITY.sections) assert.ok(s.heading && s.html, `section ${s.id} carries its words`);
});
