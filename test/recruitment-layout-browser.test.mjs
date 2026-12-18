/* Selected native layout: real renderer, permission/configuration fixtures, no mail or settings writes. */
import {test,before,after} from "node:test";
import assert from "node:assert/strict";
import {freshDatabase,closeAdmin,loadApp,seed} from "./helpers.mjs";
import {playwright,skipUnless,serveSite,signedInPage,rewritten} from "./browser-site.mjs";
let db,site;
before(async()=>{db=await freshDatabase();const {handle}=await loadApp();await seed();site=await serveSite(handle);});
after(async()=>{await site?.close();await db?.close();await closeAdmin();});
const event={id:"00000000-0000-4000-8000-000000009018",name:"Fictional Student Supporter Training",date:"2099-11-16",start:"17:30",end:"18:30",location:"Fictional room",description:"Fictional training description",full:false};
const config={training:true,followup:true,summary:true,summaryDays:7};
for(const engine of ["chromium","webkit"]) {
 const run=async fn=>{const browser=await playwright[engine].launch();try{
  const s=await signedInPage(browser,"");s.hooks["/api/public/bundle"]=({fetch})=>rewritten(fetch,j=>{j.announcements=[];j.applications={open:true};j.content["panel.recruit.moreDatesOpen"]="Sign Up";});
  s.hooks["/api/public/recruitment"]=()=>({json:{ok:true,enabled:true,groupsEnabled:true,signupReady:true,captchaSiteKey:"1x00000000000000000000AA",contactConfig:config}});
  await fn(s);await s.context.unrouteAll({behavior:"ignoreErrors"});
 }finally{await browser.close();}};
 test(`selected training layout keeps native content and state-specific actions (${engine})`,{skip:skipUnless(engine),timeout:90000},()=>run(async({page,hooks,errors})=>{
  let id=0;
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:1000});let original;
   for(const state of ["one","zero","many","full","error"]){
    const events=state==="zero"?[]:state==="many"?[event,{...event,id:"00000000-0000-4000-8000-000000009019"},{...event,id:"00000000-0000-4000-8000-000000009020"}]:[{...event,full:state==="full"}];
    hooks["/api/public/training"]=()=>({json:{ok:state!=="error",fictional:true,events}});
    await page.goto(`${site.origin}/get-involved/?layout=${id++}`,{waitUntil:"domcontentloaded"});
    await page.locator(".recruit-paths.has-pair").waitFor();await page.locator(".training-list .loading-state").waitFor({state:"detached"});
    if(["one","full"].includes(state))await page.locator(".training-more").waitFor();
    const process=await page.locator("#info-body").evaluate(body=>[...body.children].slice(0,2).map(x=>x.outerHTML));
    if(!original)original=process;else assert.deepEqual(process,original);
    assert.equal(await page.locator('.training-card:not(.training-more) a[href^="/apply/?session="]').count(),state==="one"?1:state==="many"?3:0);
    assert.equal(await page.locator('.apply-callout > a[href="/apply/"]').count(),["zero","full","error"].includes(state)?1:0);
    assert.equal(await page.locator(".training-more").count(),["one","full"].includes(state)?1:0);
    assert.equal(await page.locator(".recruit-paths > section").count(),2);
    const style=await page.locator(".recruit-paths").evaluate(el=>{const s=getComputedStyle(el);return {columns:s.gridTemplateColumns.split(" ").length,border:s.borderTopStyle,radius:s.borderTopLeftRadius};});
    assert.equal(style.columns,width>700?2:1);assert.equal(style.border,"dashed");assert.equal(style.radius,"18px");
    if(state==="one")assert.equal(await page.getByRole("button",{name:"Sign Up",exact:true}).getAttribute("class"),"btn btn-quiet");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   }
  }
  hooks["/api/public/bundle"]=({fetch})=>rewritten(fetch,j=>{j.announcements=[];j.applications={open:false};});
  hooks["/api/public/training"]=()=>({json:{ok:true,fictional:true,events:[{...event,signupUrl:"https://example.org/fictional-signup"}]}});
  await page.goto(`${site.origin}/get-involved/?layout=closed`);await page.locator(".training-more").waitFor();
  await page.locator('.training-card:not(.training-more) a[href="https://example.org/fictional-signup"]').waitFor();
  assert.equal(await page.locator('.apply-callout > a').count(),0);assert.equal(await page.locator('.training-card:not(.training-more) a').getAttribute("href"),"https://example.org/fictional-signup");
  assert.deepEqual(errors,[]);
 }));
 test(`recruitment flags and unsubscribe stay independent of the joined panel (${engine})`,{skip:skipUnless(engine),timeout:60000},()=>run(async({page,hooks,errors})=>{
  hooks["/api/public/training"]=()=>({json:{ok:true,fictional:true,events:[event]}});
  for(const [i,enabled,groupsEnabled,signupReady,contactConfig] of [[0,true,true,true,config],[1,true,false,true,config],[2,false,true,true,config],[3,false,false,true,config],[4,true,true,false,config],[5,true,true,true,{training:false,followup:false,summary:false,summaryDays:0}]]){
   hooks["/api/public/recruitment"]=()=>({json:{ok:true,enabled,groupsEnabled,signupReady,contactConfig}});
   const loaded=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/public/recruitment");
   await page.goto(`${site.origin}/get-involved/?flags=${i}`,{waitUntil:"domcontentloaded"});
   await (await loaded).finished();await page.evaluate(()=>new Promise(requestAnimationFrame));
   await page.locator(".training-card:not(.training-more)").waitFor();
   await page.waitForFunction(n=>document.querySelectorAll(".recruit-paths > section").length===n,Number(enabled)+Number(groupsEnabled));
   assert.equal(await page.locator(".recruit-paths.has-pair").count(),enabled&&groupsEnabled?1:0);
   if(enabled&&signupReady&&i!==5)await page.locator(".training-more").waitFor();else assert.equal(await page.locator(".training-more").count(),0);
  }
  hooks["/api/public/recruitment"]=()=>({json:{ok:true,enabled:true,groupsEnabled:true,signupReady:true,contactConfig:config}});
  await page.goto(`${site.origin}/get-involved/?flags=unsubscribe#unsubscribe=fictional-preview-token`);
  await page.locator(".recruit-paths.has-pair").waitFor();
  assert.equal(await page.locator('.recruit-options > .panel-callout [data-copy="panel.recruit.unsubscribe"]').count(),1);
  assert.equal(await page.locator('.recruit-paths [data-copy="panel.recruit.unsubscribe"]').count(),0);
  assert.deepEqual(errors,[]);
 }));
 test(`delayed training leaves active question input focused (${engine})`,{skip:skipUnless(engine),timeout:45000},()=>run(async({page,hooks})=>{
  let release;const gate=new Promise(resolve=>{release=resolve;});
  hooks["/api/public/training"]=async()=>{await gate;return {json:{ok:true,fictional:true,events:[event]}};};
  await page.goto(`${site.origin}/get-involved/?delayed=1`,{waitUntil:"domcontentloaded"});
  await page.locator('[data-copy="panel.recruit.open"]').click();
  const email=page.locator("#recruit-question-email");await email.fill("fictional.kept@example.org");
  assert.equal(await page.locator('.apply-callout > a').count(),0,"fallback waits for availability instead of disappearing under focus");
  release();await page.locator(".training-more").waitFor();
  assert.equal(await email.evaluate(e=>e===document.activeElement),true);assert.equal(await email.inputValue(),"fictional.kept@example.org");
  await page.keyboard.press("Escape");
 }));
}
