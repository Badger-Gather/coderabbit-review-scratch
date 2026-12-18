import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, seed, seedMasterAccount, loadApp, sql, personId, setSettingRaw, api, sessionFor, cookieValue } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { formSummaryFor, summaryShadow, queueFormSummaries } from "../netlify/lib/domain/form-summary.mjs";
import { formsContent } from "../netlify/lib/domain/forms.mjs";
import { readinessWriteBack } from "../netlify/lib/domain/worker.mjs";
import { setIntranetFetch } from "../netlify/lib/intranet.mjs";
import { resetConfig } from "../netlify/lib/config.mjs";
import { publishKeys, rollback, saveDraft } from "../netlify/lib/content.mjs";
let db, id;
const V = new Date().toISOString();
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  id = await personId("morgan.lee@example.org");
  await sql(`UPDATE people SET account_kind = 'intranet', intranet_subject = 'sub_forms_coordinator', profile_version = $2 WHERE id = $1`, [id, V]);
});
after(async () => { await db.close(); await closeAdmin(); });
const own = () => tx(async (t) => formSummaryFor(t, await summaryShadow(t, id), { revision: "7" }));

test("coordinator without supporter gets own effective checklist and metadata only", async () => {
  assert.equal((await sql(`SELECT 1 FROM supporters WHERE person_id = $1`, [id])).length, 0);
  const summary = await own();
  assert.equal(summary.access, "available"); assert.equal(summary.accountVersion, V);
  assert.deepEqual(summary.forms.map((f) => f.key), ["topic_form", "resource_form", "agreement_form", "onboarding_form"]);
  assert.equal(summary.forms.every((f) => /^\/portal\/#\/myforms\/[a-z_]+$/.test(f.path)), true);
  assert.equal(/answers|upload|email|personId|response|files|token|https?:/.test(JSON.stringify(summary)), false);
  assert.deepEqual(Object.keys(summary.forms[0]).sort(), ["completed", "completedAt", "key", "path", "required", "title"]);
});

test("optional no evidence is not completed; genuine optional evidence stays completed", async () => {
  const was = (await sql(`SELECT value FROM settings WHERE key = 'membership.new_requirements'`))[0].value;
  await setSettingRaw("membership.new_requirements", {});
  let s = await own(); assert.equal(s.forms[0].required, false); assert.equal(s.forms[0].completed, false);
  await sql(`INSERT INTO readiness_events (person_id, email, kind, value, occurred_at, source, source_event_id) VALUES ($1,'morgan.lee@example.org','topic_form',true,NOW(),'test','summary:optional')`, [id]);
  s = await own(); assert.equal(s.forms[0].required, false); assert.equal(s.forms[0].completed, true);
  await sql(`DELETE FROM readiness_events WHERE source_event_id = 'summary:optional'`);
  await setSettingRaw("membership.new_requirements", was);
});

test("current-year evidence only and effective external form routes remain SPILL-owned", async () => {
  await sql(`INSERT INTO readiness_events (person_id,email,kind,value,occurred_at,source,source_event_id) VALUES ($1,'morgan.lee@example.org','topic_form',true,'2020-01-01','test','summary:old')`, [id]);
  const s = await own(); assert.equal(s.forms[0].completed, false);
  const h = await tx((t) => formsContent(t));
  await sql(`INSERT INTO content_versions (scope,version,data,source) VALUES ('forms',$1,$2,'publish')`, [h.version + 1, JSON.stringify({ forms: { topic_form: { title: "Current External Coverage", where: "link", link: "https://example.org/current-form", opens: "training", sections: [] } } })]);
  await sql(`UPDATE content_heads SET version = $1 WHERE scope = 'forms'`, [h.version + 1]);
  const external = await own();
  assert.equal(external.formsVersion, h.version + 1);
  assert.equal(external.forms[0].title, "Current External Coverage");
  assert.equal(external.forms[0].path, "/portal/#/myforms/topic_form");
  assert.equal(JSON.stringify(external).includes("example.org"), false);
  await sql(`UPDATE content_heads SET version = $1 WHERE scope = 'forms'`, [h.version]);
  await sql(`DELETE FROM content_versions WHERE scope = 'forms' AND version = $1`, [h.version + 1]);
});

test("revoked, removed and suspended principals export restricted empty forms", async () => {
  for (const patch of ["intranet_active = FALSE", "removed_from_spill = TRUE", "suspended_at = NOW()"] ) {
    await sql(`UPDATE people SET ${patch} WHERE id = $1`, [id]);
    const s = await own(); assert.equal(s.access, "restricted"); assert.deepEqual(s.forms, []);
    await sql(`UPDATE people SET intranet_active = TRUE, removed_from_spill = FALSE, suspended_at = NULL WHERE id = $1`, [id]);
  }
});

test("write-back includes independent coordinator checklist at status none and heartbeat refreshes unchanged people", async () => {
  process.env.INTRANET_ORIGIN = "https://example.org"; process.env.INTRANET_SERVICE_KEY_ID = "forms-test"; process.env.INTRANET_SERVICE_SECRET = "x".repeat(64); resetConfig();
  const sent = [];
  setIntranetFetch(async (_url, options) => { sent.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ ok: true }) }; });
  await tx((t) => queueFormSummaries(t));
  await tx((t) => readinessWriteBack(t));
  const u = sent.flatMap((x) => x.updates || []).find((x) => x.sub === "sub_forms_coordinator");
  assert.equal(u.status, "none"); assert.equal(u.formsSummary.access, "available");
  await sql(`UPDATE integration_status SET details = jsonb_set(details,'{formsRefreshedAt}','"2020-01-01T00:00:00.000Z"') WHERE component = 'intranet.readiness'`);
  sent.length = 0; await tx((t) => readinessWriteBack(t));
  assert.equal(sent.flatMap((x) => x.updates || []).some((x) => x.sub === "sub_forms_coordinator"), true);
});


const mark = async (who = id) => Number((await sql(`SELECT COALESCE(MAX(seq),0) AS n FROM sync_outbox WHERE topic='membership_report' AND record_key=$1`, [String(who)]))[0].n);
test("pending role owns forms; confirming role and changing requirements queue new snapshots", async () => {
  const pending = await personId("rowan.pending@example.org");
  await sql(`UPDATE people SET account_kind='intranet',profile_version=$2 WHERE id=$1`, [pending,V]);
  const p = await tx(async (t) => formSummaryFor(t, await summaryShadow(t,pending), {revision:"11"}));
  assert.equal(p.access,"available");
  const start=await mark(pending);
  const r=await api("ops.roles.decide",{personId:pending,role:"response_coordinator",decision:"confirm"},{cookie:await sessionFor("priya.natarajan@example.org")});
  assert.equal(r.ok,true,JSON.stringify(r)); assert.ok(await mark(pending)>start);
  const req=(await sql(`SELECT value,version FROM settings WHERE key='membership.new_requirements'`))[0];
  const old=await mark();
  const saved=await api("ops.setting.save",{key:"membership.new_requirements",value:req.value,version:Number(req.version),reason:"Fictional requirements refresh"},{cookie:await sessionFor("morgan.lee@example.org")});
  assert.equal(saved.ok,true,JSON.stringify(saved)); assert.ok(await mark()>old);
});

test("every forms publication path queues source refresh without changing completed evidence",async()=>{
  const {DEFAULT_FORMS}=await import("../site/shared/forms.mjs");
  const editor=await personId("casey.kim@example.org");
  let version=(await tx(t=>formsContent(t))).version;
  const original=version;
  // Until 17 November 2026 this loop also exercised the whole-draft publish(); the owner's ruling that
  // day removed the Publish step, so per-key publication (publishKeys — what a permitted Save does) is
  // the only publication path left. It is exercised twice in a row here.
  for(const title of ["Fictional Published Coverage","Fictional Published Coverage, Again"]){
    const prior=await mark();
    await tx(t=>saveDraft(t,"forms",{"forms.topic_form":{value:{...DEFAULT_FORMS.topic_form,title}}},{actorId:editor,actorName:"Fictional Editor"}));
    const out=await tx(t=>publishKeys(t,"forms",["forms.topic_form"],{actorId:editor}));
    version=out.version;assert.ok(await mark()>prior);assert.equal((await own()).forms[0].title,title);
  }
  const prior=await mark();await tx(t=>rollback(t,"forms",{actorId:editor,toVersion:original,expectedVersion:version}));
  assert.ok(await mark()>prior);assert.notEqual((await own()).forms[0].title,"Fictional Published Coverage, Again");
});

test("permissions, evidence, suspension and source account-version changes queue refresh",async()=>{
  process.env.SPILL_MASTER_ADMINS="summary.admin@example.org";resetConfig();await seedMasterAccount("summary.admin@example.org","fictional-summary-start");
  const m=await api("auth.master",{user:"summary.admin@example.org",password:"fictional-summary-start"});assert.equal(m.ok,true,JSON.stringify(m));
  const ck=cookieValue(m.setCookies,"__Host-spill_staff");
  const current=await api("ops.permissions",{},{cookie:ck});const before=await mark();
  const saved=await api("ops.permissions.save",{value:{},version:current.version,reason:"Fictional capability refresh"},{cookie:ck});
  assert.equal(saved.ok,true,JSON.stringify(saved));assert.ok(await mark()>before);
  const {ingestEvents}=await import("../netlify/lib/domain/readiness.mjs");
  const prior=await mark();await tx(t=>ingestEvents(t,[{sourceEventId:"summary:real-ingest",email:"morgan.lee@example.org",kind:"resource_form",value:true,occurredAt:new Date().toISOString()}]));
  assert.ok(await mark()>prior);assert.equal((await own()).forms.find(f=>f.key==="resource_form").completed,true);
  const {suspend,restore}=await import("../netlify/lib/domain/suspension.mjs");
  const trainee=await personId("jules.bennett@example.org"),actor={personId:id};
  const old=await mark(trainee);await tx(t=>suspend(t,actor,trainee,"Fictional suspension"));assert.ok(await mark(trainee)>old);await tx(t=>restore(t,actor,trainee));
  const {applyIntranetPerson}=await import("../netlify/lib/people.mjs");
  const priorVersion=await mark();await tx(t=>applyIntranetPerson(t,{sub:"sub_forms_coordinator",email:"morgan.lee@example.org",name:"Morgan Lee",spillRoles:["SPILL Membership Coordinator"],profileVersion:new Date(Date.now()+1000).toISOString(),active:true}));
  assert.ok(await mark()>priorVersion,"source version changes queue even when roles/name remain");
});

test("SPILL's explicit year rollover refreshes coordinators and drops prior-year evidence independently of July 1",async()=>{
  const {startYear}=await import("../netlify/lib/domain/membership.mjs");
  const old=(await own()).programYear;const start=Number(old.slice(0,4))+1;const label=`${start}-${String(start+1).slice(-2)}`;
  const prior=await mark();await tx(t=>startYear(t,{personId:id},{label}));assert.ok(await mark()>prior);
  const next=await own();assert.equal(next.programYear,label);assert.equal(next.forms.find(f=>f.key==="resource_form").completed,false);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM supporters WHERE person_id=$1`,[id]))[0].n,0);
});
