import { test,before,after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { freshDatabase,closeAdmin,loadApp,seed,setSettingRaw,sessionFor,api } from "./helpers.mjs";
import { playwright,skipUnless,serveSite,signedInPage,rewritten } from "./browser-site.mjs";
const require=createRequire(import.meta.url);
let db,site,cookie;
before(async()=>{
  db=await freshDatabase();const {handle}=await loadApp();await seed();await setSettingRaw("mail.mode","paused");
  cookie=await sessionFor("casey.kim@example.org");site=await serveSite(handle);
});
after(async()=>{await site?.close();await db?.close();await closeAdmin();});
const published=async key=>(await api("editor.state",{scope:"site"},{cookie})).published.data[key];
async function setWords(key,value) {
  const {digest}=await import("../netlify/lib/content.mjs");
  const state=await api("editor.state",{scope:"site"},{cookie});
  const result=await api("editor.save",{scope:"site",changes:{[key]:{value,base:digest(state.published.data[key]??null)}}},{cookie});
  assert.equal(result.ok,true,JSON.stringify(result));
}
async function saveDialog(page,key,words) {
  await page.waitForFunction(()=>document.querySelector(".edit-dialog[open] #edit-value, .edit-dialog[open] .edit-choices"));
  if(await page.locator(".edit-dialog[open] .edit-choices").count()) {
    const {FIELD_BY_KEY}=await import("../site/shared/registry.mjs");
    await page.locator(".edit-dialog[open] .edit-choices li").filter({hasText:FIELD_BY_KEY[key].label}).getByRole("button",{name:"Edit",exact:true}).click();
  }
  const dialog=page.locator(".edit-dialog[open]").last();
  await dialog.locator("#edit-value").fill(words);
  await dialog.getByRole("button",{name:"Save",exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector(".edit-dialog[open] #edit-value"));
  assert.equal(await published(key),words);
}
async function hiddenText(page,key) {
  await page.locator(".edit-bar button").filter({hasText:/All Text/i}).click();
  await page.locator("#edit-filter").fill(key);
  const row=page.locator(`.edit-dialog[open] li[data-search*="${key.toLowerCase()}"]`);
  await row.getByRole("button",{name:/^Edit:/}).click();
  await page.locator("#edit-value").waitFor();
}
for(const engine of ["chromium","webkit"]) {
  const opts={skip:skipUnless(engine),timeout:90000};
  const run=async fn=>{
    const browser=await playwright[engine].launch();
    try {
      const s=await signedInPage(browser,cookie);
      await s.context.addCookies([{name:"spill_editor",value:"1",url:site.origin,sameSite:"Lax"}]);
      s.hooks["/api/public/bundle"]=({fetch})=>rewritten(fetch,j=>{j.announcements=[];});
      for(const path of ["/api/public/alumni","/api/public/recruitment"])s.hooks[path]=({fetch})=>rewritten(fetch,j=>{j.captchaSiteKey="1x00000000000000000000AA";});
      s.hooks["*"]=({action})=>action.startsWith("/api/public/wave/")?{status:200,contentType:"image/gif",body:Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7","base64")}:null;
      await fn(s);await s.context.unrouteAll({behavior:"ignoreErrors"});
    } finally {await browser.close();}
  };
  test(`Alumni popup wording saves in place, restores empty help and keeps unsent answers (${engine})`,opts,()=>run(async({page,log,errors})=>{
    const keys=["panel.alumni.popup.intro","panel.alumni.form.emailHelp","panel.alumni.form.name","panel.alumni.form.submit"];
    await setWords(keys[1],"");
    try {
      await page.goto(`${site.origin}/alumni/?edit=1`);await page.locator("#edit-state").selectOption("alumni-signup");
      await page.locator(".alumni-dialog[open]").waitFor();await page.locator("#alumni-name").fill("Fictional unsent alum");
      const intro=page.locator(`[data-copy="${keys[0]}"]`);
      await page.waitForFunction(key=>document.querySelector(`[data-copy="${key}"]`)?.hasAttribute("data-edit-key"),keys[0]);
      await intro.click();await saveDialog(page,keys[0],`Fictional alumni invitation ${engine}.`);
      await page.waitForFunction(({key,words})=>document.querySelector(`[data-copy="${key}"]`)?.textContent===words,{key:keys[0],words:`Fictional alumni invitation ${engine}.`});
      await hiddenText(page,keys[1]);await saveDialog(page,keys[1],"Use an address for alumni updates.");
      await page.waitForFunction(()=>{const help=document.querySelector("#alumni-email-help");return help&&!help.hidden&&help.textContent==="Use an address for alumni updates.";});
      assert.equal(await page.locator("#alumni-email").getAttribute("aria-describedby"),"alumni-email-help");
      await page.locator('label[for="alumni-name"]').click();await saveDialog(page,keys[2],"Alumni Contact Name");
      await page.locator('.alumni-form button[type="submit"]').click();await saveDialog(page,keys[3],"Keep in Touch");
      assert.equal(await page.locator("#alumni-name").inputValue(),"Fictional unsent alum");
      assert.equal(await page.locator(".alumni-dialog[open]").count(),1);
      await page.locator(".alumni-form").evaluate(form=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
      assert.equal(log.filter(x=>x.action==="alumni.signup").length,0);
      assert.deepEqual(errors,[]);
    } finally {for(const key of keys)await setWords(key,null);}
  }));
  test(`recruitment and group popup wording is editable while public options stay off (${engine})`,opts,()=>run(async({page,log,errors})=>{
    const keys=["panel.recruit.title","panel.recruit.email","panel.recruit.groupTitle","panel.recruit.skills","panel.recruit.privacy"];
    try {
      await page.goto(`${site.origin}/get-involved/`);
      await page.locator(".edit-fab").click();await page.locator(".edit-fab-item.is-primary").click();
      await page.locator("#edit-state").selectOption("recruitment-question");
      const question=page.locator(".recruit-dialog[open]");await question.waitFor();
      await page.locator("#recruit-question-email").fill("fictional.unsent@example.org");
      await page.waitForFunction(()=>document.querySelector("#recruit-question-title")?.hasAttribute("data-edit-key"));
      await page.locator("#recruit-question-title").click();await saveDialog(page,keys[0],`Fictional recruitment questions ${engine}`);
      await page.locator('label[for="recruit-question-email"]').click();await saveDialog(page,keys[1],"Contact Email Address");
      await page.locator('.recruit-dialog[open] [data-md="panel.recruit.privacy"]').click();
      await saveDialog(page,keys[4],"Fictional preview privacy text. Asking a question does not subscribe you.");
      assert.equal(await page.locator("#recruit-question-email").inputValue(),"fictional.unsent@example.org");
      await question.locator("form").evaluate(form=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
      await page.locator("#edit-state").selectOption("recruitment-group");
      await page.waitForFunction(()=>document.querySelectorAll(".recruit-dialog[open]").length===1&&document.querySelector("#recruit-group-title")?.closest("dialog").open);
      await page.locator("#recruit-group-name").fill("Fictional organizer");await page.locator("#recruit-purpose").selectOption("both");
      await page.waitForFunction(()=>document.querySelector("#recruit-group-title")?.hasAttribute("data-edit-key"));
      await page.locator("#recruit-group-title").click();await saveDialog(page,keys[2],`Fictional group training ${engine}`);
      await hiddenText(page,keys[3]);await saveDialog(page,keys[3],"Student Support Skills");
      assert.equal(await page.locator('#recruit-purpose option[value="skills"]').textContent(),"Student Support Skills");
      assert.equal(await page.locator("#recruit-purpose").inputValue(),"both");
      assert.equal(await page.locator("#recruit-group-name").inputValue(),"Fictional organizer");
      await page.locator(".recruit-dialog[open] form").evaluate(form=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
      assert.equal(log.filter(x=>["recruitment.submit","recruitment.group"].includes(x.action)).length,0);
      const state=await api("member.recruitment",{},{cookie:await sessionFor("morgan.lee@example.org")});
      assert.equal(state.enabled,false);assert.equal(state.groupsEnabled,false);
      assert.deepEqual(errors,[]);
    } finally {for(const key of keys)await setWords(key,null);}
  }));
  test(`styled history keeps the approved timeline and fits desktop, phone and zoom (${engine})`,opts,()=>run(async({page,context})=>{
    await context.addInitScript(()=>{window.__SPILL_TRACE__=true;});
    const {FIELD_BY_KEY}=await import("../site/shared/registry.mjs");
    await page.goto(`${site.origin}/history/`);await page.locator(".history-timeline li").first().waitFor();
    await page.waitForLoadState("networkidle");
    assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".history-era")).every(el=>window.__SPILL_TRACE_LOOKUP__(el.textContent)?.has("panel.history.timeline"))),"every derived date retains its editable history owner");
    assert.deepEqual(await page.locator(".history-timeline h2").allTextContents(),FIELD_BY_KEY["panel.history.timeline"].default.map(x=>x.title));
    for(const width of [1280,640,390,320]) {
      await page.setViewportSize({width,height:900});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`no sideways scrolling at ${width}`);
    }
    await page.evaluate(()=>document.fonts.ready);
    await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
    const result=await page.evaluate(async()=>axe.run(document.querySelector("#info-body")));
    assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),[]);
  }));
}
