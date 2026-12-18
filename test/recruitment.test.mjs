import { test,before,after,beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { freshDatabase,closeAdmin,loadApp,seed,sessionFor,api,sql,setSettingRaw } from "./helpers.mjs";
let db,member,director,supporter,technical;
before(async()=>{
  db=await freshDatabase();await loadApp();await seed();await setSettingRaw("mail.mode","paused");
  member=await sessionFor("morgan.lee@example.org");director=await sessionFor("priya.natarajan@example.org");
  supporter=await sessionFor("alex.moreno@example.org");technical=await sessionFor("casey.kim@example.org");
});
after(async()=>{await db.close();await closeAdmin();});
// Each scenario represents separate visitors; abuse limits have their own suite.
beforeEach(()=>sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply.%'`));
const request=(extra={})=>({name:"Fictional Prospect",email:"fictional.prospect@wisc.edu",message:"",subscribe:true,contactModes:["training"],commandId:randomUUID(),captchaToken:"XXXX.DUMMY.TOKEN.XXXX",...extra});
const setting=(key,value,version)=>api("member.recruitment.setting",{key,value,expectedVersion:version,reason:"Fictional test"},{cookie:member});
const event=(id)=>({id,name:"Fictional Training",date:"2099-01-01",endDate:"2099-01-01",start:"17:00",end:"18:00",location:"Fictional room",full:false,signupUrl:"https://example.org/register"});
const snapshot=(events)=>sql(`INSERT INTO training_event_snapshots(source_version,events) VALUES($1,$2)`,[randomUUID(),JSON.stringify(events)]);

test("recruitment is off by default; only Membership and Associate Directors manage it",async()=>{
  for(const cookie of [supporter,technical])assert.equal((await api("member.recruitment",{},{cookie})).status,403);
  assert.equal((await api("member.recruitment",{},{cookie:director})).ok,true);
  assert.equal((await api("recruitment.submit",request())).code,"recruitment.closed");
  assert.equal((await setting("recruitment.enabled",true,1)).code,"recruitment.approval");
});

test("group requests have an independent switch and create no subscriber, account or email",async()=>{
  const people=(await sql(`SELECT COUNT(*)::int AS n FROM people`))[0].n;
  assert.equal((await setting("recruitment.groups_enabled",true,1)).ok,true);
  const data=request({subscribe:false,name:"Fictional Organizer",email:"organizer@example.org",organization:"Fictional Club",purpose:"skills",message:"Please discuss training options."});
  assert.equal((await api("recruitment.group",data)).ok,true);
  assert.equal((await api("recruitment.group",data)).ok,true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_requests WHERE kind='group'`))[0].n,1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers`))[0].n,0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind LIKE 'recruitment_%'`))[0].n,0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM people`))[0].n,people);
  const v=await api("member.recruitment",{},{cookie:member});
  const row=v.requests.find(x=>x.kind==="group");
  assert.equal((await api("member.recruitment.handled",{id:row.id,expectedVersion:row.version},{cookie:member})).ok,true);
  assert.equal((await api("member.recruitment.handled",{id:row.id,expectedVersion:row.version},{cookie:member})).code,"version.conflict");
});

test("a director approves current templates/rules once; questions do not subscribe and duplicate signup sends one introduction",async()=>{
  await snapshot([event("existing")]);
  const v=await api("member.recruitment",{},{cookie:member});
  assert.equal(v.automation.previews.length,2);
  const payload={fingerprint:v.automation.fingerprint,expectedVersion:1,reason:"Reviewed fictional recruitment automation"};
  assert.equal((await api("member.recruitment.approve",payload,{cookie:supporter})).status,403);
  // The Membership Coordinator approves too since the owner's ruling of 6 December 2026; that path
  // is covered in recruitment-choices. Here the director's approval carries the flow, as before.
  assert.equal((await api("member.recruitment.approve",payload,{cookie:director})).ok,true);
  assert.equal((await setting("recruitment.enabled",true,1)).ok,true);
  assert.equal((await api("recruitment.submit",request({email:"question@example.org",subscribe:false,message:"When is the next recruitment round?"}))).ok,true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers`))[0].n,0);
  for(const email of ["wrong@example.org","first,second@wisc.edu","first;second@wisc.edu","x@wisc.edu.example.com","x@badgersupports.org","x@wіsc.edu"])
    assert.equal((await api("recruitment.submit",request({email}))).code,"form.invalid",email);
  const data=request();
  assert.equal((await api("recruitment.submit",data)).ok,true);
  assert.equal((await api("recruitment.submit",data)).ok,true);
  assert.equal((await api("recruitment.submit",request())).ok,true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers`))[0].n,1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind='recruitment_intro'`))[0].n,1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants WHERE email='fictional.prospect@wisc.edu'`))[0].n,0);
  const stored=(await sql(`SELECT render_spec FROM outbound_messages WHERE kind='recruitment_intro' LIMIT 1`))[0].render_spec;
  assert.ok(stored.sealed,"unsubscribe link is sealed while queued");
  assert.equal(stored.vars.unsubscribe_link,undefined);
  assert.equal((await api("recruitment.submit",{...data,message:"Changed after receiving an answer"})).code,"version.conflict");
});

test("new training is announced once by the ordinary worker, never initial snapshots or sync tasks",async()=>{
  const {tx}=await import("../netlify/lib/db.mjs"),{processRecruitment}=await import("../netlify/lib/domain/recruitment.mjs");
  const {SYNC_TASKS}=await import("../netlify/lib/domain/worker.mjs");
  assert.equal(SYNC_TASKS.includes("recruitment"),false);
  assert.equal((await tx(processRecruitment)).queued,0);
  await snapshot([event("existing"),event("new")]);
  assert.equal((await tx(processRecruitment)).queued,1);
  assert.equal((await tx(processRecruitment)).queued,0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind='recruitment_training'`))[0].n,1);
});

test("turning recruitment off suppresses queued automation; reopening does not backfill missed events",async()=>{
  assert.equal((await setting("recruitment.enabled",false,2)).ok,true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind IN ('recruitment_intro','recruitment_training') AND status='queued'`))[0].n,0);
  assert.equal((await api("recruitment.submit",request())).code,"recruitment.closed");
  await snapshot([event("existing"),event("new"),event("while-paused")]);
  assert.equal((await setting("recruitment.enabled",true,3)).ok,true);
  const {tx}=await import("../netlify/lib/db.mjs"),{processRecruitment}=await import("../netlify/lib/domain/recruitment.mjs");
  assert.equal((await tx(processRecruitment)).queued,0);
});

test("custom mail needs preview approval and a changed audience invalidates the preview",async()=>{
  const draft=await api("member.recruitment.draft",{subject:"Fictional recruitment update",message:"A fictional update.",contactMode:"training"},{cookie:member});
  const id=draft.campaign.id;
  assert.equal((await api("member.recruitment.send",{id},{cookie:supporter})).status,403);
  // The Membership Coordinator may send since the owner's ruling of 6 December 2026, but never
  // without a current preview: an unpreviewed send is refused the same way a director's is.
  assert.equal((await api("member.recruitment.send",{id},{cookie:member})).code,"mail.preview_changed");
  assert.equal((await api("member.recruitment.send",{id},{cookie:director})).code,"mail.preview_changed");
  const first=await api("member.recruitment.send",{id,preview:true},{cookie:director});
  assert.equal(first.total,1);
  const {openSecret}=await import("../netlify/lib/identity.mjs");
  const sub=(await sql(`SELECT unsubscribe_secret FROM recruitment_subscribers LIMIT 1`))[0];
  assert.equal(JSON.stringify(first.previews).includes(openSecret(sub.unsubscribe_secret)),false,"preview masks unsubscribe tokens");
  const stored=(await sql(`SELECT render_spec FROM outbound_messages WHERE kind='recruitment_intro' LIMIT 1`))[0].render_spec;
  assert.equal(stored.vars.unsubscribe_link,undefined);
  assert.equal(stored.sealed,undefined,"suppression discards the sealed unsubscribe capability");
  assert.equal((await api("recruitment.submit",request({email:"fictional.second@wisc.edu"}))).ok,true);
  assert.equal((await api("member.recruitment.send",{id,previewHash:first.previewHash},{cookie:director})).code,"mail.preview_changed");
  const second=await api("member.recruitment.send",{id,preview:true},{cookie:director});
  assert.equal(second.total,2);
  assert.equal((await api("member.recruitment.send",{id,previewHash:second.previewHash,hold:true},{cookie:director})).queued,2);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind='recruitment_custom' AND status='held'`))[0].n,2);
});

test("unsubscribe works while signup is off and suppresses custom as well as automatic queued mail",async()=>{
  const {openSecret}=await import("../netlify/lib/identity.mjs");
  const sub=(await sql(`SELECT * FROM recruitment_subscribers WHERE email='fictional.prospect@wisc.edu'`))[0];
  assert.equal((await setting("recruitment.enabled",false,4)).ok,true);
  assert.equal((await api("recruitment.unsubscribe",{token:openSecret(sub.unsubscribe_secret)})).ok,true);
  assert.equal((await sql(`SELECT active FROM recruitment_subscribers WHERE id=$1`,[sub.id]))[0].active,false);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_kind='subscriber' AND recipient_ref=$1 AND status IN ('queued','held')`,[String(sub.id)]))[0].n,0);
});

test("a replayed signup cannot undo unsubscribe; fresh explicit consent can resubscribe",async()=>{
  await setSettingRaw("recruitment.enabled",true);
  const row=(await sql(`SELECT command_id FROM recruitment_requests WHERE email='fictional.prospect@wisc.edu' ORDER BY created_at LIMIT 1`))[0];
  const count=(await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind='recruitment_intro'`))[0].n;
  for(const r of await Promise.all([api("recruitment.submit",request({commandId:row.command_id})),api("recruitment.submit",request({commandId:row.command_id}))]))assert.equal(r.ok,true);
  assert.equal((await sql(`SELECT active FROM recruitment_subscribers WHERE email='fictional.prospect@wisc.edu'`))[0].active,false);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind='recruitment_intro'`))[0].n,count);
  assert.equal((await api("recruitment.submit",request())).ok,true);
  assert.equal((await sql(`SELECT active FROM recruitment_subscribers WHERE email='fictional.prospect@wisc.edu'`))[0].active,true);
});

test("a changed automatic template closes mailing signup until fresh approval, while question-only submissions remain open",async()=>{
  const {TEMPLATES}=await import("../site/shared/email-templates.mjs");
  const current=(await sql(`SELECT v.data FROM content_versions v JOIN content_heads h ON h.scope=v.scope AND h.version=v.version WHERE h.scope='email'`))[0].data;
  const changed={...current,templates:{...current.templates,recruitment_intro:{...TEMPLATES.recruitment_intro,subject:"A changed introduction"}}};
  await sql(`UPDATE content_versions SET data=$1 WHERE scope='email' AND version=(SELECT version FROM content_heads WHERE scope='email')`,[JSON.stringify(changed)]);
  await setSettingRaw("recruitment.enabled",true);
  const before=(await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers`))[0].n;
  assert.equal((await api("recruitment.submit",request({email:"fictional.stale@wisc.edu"}))).code,"recruitment.approval");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers`))[0].n,before);
  assert.equal((await api("recruitment.submit",request({email:"question2@example.org",subscribe:false,message:"A recruitment question."}))).ok,true);
  const v=await api("member.recruitment",{},{cookie:director});
  assert.equal(v.automation.approved,false);
  assert.equal((await api("member.recruitment.approve",{fingerprint:v.automation.fingerprint,expectedVersion:2,reason:"Reviewed changed template"},{cookie:director})).ok,true);
  assert.equal((await api("recruitment.submit",request({email:"fictional.stale@wisc.edu"}))).ok,true);
});

test("dispatch refuses changed/full training and unsubscribed recipients even if message rows are requeued",async()=>{
  const {tx}=await import("../netlify/lib/db.mjs"),{processRecruitment}=await import("../netlify/lib/domain/recruitment.mjs");
  const {hooks}=await import("../netlify/lib/mail/queue.mjs");
  await snapshot([event("dispatch-check")]); await tx(processRecruitment);
  const msg=(await sql(`SELECT * FROM outbound_messages WHERE kind='recruitment_training' AND status='queued' ORDER BY created_at DESC LIMIT 1`))[0];
  assert.ok(msg);
  await snapshot([{...event("dispatch-check"),full:true}]);
  const result=await tx(db=>hooks.preSend.recruitment_training(db,msg));
  assert.equal(result.suppress,"recruitment training changed");
  await sql(`UPDATE recruitment_subscribers SET active=FALSE WHERE id::text=$1`,[msg.recipient_ref]);
  assert.equal((await tx(db=>hooks.preSend.recruitment_training(db,msg))).suppress,"recruitment subscription ended");
});

test("automatic approval is bound to the queued email's pinned content, even after current content is restored",async()=>{
  const {TEMPLATES}=await import("../site/shared/email-templates.mjs"),{tx}=await import("../netlify/lib/db.mjs"),{hooks}=await import("../netlify/lib/mail/queue.mjs");
  assert.equal((await api("recruitment.submit",request({email:"fictional.pinned@wisc.edu"}))).ok,true);
  const current=(await sql(`SELECT v.data FROM content_versions v JOIN content_heads h ON h.scope=v.scope AND h.version=v.version WHERE h.scope='email'`))[0].data;
  const unapproved={...current,templates:{...current.templates,recruitment_intro:{...TEMPLATES.recruitment_intro,subject:"An unapproved introduction"}}};
  await sql(`INSERT INTO content_versions(scope,version,data,source) VALUES('email',9999,$1,'publish')`,[JSON.stringify(unapproved)]);
  const sub=(await sql(`SELECT id FROM recruitment_subscribers WHERE email='fictional.pinned@wisc.edu'`))[0];
  // Result of an interleaving: the message pins B, while current heads and standing approval still describe A.
  await sql(`UPDATE outbound_messages SET email_version=9999 WHERE recipient_kind='subscriber' AND recipient_ref=$1`,[String(sub.id)]);
  const msg=(await sql(`SELECT * FROM outbound_messages WHERE recipient_ref=$1`,[String(sub.id)]))[0];
  assert.equal((await tx(db=>hooks.preSend.recruitment_intro(db,msg)))?.suppress,"recruitment approval changed");
});

test("testing captures a rendered subscriber email and reset removes only fictional recruitment records",async()=>{
  process.env.SPILL_TESTING_ALLOWED="1";(await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled",true);await setSettingRaw("mail.mode","live");
  const real=(await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers WHERE NOT is_test`))[0].n;
  assert.equal((await api("recruitment.submit",request({email:"fictional.capture@wisc.edu"}))).ok,true);
  const sub=(await sql(`SELECT * FROM recruitment_subscribers WHERE email='fictional.capture@wisc.edu'`))[0];
  assert.equal(sub.is_test,true);
  const {captureMail,clearFictional}=await import("../netlify/lib/testing.mjs"),{tx}=await import("../netlify/lib/db.mjs");
  await sql(`UPDATE outbound_messages SET not_before=NOW() WHERE recipient_kind='subscriber' AND recipient_ref=$1`,[String(sub.id)]);
  await captureMail(); // the API also captures after successful testing-mode actions; a second pass is harmless
  const mail=(await sql(`SELECT * FROM test_mailbox WHERE to_address='fictional.capture@wisc.edu'`))[0];
  assert.ok(mail);assert.match(mail.text_body,/unsubscribe=/);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM test_mailbox WHERE to_address='fictional.capture@wisc.edu'`))[0].n,1);
  assert.ok(!mail.text_body.includes("{{"),"template variables resolve through the real queue renderer");
  const {openSecret}=await import("../netlify/lib/identity.mjs");
  assert.ok(mail.text_body.includes(openSecret(sub.unsubscribe_secret)),"the recipient receives their own opt-out link");
  await tx(clearFictional);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers WHERE is_test`))[0].n,0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers WHERE NOT is_test`))[0].n,real);
});
