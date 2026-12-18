import { tx } from "../lib/db.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import { setSetting } from "../lib/settings.mjs";
import { SpillError } from "../lib/errors.mjs";
import * as recruitment from "../lib/domain/recruitment.mjs";
import { refuseIfBackup } from "../lib/sessions.mjs";

const submit=(kind)=>({ auth:"public",tx:false,captcha:true,rate:["apply.ip","apply.ip.day","apply.global"],
  async run({db,body,ip,passedCheck}) {
    const c=recruitment.checkRequest(body,kind);
    if(c.errors.length) throw new SpillError("form.invalid","check answers",{extra:{errors:c.errors}});
    const s=await recruitment.state(db);
    if(!(kind === "group" ? s.groupsEnabled : s.enabled)) throw new SpillError("recruitment.closed","form closed");
    const testing=await testingOn(db);
    await verifyCaptcha(body.captchaToken,ip); await passedCheck();
    return tx(t=>recruitment.submit(t,c,testing));
  }
});
export const recruitmentActions={
  "recruitment.submit":submit("question"),
  "recruitment.group":submit("group"),
  "recruitment.unsubscribe":{auth:"public",rate:["recipient.exchange.ip"],async run({db,body}) {return recruitment.unsubscribe(db,body.token);}},
  "member.recruitment":{auth:"staff",perm:"recruitment.manage",write:false,async run({db}) {return recruitment.view(db);}},
  "ops.recruitment":{auth:"staff",perm:["recruitment.manage","recruitment.approve"],write:false,
    async run({db}) {return recruitment.configuration(db);}},
  "ops.recruitment.save":{auth:"staff",perm:"recruitment.manage",
    async run({db,body,principal}) {return recruitment.saveConfiguration(db,body,principal.personId);}},
  "ops.recruitment.approve":{auth:"staff",perm:"recruitment.approve",async run({db,body,principal}) {
    await recruitment.checkConfiguration(db,body.versions);
    return recruitment.approveAutomation(db,{...body,expectedVersion:body.versions["recruitment.automation_approval"]},principal.personId);
  }},
  "member.recruitment.page":{auth:"staff",perm:"recruitment.manage",write:false,async run({db,body}) {return recruitment.page(db,body);}},
  "member.recruitment.setting":{auth:"staff",perm:"recruitment.manage",async run({db,body,principal}) {
    if(!["recruitment.enabled","recruitment.groups_enabled","recruitment.contact_config"].includes(body.key)) throw new SpillError("request.invalid","setting refused");
    return {version:await setSetting(db,body.key,body.value,{actorId:principal.personId,expectedVersion:body.expectedVersion})};
  }},
  "member.recruitment.handled":{auth:"staff",perm:"recruitment.manage",async run({db,body,principal}) {return recruitment.markHandled(db,body,principal.personId);}},
  "member.recruitment.approve":{auth:"staff",perm:"recruitment.approve",async run({db,body,principal}) {return recruitment.approveAutomation(db,body,principal.personId);}},
  "member.recruitment.draft":{auth:"staff",perm:"recruitment.manage",async run({db,body,principal}) {return recruitment.draftCampaign(db,body,principal.personId);}},
  "member.recruitment.send":{auth:"staff",perm:"recruitment.approve",previewMail:true,holdMail:true,bulkSend:true,async run({db,body,principal,session}) {
    refuseIfBackup(session);
    if(body.preview !== true && !/^[a-f0-9]{16}$/.test(String(body.previewHash || ""))) throw new SpillError("mail.preview_changed","preview required");
    return recruitment.sendCampaign(db,body,principal.personId);
  }},
};
