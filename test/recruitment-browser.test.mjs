import { test,before,after,afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { freshDatabase,closeAdmin,loadApp,seed,sessionFor,api,sql,setSettingRaw } from "./helpers.mjs";
import { playwright,skipUnless,serveSite,signedInPage,rewritten } from "./browser-site.mjs";
const require=createRequire(import.meta.url);
let db,site,member,director;
before(async()=>{
  db=await freshDatabase();const {handle}=await loadApp();await seed();await setSettingRaw("mail.mode","paused");
  member=await sessionFor("morgan.lee@example.org");director=await sessionFor("priya.natarajan@example.org");
  const v=await api("member.recruitment",{},{cookie:director});
  assert.equal((await api("member.recruitment.approve",{fingerprint:v.automation.fingerprint,expectedVersion:1,reason:"Fictional browser checks"},{cookie:director})).ok,true);
  await setSettingRaw("recruitment.enabled",true);await setSettingRaw("recruitment.groups_enabled",true);
  site=await serveSite(handle);
});
after(async()=>{await site?.close();await db?.close();await closeAdmin();});
afterEach(async()=>{
  await setSettingRaw("recruitment.contact_config",{training:true,followup:false,summary:false,summaryDays:0});
  const v=await api("member.recruitment",{},{cookie:director});
  assert.equal((await api("member.recruitment.approve",{fingerprint:v.automation.fingerprint,
    expectedVersion:v.settings.find(x=>x.key==="recruitment.automation_approval").version,reason:"Restore fictional legacy browser configuration"},{cookie:director})).ok,true);
});
for(const engine of ["chromium","webkit"]) {
  const opts={skip:skipUnless(engine),timeout:90000};
  const run=async(cookie,fn)=>{const browser=await playwright[engine].launch();try{
    const s=await signedInPage(browser,cookie,{width:390,height:844});
    s.hooks["/api/public/recruitment"]=({fetch})=>rewritten(fetch,j=>{j.captchaSiteKey="1x00000000000000000000AA";});
    const decoration={status:200,contentType:"image/gif",body:Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7","base64")};
    // Decorative GIF generation is tested separately; these checks exercise the forms and staff API.
    s.hooks["*"]=({action})=>action.startsWith("/api/public/wave/")?decoration:null;
    await s.context.route(u=>u.origin==="http://localhost:8888",async route=>{
      const u=new URL(route.request().url());await route.fulfill(u.pathname.startsWith("/api/public/wave/")?decoration:{response:await route.fetch({url:site.origin+u.pathname+u.search})});
    });
    s.hooks["/api/public/bundle"]=({fetch})=>rewritten(fetch,j=>{j.announcements=[];});
    await fn(s);await s.context.unrouteAll({behavior:"ignoreErrors"});
  }finally{await browser.close();}};
  test(`public recruitment and group requests work on a phone without accidental subscription (${engine})`,opts,()=>run("",async({page,log})=>{
    await setSettingRaw("recruitment.enabled",true);await setSettingRaw("recruitment.groups_enabled",true);
    await page.goto(`${site.origin}/get-involved/`);
    await page.locator(".ann-dialog[open] button.ann-close").click({timeout:2000}).catch(()=>{});
    await page.getByRole("button",{name:"Ask a Question or Join the Email List",exact:true}).click();
    await page.locator("#recruit-question-email").fill(`question-${engine}@example.org`);
    await page.locator("#recruit-question-message").fill("A fictional question about becoming a supporter.");
    await page.waitForSelector('.recruit-dialog[open] [data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
    await page.locator(".recruit-dialog[open] button[type=submit]").click();
    await page.locator(".recruit-dialog[open] [role=status]").waitFor();
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_subscribers WHERE email=$1`,[`question-${engine}@example.org`]))[0].n,0);
    await page.keyboard.press("Escape");
    const group=page.getByRole("button",{name:"Request Group Training",exact:true});await group.click();
    await page.locator("#recruit-group-name").fill("Fictional Organizer");
    await page.locator("#recruit-group-email").fill(`group-${engine}@example.org`);
    await page.locator("#recruit-group-organization").fill("Fictional Club");
    await page.locator("#recruit-purpose").selectOption("both");
    await page.locator("#recruit-group-message").fill("Please discuss training for our fictional group.");
    await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
    const violations=await page.evaluate(async()=>(await axe.run(document.querySelector(".recruit-dialog[open]"))).violations);
    assert.deepEqual(violations.map(v=>v.id),[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true, JSON.stringify(await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,x:scrollX,dialog:document.querySelector(".recruit-dialog[open]").getBoundingClientRect().toJSON(),elements:[...document.querySelectorAll("body *")].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+1&&r.width>0;}).slice(-10).map(e=>({tag:e.tagName,cl:e.className,w:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right}))}))));
    await page.waitForSelector('.recruit-dialog[open] [data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
    await page.locator(".recruit-dialog[open] button[type=submit]").click();
    await page.locator(".recruit-dialog[open] [role=status]").waitFor();
    assert.equal(log.filter(x=>x.action==="recruitment.group").length,1);
    assert.equal((await sql(`SELECT purpose FROM recruitment_requests WHERE email=$1`,[`group-${engine}@example.org`]))[0].purpose,"both");
  }));
  test(`unsubscribe remains available after redraw while signup is off (${engine})`,opts,()=>run("",async({page,log})=>{
    await setSettingRaw("recruitment.enabled",true);
    await api("recruitment.submit",{email:`unsubscribe-${engine}@wisc.edu`,name:"Fictional",message:"",subscribe:true,contactModes:["training"],commandId:randomUUID(),captchaToken:"XXXX.DUMMY.TOKEN.XXXX"});
    const sub=(await sql(`SELECT * FROM recruitment_subscribers WHERE email=$1`,[`unsubscribe-${engine}@wisc.edu`]))[0];
    const {openSecret}=await import("../netlify/lib/identity.mjs");const token=openSecret(sub.unsubscribe_secret);
    await setSettingRaw("recruitment.enabled",false);
    await page.goto(`${site.origin}/get-involved/#unsubscribe=${token}`);
    await page.getByRole("button",{name:"Unsubscribe",exact:true}).waitFor();
    await page.evaluate(async()=>{const m=await import("/assets/js/lib/info-pages.js");m.renderPageBody("involved",document.querySelector("#info-body"));});
    await page.getByRole("button",{name:"Unsubscribe",exact:true}).click();
    await page.getByText("Your recruitment email preferences have been updated.",{exact:true}).waitFor();
    assert.equal(new URL(page.url()).hash,"");
    assert.equal(log.filter(x=>x.action==="recruitment.unsubscribe").length,1);
    assert.equal((await sql(`SELECT active FROM recruitment_subscribers WHERE id=$1`,[sub.id]))[0].active,false);
    await setSettingRaw("recruitment.enabled",true);
  }));
  test(`membership can review requests and save a custom draft; director controls remain separate (${engine})`,opts,()=>run(member,async({page,log,errors})=>{
    await page.goto(`${site.origin}/portal/#/membership?tab=recruitment`);
    await page.getByRole("heading",{name:"Recruitment Options",exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Approve Automatic Emails",exact:true}).count(),0);
    await page.locator("#recruit-audience").selectOption("training");
    await page.locator("#recruit-subject").fill(`Fictional ${engine} message`);
    await page.locator("#recruit-message").fill("A fictional recruitment update.");
    await page.getByRole("button",{name:"Save Message Draft",exact:true}).click();
    await page.getByRole("heading",{name:`Fictional ${engine} message`,exact:true}).waitFor();
    assert.equal(log.filter(x=>x.action==="member.recruitment.draft").length,1);
    // Since the grants ruling (65c2ec79, 6 December 2026) the Membership Coordinator holds
    // recruitment approval too, so her own draft offers her its Preview and Approve — the
    // control this test once asserted was a director's alone.
    const ownCard=page.getByRole("heading",{name:`Fictional ${engine} message`,exact:true}).locator("..");
    assert.equal(await ownCard.getByRole("button",{name:"Preview and Approve",exact:true}).count(),1);
    assert.deepEqual(errors,[]);
  }));
  const next=page=>page.locator("dialog.wizard[open]").getByRole("button",{name:"Next",exact:true}).click();
  const startContact=async page=>{
    await page.goto(`${site.origin}/portal/#/ops/recruitment`);
    await page.getByRole("button",{name:"Contact Options",exact:true}).click();return page.locator(`#${await page.locator("dialog.wizard[open]").getAttribute("id")}`);
  };
  const cadence=async page=>{
    const dialog=await startContact(page);
    await dialog.getByLabel("Regular training summaries",{exact:true}).check();
    await dialog.getByLabel("Personal follow-up from the SPILL team",{exact:true}).check();
    await next(page);return dialog;
  };
  const finalContact=async(page)=>{
    await next(page);
    await page.locator("dialog.wizard[open]").getByRole("button",{name:"Save Contact Options",exact:true}).click();
  };
  test(`recruitment setup returns focus to its asynchronous opener after Cancel or Escape (${engine})`,opts,()=>run(director,async({page,log,errors})=>{
    await page.goto(`${site.origin}/portal/#/ops/recruitment`);
    for(const label of ["Contact Options","Open or Pause Recruitment","Review Automatic Emails"]) {
      const opener=page.getByRole("button",{name:label,exact:true});await opener.focus();await page.keyboard.press("Enter");
      const dialog=page.locator("dialog.wizard[open]");await dialog.waitFor();
      if(label==="Open or Pause Recruitment")await dialog.getByRole("button",{name:"Cancel",exact:true}).click();else await page.keyboard.press("Escape");
      await dialog.waitFor({state:"detached"});
      await page.waitForFunction(label=>document.activeElement?.textContent===label,label,{timeout:3000});
      assert.equal(await opener.evaluate(el=>el===document.activeElement),true);
    }
    assert.equal(log.filter(x=>["ops.recruitment.save","ops.recruitment.approve"].includes(x.action)).length,0);
    assert.deepEqual(errors,[]);
  }));
  test(`Operations summary wizard validates, retains Back answers, cancels without writes and saves once (${engine})`,opts,()=>run(member,async({page,log,errors})=>{
    const dialog=await cadence(page),interval=dialog.locator("#recruit-summary-days");
    const before=log.filter(x=>x.action==="ops.recruitment.save").length;
    for(const value of ["0","","-1","1.5","366"]) {
      await interval.fill(value);await next(page);
      await dialog.locator("#recruit-summary-days-err").waitFor({state:"visible"});
      assert.match(await dialog.locator("#recruit-summary-days-err").textContent(),value==="0"||value===""?/A summary interval is required/:/whole number of days/);
      assert.equal(await interval.getAttribute("aria-invalid"),"true");
      assert.equal(await interval.getAttribute("aria-describedby"),"recruit-summary-days-err");
      assert.equal(await interval.evaluate(el=>el===document.activeElement),true);
      assert.equal(log.filter(x=>x.action==="ops.recruitment.save").length,before);
    }
    await interval.fill("7");
    await dialog.getByRole("button",{name:"Back",exact:true}).click();
    assert.equal(await dialog.getByLabel("Regular training summaries",{exact:true}).isChecked(),true);
    assert.equal(await dialog.getByLabel("Personal follow-up from the SPILL team",{exact:true}).isChecked(),true);
    await next(page);assert.equal(await interval.inputValue(),"7");
    await next(page);await dialog.locator(".wizard-diff").waitFor();
    assert.match(await dialog.locator(".wizard-diff").textContent(),/7/);
    await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
    // A wizard holding changed answers asks before discarding (204bf838, 3 December 2026):
    // confirm the discard, then nothing was written.
    await page.getByRole("button",{name:"Discard",exact:true}).click();
    await dialog.waitFor({state:"detached"});
    assert.equal(log.filter(x=>x.action==="ops.recruitment.save").length,before);
    assert.equal((await api("ops.recruitment",{},{cookie:member})).contactConfig.summary,false);
    const again=await cadence(page);assert.equal(await again.locator("#recruit-summary-days").inputValue(),"0");
    await again.locator("#recruit-summary-days").fill("7");await finalContact(page);
    await again.waitFor({state:"detached"});
    assert.equal(log.filter(x=>x.action==="ops.recruitment.save").length,before+1);
    assert.equal((await api("ops.recruitment",{},{cookie:member})).contactConfig.summaryDays,7);
    assert.deepEqual(errors,[]);
  }));
  test(`Operations summary wizard keeps a refused draft and requires a new review (${engine})`,opts,()=>run(member,async({page,hooks,log,errors})=>{
    const dialog=await cadence(page);await dialog.locator("#recruit-summary-days").fill("7");
    hooks["ops.recruitment.save"]=({body,route})=>rewritten(()=>route.fetch({postData:JSON.stringify({...body,value:{...body.value,summaryDays:0}}),headers:{...route.request().headers(),cookie:member}}),j=>j);
    await finalContact(page);
    await dialog.getByRole("alert").filter({hasText:"A summary interval is required"}).waitFor();
    assert.equal((await api("ops.recruitment",{},{cookie:member})).contactConfig.summary,false);
    hooks["ops.recruitment"]=()=>({status:200,contentType:"application/json",body:JSON.stringify({ok:false,code:"server.error"})});
    const alerts=await dialog.getByRole("alert").count();
    await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).click();
    await page.waitForFunction(({id,n})=>document.querySelectorAll(`#${id} [role=alert]`).length>n,{id:await dialog.getAttribute("id"),n:alerts});
    assert.equal(await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).isEnabled(),true);
    assert.match(await dialog.locator(".wizard-diff").textContent(),/7/);
    delete hooks["ops.recruitment"];
    await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).click();
    await dialog.waitFor({state:"detached"});
    assert.equal(await page.getByLabel("Regular training summaries",{exact:true}).isChecked(),true);
    await next(page);assert.equal(await page.locator("#recruit-summary-days").inputValue(),"7");
    delete hooks["ops.recruitment.save"];await finalContact(page);
    await page.locator("dialog.wizard[open]").waitFor({state:"detached"});
    assert.equal(log.filter(x=>x.action==="ops.recruitment.save").length,2);
    assert.equal((await api("ops.recruitment",{},{cookie:member})).contactConfig.summaryDays,7);
    assert.deepEqual(errors,[]);
  }));
  test(`cancelled recovery cannot reopen a discarded recruitment wizard (${engine})`,opts,()=>run(member,async({page,hooks,log,errors})=>{
    const dialog=await cadence(page);await dialog.locator("#recruit-summary-days").fill("7");
    hooks["ops.recruitment.save"]=()=>({status:200,contentType:"application/json",body:JSON.stringify({ok:false,code:"version.conflict"})});
    await finalContact(page);await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).waitFor();
    let release,started;const gate=new Promise(resolve=>{release=resolve;}),pending=new Promise(resolve=>{started=resolve;});
    hooks["ops.recruitment"]=async()=>{started();await gate;return null;};
    await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).click();await pending;
    await page.keyboard.press("Escape");
    // The wizard holds changed answers, so Escape asks before discarding (204bf838,
    // 3 December 2026): the discard is confirmed while the review answer is still pending.
    await page.getByRole("button",{name:"Discard",exact:true}).click();
    await dialog.waitFor({state:"detached"});
    const settled=page.waitForResponse(response=>{try{return JSON.parse(response.request().postData()||"{}").action==="ops.recruitment";}catch{return false;}});
    release();await (await settled).finished();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator("dialog.wizard[open]").count(),0);
    assert.equal(log.filter(x=>x.action==="ops.recruitment.save").length,1);
    assert.deepEqual(errors,[]);
  }));
  test(`recruitment wizards require fresh conflict review and keep approval separate (${engine})`,opts,()=>run(director,async({page,log,errors})=>{
    const dialog=await cadence(page);await dialog.locator("#recruit-summary-days").fill("14");
    await next(page);
    const other=await api("ops.recruitment",{},{cookie:member});
    assert.equal((await api("ops.recruitment.save",{kind:"contact",value:{training:true,followup:true,summary:false,summaryDays:0},
      versions:Object.fromEntries(other.settings.map(x=>[x.key,Number(x.version)])),reason:"Another fictional operator changed contact options"},{cookie:member})).ok,true);
    await dialog.getByRole("button",{name:"Save Contact Options",exact:true}).click();
    await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).waitFor();
    assert.equal((await api("ops.recruitment",{},{cookie:director})).contactConfig.summary,false);
    await dialog.getByRole("button",{name:"Review Latest Settings",exact:true}).click();
    await dialog.waitFor({state:"detached"});await next(page);
    assert.equal(await page.locator("#recruit-summary-days").inputValue(),"14");
    await finalContact(page);
    await page.locator("dialog.wizard[open]").waitFor({state:"detached"});
    const saved=await api("ops.recruitment",{},{cookie:director});assert.equal(saved.contactConfig.summaryDays,14);assert.equal(saved.automation.approved,false);
    await page.getByRole("button",{name:"Review Automatic Emails",exact:true}).click();
    await page.locator("dialog.wizard[open] iframe").waitFor();
    assert.equal((await page.locator("dialog.wizard[open]").textContent()).includes("Right After You Press Send"),false);
    assert.equal(log.filter(x=>x.action==="ops.recruitment.approve").length,0);
    await page.keyboard.press("Escape");
    assert.equal(log.filter(x=>x.action==="ops.recruitment.approve").length,0);
    await page.getByRole("button",{name:"Review Automatic Emails",exact:true}).click();await next(page);
    await page.locator("dialog.wizard[open]").getByRole("button",{name:"Approve Automatic Emails",exact:true}).click();
    await page.locator("dialog.wizard[open]").waitFor({state:"detached"});
    assert.equal((await api("ops.recruitment",{},{cookie:director})).automation.approved,true);
    assert.equal(log.filter(x=>x.action==="ops.recruitment.approve").length,1);
    assert.deepEqual(errors,[]);
  }));
  test(`membership errors keep the unsent custom message (${engine})`,opts,()=>run(director,async({page,hooks,errors})=>{
    await page.goto(`${site.origin}/portal/#/membership?tab=recruitment`);
    await page.locator("#recruit-audience").selectOption("training");
    await page.locator("#recruit-subject").fill("Fictional unsaved subject");
    await page.locator("#recruit-message").fill("Fictional unsaved message");
    hooks["member.recruitment.draft"]=()=>({status:200,contentType:"application/json",body:JSON.stringify({ok:false,code:"version.conflict"})});
    await page.getByRole("button",{name:"Save Message Draft",exact:true}).click();
    const pop=page.locator("dialog.error-dialog[open]");await pop.waitFor();
    assert.match(await pop.locator(".error-popup-body").textContent(),/\S/,"the failure is stated in the error pop-up");
    assert.equal(await page.locator("#recruit-subject").inputValue(),"Fictional unsaved subject");
    assert.equal(await page.locator("#recruit-message").inputValue(),"Fictional unsaved message");
    assert.deepEqual(errors,[]);
  }));
  test(`recruitment dialogs retain answers and return focus after public redraw (${engine})`,opts,()=>run("",async({page})=>{
    await setSettingRaw("recruitment.enabled",true);await setSettingRaw("recruitment.groups_enabled",true);
    await page.goto(`${site.origin}/get-involved/`);
    for(const [kind,label] of [["question","Ask a Question or Join the Email List"],["group","Request Group Training"]]) {
      await page.getByRole("button",{name:label,exact:true}).click();
      await page.locator(`#recruit-${kind}-email`).fill("fictional.unsent@example.org");
      await page.evaluate(async()=>{const m=await import("/assets/js/lib/info-pages.js");m.renderPageBody("involved",document.querySelector("#info-body"));});
      await page.getByRole("button",{name:label,exact:true}).waitFor();
      assert.equal(await page.locator(`#recruit-${kind}-email`).inputValue(),"fictional.unsent@example.org");
      await page.keyboard.press("Escape");
      await page.waitForFunction(label=>document.activeElement?.textContent===label,label,{timeout:5000});
    }
    await page.getByRole("button",{name:"Request Group Training",exact:true}).click();
    await setSettingRaw("recruitment.groups_enabled",false);
    await page.evaluate(async()=>{const m=await import("/assets/js/lib/info-pages.js");m.renderPageBody("involved",document.querySelector("#info-body"));});
    await page.getByRole("button",{name:"Ask a Question or Join the Email List",exact:true}).waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.activeElement?.id==="info-title",null,{timeout:5000});
    await setSettingRaw("recruitment.groups_enabled",true);
  }));
  test(`cancelled previews and unrelated updates preserve recruitment composition (${engine})`,opts,()=>run(director,async({page,log,errors})=>{
    await api("member.recruitment.draft",{contactMode:"training",subject:`Fictional existing ${engine}`,message:"Fictional existing draft"},{cookie:member});
    await page.goto(`${site.origin}/portal/#/membership?tab=recruitment`);
    await page.locator("#recruit-audience").selectOption("training");
    await page.locator("#recruit-subject").fill("Fictional still composing");
    await page.locator("#recruit-message").fill("Fictional words to keep");
    // A fictional active subscriber lets the real preview render without sending anything.
    await setSettingRaw("recruitment.enabled",true);
    await api("recruitment.submit",{email:`fictional.preview-${engine}@wisc.edu`,subscribe:true,contactModes:["training"],commandId:randomUUID(),captchaToken:"XXXX.DUMMY.TOKEN.XXXX"});
    const campaign=page.getByRole("heading",{name:`Fictional existing ${engine}`,exact:true}).locator("..");
    const before=log.filter(x=>x.action==="member.recruitment").length;
    await campaign.getByRole("button",{name:"Preview and Approve",exact:true}).click();
    await page.locator(".mail-preview[open]").waitFor();
    await page.locator(".mail-preview[open] button[value=no]").click();
    assert.equal(log.filter(x=>x.action==="member.recruitment").length,before,"cancelling must not reload the view");
    assert.equal(await page.locator("#recruit-subject").inputValue(),"Fictional still composing");
    await page.evaluate(()=>{location.hash="/membership?tab=recruitment&r=fictional-update";});
    await page.getByRole("heading",{name:"Recruitment Options",exact:true}).waitFor();
    assert.equal(await page.locator("#recruit-subject").inputValue(),"Fictional still composing");
    assert.equal(await page.locator("#recruit-message").inputValue(),"Fictional words to keep");
    assert.deepEqual(errors,[]);
  }));
  test(`older recruitment requests and campaign drafts remain manageable (${engine})`,opts,()=>run(director,async({page,errors})=>{
    const [old]=await sql(`INSERT INTO recruitment_requests(kind,name,email,message,command_id,body_hash,created_at)
      VALUES('question',$1,'fictional.old@example.org','Fictional older question',gen_random_uuid()::text,'fictional','1999-01-01') RETURNING id`,[`Fictional old request ${engine}`]);
    await sql(`INSERT INTO recruitment_requests(kind,email,message,command_id,body_hash,status,created_at)
      SELECT 'question','fictional.filler.'||n||'@example.org','Fictional newer handled question',gen_random_uuid()::text,'fictional','done','2000-01-01'::timestamptz FROM generate_series(1,301) n`);
    await sql(`INSERT INTO recruitment_campaigns(subject,message,status,created_at)
      VALUES($1,'Fictional older draft','draft','1999-01-01')`,[`Fictional old campaign ${engine}`]);
    await sql(`INSERT INTO recruitment_campaigns(subject,message,status,created_at)
      SELECT 'Fictional newer campaign '||n,'Fictional newer message','queued','2000-01-01'::timestamptz FROM generate_series(1,51) n`);
    await page.goto(`${site.origin}/portal/#/membership?tab=recruitment`);
    const campaigns=page.getByRole("region",{name:"Custom Recruitment Messages",exact:true});
    await campaigns.waitFor();
    assert.equal(await campaigns.getByRole("heading",{name:`Fictional old campaign ${engine}`,exact:true}).count(),0);
    const more=campaigns.getByRole("button",{name:"Show More",exact:true});
    await more.waitFor();
    while(await more.isVisible().catch(()=>false)) {
      const count=await campaigns.getByRole("heading").count();
      await more.focus();await more.press("Enter");await campaigns.getByRole("heading").nth(count).waitFor();
    }
    await campaigns.getByRole("heading",{name:`Fictional old campaign ${engine}`,exact:true}).waitFor();
    // The end of the list is the More button hidden (the paged helper's way since the
    // combine), not a disabled "All Records Shown" button.
    assert.equal(await more.isVisible(),false);
    const requests=page.getByRole("region",{name:"Questions and Group Requests",exact:true});
    const requestMore=requests.getByRole("button",{name:"Show More",exact:true});
    while(await requestMore.isVisible().catch(()=>false)) {
      const count=await requests.getByRole("row").count();
      await requestMore.click();await requests.getByRole("row").nth(count).waitFor();
    }
    const row=requests.getByRole("row").filter({hasText:`Fictional old request ${engine}`});
    const handled=page.waitForResponse(response=>{
      try{return JSON.parse(response.request().postData()||"{}").action==="member.recruitment.handled";}catch{return false;}
    });
    await row.getByRole("button",{name:"Mark Handled",exact:true}).click();
    await handled;
    assert.equal((await sql(`SELECT status FROM recruitment_requests WHERE id=$1`,[old.id]))[0].status,"done");
    assert.deepEqual(errors,[]);
  }));
  test(`a recruitment save keeps words typed while the request is pending (${engine})`,opts,()=>run(member,async({page,hooks,log})=>{
    let release,started;
    const gate=new Promise(resolve=>{release=resolve;}),waiting=new Promise(resolve=>{started=resolve;});
    hooks["member.recruitment.draft"]=async()=>{started();await gate;return null;};
    await page.goto(`${site.origin}/portal/#/membership?tab=recruitment`);
    await page.locator("#recruit-audience").selectOption("training");
    await page.locator("#recruit-subject").fill(`Fictional pending ${engine}`);
    await page.locator("#recruit-message").fill("Fictional first version");
    await page.getByRole("button",{name:"Save Message Draft",exact:true}).click();await waiting;
    try {
      await page.locator("#recruit-message").fill("Fictional later words");
      await page.locator("#recruit-subject").evaluate(el=>el.form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
      assert.equal(log.filter(x=>x.action==="member.recruitment.draft").length,1,"a pending save must not repeat");
    } finally {release();}
    await page.getByRole("heading",{name:`Fictional pending ${engine}`,exact:true}).waitFor();
    assert.equal(await page.locator("#recruit-message").inputValue(),"Fictional later words");
    delete hooks["member.recruitment.draft"];
    await page.getByRole("button",{name:"Save Message Draft",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("#recruit-message")?.value==="");
    assert.equal(await page.locator("#recruit-subject").inputValue(),"");
  }));
  test(`single-training panel opens the existing unchecked choices and preserves input on redraw (${engine})`,opts,()=>run("",async({page,hooks})=>{
    await (await import("../netlify/lib/domain/training.mjs")).seedFictionalTraining(db.adapter);
    await setSettingRaw("recruitment.enabled",true);
    await setSettingRaw("recruitment.contact_config",{training:true,followup:true,summary:true,summaryDays:14});
    const v=await api("member.recruitment",{},{cookie:director});
    assert.equal((await api("member.recruitment.approve",{fingerprint:v.automation.fingerprint,expectedVersion:v.settings.find(x=>x.key==="recruitment.automation_approval").version,reason:"Fictional mode browser review"},{cookie:director})).ok,true);
    let count=0;
    hooks["/api/public/training"]=({fetch})=>rewritten(fetch,j=>{j.events=j.events.slice(0,count);});
    for(count of [0,2]) {
      await page.goto(`${site.origin}/get-involved/`);
      await page.locator(".training-list").waitFor();
      await page.waitForFunction(count=>document.querySelectorAll(".training-list .training-card:not(.training-more)").length===count
        && !document.querySelector(".training-list .loading-state") && document.querySelector(".recruit-options button"),count);
      assert.equal(await page.locator(".training-more").count(),0);
    }
    count=1;await page.goto(`${site.origin}/get-involved/`);
    const open=page.getByRole("button",{name:"Leave My Email",exact:true});await open.waitFor();
    assert.equal(await page.locator(".training-more p").textContent(),"Looking for another date? Leave your email for training updates.");
    await open.focus();await open.press("Enter");
    assert.equal(await page.locator(".recruit-dialog").count(),1);
    for(const id of ["recruit-subscribe","recruit-mode-training","recruit-mode-followup","recruit-mode-summary"])assert.equal(await page.locator(`#${id}`).isChecked(),false);
    await page.locator("#recruit-question-email").fill(`fictional-modes-${engine}@wisc.edu`);
    await page.locator("#recruit-subscribe").check();await page.locator("#recruit-mode-followup").check();await page.locator("#recruit-mode-summary").check();
    await page.evaluate(async()=>{const m=await import("/assets/js/lib/info-pages.js");m.renderPageBody("involved",document.getElementById("info-body"));});
    await page.locator(".training-more").waitFor();
    assert.equal(await page.locator("#recruit-question-email").inputValue(),`fictional-modes-${engine}@wisc.edu`);
    assert.equal(await page.locator("#recruit-mode-followup").isChecked(),true);assert.equal(await page.locator("#recruit-mode-summary").isChecked(),true);
    await page.waitForSelector('.recruit-dialog[open] [data-captcha-passed="true"]', { state: "attached", timeout: 30000 });await page.locator(".recruit-dialog[open] button[type=submit]").click();
    await page.locator(".recruit-dialog[open] [role=status]").waitFor();
    const [sub]=await sql(`SELECT contact_modes FROM recruitment_subscribers WHERE email=$1`,[`fictional-modes-${engine}@wisc.edu`]);assert.deepEqual(sub.contact_modes,["followup","summary"]);
    await page.keyboard.press("Escape");
    await setSettingRaw("recruitment.contact_config",{training:true,followup:false,summary:false,summaryDays:0});
  }));

  test(`a pending recruitment save retains an audience changed without text edits (${engine})`,opts,()=>run(member,async({page,hooks})=>{
    let release,started;const gate=new Promise(resolve=>{release=resolve;}),waiting=new Promise(resolve=>{started=resolve;});
    hooks["member.recruitment.draft"]=async()=>{started();await gate;return null;};
    await page.goto(`${site.origin}/portal/#/membership?tab=recruitment`);
    await page.locator("#recruit-audience").selectOption("training");await page.locator("#recruit-subject").fill(`Fictional audience pending ${engine}`);await page.locator("#recruit-message").fill("Fictional unchanged words");
    await page.getByRole("button",{name:"Save Message Draft",exact:true}).click();await waiting;
    try{await page.locator("#recruit-audience").selectOption("legacy");}finally{release();}
    await page.getByRole("heading",{name:`Fictional audience pending ${engine}`,exact:true}).waitFor();
    assert.equal(await page.locator("#recruit-audience").inputValue(),"legacy");assert.equal(await page.locator("#recruit-message").inputValue(),"Fictional unchanged words");
  }));

  test(`approval changes leave a retained question submittable without mailing consent (${engine})`,opts,()=>run("",async({page})=>{
    await setSettingRaw("recruitment.enabled",true);
    const v=await api("member.recruitment",{},{cookie:director});await api("member.recruitment.approve",{fingerprint:v.automation.fingerprint,expectedVersion:v.settings.find(x=>x.key==="recruitment.automation_approval").version,reason:"Fictional recovery"},{cookie:director});
    await page.goto(`${site.origin}/get-involved/`);await page.getByRole("button",{name:"Ask a Question or Join the Email List",exact:true}).click();
    await page.locator("#recruit-question-email").fill(`fictional-question-recovery-${engine}@example.org`);await page.locator("#recruit-question-message").fill("A fictional retained question.");
    await page.locator("#recruit-subscribe").check();await page.locator("#recruit-mode-training").check();
    await setSettingRaw("recruitment.automation_approval",null);
    await page.evaluate(async()=>{const m=await import("/assets/js/lib/info-pages.js");m.renderPageBody("involved",document.getElementById("info-body"));});
    await page.waitForFunction(()=>document.getElementById("recruit-subscribe")?.disabled===true);
    assert.equal(await page.locator("#recruit-subscribe").isChecked(),false);assert.equal(await page.locator("#recruit-question-message").inputValue(),"A fictional retained question.");
    await page.waitForSelector('.recruit-dialog[open] [data-captcha-passed="true"]', { state: "attached", timeout: 30000 });await page.locator(".recruit-dialog[open] button[type=submit]").click();await page.locator(".recruit-dialog[open] [role=status]").waitFor();
    assert.equal((await sql(`SELECT COUNT(*)::int n FROM recruitment_subscribers WHERE email=$1`,[`fictional-question-recovery-${engine}@example.org`]))[0].n,0);
  }));

}
