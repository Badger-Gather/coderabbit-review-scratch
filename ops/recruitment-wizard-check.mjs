/* Read-only audit navigation: reach each recruitment wizard step without its final commit.
 * The "reason" stages stop at each wizard's final step. The wizards once ended with a step
 * asking why, and that step is what the stage was named for; it was removed with the rest of
 * the why-recording prompts, so nothing follows the final step any more. The button there is
 * the save itself (each wizard names it for what it saves), which the audit never presses. */
import { FIELD_BY_KEY } from "../site/shared/registry.mjs";
const text=key=>FIELD_BY_KEY[key].default;
export async function recruitmentWizard(page,flow,stage) {
  const existing=page.locator("dialog.wizard[open]");
  if(await existing.count()){await page.keyboard.press("Escape");await existing.waitFor({state:"detached"});}
  const key=flow==="contact"?"member.recruit.contactConfig":flow==="availability"?"ops.recruit.availability":"member.recruit.review";
  await page.getByRole("button",{name:text(key),exact:true}).click();
  const dialog=page.locator("dialog.wizard[open]");await dialog.waitFor();
  const next=()=>dialog.getByRole("button",{name:text("portal.wizard.next"),exact:true}).click();
  if(stage==="current")return;
  if(flow==="approval") {if(stage==="templates")return;await next();return;}
  if(flow==="availability") {
    const groups=dialog.getByLabel(text("member.recruit.groups"),{exact:true});await groups.setChecked(!await groups.isChecked());
    await next();return;
  }
  await dialog.getByLabel(text("panel.recruit.mode.summary"),{exact:true}).check();
  if(stage==="options")return;
  await next();if(stage==="cadence")return;
  await dialog.locator("#recruit-summary-days").fill("7");await next();
}
