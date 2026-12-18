/* Operations relocation retains role entry points and one configuration editor; fictional data only. */
import {test,before,after} from "node:test";
import assert from "node:assert/strict";
import {freshDatabase,closeAdmin,loadApp,seed,seedMasterAccount, sessionFor,api,setSettingRaw,cookieValue} from "./helpers.mjs";
import {playwright,skipUnless,serveSite,signedInPage,rewritten} from "./browser-site.mjs";
let db,site,member,director,master;
before(async()=>{
  db=await freshDatabase();
  Object.assign(process.env,{SPILL_TESTING_ALLOWED:"1",SPILL_MASTER_ADMINS:"fictional.operations@example.org"});
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const {handle}=await loadApp();await seed();
  await seedMasterAccount("fictional.operations@example.org", "fictional-operations-start");
  member=await sessionFor("morgan.lee@example.org");director=await sessionFor("priya.natarajan@example.org");
  const r=await api("auth.master",{user:"fictional.operations@example.org",password:"fictional-operations-start"});assert.equal(r.ok,true);
  master=cookieValue(r.setCookies,"__Host-spill_staff");site=await serveSite(handle);
});
after(async()=>{await site?.close();await db?.close();await closeAdmin();});
for(const engine of ["chromium","webkit"]) {
  const run=async(cookie,fn)=>{const browser=await playwright[engine].launch();try{
    const s=await signedInPage(browser,cookie,{width:390,height:844});
    s.hooks["/api/public/bundle"]=({fetch})=>rewritten(fetch,j=>{j.announcements=[];});
    await fn(s);await s.context.unrouteAll({behavior:"ignoreErrors"});
  }finally{await browser.close();}};
  test(`recruitment-only and approval-only operators retain Operations entry (${engine})`,{skip:skipUnless(engine),timeout:60000},async()=>{
    // The manage-only operator: the Membership Coordinator stripped to recruitment.manage.
    // (She holds approval too since the grants ruling, 65c2ec79, 6 December 2026, and the
    // technical area besides, so the one-cap removal this test began with no longer isolates
    // the recruitment entry it proves.)
    const meMember=await api("me",{},{cookie:member});
    await setSettingRaw("roles.permissions",{membership_coordinator:{remove:meMember.caps.filter(x=>!["portal.access","recruitment.manage"].includes(x))}});
    try{await run(member,async({page,errors})=>{
      await page.goto(`${site.origin}/portal/#/ops`);
      await page.getByRole("button",{name:"Contact Options",exact:true}).waitFor();
      assert.equal((await api("ops.settings",{},{cookie:member})).status,403);
      assert.equal(await page.getByRole("button",{name:"Review Automatic Emails",exact:true}).count(),0);
      assert.deepEqual(errors,[]);
    });}finally{await setSettingRaw("roles.permissions",{});}
    const me=await api("me",{},{cookie:director});
    await setSettingRaw("roles.permissions",{associate_director:{remove:me.caps.filter(x=>!["portal.access","recruitment.approve"].includes(x))}});
    try{await run(director,async({page,errors})=>{
      await page.goto(`${site.origin}/portal/#/ops`);
      await page.getByRole("button",{name:"Review Automatic Emails",exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Contact Options",exact:true}).count(),0);
      assert.equal(await page.getByRole("link",{name:"Open Recruitment Requests and Subscribers",exact:true}).count(),0);
      assert.deepEqual(errors,[]);
    });}finally{await setSettingRaw("roles.permissions",{});}
  });
  test(`announcements and the legacy Testing address use the single Operations editors (${engine})`,{skip:skipUnless(engine),timeout:60000},()=>run(master,async({page,log,errors})=>{
    await page.goto(`${site.origin}/portal/#/announcements`);
    await page.getByRole("link",{name:"Manage Announcements in Operations",exact:true}).click();
    await page.locator(".ann-editor").waitFor();assert.match(page.url(),/#\/ops\/announcements/);
    await page.goto(`${site.origin}/portal/#/testing`);
    await page.getByRole("button",{name:"Turn Development Mode On",exact:true}).waitFor();
    assert.match(page.url(),/#\/ops\/testing/);
    assert.equal(log.filter(x=>["testing.set","testing.load","testing.copies","ops.announcements.save"].includes(x.action)).length,0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
  }));
}
