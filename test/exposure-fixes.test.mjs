/* The exposure fixes of 30 November 2026: the public bundle carries no staff-only error values (fix 2),
 * the portal's code ships only behind sign-in (fix 3), and answers to callers with no validated session
 * name no build (fix 4 — its behaviour is asserted in test/security-review.test.mjs, beside the review
 * findings it belongs with; this file covers fixes 2 and 3 and the door the third one created).
 * The fresh-context review of the same day completed fix 2 (the withheld list now covers every
 * staff-only error code, and the signed-in channel serves their stored values again), strengthened
 * this file's guard to scan netlify/lib as well as the actions in both directions, and added the
 * portal gate's behavioural tests at the bottom. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { buildArtifact } from "../ops/artifact.mjs";
import { bundleOnly, internalOnly, isBundleInternalKey, isPublicKey, FIELD_BY_KEY } from "../site/shared/registry.mjs";
import { FIELD_BY_KEY as PUBLIC_FIELD_BY_KEY } from "../site/shared/registry-public.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, api, get, sql, setSettingRaw } from "./helpers.mjs";
import { caseReadyToSend } from "./flow.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

/* ---- fix 2: the bundle's tighter rule ---- */

test("fix 2: the public bundle keeps public values and drops staff-only error values", () => {
  const data = {
    "home.meta.description": "public",
    "join.heading": "public",
    "portal.signin.master.heading": "public",
    "portal.setpassword.heading": "public",
    "errors.applicant.email_taken": "public — the join page shows it",
    "errors.response.empty": "public — the response page shows it",
    "errors.alumni.empty": "public — the alumni panel shows it",
    "errors.link.invalid": "public — token links show it",
    "errors.photo.too_big": "public — the join page's photo step shows it",
    "errors.master.password_short": "public — the pre-sign-in door actions refuse a short new password",
    "errors.forms.locked": "public — the applicant door shows it",
    "errors.case.not_found": "staff only",
    "errors.assignment.shortage": "staff only",
    "errors.ineligible.some": "staff only",
    "errors.roster.too_many": "staff only",
    "errors.import.empty": "staff only",
    "errors.package.already_sent": "staff only",
    "errors.away.too_long": "staff only",
    "errors.claim.required": "staff only",
    "errors.admin.limit": "staff only",
    "errors.mail.case_content": "staff only",
    "errors.tutorial.readonly": "staff only",
    "errors.viewas.read_only": "staff only",
    "errors.ban.exists": "staff only",
    "errors.testing.off": "staff only",
    "errors.purge.blocked": "staff only",
    "errors.purge.confirm_mismatch": "staff only",
    "errors.master.current_wrong": "staff only",
    "errors.master.password_same": "staff only",
    "errors.availability.not_paused": "staff only",
    "errors.advancement.stale": "staff only",
    "errors.alumni.preview_stale": "staff only",
    "errors.forms.preview_stale": "staff only",
    "errors.auth.stepup_required": "staff only",
    "errors.mail.not_queued": "staff only",
    "errors.mail.preview_changed": "staff only",
    "errors.policy.ai_required": "staff only",
    "errors.question.too_long": "staff only",
    "errors.work.gone": "staff only",
    "errors.perm.denied": "staff only",
    "errors.content.invalid": "staff only",
  };
  const out = bundleOnly(data);
  for (const k of Object.keys(data)) {
    if (data[k].startsWith("public")) assert.equal(out[k], data[k], `${k} must stay in the bundle`);
    else assert.ok(!(k in out), `${k} must not ship in the public bundle`);
  }
  // The signed-in channel's half of the split: the withheld entries are internal words, so
  // internalOnly carries exactly them to the portal, defaults and published values alike.
  const internal = internalOnly(data);
  for (const k of Object.keys(data)) {
    if (data[k] === "staff only") assert.equal(internal[k], data[k], `${k} must reach signed-in browsers through portalContent`);
    else assert.ok(!(k in internal), `${k} is not an internal entry`);
  }
  // And the one public rule classifies every fixture key the way the fixture says.
  for (const k of Object.keys(data)) assert.equal(isPublicKey(k), data[k].startsWith("public"), `${k}: isPublicKey must classify it as the fixture says`);
});

test("fix 2: the published browser registry holds no staff-only error field", () => {
  for (const key of Object.keys(FIELD_BY_KEY)) {
    if (!isBundleInternalKey(key)) continue;
    assert.ok(!(key in PUBLIC_FIELD_BY_KEY), `${key} must not be a field of the public browser registry`);
  }
  for (const key of ["errors.popup.title", "errors.server.error", "errors.master.password_short"]) {
    assert.ok(key in PUBLIC_FIELD_BY_KEY, `${key} is a public error and stays in the browser registry`);
  }
});

test("fix 2: no staff-only error text ships in the built site", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spill-fix2-artifact-"));
  await buildArtifact(dir);
  const sysFile = fs.readdirSync(path.join(dir, "shared", "copy")).find((f) => f.startsWith("system."));
  const sysText = fs.readFileSync(path.join(dir, "shared", "copy", sysFile), "utf8");
  for (const text of ["That account can\u2019t be viewed as.", "Type the confirmation exactly as shown.",
    "This SPILL was screened as possibly urgent.", "A summary interval is required."]) {
    assert.ok(!sysText.includes(text), `the published system module must not carry the staff-only text: ${text}`);
  }
  assert.ok(sysText.includes("Something went wrong on our side."), "public error texts still publish");
});

/* The guard, in both directions, over the actions and the library (the review's L4):
 * (a) no withheld code is produced by a public, recipient or applicant action;
 * (b) every code the scan can show is produced only behind staff or platform sessions is withheld.
 * A surface is where a code's literal sits: an action block with its declared auth, a public GET
 * route file, the platform channel's own files (declared public, but they verify a signed platform
 * payload themselves), the signed service ops, a file's shared preamble (attributed to every action
 * in the file), or a library module. Library modules whose throwing functions serve only staff
 * surfaces are listed in STAFF_LIB; a withheld code that sits in a shared module only inside a
 * staff-called function is listed code by code in CODE_LEVEL. Codes with no literal anywhere, and
 * the SpillError sites whose code is constructed or passed in, are listed in DYNAMIC and
 * DYNAMIC_SITES with their handling — never silently passed. */
const STAFF_LIB = new Set([
  "domain/advancement.mjs", "domain/advancement-onboarding.mjs", "domain/advancement-sync.mjs",
  "domain/assignments.mjs", "domain/away.mjs", "domain/case-override.mjs", "domain/claims.mjs",
  "domain/form-upload.mjs", "domain/held-mail.mjs", "domain/inbound.mjs",
  "domain/leadership.mjs", "domain/local-resources.mjs", "domain/local-training.mjs",
  "domain/membership.mjs", "domain/packages.mjs", "domain/pauses.mjs", "domain/practice.mjs",
  "domain/purge.mjs", "domain/questions.mjs", "domain/reminders.mjs", "domain/responses.mjs",
  "domain/roster.mjs", "domain/roster-admin.mjs", "domain/suspension.mjs", "domain/work.mjs",
  "stepup.mjs", "testing.mjs", "mail/custom.mjs", "mail/oneoff.mjs", "mail/preview.mjs",
]);
const CODE_LEVEL = {
  "domain/alumni.mjs": ["alumni.preview_stale"],            // in importAlumni, called only by the staff alumni import; the same module serves the public alumni page and sign-up
  "domain/applicants.mjs": ["import.empty", "import.too_many", "import.preview_stale"],   // the import functions, called only by the staff applicants actions
  "domain/cases.mjs": ["case.not_found", "case.flagged", "case.wrong_state", "case.junk_urgent", "case.screening_incomplete"],   // the screening/flag/junk/claim functions; the intake path in the same module throws message.* and intake.* only
  "domain/ai-policy.mjs": ["policy.ai_required", "policy.ai_check_required", "policy.ai_confirm", "policy.ai_changed"],   // agree/submitCheck, called only by the staff policy actions
  "domain/recruitment.mjs": ["recruitment.empty"],          // in sendCampaign, called only by the staff campaign send
  "signins.mjs": ["ban.invalid", "ban.too_wide", "ban.own_address", "ban.exists"],   // in addBan/liftBan, called only by the staff ban actions; the same module's banFor only reads
  "mail/queue.mjs": ["mail.not_queued", "mail.no_test_recipients"],   // sendNow and the test-recipient resolution, reached only from staff mail and testing actions
  "mail/cadence.mjs": ["perm.denied"],   // the request/withdraw/decide/set functions, called only by the staff cadence actions; the same module's pace reads serve the worker and the claim path, which throw nothing
  "router.mjs": ["mail.preview_changed", "viewas.read_only", "perm.denied"],   // each thrown only on a staff-session path inside the router (preview binding, the view-as refusal, the permission refusal)
  "test-accounts.mjs": ["test_account.no_password", "test_account.address_taken"],   // the admin functions over test accounts, called only by staff testing actions
  "permissions.mjs": ["permissions.refused"],               // assertValid, called only by the staff permissions save
  "content.mjs": ["content.invalid", "content.contrast"],   // publish/rollback validation, called only by staff editor actions
  "domain/resources.mjs": ["package.resource_withdrawn"],   // the package resource resolver, called only from the staff package functions; the same module's public search throws resources.* only
};
/* Shared-preamble helpers that serve one staff action only, in a file that also has non-staff actions. */
const PREAMBLE_STAFF = { "feedback.mjs": ["content.invalid", "perm.denied"] };   // appendTestimonial, called only by the staff testimonial approval
/* Staff-only by the scan, kept public on purpose, each with its reason. */
const KEPT_STAFF_ONLY = {
  "central.malformed": "the centre channel's own wording: the central actions verify a signed platform payload themselves, and the channel — not a browser session — is their caller",
  "central.campus": "the centre channel's own wording (see central.malformed)",
  "central.reason": "the centre channel's own wording (see central.malformed)",
  "central.expired": "the centre channel's own wording (see central.malformed)",
  "central.admin": "the centre channel's own wording (see central.malformed)",
  "central.signature": "the centre channel's own wording (see central.malformed)",
  "central.replay": "the centre channel's own wording (see central.malformed)",
  "central.no_account": "the centre channel's own wording (see central.malformed)",
  "response.empty": "kept public by the original fix-2 ruling recorded in the first test above: the response page's error box resolves response.* from the public bundle",
  "response.too_long": "kept public with response.empty (see there)",
  "response.wrong_state": "kept public with response.empty (see there)",
  "email.domain": "produced on the public intake through the address validator's reason (lib/domain/cases.mjs, addr.reason); its one literal in the library is a comparison in the roster import, not a producer",
};
/* Codes no literal names anywhere in netlify/actions or netlify/lib, with their handling. */
const DYNAMIC = {
  "recruitment.summary_interval_required": { withheld: true, why: "a validator code in site/shared/recruitment.mjs, surfaced only through staff settings saves (lib/settings.mjs throws problem.code)" },
  "recruitment.summary_interval_range": { withheld: true, why: "the summary validator's other code (see recruitment.summary_interval_required)" },
  "form.invalid_choice": { withheld: false, why: "built by the shared form validation (site/shared) for public and applicant form submissions" },
  "form.email_domain": { withheld: false, why: "built by the shared form validation for public and applicant submissions (see form.invalid_choice)" },
  "form.digits": { withheld: false, why: "built by the shared form validation for public and applicant submissions (see form.invalid_choice)" },
  "popup.title": { withheld: false, why: "no server producer: a browser-side code the pages resolve from the registry" },
  "network": { withheld: false, why: "no server producer: the browser's own fetch-failure code" },
  "photo.too_large_file": { withheld: false, why: "no server producer in the actions or library: the browser-side photo check's code" },
  "email.required": { withheld: false, why: "built by the shared form validation for public and applicant submissions (see form.invalid_choice)" },
  "question.no_question": { withheld: true, why: "constructed as `question.no_${what}` in lib/domain/questions.mjs, a staff-only module" },
  "question.no_answer": { withheld: true, why: "constructed as `question.no_${what}` in lib/domain/questions.mjs (see question.no_question)" },
  "assignment.already_assigned": { withheld: true, why: "returned as data in the coordinator propose results (lib/domain/assignments.mjs), never a thrown literal; withheld with the assignment family" },
  "assignment.shortage": { withheld: true, why: "returned as data in the coordinator propose results (see assignment.already_assigned); withheld with the assignment family" },
  "content.required": { withheld: true, why: "a problem code from the registry's field validator, surfaced only through staff editor saves; withheld with the content family" },
  "content.unsafe_link": { withheld: true, why: "a validator problem code (see content.required); withheld with the content family" },
  "content.alt_required": { withheld: true, why: "a validator problem code (see content.required); withheld with the content family" },
  "sent_to_queue": { withheld: false, why: "no server producer: a browser-side confirmation code" },
  "tutorial.readonly": { withheld: true, why: "produced by the portal's tutorial layer (site/assets/js/portal/tutorial.js, itself gated code), never by the server" },
};
for (const k of Object.keys(FIELD_BY_KEY).filter((k) => k.startsWith("errors.ineligible."))) {
  DYNAMIC[k.slice(7)] = { withheld: true, why: "an eligibility reason code built by the matching eligibility check and carried in the extra of assignment.supporter_ineligible; withheld with the ineligible family" };
}
/* SpillError sites whose first argument is not a literal, by file, with their handling. Any new
 * site fails the guard until it is listed here. */
const DYNAMIC_SITES = {
  "netlify/lib/errors.mjs": "the fail/assert helpers: every caller's code is a literal at its call site, which the scan reads",
  "netlify/lib/settings.mjs": "problem.code: the settings validators' problem codes (content.*, recruitment.summary_* and their kin), each listed in DYNAMIC or read as a literal in its validator",
  "netlify/lib/domain/central-disable.mjs": "a fail(code) helper: the central.* codes are literals at its call sites in the same module",
  "netlify/lib/domain/recruitment.mjs": "a fail(code) helper: the recruitment.* codes are literals at its call sites in the same module",
  "netlify/lib/domain/cases.mjs": "addr.reason: the address validator's reasons (the email.* codes), produced on the public intake — email.domain is KEPT_STAFF_ONLY for this reason",
  "netlify/lib/domain/questions.mjs": "`question.no_${what}`: question.no_question and question.no_answer, listed in DYNAMIC",
  "netlify/lib/signins.mjs": "a ternary over ban.too_wide / ban.invalid, both literals at the site",
  "netlify/lib/domain/resources.mjs": "ternaries over resources.* and package.* literals at the sites",
  "netlify/lib/domain/practice.mjs": "a ternary over practice.already_active / practice.not_ready, both literals at the site",
  "netlify/lib/content.mjs": "a ternary over content.contrast / content.invalid, both literals at the site",
  "netlify/lib/router.mjs": "the junk(code, ...) helper in handleAction: the request.* and not_found codes it throws are literals at its call sites in the same function",
};

test("fix 2: the withheld list is complete and honest — the two-direction scan over the actions and the library", () => {
  const allCodes = Object.keys(FIELD_BY_KEY).filter((k) => k.startsWith("errors.")).map((k) => k.slice("errors.".length));
  const withheld = new Set(allCodes.filter((c) => isBundleInternalKey(`errors.${c}`)));
  assert.ok(withheld.size >= 160, `the withheld set covers the staff-only codes (${withheld.size})`);
  // The two near misses the evidence keeps public, asserted so a future family addition cannot sweep them in.
  assert.ok(!withheld.has("master.password_short"), "master.password_short stays public: the door actions auth.master.activate / auth.master.recover produce it before sign-in");
  assert.ok(!withheld.has("forms.locked"), "forms.locked stays public: the applicant door produces it");

  const surfaces = new Map();
  const note = (code, surface) => { if (!surfaces.has(code)) surfaces.set(code, new Set()); surfaces.get(code).add(surface); };
  const scanText = (text, surface) => {
    for (const c of allCodes) if (text.includes(`"${c}"`) || text.includes(`'${c}'`) || text.includes(`errors.${c}`)) note(c, surface);
  };
  const walkMjs = (dir, base = dir, out = []) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walkMjs(p, base, out); else if (e.name.endsWith(".mjs")) out.push(path.relative(base, p).split(path.sep).join("/"));
    }
    return out;
  };

  for (const name of fs.readdirSync(path.join(ROOT, "netlify/actions")).filter((f) => f.endsWith(".mjs"))) {
    const src = read(`netlify/actions/${name}`);
    if (name === "public.mjs" || name === "auth.mjs") { scanText(src, "route"); continue; }
    if (name === "central.mjs" || name === "platform.mjs") { scanText(src, "platform"); continue; }
    if (name === "service.mjs") { scanText(src, "service"); continue; }
    const starts = [];
    const re = /"([a-z][a-zA-Z0-9._-]*)"\s*:\s*\{/g;
    let m;
    while ((m = re.exec(src))) {
      const am = /\bauth:\s*"([a-z]+)"/.exec(src.slice(m.index, m.index + 500));
      starts.push({ index: m.index, auth: am ? am[1] : "unknown" });
    }
    const nonStaff = starts.some((s) => ["public", "recipient", "applicant"].includes(s.auth));
    scanText(src.slice(0, starts.length ? starts[0].index : src.length), `${nonStaff ? "preamble-nonstaff" : "preamble-staff"}:${name}`);
    starts.forEach((s, i) => scanText(src.slice(s.index, i + 1 < starts.length ? starts[i + 1].index : src.length), `action:${s.auth}`));
  }
  for (const rel of walkMjs(path.join(ROOT, "netlify/lib"))) scanText(read(`netlify/lib/${rel}`), `lib:${rel}`);
  scanText(read("netlify/lib/router.mjs"), "lib:router.mjs");

  const isStaffSurface = (surface, code) => {
    if (surface === "action:staff" || surface === "platform" || surface === "service") return true;
    if (surface.startsWith("preamble-staff:")) return true;
    if (surface.startsWith("preamble-nonstaff:")) return (PREAMBLE_STAFF[surface.slice("preamble-nonstaff:".length)] || []).includes(code);
    if (surface.startsWith("lib:")) {
      const rel = surface.slice(4);
      return STAFF_LIB.has(rel) || (CODE_LEVEL[rel] || []).includes(code);
    }
    return false;
  };

  // (a) a withheld code is produced by no public, recipient or applicant surface.
  for (const code of withheld) {
    for (const surface of surfaces.get(code) || []) {
      assert.ok(isStaffSurface(surface, code) || surface === "action:unknown",
        `${code} is withheld but sits on ${surface} — if that surface can produce it without a staff session, move it out of the withheld list in registry.mjs`);
    }
  }
  // (b) a code the scan shows is produced only behind staff or platform sessions is withheld.
  for (const code of allCodes) {
    if (withheld.has(code)) continue;
    const ss = [...(surfaces.get(code) || [])];
    if (!ss.length) continue;   // no literal anywhere: DYNAMIC, below
    assert.ok(!ss.every((s) => isStaffSurface(s, code)) || KEPT_STAFF_ONLY[code],
      `${code} is produced only behind staff or platform sessions but is not withheld — add it to the withheld list in registry.mjs, or record in KEPT_STAFF_ONLY here why it stays public`);
  }
  // The codes with no literal anywhere are exactly the listed ones, with the listed stance.
  const noLiteral = allCodes.filter((c) => !(surfaces.get(c) || new Set()).size);
  assert.deepEqual([...noLiteral].sort(), Object.keys(DYNAMIC).sort(),
    `the no-literal codes are exactly the DYNAMIC list (unlisted: ${noLiteral.filter((c) => !DYNAMIC[c]).join(", ")}; stale: ${Object.keys(DYNAMIC).filter((c) => !noLiteral.includes(c)).join(", ")})`);
  for (const [code, d] of Object.entries(DYNAMIC)) assert.equal(withheld.has(code), d.withheld, `${code}: DYNAMIC says withheld=${d.withheld} (${d.why})`);
  // Constructed or passed-in SpillError codes appear only at the listed sites.
  const sites = new Set();
  for (const rel of [...walkMjs(path.join(ROOT, "netlify/actions")).map((r) => `netlify/actions/${r}`), ...walkMjs(path.join(ROOT, "netlify/lib")).map((r) => `netlify/lib/${r}`)]) {
    if (/SpillError\(\s*(?!["'])/.test(read(rel))) sites.add(rel);
  }
  assert.deepEqual([...sites].sort(), Object.keys(DYNAMIC_SITES).sort(),
    `the constructed-code SpillError sites are exactly the DYNAMIC_SITES list (${[...sites].join(", ")})`);
});

/* ---- fix 3: the portal's code behind sign-in ---- */

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "spill-exposure-"));
const OUT = path.join(scratch, "dist");
const GATED = `${OUT}-gated`;
let built;
test.before(async () => { built = await buildArtifact(OUT); });
test.after(() => fs.rmSync(scratch, { recursive: true, force: true }));

const walk = (dir, base = dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out); else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
};

test("fix 3: the published site holds only the portal's public face; the core is in the gated package", () => {
  const published = walk(OUT);
  const portalPublished = published.filter((rel) => rel.startsWith("assets/js/portal/"));
  assert.ok(portalPublished.length >= 2 && portalPublished.length <= 3,
    `only boot, door and their hand-off module publish under assets/js/portal (found: ${portalPublished.join(", ")})`);
  assert.ok(portalPublished.some((rel) => /\/boot\.[a-f0-9]+\.js$/.test(rel)), "the boot publishes");
  assert.ok(portalPublished.some((rel) => /\/door\.[a-f0-9]+\.js$/.test(rel)), "the door publishes");
  assert.ok(!published.some((rel) => /(^|\/)app\.[a-f0-9]+\.js$/.test(rel) && rel.startsWith("assets/js/portal/")), "the portal core does not publish");
  assert.ok(!published.some((rel) => rel.startsWith("assets/js/portal/ui.")), "the portal's building blocks do not publish");
  assert.ok(!published.some((rel) => rel.startsWith("assets/js/portal/editor/")), "the portal's editor screens do not publish");
  const gated = walk(GATED);
  assert.ok(gated.some((rel) => /^portal\/app\.[a-f0-9]+\.js$/.test(rel)), "the gated package holds the portal core");
  assert.ok(gated.some((rel) => /^portal\/ui\.[a-f0-9]+\.js$/.test(rel)), "the gated package holds the portal's building blocks");
  // A library the public pages reach stays public: the on-page editor's data loader is one
  // (its data arrives through signed-in actions; the loader itself is public-page machinery).
  assert.ok(published.some((rel) => rel.includes("staff-data")), "the editor's data loader still publishes");
  assert.ok(built.gated.length > 40, `the gated package is the portal's whole closure (${built.gated.length} files)`);
  // The public pages' own code still publishes.
  for (const entry of ["home", "info", "apply", "join", "response", "status", "platform"]) {
    assert.ok(published.some((rel) => rel.startsWith("assets/js/") && rel.includes(`${entry}.`)), `${entry}.js publishes`);
  }
});

test("fix 3: references across the boundary are spelt as the router serves them", () => {
  const published = walk(OUT);
  const bootRel = published.find((rel) => /portal\/boot\.[a-f0-9]+\.js$/.test(rel));
  const bootSrc = fs.readFileSync(path.join(OUT, bootRel), "utf8");
  assert.match(bootSrc, /\/api\/portal\/portal\/app\.[a-f0-9]+\.js/, "the boot names the core by its gated address");
  assert.match(bootSrc, /\.\/door\.[a-f0-9]+\.js/, "the boot names the door by its published address");
  const gated = walk(GATED);
  const appRel = gated.find((rel) => /^portal\/app\.[a-f0-9]+\.js$/.test(rel));
  const appSrc = fs.readFileSync(path.join(GATED, appRel), "utf8");
  assert.match(appSrc, /\/assets\/js\/lib\/content\.[a-f0-9]+\.js/, "the core names a public library by its published address");
  assert.match(appSrc, /\/api\/portal\/portal\/ui\.[a-f0-9]+\.js/, "the core names its own modules by their gated addresses");
  assert.ok(!/from\s+"\.\.\/lib\//.test(appSrc) && !/import\("\.\.\/lib\//.test(appSrc), "no relative reference out of the gated package survives");
});

test("fix 3: the router serves the package only to a validated session, and the build writes it where the functions bundle it", () => {
  const router = read("netlify/lib/router.mjs");
  assert.match(router, /portalAssetRoute/);
  assert.match(router, /readStaffSession\(viaPool\(\), readCookie\(req, STAFF_COOKIE\)/);
  assert.match(router, /portal-assets/);
  const toml = read("netlify.toml");
  assert.match(toml, /netlify\/portal-assets\/\*/, "the functions bundle the gated package");
  const build = read("ops/build.mjs");
  assert.match(build, /portal-assets/, "the build writes the package beside the functions");
});

test("fix 3: the door draws the same two screens as the core, with the same actions and words", () => {
  const door = read("site/assets/js/portal/door.js");
  const app = read("site/assets/js/portal/app.js");
  for (const action of ["auth.master", "auth.master.activate", "auth.master.recover", "auth.local.set"]) {
    assert.ok(door.includes(`"${action}"`), `the door calls ${action}`);
    assert.ok(app.includes(`"${action}"`), `the core calls ${action}`);
  }
  const keys = (src) => new Set([...src.matchAll(/\bt\("((?:portal\.signin|portal\.setpassword)[a-zA-Z0-9._]*)"/g)].map((m) => m[1]));
  const doorKeys = keys(door), appKeys = keys(app);
  assert.ok(doorKeys.size > 20, `the door draws its words by key (${doorKeys.size})`);
  for (const k of doorKeys) assert.ok(appKeys.has(k), `the door's word ${k} is one the core's screens use too`);
  const boot = read("site/assets/js/portal/boot.js");
  assert.match(boot, /import\("\.\/door\.js"\)/, "the boot loads the door for the master door and the set-password page");
});

/* ---- fix 3, behaviour: the gate answers requests, not strings (the review's M3) ----
 * A real gated file is written into the package the router serves (netlify/portal-assets,
 * the build's own output folder, gitignored) and removed again afterwards. Sessions follow
 * test/security-review.test.mjs: staff through sessionFor, recipient and applicant sessions
 * fabricated the same way the product makes them. */
const GATE_DIR = path.join(ROOT, "netlify", "portal-assets", "portal");
const GATE_FILE = "exposure-gate-test.js";
const GATE_URL = `/api/portal/portal/${GATE_FILE}`;
const TECH = "taylor.brooks@example.org";
let db2;
let staffCookie, recipientCookie, applicantCookie;
test.before(async () => {
  fs.mkdirSync(GATE_DIR, { recursive: true });
  fs.writeFileSync(path.join(GATE_DIR, GATE_FILE), "export const exposureGateTest = 1;\n");
  db2 = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  staffCookie = await sessionFor(TECH);
  const { tx } = await import("../netlify/lib/db.mjs");
  const sessions = await import("../netlify/lib/sessions.mjs");
  const c = await caseReadyToSend({ email: "fictional.gate@wisc.edu" });
  const rs = await tx((db) => sessions.createRecipientSession(db, { caseId: c.caseId, packageId: c.packageId }));
  recipientCookie = `__Host-spill_rcpt=${encodeURIComponent(rs.token)}`;
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const applicant = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, display_id)
    VALUES ('exposure-gate-test', $1, 'gate-applicant@example.org', 'Fictional Gate Applicant', 'applied', 'A-GATE') RETURNING id`, [year]))[0];
  const as = await tx((db) => sessions.createApplicantSession(db, applicant.id));
  applicantCookie = `__Host-spill_join=${encodeURIComponent(as.token)}`;
});
test.after(async () => {
  fs.rmSync(path.join(GATE_DIR, GATE_FILE), { force: true });
  await db2.close(); await closeAdmin();
});

test("fix 3 behaviour: no session, a recipient session and an applicant session each get the same 404", async () => {
  for (const [who, cookie] of [["no session", ""], ["recipient", recipientCookie], ["applicant", applicantCookie]]) {
    const res = await get(GATE_URL, { cookie });
    assert.equal(res.status, 404, `${who}: the gated file is not served`);
    assert.equal((await res.json()).code, "not_found", `${who}: the answer names nothing`);
  }
});

test("fix 3 behaviour: traversal, encoded, double-slash and case variants of a real gated name get a 404, even with a staff session", async () => {
  const variants = [
    "/api/portal/../portal/exposure-gate-test.js",               // traversal (the URL parser folds it to a name that is not in the package)
    "/api/portal/portal%2fexposure-gate-test.js",                // encoded slash
    "/api/portal/portal/%2e%2e%2fportal%2fexposure-gate-test.js",   // encoded traversal
    "/api/portal//portal/exposure-gate-test.js",                 // double slash
    "/api/portal/Portal/exposure-gate-test.js",                  // case variant of the folder
    "/api/portal/portal/EXPOSURE-GATE-TEST.JS",                  // case variant of the file
  ];
  for (const u of variants) {
    const res = await get(u, { cookie: staffCookie });
    assert.equal(res.status, 404, `${u}: not served`);
  }
});

test("fix 3 behaviour: a staff session is served the real gated file as JavaScript, and a missing name gets a 404", async () => {
  const res = await get(GATE_URL, { cookie: staffCookie });
  assert.equal(res.status, 200, "the staff session is served the file");
  assert.match(res.headers.get("content-type") || "", /javascript/, "the answer is JavaScript");
  assert.match(await res.text(), /exposureGateTest/, "the answer is the file's own bytes");
  const missing = await get("/api/portal/portal/exposure-gate-missing.js", { cookie: staffCookie });
  assert.equal(missing.status, 404, "a name that is not in the package is a 404");
});

/* ---- fix 2, behaviour: the withheld values reach signed-in browsers (the review's M1) ---- */

test("fix 2 behaviour: a published wording for a withheld staff error reaches the portal through portal.content, and never the public bundle", async () => {
  await sql(`INSERT INTO content_versions (scope, version, data, source, based_on, note, created_by)
             VALUES ('site', 99, $1, 'publish', 0, 'exposure test', NULL)`, [JSON.stringify({ "errors.case.not_found": "Published wording for a staff error" })]);
  await sql(`INSERT INTO content_heads (scope, version, updated_by, updated_at) VALUES ('site', 99, NULL, NOW())
             ON CONFLICT (scope) DO UPDATE SET version = 99`);
  const portal = await api("portal.content", {}, { cookie: staffCookie });
  assert.equal(portal.ok, true, JSON.stringify(portal));
  assert.equal(portal.content["errors.case.not_found"], "Published wording for a staff error",
    "the signed-in channel carries the withheld error's stored value");
  const bundleRes = await get("/api/public/bundle");
  const bundle = await bundleRes.json();
  assert.ok(!("errors.case.not_found" in (bundle.content || {})), "the public bundle still withholds it");
});
