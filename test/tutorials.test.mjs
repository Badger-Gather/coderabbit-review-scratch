/* The tutorials stay in step with the site (ops/tutorial-gates.mjs): every screen, word and recorded action a
 * tutorial uses exists, and the recording is fictional and answers only reads. A portal change since the recording
 * is a warning in npm run check, not a failure here; npm run tutorial-scenes records again and walks every tutorial. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { tutorialFindings } from "../ops/tutorial-gates.mjs";

test("every tutorial's screens, words and recorded answers are still there, and nothing in them is real", async () => {
  const errors = (await tutorialFindings()).filter((f) => f.level === "error").map((f) => f.msg);
  assert.deepEqual(errors, []);
});
