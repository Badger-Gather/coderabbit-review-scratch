import { test,before,after,beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { freshDatabase,closeAdmin,loadApp,seed,sessionFor,api,sql,setSettingRaw } from "./helpers.mjs";
import { canonicalJson,sha256Hex } from "../netlify/lib/crypto.mjs";
import { effectiveTemplate } from "../site/shared/render-email.mjs";
import { LEGACY_CONTACT_CONFIG } from "../site/shared/recruitment.mjs";
let db,member,director,supporter;
before(async()=>{db=await freshDatabase();await loadApp();await seed();member=await sessionFor("morgan.lee@example.org");director=await sessionFor("priya.natarajan@example.org");supporter=await sessionFor("alex.moreno@example.org");});
after(async()=>{await db?.close();await closeAdmin();});
beforeEach(async()=>{
  await sql(`DELETE FROM rate_buckets`);await sql(`DELETE FROM outbound_messages WHERE recipient_kind='subscriber'`);
  for(const table of ["recruitment_summary_clock","recruitment_campaigns","recruitment_requests","recruitment_seen_events","recruitment_subscribers"])await sql(`DELETE FROM ${table}`);
  await setSettingRaw("mail.mode","paused");await setSettingRaw("testing.enabled",false);await setSettingRaw("recruitment.enabled",true);
  await setSettingRaw("recruitment.contact_config",LEGACY_CONTACT_CONFIG);await setSettingRaw("recruitment.automation_approval",null);
});
const signup=(email,modes,extra={})=>api("recruitment.submit",{email,contactModes:modes,subscribe:true,commandId:randomUUID(),captchaToken:"XXXX.DUMMY.TOKEN.XXXX",...extra});
const config=async(value,cookie=member)=>{const v=await api("member.recruitment",{},{cookie:member});return api("member.recruitment.setting",{key:"recruitment.contact_config",value,expectedVersion:v.settings.find(x=>x.key==="recruitment.contact_config").version,reason:"Fictional contact choices"},{cookie});};
const approve=async()=>{const v=await api("member.recruitment",{},{cookie:director});assert.equal((await api("member.recruitment.approve",{fingerprint:v.automation.fingerprint,expectedVersion:v.settings.find(x=>x.key==="recruitment.automation_approval").version,reason:"Reviewed fictional rules"},{cookie:director})).ok,true);};
const events=()=>[{id:randomUUID(),name:"Fictional Training",date:"2099-01-01",start:"17:00",end:"18:00",location:"Fictional room",full:false}];
const snapshot=async(es)=>sql(`INSERT INTO training_event_snapshots(source_version,events) VALUES($1,$2)`,[randomUUID(),JSON.stringify(es)]);
const work=async()=>{const {tx}=await import("../netlify/lib/db.mjs"),{processRecruitment}=await import("../netlify/lib/domain/recruitment.mjs");return tx(processRecruitment);};

test("unchanged N10 configuration preserves its exact original approval fingerprint",async()=>{
  const {head}=await import("../netlify/lib/content.mjs");const email=await head(db.adapter,"email"),theme=await head(db.adapter,"theme");
  const old=sha256Hex(canonicalJson({rules:{version:1,introduction:"once",training:"new-events-only",pause:"no-backfill"},templates:["recruitment_intro","recruitment_training"].map(k=>effectiveTemplate(k,email.data)),shared:email.data.shared||{},looks:email.data.looks||{},theme:theme.data}));
  const v=await api("member.recruitment",{},{cookie:member});assert.equal(v.automation.fingerprint,old);await setSettingRaw("recruitment.automation_approval",{fingerprint:old});assert.equal((await api("member.recruitment",{},{cookie:member})).signupReady,true);
});
test("team modes require capability, valid cadence and fresh approval; subscriber choices are explicit",async()=>{
  const all={training:true,followup:true,summary:true,summaryDays:7};
  assert.equal((await config(all,supporter)).status,403);assert.equal((await config({...all,summaryDays:0})).code,"recruitment.summary_interval_required");
  await approve();assert.equal((await signup("fictional.empty@wisc.edu",[])).code,"form.invalid");assert.equal((await signup("fictional.missing@wisc.edu",undefined)).code,"form.invalid");assert.equal((await signup("fictional.forged@wisc.edu",["everything"])).code,"form.invalid");assert.equal((await signup("fictional.disabled@wisc.edu",["summary"])).code,"request.invalid");
  assert.equal((await config(all)).ok,true);assert.equal((await signup("fictional.unapproved@wisc.edu",["summary"])).code,"recruitment.approval");await approve();
  const before=(await sql(`SELECT COUNT(*)::int n FROM people`))[0].n;assert.equal((await signup("fictional.manual@wisc.edu",["followup"])).ok,true);
  const [sub]=await sql(`SELECT * FROM recruitment_subscribers`);assert.deepEqual(sub.contact_modes,["followup"]);assert.equal(sub.legacy_consent,false);
  assert.equal((await sql(`SELECT status FROM recruitment_requests`))[0].status,"open");assert.equal((await sql(`SELECT kind FROM outbound_messages WHERE recipient_kind='subscriber'`))[0].kind,"recruitment_preferences");assert.equal((await sql(`SELECT COUNT(*)::int n FROM people`))[0].n,before);
  assert.equal((await api("recruitment.submit",{email:"fictional.question@example.org",message:"A fictional question.",subscribe:false,commandId:randomUUID(),captchaToken:"XXXX.DUMMY.TOKEN.XXXX"})).ok,true);assert.equal((await sql(`SELECT COUNT(*)::int n FROM recruitment_subscribers`))[0].n,1);
});
test("invalid summary intervals identify the field without changing settings, approval, clocks or mail",async()=>{
  await approve();
  await sql(`INSERT INTO recruitment_summary_clock(is_test,config_hash,next_at) VALUES(false,'fictional',NOW()+INTERVAL '1 day')`);
  const snapshot=async()=>({
    settings:await sql(`SELECT key,value,version FROM settings WHERE key LIKE 'recruitment.%' ORDER BY key`),
    history:await sql(`SELECT COUNT(*)::int n FROM settings_history`),
    clocks:await sql(`SELECT is_test,config_hash,next_at::text FROM recruitment_summary_clock`),
    mail:await sql(`SELECT COUNT(*)::int n FROM outbound_messages`),
  });
  const before=await snapshot();
  for(const days of [0,-1,1.5,366,null,"7"]) {
    const result=await config({training:true,followup:true,summary:true,summaryDays:days});
    assert.equal(result.code,days===0?"recruitment.summary_interval_required":"recruitment.summary_interval_range");
    assert.equal(result.field,"summaryDays");assert.deepEqual(await snapshot(),before);
  }
  assert.equal((await config({training:true,summary:true,summaryDays:7})).code,"request.invalid");
  assert.deepEqual(await snapshot(),before);
  for(const days of [1,365])assert.equal((await config({training:true,followup:false,summary:true,summaryDays:days})).ok,true);
  assert.equal((await config({training:true,followup:false,summary:false,summaryDays:0})).ok,true);
});
test("notice and custom recipient sets obey preferences at enqueue and again at dispatch",async()=>{
  await config({training:true,followup:true,summary:false,summaryDays:0});await approve();
  await signup("fictional.notices@wisc.edu",["training"]);await signup("fictional.followup@wisc.edu",["followup"]);
  await snapshot(events());assert.equal((await work()).queued,1);
  const [{id}]=await sql(`SELECT id FROM recruitment_subscribers WHERE email='fictional.followup@wisc.edu'`);
  const draft=await api("member.recruitment.draft",{contactMode:"followup",subject:"Fictional follow-up",message:"A fictional message."},{cookie:member});
  const preview=await api("member.recruitment.send",{id:draft.campaign.id,preview:true},{cookie:director});assert.equal(preview.total,1);
  assert.equal((await api("member.recruitment.send",{id:draft.campaign.id,previewHash:preview.previewHash,hold:true},{cookie:director})).queued,1);
  const [msg]=await sql(`SELECT * FROM outbound_messages WHERE kind='recruitment_custom'`);assert.equal(msg.recipient_ref,id);
  await sql(`UPDATE recruitment_subscribers SET contact_modes=ARRAY['training'] WHERE id=$1`,[id]);
  const {hooks}=await import("../netlify/lib/mail/queue.mjs"),{tx}=await import("../netlify/lib/db.mjs");assert.equal((await tx(d=>hooks.preSend.recruitment_custom(d,msg))).suppress,"recruitment subscription ended");
  const [notice]=await sql(`SELECT * FROM outbound_messages WHERE kind='recruitment_training'`);await config({training:false,followup:true,summary:false,summaryDays:0});assert.ok((await tx(d=>hooks.preSend.recruitment_training(d,notice))).suppress);
});
test("summaries wait a chosen period, skip missed periods, deduplicate and respect current consent",async()=>{
  await config({training:true,followup:true,summary:true,summaryDays:14});await approve();
  await signup("fictional.summary@wisc.edu",["summary"]);await signup("fictional.notices@wisc.edu",["training"]);await snapshot(events());
  assert.equal((await work()).queued,1);assert.equal((await sql(`SELECT COUNT(*)::int n FROM outbound_messages WHERE kind='recruitment_summary'`))[0].n,0);
  await sql(`UPDATE recruitment_summary_clock SET next_at=NOW()-INTERVAL '90 days'`);assert.equal((await work()).queued,1);assert.equal((await work()).queued,0);
  const [msg]=await sql(`SELECT * FROM outbound_messages WHERE kind='recruitment_summary'`);const [sub]=await sql(`SELECT * FROM recruitment_subscribers WHERE id::text=$1`,[msg.recipient_ref]);assert.equal(sub.email,"fictional.summary@wisc.edu");
  const {hooks}=await import("../netlify/lib/mail/queue.mjs"),{tx}=await import("../netlify/lib/db.mjs");assert.equal(await tx(d=>hooks.preSend.recruitment_summary(d,msg)),null);
  await config({training:true,followup:true,summary:true,summaryDays:7});assert.equal((await sql(`SELECT COUNT(*)::int n FROM recruitment_summary_clock`))[0].n,0);assert.ok((await tx(d=>hooks.preSend.recruitment_summary(d,msg))).suppress);await approve();assert.equal((await work()).queued,0);
  const {openSecret}=await import("../netlify/lib/identity.mjs");await api("recruitment.unsubscribe",{token:openSecret(sub.unsubscribe_secret)});assert.equal((await tx(d=>hooks.preSend.recruitment_summary(d,msg))).suppress,"recruitment subscription ended");
});
test("legacy custom consent remains available without adding it to new subscriptions",async()=>{
  await approve();await signup("fictional.new@wisc.edu",["training"]);
  await sql(`UPDATE recruitment_subscribers SET legacy_consent=TRUE WHERE email='fictional.new@wisc.edu'`);
  await signup("fictional.explicit@wisc.edu",["training"]);
  const draft=await api("member.recruitment.draft",{subject:"Fictional legacy update",message:"A fictional update."},{cookie:member});const preview=await api("member.recruitment.send",{id:draft.campaign.id,preview:true},{cookie:director});assert.equal(preview.total,1);
});

const opsVersions=r=>Object.fromEntries(r.settings.map(x=>[x.key,Number(x.version)]));
const configSnapshot=async()=>({settings:await sql(`SELECT key,value,version FROM settings WHERE key LIKE 'recruitment.%' ORDER BY key`),
  history:await sql(`SELECT key,value,version,reason FROM settings_history ORDER BY id`),
  clocks:await sql(`SELECT * FROM recruitment_summary_clock ORDER BY is_test`),
  mail:await sql(`SELECT id,status,suppressed_reason FROM outbound_messages ORDER BY id`)});
test("Operations recruitment saves are atomic, versioned and do not approve or queue mail",async()=>{
  await approve();await signup("fictional.atomic@wisc.edu",["training"]);
  await sql(`INSERT INTO recruitment_summary_clock(is_test,config_hash,next_at) VALUES(false,'fictional',NOW()+INTERVAL '1 day')`);
  const view=await api("ops.recruitment",{},{cookie:member}),versions=opsVersions(view),before=await configSnapshot();
  assert.equal(view.requests,undefined);assert.equal(view.subscribers,undefined);assert.equal(view.campaigns,undefined);
  for(const body of [
    {kind:"availability",value:{enabled:false,groupsEnabled:"invalid"}},
    {kind:"contact",value:{training:true,followup:true,summary:true,summaryDays:0}},
    {kind:"availability",value:{enabled:false,groupsEnabled:true},versions:{...versions,"recruitment.groups_enabled":-1}},
    {kind:"availability",value:{enabled:false,groupsEnabled:true},versions:{...versions,"recruitment.groups_enabled":versions["recruitment.groups_enabled"]+1}},
  ]) {
    assert.equal((await api("ops.recruitment.save",{versions,...body},{cookie:member})).ok,false);
    assert.deepEqual(await configSnapshot(),before);
  }
  const value={training:true,followup:true,summary:true,summaryDays:7};
  assert.equal((await api("ops.recruitment.save",{kind:"contact",value,versions},{cookie:member})).ok,true);
  const after=await api("ops.recruitment",{},{cookie:member});
  assert.deepEqual(after.contactConfig,value);assert.equal(after.automation.approved,false);
  assert.equal(opsVersions(after)["recruitment.contact_config"],versions["recruitment.contact_config"]+1);
  assert.equal(opsVersions(after)["recruitment.automation_approval"],versions["recruitment.automation_approval"]);
  assert.deepEqual((await configSnapshot()).mail,before.mail);
  assert.equal((await sql(`SELECT reason FROM settings_history WHERE key='recruitment.contact_config' ORDER BY id DESC LIMIT 1`))[0].reason,"");
  assert.equal((await api("ops.recruitment.approve",{versions,fingerprint:view.automation.fingerprint},{cookie:director})).code,"version.conflict");
  assert.equal((await api("ops.recruitment.approve",{versions:opsVersions(after),fingerprint:after.automation.fingerprint},{cookie:director})).ok,true);
  assert.deepEqual((await configSnapshot()).mail,before.mail);
});
test("Operations placement preserves recruitment management and approval capability boundaries",async()=>{
  const view=await api("ops.recruitment",{},{cookie:member}),versions=opsVersions(view);
  const change={kind:"availability",value:{enabled:false,groupsEnabled:true},versions};
  for(const email of ["taylor.brooks@example.org","casey.kim@example.org","alex.moreno@example.org"]) {
    const cookie=await sessionFor(email);
    assert.equal((await api("ops.recruitment",{},{cookie})).status,403,email);
    assert.equal((await api("ops.recruitment.save",change,{cookie})).status,403,email);
    assert.equal((await api("ops.recruitment.approve",{versions,fingerprint:view.automation.fingerprint},{cookie})).status,403,email);
  }
  // The Membership Coordinator approves from Operations too (the owner's ruling, 6 December 2026):
  // they draft under recruitment.manage, so the approval no longer waits on an Associate Director.
  const memberView=await api("ops.recruitment",{},{cookie:member});
  assert.equal((await api("ops.recruitment.approve",{versions:opsVersions(memberView),fingerprint:memberView.automation.fingerprint},{cookie:member})).ok,true);
  assert.equal((await api("member.recruitment.setting",{key:"recruitment.automation_approval",value:{fingerprint:view.automation.fingerprint},expectedVersion:versions["recruitment.automation_approval"]},{cookie:member})).code,"request.invalid");
  // Every settings permission the role holds goes, not just settings.membership: since the sunset
  // fold (6 December 2026) Membership also holds the operations and technical settings areas.
  await setSettingRaw("roles.permissions",{membership_coordinator:{remove:["settings.deadlines","settings.intake","settings.leadership","settings.mail","settings.membership","settings.program","settings.workflow"]}});
  try {
    assert.equal((await api("ops.recruitment",{},{cookie:member})).ok,true);
    assert.equal((await api("ops.settings",{},{cookie:member})).status,403);
    // Fresh versions for the save: the approval above moved the automation version on.
    const freshView=await api("ops.recruitment",{},{cookie:member});
    assert.equal((await api("ops.recruitment.save",{...change,versions:opsVersions(freshView)},{cookie:member})).ok,true);
  }finally{await setSettingRaw("roles.permissions",{});}
});

test("automatic-email approval fingerprints the exact displayed template snapshot",async()=>{
  const {automationPreview}=await import("../netlify/lib/domain/recruitment.mjs");
  const {head}=await import("../netlify/lib/content.mjs");
  const email=await head(db.adapter,"email"),theme=await head(db.adapter,"theme");let emailReads=0;
  const preview=await automationPreview({query:async(text,params)=>{
    const result=await db.adapter.query(text,params);
    if(text.includes("JOIN content_versions")&&params[0]==="email") {
      emailReads++;
      if(emailReads>1)result.rows=result.rows.map(row=>({...row,data:{...row.data,shared:{...row.data.shared,signoff:"Unseen concurrent fictional edit"}}}));
    }
    return result;
  }});
  const expected=sha256Hex(canonicalJson({rules:{version:1,introduction:"once",training:"new-events-only",pause:"no-backfill"},
    templates:["recruitment_intro","recruitment_training"].map(key=>effectiveTemplate(key,email.data)),shared:email.data.shared||{},looks:email.data.looks||{},theme:theme.data}));
  assert.equal(emailReads,1,"preview and approval hash must use the same captured email data");
  assert.equal(preview.fingerprint,expected);
});
