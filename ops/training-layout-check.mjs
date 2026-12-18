/* Fixture-only view of the complete selected layout, including current approval/mode prerequisites. */
export async function trainingLayout(page) {
  await page.route("**/api/public/bundle",async route=>{
    const response=await route.fetch(),bundle=await response.json();bundle.applications={open:true};
    await route.fulfill({response,json:bundle});
  });
  await page.route("**/api/public/training",route=>route.fulfill({json:{ok:true,fictional:true,events:[{
    id:"00000000-0000-4000-8000-000000009018",name:"Fictional Student Supporter Training",date:"2099-11-16",start:"17:30",end:"18:30",location:"Fictional room",description:"A fictional training for the local preview.",full:false,
  }]}}));
  await page.route("**/api/public/recruitment",route=>route.fulfill({json:{ok:true,enabled:true,groupsEnabled:true,signupReady:true,captchaSiteKey:"1x00000000000000000000AA",contactConfig:{training:true,followup:true,summary:true,summaryDays:7}}}));
  await page.reload();await page.locator(".training-more .btn-quiet").waitFor();await page.locator(".recruit-paths.has-pair").waitFor();
}
