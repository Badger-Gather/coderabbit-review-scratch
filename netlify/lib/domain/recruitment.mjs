import { getSetting, setSetting } from "../settings.mjs";
import { SpillError } from "../errors.mjs";
import { randomToken, sha256Hex, canonicalJson } from "../crypto.mjs";
import { sealSecret, openSecret } from "../identity.mjs";
import { enqueue, hooks, suppressWhere } from "../mail/queue.mjs";
import { head, versionData } from "../content.mjs";
import { effectiveTemplate, renderEmail } from "../../../site/shared/render-email.mjs";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { upcomingTraining } from "./training.mjs";
import { testingOn, siteOrigin } from "../testing-flag.mjs";
import { audit } from "../audit.mjs";
import { normalizeAddress } from "../../../site/shared/address.mjs";

import { CONTACT_MODES, LEGACY_CONTACT_CONFIG, validContactConfig, validContactModes } from "../../../site/shared/recruitment.mjs";

const LEGACY_AUTO = ["recruitment_intro", "recruitment_training"];
const AUTO = [...LEGACY_AUTO, "recruitment_preferences", "recruitment_summary"];
export async function contactConfig(db) {
  const c = await getSetting(db,"recruitment.contact_config",null);
  return validContactConfig(c) ? c : {training:false,followup:false,summary:false,summaryDays:0};
}
const consented = (sub, mode) => mode === "legacy" ? sub.legacy_consent === true : (sub.contact_modes || []).includes(mode);
const modeOpen = (config, mode) => mode === "legacy" || config[mode] === true;

const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0,max);
const fail = (code = "request.invalid") => { throw new SpillError(code, "recruitment request refused"); };
const uuid = (s) => /^[0-9a-f-]{36}$/i.test(String(s || ""));
export function checkRequest(body, kind) {
  const c = { kind, name: clean(body.name,120), email: clean(body.email,254).toLowerCase(),
    organization: clean(body.organization,200), purpose: clean(body.purpose,20), message: clean(body.message,3000),
    subscribe: body.subscribe === true, contactModes: body.subscribe === true ? body.contactModes : [], commandId: String(body.commandId || "") };
  const errors = [];
  const bad = (field) => errors.push({ field, code: "request.invalid" });
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email)) bad("email");
  if (!uuid(c.commandId)) bad("commandId");
  if (kind === "group") {
    if (!c.name) bad("name"); if (!c.organization) bad("organization");
    if (!["skills","program","both"].includes(c.purpose)) bad("purpose");
    if (!c.message) bad("message");
    c.subscribe = false; c.contactModes = [];
  } else {
    if (!c.message && !c.subscribe) bad("message");
    if (c.subscribe && !validContactModes(c.contactModes)) bad("contactModes");
    if (c.subscribe && (!normalizeAddress(c.email).ok || !c.email.endsWith("@wisc.edu"))) bad("email");
  }
  return { ...c, errors };
}
export async function state(db) {
  return { enabled: await getSetting(db,"recruitment.enabled",false) === true, signupReady: await automationReady(db),
    groupsEnabled: await getSetting(db,"recruitment.groups_enabled",false) === true, contactConfig: await contactConfig(db) };
}
const fingerprintOf = (email,theme,config) => {
  const legacy=canonicalJson(config)===canonicalJson(LEGACY_CONTACT_CONFIG);
  return sha256Hex(canonicalJson({ rules:legacy ? {version:1,introduction:"once",training:"new-events-only",pause:"no-backfill"}
    : {version:2,introduction:"once",training:"new-events-only",pause:"no-backfill",contactConfig:config},
    templates:(legacy?LEGACY_AUTO:AUTO).map(k=>effectiveTemplate(k,email)),shared:email.shared || {},looks:email.looks || {},theme }));
};
/* The current fingerprint, held by a stamp of the data it was worked out on: each head's
 * version with a checksum of that version's data, and the contact-config setting's version
 * with a checksum of its value. The fingerprint is the automation approval's evidence, so
 * the stamp must move on ANY change to the data — a publish (version N+1, content.mjs), a
 * settings save (the setting's next version, settings.mjs), or the data written in place
 * under the same version — and the checksums are what catch the third. While the stamp
 * stands, the fingerprint is answered from the held copy instead of re-reading and
 * re-hashing both heads on every recruitment page load (second speed audit,
 * 2 December 2026, finding 6); whenever it moves, the fingerprint is worked out from the
 * data itself, exactly as before. A pinned fingerprint is always worked out from the
 * pinned versions' own data, never from the held copy. */
let heldFingerprint = null; // { stamp, value }
async function fingerprint(db,pinned=null) {
  if (pinned) {
    const email = await versionData(db,"email",pinned.email_version);
    const theme = await versionData(db,"theme",pinned.theme_version);
    return fingerprintOf(email,theme,await contactConfig(db));
  }
  const heads = (await db.query(
    `SELECT h.scope, h.version, md5(v.data::text) AS data_checksum FROM content_heads h
       JOIN content_versions v ON v.scope = h.scope AND v.version = h.version
      WHERE h.scope IN ('email','theme')`)).rows;
  const part = (scope) => { const r = heads.find((h) => h.scope === scope); return r ? `${Number(r.version)}:${r.data_checksum}` : "none"; };
  const cfg = (await db.query(`SELECT value, version, md5(value::text) AS value_checksum FROM settings WHERE key = 'recruitment.contact_config'`)).rows[0];
  const stamp = `${part("email")}|${part("theme")}|${cfg ? `${Number(cfg.version)}:${cfg.value_checksum}` : "none"}`;
  if (heldFingerprint && heldFingerprint.stamp === stamp) return heldFingerprint.value;
  const config = validContactConfig(cfg ? cfg.value : null) ? cfg.value : {training:false,followup:false,summary:false,summaryDays:0};
  const value = fingerprintOf((await head(db,"email")).data,(await head(db,"theme")).data,config);
  heldFingerprint = { stamp, value };
  return value;
}
export async function automationReady(db) {
  const approved = await getSetting(db,"recruitment.automation_approval",null);
  return !!approved && approved.fingerprint === await fingerprint(db);
}
export async function automationPreview(db,captured=null) {
  const config=captured?.config || await contactConfig(db);
  const approved=captured ? captured.approved : await getSetting(db,"recruitment.automation_approval",null);
  const email=await head(db,"email"),theme=await head(db,"theme"),origin=await siteOrigin(db);
  const hash=fingerprintOf(email.data,theme.data,config);
  const vars = { reference:"OM-PREVIEW", first_name:"Student", site_link:origin,
    training_link:`${origin}/get-involved/`, unsubscribe_link:`${origin}/get-involved/#unsubscribe=preview`,
    notice_text:`Student Supporter Training · An upcoming session (${CAMPUS.campus.timeZoneLabel})`, session_name:"Student Supporter Training", session_when:`An upcoming session (${CAMPUS.campus.timeZoneLabel})`, session_where:"The session's published location" };
  // The approval hash describes these exact captured templates, theme and choices, never a later re-read.
  return { fingerprint:hash,approved:approved?.fingerprint===hash,
    previews:(canonicalJson(config)===canonicalJson(LEGACY_CONTACT_CONFIG)?LEGACY_AUTO:AUTO).map(key=>({kind:key,to:{kind:"test",name:""},
      ...renderEmail({templateKey:key,emailData:email.data,themeData:theme.data,vars,origin})})) };
}

// Operations reads configuration without fetching requests, subscribers or message drafts.
export const CONFIG_KEYS = ["recruitment.automation_approval", "recruitment.contact_config", "recruitment.enabled", "recruitment.groups_enabled"];
export async function configuration(db) {
  const rows=(await db.query(`SELECT key,value,version FROM settings WHERE key = ANY($1::text[]) ORDER BY key FOR SHARE`,[CONFIG_KEYS])).rows;
  const get=key=>rows.find(x=>x.key===key)?.value;
  const raw=get("recruitment.contact_config"),config=validContactConfig(raw)?raw:{training:false,followup:false,summary:false,summaryDays:0};
  const automation=await automationPreview(db,{config,approved:get("recruitment.automation_approval")});
  return {enabled:get("recruitment.enabled")===true,groupsEnabled:get("recruitment.groups_enabled")===true,
    signupReady:automation.approved,contactConfig:config,automation,settings:rows.map(({key,version})=>({key,version}))};
}

// Lock every recruitment setting before comparing the reviewed snapshot. All writes share the action transaction.
export async function checkConfiguration(db, versions) {
  if (!versions || Object.keys(versions).length !== CONFIG_KEYS.length
    || !CONFIG_KEYS.every(key=>Number.isInteger(versions[key]) && versions[key]>=0)) fail();
  const rows=(await db.query(`SELECT key,version FROM settings WHERE key = ANY($1::text[]) ORDER BY key FOR UPDATE`,[CONFIG_KEYS])).rows;
  if(CONFIG_KEYS.some(key=>versions[key]!==Number(rows.find(x=>x.key===key)?.version || 0))) fail("version.conflict");
}
export async function saveConfiguration(db, body, actorId) {
  await checkConfiguration(db,body.versions);
  const changes=body.kind==="contact" ? [["recruitment.contact_config",body.value]]
    : body.kind==="availability" && body.value && Object.keys(body.value).length===2
      ? [["recruitment.enabled",body.value.enabled],["recruitment.groups_enabled",body.value.groupsEnabled]] : null;
  if(!changes) fail();
  for(const [key,value] of changes) {
    const before=await getSetting(db,key,null);
    if(canonicalJson(before)!==canonicalJson(value))
      await setSetting(db,key,value,{actorId,expectedVersion:body.versions[key]});
  }
  return {saved:true};
}
export async function baselineEvents(db) {
  const testing = await testingOn(db), training = await upcomingTraining(db);
  for (const e of training.events) await db.query(`INSERT INTO recruitment_seen_events(event_id,is_test) VALUES($1,$2) ON CONFLICT DO NOTHING`,[e.id,testing]);
}
export async function approveAutomation(db, body, actorId) {
  const current = await fingerprint(db);
  if (body.fingerprint !== current) fail("version.conflict");
  await setSetting(db,"recruitment.automation_approval",{fingerprint:current},{actorId,expectedVersion:body.expectedVersion});
  await audit(db,{ actorId, action:"recruitment.automation_approved", details:{} });
  return {approved:true};
}
async function subscriberVars(db, sub) {
  const origin = await siteOrigin(db);
  return { first_name:sub.name || "Student", site_link:origin, training_link:`${origin}/get-involved/`,
    unsubscribe_link:`${origin}/get-involved/#unsubscribe=${openSecret(sub.unsubscribe_secret)}` };
}
async function subscriberMail(db,sub,extra={}) {
  const {unsubscribe_link,...vars}=await subscriberVars(db,sub);
  return {vars:{...vars,...extra},sealedVars:{unsubscribe_link}};
}
export async function submit(db, c, testing) {
  const enabled = await state(db);
  if (!(c.kind === "group" ? enabled.groupsEnabled : enabled.enabled)) fail("recruitment.closed");
  if(c.subscribe && !await automationReady(db)) fail("recruitment.approval");
  if(c.subscribe && (!validContactModes(c.contactModes) || c.contactModes.some(m=>!enabled.contactConfig[m]))) fail();
  // The same command may be retried after an answer is lost, but cannot be reused with different answers.
  const hash = sha256Hex(canonicalJson(c));
  const existing = (await db.query(`SELECT body_hash FROM recruitment_requests WHERE command_id=$1 AND is_test=$2`,[c.commandId,testing])).rows[0];
  if (existing && existing.body_hash !== hash) fail("version.conflict");
  if (existing) return {received:true};
  const inserted=await db.query(`INSERT INTO recruitment_requests(kind,name,email,organization,purpose,message,is_test,command_id,body_hash,status,contact_modes)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(command_id,is_test) DO NOTHING RETURNING id`,
    [c.kind,c.name,c.email,c.organization,c.purpose,c.message,testing,c.commandId,hash,c.message || c.contactModes.includes("followup")?"open":"done",c.contactModes]);
  const recorded=(await db.query(`SELECT body_hash FROM recruitment_requests WHERE command_id=$1 AND is_test=$2 FOR UPDATE`,[c.commandId,testing])).rows[0];
  if (!recorded || recorded.body_hash !== hash) fail("version.conflict");
  // A concurrent duplicate observes success without repeating consent or undoing a later unsubscribe.
  if(!inserted.rows.length)return {received:true};
  if (c.subscribe) {
    const token = randomToken();
    const sub = (await db.query(`INSERT INTO recruitment_subscribers(email,name,is_test,unsubscribe_hash,unsubscribe_secret,contact_modes,legacy_consent)
      VALUES($1,$2,$3,$4,$5,$6,FALSE) ON CONFLICT(email,is_test) DO UPDATE SET active=TRUE,unsubscribed_at=NULL,consented_at=NOW(),contact_modes=EXCLUDED.contact_modes,legacy_consent=FALSE
      RETURNING *`,[c.email,c.name,testing,sha256Hex(token),sealSecret(token),c.contactModes])).rows[0];
    if (await automationReady(db)) await enqueue(db,{kind:c.contactModes.includes("training")?"recruitment_intro":"recruitment_preferences",recipient:{kind:"subscriber",ref:sub.id},
      dedupeKey:`recruitment:intro:${sub.id}`,...await subscriberMail(db,sub),data:{automationHash:await fingerprint(db)},isTest:testing});
  }
  return {received:true};
}
export async function unsubscribe(db, token) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(String(token || ""))) return {updated:true};
  const sub = (await db.query(`UPDATE recruitment_subscribers SET active=FALSE,unsubscribed_at=NOW() WHERE unsubscribe_hash=$1 RETURNING id`,[sha256Hex(token)])).rows[0];
  if (sub) await suppressWhere(db,"recipient_kind='subscriber' AND recipient_ref=$1",[String(sub.id)],"recruitment subscription ended");
  return {updated:true};
}
const LISTS = {
  subscribers:{table:"recruitment_subscribers",columns:"id,name,email,active,contact_modes,legacy_consent,created_at",size:500},
  requests:{table:"recruitment_requests",columns:"id,kind,name,email,organization,purpose,message,status,contact_modes,version,created_at",size:300},
  campaigns:{table:"recruitment_campaigns",columns:"id,subject,message,status,contact_mode,created_at",size:50},
};
async function listPage(db,{list,after=null},testing) {
  if(typeof list!=="string" || !Object.hasOwn(LISTS,list) ||
    (after!==null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(after))))fail();
  const {table,columns,size}=LISTS[list];
  if(after && !(await db.query(`SELECT id FROM ${table} WHERE id=$1 AND is_test=$2`,[after,testing])).rows.length)fail();
  // Keep the cursor timestamp in PostgreSQL: converting it to a browser date can lose microseconds.
  const rows=(await db.query(`SELECT ${columns} FROM ${table} WHERE is_test=$1
    ${after?`AND (created_at,id)<(SELECT created_at,id FROM ${table} WHERE id=$2 AND is_test=$1)`:""}
    ORDER BY created_at DESC,id DESC LIMIT ${size+1}`,after?[testing,after]:[testing])).rows;
  const items=rows.slice(0,size);
  return {items,next:rows.length>size?items.at(-1).id:null};
}
export async function page(db,body={}) {return listPage(db,body,await testingOn(db));}
export async function view(db) {
  const testing = await testingOn(db);
  const subscribers=await listPage(db,{list:"subscribers"},testing),requests=await listPage(db,{list:"requests"},testing),campaigns=await listPage(db,{list:"campaigns"},testing);
  return { ...await state(db), isTest:testing,automation:await automationPreview(db),
    settings:(await db.query(`SELECT key,version FROM settings WHERE key LIKE 'recruitment.%'`)).rows,
    subscribers:subscribers.items,requests:requests.items,campaigns:campaigns.items,
    pages:{subscribers:{next:subscribers.next},requests:{next:requests.next},campaigns:{next:campaigns.next}} };
}
export async function markHandled(db, body, actorId) {
  if (!uuid(body.id)) fail();
  const r = await db.query(`UPDATE recruitment_requests SET status='done',handled_by=$3,handled_at=NOW(),version=version+1
    WHERE id=$1 AND version=$2 AND is_test=$4 RETURNING id`,[body.id,body.expectedVersion,actorId,await testingOn(db)]);
  if (!r.rows.length) fail("version.conflict");
  return {done:true};
}
export async function draftCampaign(db, body, actorId) {
  const subject=clean(body.subject,160).replace(/[\r\n]/g," "),message=clean(body.message,5000);
  const mode=body.contactMode || "legacy";
  if (!subject || !message || ![...CONTACT_MODES,"legacy"].includes(mode)) fail();
  return {campaign:(await db.query(`INSERT INTO recruitment_campaigns(subject,message,created_by,is_test,contact_mode) VALUES($1,$2,$3,$4,$5) RETURNING id`,[subject,message,actorId,await testingOn(db),mode])).rows[0]};
}
export async function sendCampaign(db, body, actorId) {
  if (!uuid(body.id)) fail();
  const c=(await db.query(`SELECT * FROM recruitment_campaigns WHERE id=$1 AND is_test=$2 FOR UPDATE`,[body.id,await testingOn(db)])).rows[0];
  if (!c || c.status !== "draft") fail();
  const config=await contactConfig(db);
  if(!modeOpen(config,c.contact_mode)) fail();
  const subs=(await db.query(`SELECT * FROM recruitment_subscribers WHERE active AND is_test=$1 ORDER BY id`,[c.is_test])).rows.filter(sub=>consented(sub,c.contact_mode));
  if (!subs.length) fail("recruitment.empty");
  for(const sub of subs) await enqueue(db,{kind:"recruitment_custom",recipient:{kind:"subscriber",ref:sub.id},
    dedupeKey:`recruitment:campaign:${c.id}:${sub.id}`,createdBy:actorId,isTest:c.is_test,
    ...await subscriberMail(db,sub,{recruitment_subject:c.subject,notice_text:c.message}),data:{contactMode:c.contact_mode}});
  await db.query(`UPDATE recruitment_campaigns SET status='queued',approved_by=$2,approved_at=NOW() WHERE id=$1`,[c.id,actorId]);
  await audit(db,{actorId,action:"recruitment.campaign_queued",details:{campaignId:c.id,count:subs.length}});
  return {queued:subs.length};
}
// Called by the normal worker only. Sync imports event data but never queues mail.
export async function processRecruitment(db) {
  const testing=await testingOn(db),s=await state(db),training=await upcomingTraining(db);
  if (!!training.fictional !== testing) return {queued:0};
  let queued=0;
  for(const e of training.events) {
    const added=(await db.query(`INSERT INTO recruitment_seen_events(event_id,is_test) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING event_id`,[e.id,testing])).rows.length;
    if (!added || !s.enabled || !s.contactConfig.training || e.full || !await automationReady(db)) continue;
    const subs=(await db.query(`SELECT * FROM recruitment_subscribers WHERE active AND is_test=$1 ORDER BY id`,[testing])).rows.filter(sub=>consented(sub,"training"));
    const hash=await fingerprint(db);
    for(const sub of subs) {
      const r=await enqueue(db,{kind:"recruitment_training",recipient:{kind:"subscriber",ref:sub.id},dedupeKey:`recruitment:training:${e.id}:${sub.id}`,isTest:testing,
        ...await subscriberMail(db,sub,{session_name:e.name,session_when:`${e.date} ${e.start}–${e.end} (${CAMPUS.campus.timeZoneLabel})`,session_where:e.location}),
        data:{eventId:e.id,automationHash:hash,eventHash:sha256Hex(canonicalJson(e))}});
      if(r.created) queued++;
    }
  }
  queued += await processSummary(db,s,training,testing);
  return {queued};
}
async function processSummary(db,s,training,testing) {
  if (!s.enabled || !s.contactConfig.summary || !s.contactConfig.summaryDays || !await automationReady(db)) return 0;
  const hash=await fingerprint(db),days=s.contactConfig.summaryDays;
  await db.query(`INSERT INTO recruitment_summary_clock(is_test,config_hash,next_at) VALUES($1,$2,NOW()+$3*INTERVAL '1 day') ON CONFLICT DO NOTHING`,[testing,hash,days]);
  const clock=(await db.query(`SELECT *,next_at<=NOW() AS due FROM recruitment_summary_clock WHERE is_test=$1 FOR UPDATE`,[testing])).rows[0];
  if(clock.config_hash!==hash) {
    await db.query(`UPDATE recruitment_summary_clock SET config_hash=$2,next_at=NOW()+$3*INTERVAL '1 day' WHERE is_test=$1`,[testing,hash,days]);
    return 0;
  }
  if(!clock.due)return 0;
  // One current summary replaces missed periods; enabling or changing cadence begins a fresh period.
  await db.query(`UPDATE recruitment_summary_clock SET next_at=NOW()+$2*INTERVAL '1 day' WHERE is_test=$1`,[testing,days]);
  const events=training.events.filter(e=>!e.full);
  if(!events.length)return 0;
  const subs=(await db.query(`SELECT * FROM recruitment_subscribers WHERE active AND is_test=$1 ORDER BY id`,[testing])).rows.filter(sub=>consented(sub,"summary"));
  let queued=0;
  for(const sub of subs) {
    const r=await enqueue(db,{kind:"recruitment_summary",recipient:{kind:"subscriber",ref:sub.id},isTest:testing,
      dedupeKey:`recruitment:summary:${testing}:${new Date(clock.next_at).toISOString()}:${sub.id}`,
      ...await subscriberMail(db,sub,{notice_text:events.map(e=>`${e.name}\n${e.date} ${e.start}–${e.end} (${CAMPUS.campus.timeZoneLabel})\n${e.location || ""}`).join("\n\n")}),
      data:{automationHash:hash,eventsHash:sha256Hex(canonicalJson(events))}});
    if(r.created)queued++;
  }
  return queued;
}
for(const kind of [...AUTO,"recruitment_custom"]) hooks.preSend[kind]=async(db,msg)=>{
  const sub=(await db.query(`SELECT active,is_test,contact_modes,legacy_consent FROM recruitment_subscribers WHERE id::text=$1`,[msg.recipient_ref])).rows[0];
  if(!sub?.active || sub.is_test !== msg.is_test) return {suppress:"recruitment subscription ended"};
  const config=await contactConfig(db);
  const mode=["recruitment_training","recruitment_intro"].includes(kind)?"training":kind==="recruitment_summary"?"summary":kind==="recruitment_custom"?(msg.render_spec?.data?.contactMode || "legacy"):null;
  if(mode && (!modeOpen(config,mode) || !consented(sub,mode)))return {suppress:"recruitment subscription ended"};
  if(kind==="recruitment_preferences" && !(sub.contact_modes || []).some(m=>config[m]))return {suppress:"recruitment subscription ended"};
  if(kind !== "recruitment_custom") {
    if(!(await state(db)).enabled) return {suppress:"recruitment automation paused"};
    const approved=await getSetting(db,"recruitment.automation_approval",null);
    if(!await automationReady(db) || approved.fingerprint !== msg.render_spec?.data?.automationHash) return {suppress:"recruitment approval changed"};
    // Enqueue pins versions separately from the current-head read. Validate what will actually render, including
    // a publish/restore interleaving that leaves current content approved but the queued content unapproved.
    let pinnedHash;
    try {pinnedHash=await fingerprint(db,msg);} catch {return {suppress:"recruitment approval changed"};}
    if(pinnedHash!==approved.fingerprint)return {suppress:"recruitment approval changed"};
    if(kind === "recruitment_summary") {
      const training=await upcomingTraining(db);
      if (!!training.fictional!==msg.is_test || sha256Hex(canonicalJson(training.events.filter(e=>!e.full)))!==msg.render_spec?.data?.eventsHash) return {suppress:"recruitment training changed"};
    }
    if(kind === "recruitment_training") {
      const e=(await upcomingTraining(db)).events.find(e=>e.id===msg.render_spec?.data?.eventId);
      if(!e || e.full || sha256Hex(canonicalJson(e)) !== msg.render_spec.data.eventHash) return {suppress:"recruitment training changed"};
    }
  }
  return null;
};
