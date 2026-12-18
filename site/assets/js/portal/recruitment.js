import { CONTACT_MODES } from "/shared/recruitment.mjs";
import { call } from "../lib/api.js";
import { h,t,section,table,showError } from "./ui.js";
import { previewSend,withHold } from "./mail-preview.js";
import { callBulkSend } from "./stepup.js";

// Unsent text survives this screen's action redraws only in memory, within the same person and testing realm.
let composition=null;

export async function recruitmentView(ctx) {
  const r=await call("member.recruitment"), out=h("div",{"aria-live":"polite"});
  const owner=`${ctx.me.person.id}:${r.isTest===true}`;
  if(composition?.owner!==owner)composition={owner,subject:"",message:"",contactMode:""};
  const draft=composition;
  const reload=()=>ctx.navigate(`/membership?tab=recruitment&r=${Date.now()}`);
  let pending=false;
  const run=async(fn,{button=null,refresh=true,onError=null,after=null}={})=>{
    if(pending)return false;
    pending=true;
    const hadFocus=document.activeElement===button;
    if(button){button.disabled=true;button.setAttribute("aria-busy","true");}
    // `after`: the action redraws only what it changed, in place (the workflow review,
    // 3 December 2026), instead of the whole Membership page.
    try {out.replaceChildren();const changed=await fn();if(changed!==false){if(after)await after(changed);else if(refresh)reload();}return true;}
    catch(e){if(!onError?.(e))showError(e,out);return false;}
    finally {
      pending=false;
      if(button?.isConnected){
        button.disabled=false;button.removeAttribute("aria-busy");
        if(hadFocus&&document.activeElement===document.body)button.focus();
      }
    }
  };
  const paged=(data,list,render)=>{
    const rows=[...data[list]],content=h("div",{},render(rows));
    const region=h("div",{},content);
    let next=data.pages?.[list]?.next;
    if(next) {
      const more=h("button",{type:"button",class:"btn btn-secondary"},t("member.recruit.more"));
      more.addEventListener("click",()=>{
        if(!next)return;
        run(async()=>{
          const page=await call("member.recruitment.page",{list,after:next});
          const ids=new Set(rows.map(x=>x.id));
          rows.push(...page.items.filter(x=>!ids.has(x.id)));next=page.next;
          content.replaceChildren(render(rows));
          if(!next){more.hidden=true;}
        },{button:more,refresh:false});
      });
      region.appendChild(h("div",{class:"btn-row"},more));
    }
    return region;
  };
  const preferenceText=x=>(x.contact_modes||[]).map(mode=>t(`panel.recruit.mode.${mode}`)).concat(x.legacy_consent?[t("member.recruit.mode.legacy")]:[]).join(" · ");
  const requests=paged(r,"requests",rows=>table([
    {label:t("member.recruit.kind"),sort:x=>t(x.kind==="group"?"member.recruit.group":"member.recruit.question"),cell:x=>t(x.kind==="group"?"member.recruit.group":"member.recruit.question")},
    {label:t("member.recruit.contact"),sort:x=>[x.name,x.email,x.organization].filter(Boolean).join(" "),cell:x=>h("span",{"data-data":""},[x.name,x.email,x.organization].filter(Boolean).join(" · "))},
    {label:t("member.recruit.message"),cell:x=>h("div",{"data-data":""},x.purpose?h("p",{},t(`panel.recruit.${x.purpose}`)):null,h("p",{},x.message))},
    {label:t("member.recruit.modes"),sort:preferenceText,cell:preferenceText},
    {label:t("member.recruit.status"),sort:x=>x.status,cell:x=>{
      if(x.status==="done")return t("member.recruit.done");
      const button=h("button",{type:"button",class:"btn btn-secondary btn-small"},t("member.recruit.handle"));
      button.addEventListener("click",()=>run(()=>call("member.recruitment.handled",{id:x.id,expectedVersion:x.version}),{button,after:()=>{x.status="done";button.replaceWith(h("span",{},t("member.recruit.done")));}}));
      return button;
    }},
  ],rows,{empty:t("member.recruit.empty")}));
  const subscribers=paged(r,"subscribers",rows=>table([
    {label:t("member.recruit.contact"),sort:x=>[x.name,x.email].filter(Boolean).join(" "),cell:x=>h("span",{"data-data":""},[x.name,x.email].filter(Boolean).join(" · "))},
    {label:t("member.recruit.modes"),sort:preferenceText,cell:preferenceText},
    {label:t("member.recruit.status"),sort:x=>t(x.active?"member.recruit.active":"member.recruit.unsubscribed"),cell:x=>t(x.active?"member.recruit.active":"member.recruit.unsubscribed")},
  ],rows,{empty:t("member.recruit.empty")}));
  const subject=h("input",{type:"text",id:"recruit-subject",maxlength:160,required:true}),message=h("textarea",{id:"recruit-message",rows:6,maxlength:5000,required:true});
  const audience=h("select",{id:"recruit-audience",required:true},h("option",{value:""},t("member.recruit.chooseAudience")),
    ...[...CONTACT_MODES,"legacy"].map(mode=>h("option",{value:mode},t(mode==="legacy"?"member.recruit.mode.legacy":`panel.recruit.mode.${mode}`))));
  audience.value=draft.contactMode;audience.addEventListener("change",()=>{draft.contactMode=audience.value;});
  subject.value=draft.subject;message.value=draft.message;
  subject.addEventListener("input",()=>{draft.subject=subject.value;});
  message.addEventListener("input",()=>{draft.message=message.value;});
  const save=h("button",{type:"submit",class:"btn btn-primary"},t("member.recruit.saveDraft"));
  const form=h("form",{},h("div",{class:"field"},h("label",{for:audience.id},t("member.recruit.audience")),audience),h("div",{class:"field"},h("label",{for:subject.id},t("member.recruit.subject")),subject),
    h("div",{class:"field"},h("label",{for:message.id},t("member.recruit.message")),message),
    h("div",{class:"btn-row btn-row-end"},save));
  form.addEventListener("submit",e=>{
    e.preventDefault();const saved={subject:subject.value,message:message.value,contactMode:audience.value};
    run(async()=>{
      await call("member.recruitment.draft",saved);
      if(draft.subject===saved.subject&&draft.message===saved.message&&draft.contactMode===saved.contactMode){draft.subject="";draft.message="";draft.contactMode="";}
    },{button:save,after:async()=>{
      // The saved draft joins the campaigns below; only that list is drawn again.
      if(!draft.subject&&!draft.message&&!draft.contactMode){subject.value="";message.value="";audience.value="";}
      drawCampaigns(await call("member.recruitment"));
    }});
  });
  const campaign=c=>{
    const box=h("section",{class:"card"},h("h3",{"data-data":""},c.subject),h("p",{"data-data":""},c.message),h("p",{},t(c.contact_mode==="legacy"?"member.recruit.mode.legacy":`panel.recruit.mode.${c.contact_mode}`)));
    if(c.status==="draft"&&ctx.can("recruitment.approve")) {
      const send=h("button",{type:"button",class:"btn btn-secondary"},t("member.recruit.previewSend"));
      send.addEventListener("click",()=>run(async()=>{
        const payload={id:c.id},go=await previewSend("member.recruitment.send",payload,{btn:send,hold:true});
        if(!go)return false;
        await callBulkSend("member.recruitment.send",withHold(go,payload),send);
      },{button:send,after:()=>{c.status="queued";send.replaceWith(h("p",{},t("member.recruit.queued")));}}));box.appendChild(h("div",{class:"btn-row btn-row-end"},send));
    } else box.appendChild(h("p",{},t(c.status==="queued"?"member.recruit.queued":"member.recruit.awaitingDirector")));
    return box;
  };
  const campaignsRegion=h("div",{});
  const drawCampaigns=(data)=>campaignsRegion.replaceChildren(paged(data,"campaigns",rows=>h("div",{class:"stack"},rows.map(campaign))));
  drawCampaigns(r);
  return [out,section(t("member.recruit.settings"),h("a",{class:"btn btn-secondary",href:"#/ops/recruitment"},t("ops.recruit.settingsLink"))),
    section(t("member.recruit.requests"),requests),section(t("member.recruit.subscribers"),subscribers),
    section(t("member.recruit.custom"),h("p",{class:"help"},t("member.recruit.customHelp")),form,campaignsRegion)];
}
