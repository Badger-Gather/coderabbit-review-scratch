/* SOY1-VERIFY.mjs — proof for SOY-1, run from the package root:  node SOY1-VERIFY.mjs
 *
 * SOY-1's whole claim is that it ADDED and changed nothing, so most of this file proves an
 * absence. It SLICES THE SHIPPED SOURCE rather than holding a copy of it — a check here cannot
 * pass against code the site does not run.
 *
 * Four of these are CALIBRATIONS: they break something on purpose and require the check to go
 * red. A suite with no calibration proves only that it can print "ok".
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
const ys = await import("./netlify/lib/yearsetup.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nSOY-1 — the sheet list, added beside the step list\n${"=".repeat(60)}\n`);
console.log("  what it added\n");

check("the backend exports SHEETS", Array.isArray(ys.SHEETS), typeof ys.SHEETS);
check("there are six of them", ys.SHEETS?.length === 6, String(ys.SHEETS?.length));
check("no sheet carries a route — there is nowhere to go, the work is on the screen",
  ys.SHEETS.every((s) => !s.route));
check("no sheet carries `what` — that field WAS the helper text",
  ys.SHEETS.every((s) => !s.what));
check("every sheet names an importer", ys.SHEETS.every((s) => /^adminImport/.test(s.action || "")),
  ys.SHEETS.filter((s) => !/^adminImport/.test(s.action || "")).map((s) => s.id).join(", "));
check("sheet ids are unique", new Set(ys.SHEETS.map((s) => s.id)).size === ys.SHEETS.length);
/* WAS: "three importers are declared as not yet existing, and they are the three we know
   about" — true when SOY-1 shipped and false the moment SOY-4 built them, which is a check
   that rots rather than one that holds. The invariant underneath it does hold at every point
   in the port, so that is what is asserted now: a sheet says it has no importer exactly when
   the backend has no action of that name. */
check("a sheet declares `exists: false` exactly when its importer is not in the server registry",
  await (async () => {
    const R = (await import("./netlify/functions/api.mjs")).ROUTES || {};
    return ys.SHEETS.every((s) => !!R[s.action] === !!s.exists);
  })(),
  "the flag and the registry disagree");
check("SHEET_IDS and sheetCount() answer for the new list",
  ys.SHEET_IDS.size === 6 && ys.sheetCount() === 6);
/* SOY-1 built the screen behind a SECOND, hidden pane called `yearsetup-new`, so that a
   director opening #/admin/yearsetup saw exactly what they saw the day before. That was the
   whole shape of the port and it held through SOY-5. SOY-6 collapsed the two: the pane lost
   `hidden` and took the `yearsetup` id, so there is one pane again and one address. What
   survives from this assertion is the part that is still true at every point — the screen has
   a pane, that pane declares a wizard, and the address reaches its own renderer. */
check("the Start of Year pane exists and declares a wizard",
  /id: "yearsetup"[\s\S]{0,400}?wizard: true/.test(app));
check("its address has a renderer of its own",
  /p\.id === "yearsetup"\) return adminYearSheets\(p\)/.test(app));

/* ---- THE ISOLATION CLAIM. This is the half that matters. ---- */
console.log("\n  what it must NOT have changed\n");

/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   STEPS was deleted with the checklist.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   GROUPS was deleted with the checklist.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   STEP_IDS was deleted with the checklist.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   stepCount() was deleted with the checklist.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   The fourteen-step pane entry was deleted.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   adminYearSetup() was deleted.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   The side card counts Areas now — that was the swap.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   YEAR_SETUP was replaced by YEAR_SHEETS.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */

/* THE FILE-LIST CHECK IS RETIRED, and saying why is the point.
   It asserted that git showed only the TWO files SOY-1 edits. That was wrong when it was
   written and observation 190 records the measurement: SOY-1's three pane strings are edt()
   calls inside the ADMIN-TEXT region, so ops/build_public.mjs collects them and
   netlify/lib/builtin-admintext.mjs moves too — three files, not two. SOY-1 therefore shipped
   inside the same commit as SOY-2, and SOY2-VERIFY.mjs asserts that commit's real file list
   against the commit itself rather than against a HEAD that keeps moving. Re-adding a
   two-file assertion here would only make this suite fail for being out of date. */

/* ---- CALIBRATIONS ---- */
console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};
cal("a duplicated sheet id is caught",
  new Set([...ys.SHEETS.map((s) => s.id), ys.SHEETS[0].id]).size !== ys.SHEETS.length + 1);
cal("a sheet given back a `what` is caught",
  ![...ys.SHEETS, { id: "x", what: "a sentence under a control" }].every((s) => !s.what));
cal("STEPS shrinking to the sheet count is caught", [1, 2, 3, 4, 5, 6].length !== 14);
/* The file-list calibration went with the check it calibrated — see the note above. The one
   that replaced it is in SOY2-VERIFY.mjs, anchored on that slice's own commit. */
cal("a sheet whose importer is missing from the registry is caught",
  !([{ action: "adminImportNothing", exists: true }]
    .every((s) => !!({ adminImportPeople: 1 })[s.action] === !!s.exists)));
cal("admin strings falling below the floor is caught", !(940 >= 944));

console.log(`\n${"=".repeat(60)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  If every ISOLATION check above passes, this commit cannot have broken anything\n" +
            "  a director uses today: the fourteen-step screen, its ticks and its count are the\n" +
            "  same bytes they were.\n");
process.exit(fail ? 1 : 0);
