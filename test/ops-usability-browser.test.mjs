import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {freshDatabase,closeAdmin,loadApp,seed,seedMasterAccount, api,cookieValue} from './helpers.mjs';
import {playwright,skipUnless,serveSite,signedInPage,rewritten} from './browser-site.mjs';
import {FIELD_BY_KEY} from '../site/shared/registry.mjs';
const word=k=>FIELD_BY_KEY[k].default;
let db,site,admin;
before(async()=>{
 db=await freshDatabase();Object.assign(process.env,{SPILL_TESTING_ALLOWED:'1',SPILL_MASTER_ADMINS:'fictional.browser@example.org'});
 (await import('../netlify/lib/config.mjs')).resetConfig();const {handle}=await loadApp();await seed();
 await seedMasterAccount('fictional.browser@example.org', 'fictional-browser-password');
 const r=await api('auth.master',{user:'fictional.browser@example.org',password:'fictional-browser-password'});assert.equal(r.ok,true);
 admin=cookieValue(r.setCookies,'__Host-spill_staff');site=await serveSite(handle);
});
after(async()=>{await site?.close();await db?.close();await closeAdmin();});
for(const engine of ['chromium','webkit']){
 const run=async fn=>{const browser=await playwright[engine].launch();try{const s=await signedInPage(browser,admin,{width:1440,height:1000});
 s.hooks['/api/public/bundle']=({fetch})=>rewritten(fetch,j=>{j.announcements=[];});await fn(s);await s.context.unrouteAll({behavior:'ignoreErrors'});
 }finally{await browser.close();}};
 const shot=async(page,name)=>{if(engine==='chromium'&&process.env.SPILL_REVIEW_SHOTS){await mkdir(process.env.SPILL_REVIEW_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.SPILL_REVIEW_SHOTS,`${name}.png`),fullPage:true});}};
 test(`announcement creation chooses destination and preserves mixed-list indices (${engine})`,{skip:skipUnless(engine),timeout:60000},()=>run(async({page,hooks,log,errors})=>{
 const ann=(id,where)=>({id,on:true,style:'banner',where,when:'always',look:'plain',title:`Fictional ${id}`,body:'Fictional announcement',link:null});
 hooks['ops.announcements']=()=>({json:{ok:true,list:[ann('website','site'),ann('portal','portal'),ann('shared','both')],version:1,onBreak:false,saved:true}});
 await page.goto(`${site.origin}/portal/#/ops/announcements`);const annSec=page.locator('.ann-editor');await annSec.waitFor();assert.equal(await annSec.evaluate(el=>el.tagName),'SECTION');await page.locator('.ann-destination').first().waitFor();
 assert.equal(await page.locator('[data-destination=portal] .ann-card').count(),2);assert.equal(await page.locator('[data-destination=site] .ann-card').count(),2);
 await shot(page,'announcements');
 for(const where of ['portal','site']){
  await page.getByRole('button',{name:word('ops.ann.add'),exact:true}).click();
  await page.getByRole('button',{name:word(`ops.ann.create.${where}`),exact:true}).click();
  const dialog=page.locator('.ann-edit-dialog[open]');await dialog.waitFor();assert.equal(await dialog.locator('#ann-where').inputValue(),where);
  assert.equal(await dialog.locator('#ann-who').isEnabled(),where==='portal');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 }
 const portal=page.locator('[data-destination=portal] .ann-card').filter({hasText:'Fictional portal'});
 await portal.getByRole('button',{name:word('ops.ann.edit'),exact:true}).click();
 assert.equal(await page.locator('#ann-title').inputValue(),'Fictional portal');await page.keyboard.press('Escape');
 assert.equal(log.filter(x=>x.action==='ops.announcements.save').length,0);assert.deepEqual(errors,[]);
 }));
 test(`health help, merged testing, folded sign-ins and one-line bug controls (${engine})`,{skip:skipUnless(engine),timeout:60000},()=>run(async({page,log,errors})=>{
 await page.goto(`${site.origin}/portal/#/ops/health`);await page.locator('.health-info').first().waitFor();
 const info=page.locator('.health-info').nth(2);await info.click();
 await page.getByRole('dialog').waitFor();assert.match(await page.getByRole('dialog').textContent(),/SPILL_SCHEDULER_ENABLED/);
 await shot(page,'health-help');await page.keyboard.press('Escape');assert.equal(await info.evaluate(el=>el===document.activeElement),true);
 await page.goto(`${site.origin}/portal/#/ops/test-accounts`);await page.getByRole('button',{name:'Turn Development Mode On',exact:true}).waitFor();
 assert.match(page.url(),/#\/ops\/testing/);
 assert.ok(await page.getByText(word('ops.tab.testAccounts'),{exact:true}).count());
 await page.goto(`${site.origin}/portal/#/ops/signins`);const fold=page.locator('.signins-never');await fold.waitFor();assert.equal(await fold.getAttribute('open'),null);await shot(page,'signins');
 await page.goto(`${site.origin}/portal/#/ops/bugs`);await page.locator('.bug-toolbar').waitFor();
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:900});
  const boxes=await page.locator('.bug-filter .segmented-btn').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().top));
  assert.equal(new Set(boxes).size,1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }
 await shot(page,'bug-reports-phone');assert.equal(log.filter(x=>['testing.set','ops.testAccounts.switch','ops.testAccounts.password'].includes(x.action)).length,0);assert.deepEqual(errors,[]);
 }));
 test(`common settings retain a retryable opener and choices across conflict review (${engine})`,{skip:skipUnless(engine),timeout:60000},()=>run(async({page,hooks,errors})=>{
 await page.goto(`${site.origin}/portal/#/ops/settings`);const opener=page.locator('[aria-describedby=wz-card-intake]');await opener.waitFor();
 hooks['ops.settings']=()=>({json:{ok:false,code:'server.error'}});await opener.click();
 const pop=page.locator('dialog.error-dialog[open]');await pop.waitFor();assert.equal(await opener.isEnabled(),true);
 await pop.getByRole('button',{name:/got it/i}).click();await pop.waitFor({state:'detached'});
 delete hooks['ops.settings'];await opener.click();let dialog=page.locator('dialog.wizard[open]');await dialog.waitFor();dialog=page.locator(`#${await dialog.getAttribute('id')}`);
 assert.equal(await dialog.locator('input[name=wz-intake]').count(),3);await dialog.locator('input[name=wz-intake][value=break]').check();await dialog.locator('#wz-intake-until').fill('2099-11-20');
 const next=()=>dialog.getByRole('button',{name:'Next',exact:true}).click();await next();await dialog.locator('.wizard-diff').waitFor();await shot(page,'intake-review');
 hooks['ops.settings.apply']=()=>({json:{ok:false,code:'version.conflict'}});await dialog.getByRole('button',{name:word('portal.wizard.save'),exact:true}).click();await dialog.getByRole('button',{name:'Review Latest Settings',exact:true}).click();
 await dialog.waitFor({state:'detached'});dialog=page.locator('dialog.wizard[open]');await dialog.waitFor();assert.equal(await dialog.locator('input[value=break]').isChecked(),true);assert.equal(await dialog.locator('#wz-intake-until').inputValue(),'2099-11-20');
 await page.waitForFunction(()=>document.querySelector('dialog.wizard[open]')?.contains(document.activeElement));assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true);await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});assert.equal(await opener.evaluate(el=>el===document.activeElement),true);assert.deepEqual(errors,[]);
 }));
 test(`file wizards block unfinished reads and ignore an older file result (${engine})`,{skip:skipUnless(engine),timeout:60000},()=>run(async({page})=>{
 await page.goto(`${site.origin}/portal/#/ops/settings`);await page.locator('[aria-describedby=wz-card-intake]').waitFor();
 for(const [module,exported] of [['roster','rosterButton'],['alumni','alumniButton'],['form-upload','formsButton'],['application-import','importedSection']]){
  await page.evaluate(async({module,exported})=>{window.fileReads=[];File.prototype.text=function(){return new Promise(resolve=>window.fileReads.push({name:this.name,resolve}));};
   const m=await import(`/assets/js/portal/${module}.js`);const ctx={can:()=>true,me:{testing:false},navigate:()=>{}};
   const control=await m[exported](ctx,()=>{});document.querySelector('#main').append(control);control.querySelector('button')?.click();if(control.tagName==='BUTTON')control.click();
  },{module,exported});
  const dialog=page.locator('dialog.wizard[open]');await dialog.waitFor();const input=dialog.locator('input[type=file]');
  await input.setInputFiles({name:'first.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Email\nFirst,first@example.org')});await page.waitForFunction(()=>window.fileReads.length===1);
  await dialog.getByRole('button',{name:'Next',exact:true}).click();await dialog.getByText(word('portal.wizard.fileLoading'),{exact:true}).waitFor();
  await input.setInputFiles({name:'second.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Email\nSecond,second@example.org')});await page.waitForFunction(()=>window.fileReads.length===2);
  await page.evaluate(()=>window.fileReads[1].resolve('Name,Email\nSecond,second@example.org'));await dialog.locator('textarea').filter({visible:true}).first().waitFor();
  await page.waitForFunction(()=>document.querySelector('dialog.wizard[open] textarea').value.includes('Second'));
  await page.evaluate(()=>window.fileReads[0].resolve('Name,Email\nFirst,first@example.org'));await page.evaluate(()=>new Promise(requestAnimationFrame));assert.match(await dialog.locator('textarea').first().inputValue(),/Second/);
  await page.keyboard.press('Escape');await page.getByRole('button',{name:word('portal.discard.confirm'),exact:true}).click();await dialog.waitFor({state:'detached'});
 }
 }));
}
