/* Stage 2 of the SPILL-to-Connect hiring plan (23 November 2026): the read-and-decide
 * review step. The screen itself is client code, so this suite pins the two things that
 * can be pinned natively:
 *
 *   A. The server contract the screen is built on — the settings view's three hiring
 *      email conditions (cycle enabled, eligible approver, sender verified) each
 *      independently met or unmet; the lifecycle's `assigned` flag distinguishing an
 *      applicant's own session from the cycle default; and the decision flow exactly
 *      as the on-screen card drives it (preview, then confirm with the preview's key
 *      and revision), including the refusal split by cause — a file still arriving
 *      names the file, a bad address names the address, and neither hides behind the
 *      settings message.
 *
 *   B. The client behaviours in the shipped source — the decision preview renders in
 *      a card on the pane (never through the dialog helper), the card names a
 *      still-arriving file and carries the held-mail note, the settings screen paints
 *      its three marked conditions, and the pane's assignment select and attendance
 *      block are gated on the applicant's own assignment.
 *
 * The rendered walk itself is proven on the rig when the stage is built; this suite is
 * the standing guard that the contract and the wiring stay in place. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.MAIL_TRANSPORT_KEY = "fictional-review-key-never-for-live";
globalThis.fetch = async () => { throw new Error("Network forbidden in Hiring review tests"); };
const { sql } = await import("../netlify/lib/db.mjs");
const { kvSet } = await import("../netlify/lib/store.mjs");
const { hiringRoutes: H } = await import("../netlify/actions/hiring.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");
const { HIRING_SETTINGS_DEFAULTS } = await import("../netlify/lib/hiring-lifecycle.mjs");
const SUPER = { u: "owner@example.org", t: "super", a: true };
const EXEC = { u: "executive@example.org", t: "director", a: true };
const event = { id: "review-training-one", name: "Fictional Training One", date: "2030-02-01", start: "18:00", end: "19:00", where: "Fictional Room", status: "published", type: "training" };
const event2 = { ...event, id: "review-training-two", name: "Fictional Training Two", date: "2030-02-08" };
const files = [{ question: "resume", fileId: "c".repeat(32), name: "synthetic.pdf", type: "application/pdf", bytes: 12, sha256: "c".repeat(64) }, { question: "cover_letter", fileId: "d".repeat(32), name: "synthetic-cover.pdf", type: "application/pdf", bytes: 12, sha256: "d".repeat(64) }];
let cycle, settingsVersion;
const REF_FILES = "review-hiring-files", REF_ADDR = "review-hiring-addr", REF_OK = "review-hiring-ok";
async function saveSettings(overrides = {}) {
  const r = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: settingsVersion, settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER.u, enabled: true, trainingEventId: event.id, reminderHours: 24, ...overrides } }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); settingsVersion = r.settings.version; return r;
}
async function app(ref, email) {
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,cycle_id)
    VALUES(${ref},'staff-application','Fictional Application',${JSON.stringify([{ id: "name", label: "Name" }, { id: "email", label: "Email" }])}::jsonb,
    ${JSON.stringify({ name: "Synthetic Applicant", email })}::jsonb,${JSON.stringify(files)}::jsonb,${new Date().toISOString()},${cycle})`;
}
async function fullFiles(ref) { for (const f of files) await sql`INSERT INTO public_form_files(ref,file_id,data) VALUES(${ref},${f.fileId},'JVBERi0=') ON CONFLICT DO NOTHING`; }
async function lifecycle(ref) { const r = await H.adminHiringLifecycle.run({ body: { ref }, session: SUPER }); assert.equal(r.ok, true); return r.lifecycle; }
async function decide(ref, decision) {
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref, decision }, session: EXEC })).preview;
  assert.ok(p, "preview returned");
  return { p, r: await H.adminSetHiringDecision.run({ body: { ref, decision, expectedRevision: p.revision, previewKey: p.previewKey, confirm: decision }, session: EXEC }) };
}

await test("fixture: cycle, people, verified sender", async () => {
  for (const [s, profile] of [[SUPER, {}], [EXEC, { area: "Executive" }]]) await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES(${s.u},'Synthetic Person',${s.t},TRUE,FALSE,${JSON.stringify(profile)}::jsonb)`;
  await kvSet("email_owner_accounts", [SUPER.u]);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  await sql`INSERT INTO events(id,data) VALUES(${event.id},${JSON.stringify(event)}::jsonb),(${event2.id},${JSON.stringify(event2)}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Review Cycle", reason: "Fictional test", expectedVersion: 0 }, session: SUPER });
  cycle = created.saved; settingsVersion = 0;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application"], reason: "Fictional test", expectedVersion: created.version }, session: SUPER });
  const saved = await saveSettings();
  assert.equal(saved.sender.canAutoSend, true);
});

await test("the settings view marks each of the three conditions on its own", async () => {
  let view = await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER });
  assert.deepEqual([view.settings.enabled, view.sender.actorReady, view.sender.senderReady], [true, true, true]);
  /* The sender condition lapses on its own: a transport check older than 24 hours. */
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date(Date.now() - 25 * 3600000).toISOString() });
  view = await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER });
  assert.equal(view.sender.senderReady, false); assert.equal(view.sender.problem, "sender");
  assert.equal(view.sender.actorReady, true);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  /* The approver condition: the saved approver loses email ownership. */
  await kvSet("email_owner_accounts", []);
  view = await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER });
  assert.equal(view.sender.actorReady, false); assert.equal(view.sender.problem, "actor");
  assert.equal(view.sender.senderReady, true);
  await kvSet("email_owner_accounts", [SUPER.u]);
  /* The cycle condition: hiring email switched off. */
  await saveSettings({ enabled: false });
  view = await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER });
  assert.equal(view.sender.canAutoSend, false); assert.equal(view.sender.problem, "disabled");
  assert.equal(view.sender.actorReady, true); assert.equal(view.sender.senderReady, true);
  await saveSettings({ enabled: true });
});

await test("the lifecycle separates the cycle default from the applicant's own assignment", async () => {
  await app(REF_OK, REF_OK + "@example.org"); await fullFiles(REF_OK);
  let life = await lifecycle(REF_OK);
  assert.equal(life.training.length, 1);
  assert.equal(life.training[0].eventId, event.id);
  assert.equal(life.training[0].assigned, false);
  const p = (await H.adminHiringTrainingPreview.run({ body: { ref: REF_OK, eventId: event2.id }, session: EXEC }));
  assert.equal(p.ok, true);
  const assigned = await H.adminAssignHiringTraining.run({ body: { ref: REF_OK, eventId: event2.id, expectedRevision: life.revision }, session: EXEC });
  assert.equal(assigned.ok, true, JSON.stringify(assigned));
  life = await lifecycle(REF_OK);
  assert.equal(life.training[0].eventId, event2.id);
  assert.equal(life.training[0].assigned, true);
  const att = await H.adminHiringAttendance.run({ body: { ref: REF_OK, eventId: event2.id, completed: true, expectedRevision: life.revision }, session: EXEC });
  assert.equal(att.ok, true, JSON.stringify(att));
  life = await lifecycle(REF_OK);
  assert.equal(life.training[0].state, "completed");
  assert.equal(life.training[0].assigned, true);
});

await test("the card's decision flow: a file still arriving is refused by its own name", async () => {
  await app(REF_FILES, REF_FILES + "@example.org");
  await fullFiles(REF_FILES); /* both files in, so the preview is clean... */
  await sql`DELETE FROM public_form_files WHERE ref=${REF_FILES} AND file_id=${files[1].fileId}`;
  const { r } = await decide(REF_FILES, "accepted");
  assert.equal(r.ok, false);
  assert.equal(r.error, "Unable to Save. synthetic-cover.pdf has not arrived yet.");
  assert.doesNotMatch(r.error, /Check the hiring email and training settings/);
});

await test("the card's decision flow: a bad address is refused by its own cause", async () => {
  await app(REF_ADDR, "not-an-address"); await fullFiles(REF_ADDR);
  const { r } = await decide(REF_ADDR, "accepted");
  assert.equal(r.ok, false);
  assert.equal(r.error, "Unable to Save. The applicant has no usable email address.");
});

await test("the card's decision flow: preview then confirm records the decision", async () => {
  const { p, r } = await decide(REF_OK, "accepted");
  assert.equal(p.canAutoSend, true);
  assert.equal(r.ok, true, JSON.stringify(r));
  const life = await lifecycle(REF_OK);
  assert.equal(life.decision, "accepted");
  /* A stale preview key is refused, so a card left open cannot decide a moved record. */
  const again = await H.adminSetHiringDecision.run({ body: { ref: REF_OK, decision: "rejected", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "rejected" }, session: EXEC });
  assert.equal(again.ok, false);
});

/* ---- B. the shipped client source ---- */
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const appSrc = fs.readFileSync(path.join(HERE, "..", "repo", "assets", "js", "app.js"), "utf8");
const cssSrc = fs.readFileSync(path.join(HERE, "..", "repo", "assets", "css", "intranet.css"), "utf8");
const between = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a !== -1 && b > a, `block ${from} … ${to} found`); return src.slice(a, b); };
const hlReviewSrc = between(appSrc, "function hlReview(", "function wfaFileURL(");
const hlSetupSrc = between(appSrc, "function adminHiringSetup(", "function hlEventLabel(");

await test("client: the decision preview renders in a card on the pane, not in a dialog", async () => {
  assert.match(hlReviewSrc, /hl-decision-card/);
  assert.match(hlReviewSrc, /decide\("accepted"/);
  assert.match(hlReviewSrc, /decide\("rejected"/);
  assert.doesNotMatch(hlReviewSrc, /preview\("adminHiringDecisionPreview"/);
  assert.match(hlReviewSrc, /api\("adminSetHiringDecision", \{ ref: application\.ref, expectedRevision: p\.revision/);
  assert.match(hlReviewSrc, /previewKey: p\.previewKey/);
});

await test("client: the card names its blockers under the email", async () => {
  assert.match(hlReviewSrc, /!f\.complete/);
  assert.match(hlReviewSrc, /app:wfa:file-wait/);
  assert.match(hlReviewSrc, /app:hl:mail-waits/);
  assert.match(hlReviewSrc, /p\.inviteEffects/);
});

await test("client: the settings screen paints its three marked conditions", async () => {
  assert.match(hlSetupSrc, /paintConditions/);
  assert.match(hlSetupSrc, /app:hl:cond-enabled-on/);
  assert.match(hlSetupSrc, /app:hl:cond-approver-on/);
  assert.match(hlSetupSrc, /app:hl:cond-sender-on/);
  assert.match(hlSetupSrc, /res\.sender\.senderReady/);
  assert.doesNotMatch(appSrc, /app:hl:sender-held/);
});

await test("client: the pane never draws the cycle default as an assignment", async () => {
  assert.match(hlReviewSrc, /life\.training\[0\]\.assigned \? life\.training\[0\]\.eventId : ""/);
  assert.match(hlReviewSrc, /app:hl:attendance-unassigned/);
  assert.match(hlReviewSrc, /life\.training\[0\]\.assigned \|\| life\.training\[0\]\.state === "completed"/);
  assert.match(cssSrc, /\.hl-decision-card/);
});
