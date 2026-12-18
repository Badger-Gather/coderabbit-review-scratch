/* No coloured bar down the side of a box. Notes are stickers, replies and versions are speech bubbles, and a late
 * task wears a "late" pill (base.css, portal.css). A bar is a shape, not a colour, so this looks for the shape:
 * one side's border or an inset shadow on one side. A corner (two sides, a chevron), a dashed or dotted rule and a
 * spinner's transparent side are not bars. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const CSS = path.join(path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), ".."), "site", "assets", "css");

export function sideBars(css) {
  const found = [];
  for (const [, sel, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const corner = /(^|[;\s])border-(top|bottom|block-start|block-end)\s*:/.test(body);
    for (const [, prop, val] of body.matchAll(/(?:^|[;\s])((?:border-(?:left|right|inline-start|inline-end)(?:-width|-color)?)|box-shadow)\s*:\s*([^;]+)/g)) {
      const v = val.trim();
      const bar = prop === "box-shadow" ? /\binset\b/.test(v) && v.split(",").some((s) => /\binset\b/.test(s) && /^(inset\s+)?-?(?:[1-9][\d.]*|0?\.\d+)(px|rem|em)/.test(s.trim()))
        : prop.endsWith("-color") ? !/^transparent\b/.test(v)
          : prop.endsWith("-width") ? !/^0(px)?$/.test(v)
            : !/^(0|none)\b/.test(v) && !/\b(dashed|dotted)\b/.test(v) && !corner;
      if (bar) found.push(`${sel.trim().split("\n").pop()} { ${prop}: ${v} }`);
    }
  }
  return found;
}

test("no box has a bar down one side", () => {
  const found = fs.readdirSync(CSS).filter((f) => f.endsWith(".css"))
    .flatMap((f) => sideBars(fs.readFileSync(path.join(CSS, f), "utf8")).map((x) => `${f}: ${x}`));
  // The one bar the owner kept: the Read-the-SPILL step's read message wears a slim blue left
  // rule — attempt 2 of that redesign, kept by the owner's ruling of 4 December 2026 (only the
  // fill was changed, to the cream). Any other bar fails; an exception that no longer matches
  // a bar in the CSS fails too, so this list cannot rot silently.
  const EXCEPTIONS = ["portal.css: .message-box.spill-read { border-left: 6px solid var(--c-link) }"];
  for (const e of EXCEPTIONS) assert.ok(found.includes(e), `the exception still matches a bar: ${e}`);
  assert.deepEqual(found.filter((x) => !EXCEPTIONS.includes(x)), []);
});

test("the bar check sees each way a bar is drawn, and lets chevrons, rules and spinners through", () => {
  for (const css of [".a { border-left: 6px solid var(--c-danger); }", ".a { border-left-width: 6px; }", ".a { border-inline-start: 4px solid pink; }",
    ".a.is-late { border-left-color: var(--c-danger); }", ".a { box-shadow: inset 4px 0 0 var(--c-accent); }", ".a { box-shadow: 0 0 0 2px red, inset -5px 0 0 red; }"]) {
    assert.equal(sideBars(css).length, 1, css);
  }
  for (const css of [".a { border-right: 2px solid; border-bottom: 2px solid; }", ".a { border-right: 2px dashed grey; }", ".a { border-left: 0; }",
    ".a { border: 2px solid; border-right-color: transparent; }", ".a { box-shadow: inset 0 0 0 2px var(--c-ink); }", ".a { box-shadow: 0 4px 0 var(--c-ink); }"]) {
    assert.deepEqual(sideBars(css), [], css);
  }
});
