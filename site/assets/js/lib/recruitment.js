import { h, openDialog, closeDialog } from "./dom.js";
import { t, md, errorText, errorTextRef } from "./content.js";
import { call } from "./api.js";
import { mountCaptcha } from "./captcha.js";
import { CONTACT_MODES } from "/shared/recruitment.mjs";
import { errorPopup } from "./error-popup.js";

const dialogs = new Map();
let unsubscribePanel = null;
const copy = (tag,key,attrs={}) => h(tag,{...attrs,"data-copy":key},t(key));

function requestDialog(kind,siteKey,opener,state={}) {
  let d=dialogs.get(kind);
  if(d) { d.update(siteKey,opener,state); if(!d.open) openDialog(d,opener); return; }
  const group=kind === "group", key=group?"panel.recruit.groupTitle":"panel.recruit.title";
  const heading=copy("h2",key,{id:`recruit-${kind}-title`});
  const close=copy("button","panel.close",{type:"button",class:"btn btn-quiet"});
  const field=(name,type,label,required=false)=>{
    const id=`recruit-${kind}-${name}`;
    const input=h(type === "textarea"?"textarea":"input",{id,name,...(type === "textarea"?{rows:5}:{type}),required,
      maxlength:name === "message"?3000:name === "email"?254:200,...(name==="email"?{autocomplete:"email"}:name==="name"?{autocomplete:"name"}:{})});
    return {input,el:h("div",{class:"field"},copy("label",label,{for:id}),input)};
  };
  const name=field("name","text","panel.recruit.name",group), email=field("email","email","panel.recruit.email",true);
  const message=field("message","textarea","panel.recruit.message",group);
  const organization=group?field("organization","text","panel.recruit.organization",true):null;
  const purpose=group?h("select",{id:"recruit-purpose",required:true},...["skills","program","both"].map(k=>copy("option",`panel.recruit.${k}`,{value:k}))):null;
  const subscribe=h("input",{type:"checkbox",id:"recruit-subscribe",disabled:!state.signupReady});
  const choices=new Map(CONTACT_MODES.map(mode=>[mode,h("input",{type:"checkbox",id:`recruit-mode-${mode}`,value:mode})]));
  const modeFields=h("fieldset",{class:"recruit-contact-modes"},copy("legend","panel.recruit.modes"),
    ...CONTACT_MODES.map(mode=>h("label",{class:"check",for:`recruit-mode-${mode}`},choices.get(mode),copy("span",`panel.recruit.mode.${mode}`))));
  const syncChoices=()=>{
    const config=state.contactConfig || {};
    for(const [mode,input]of choices){input.closest("label").hidden=!config[mode];input.disabled=!state.signupReady||!config[mode]||!subscribe.checked;}
    modeFields.hidden=group || !CONTACT_MODES.some(mode=>config[mode]);
    subscribe.disabled=!state.signupReady || modeFields.hidden;
    if(subscribe.disabled)subscribe.checked=false;
  };
  subscribe.addEventListener("change",syncChoices);syncChoices();
  const box=h("div",{class:"captcha-box"}),out=h("div",{"aria-live":"polite"});
  const submit=copy("button","panel.recruit.submit",{type:"submit",class:"btn btn-accent"});
  let token="";
  let captcha=mountCaptcha(box,siteKey,tok=>{token=tok;},{id:`recruit-${kind}-captcha`}),lastOpener=opener;
  const commandId=crypto.randomUUID();
  const form=h("form",{},name.el,email.el,organization?.el,
    group?h("div",{class:"field"},copy("label","panel.recruit.purpose",{for:"recruit-purpose"}),purpose):null,
    message.el,!group?h("label",{class:"check",for:"recruit-subscribe"},subscribe,copy("span","panel.recruit.subscribe")):null,
    !group?modeFields:null,
    h("div",{class:"small muted","data-md":"panel.recruit.privacy",html:md("panel.recruit.privacy")}),box,submit,out);
  d=h("dialog",{class:"recruit-dialog","aria-labelledby":heading.id},h("div",{class:"dialog-head"},heading,close),h("div",{class:"dialog-body"},form));
  d.update=(key,button,nextState)=>{
    lastOpener=button;state=nextState;syncChoices();
    if(key&&key!==siteKey&&form.contains(box)) {
      siteKey=key;box.replaceChildren();token="";
      captcha=mountCaptcha(box,key,tok=>{token=tok;},{id:`recruit-${kind}-captcha`});
    }
  };
  d.setOpener=button=>{lastOpener=button;};
  d.redraw=()=>{
    for(const el of d.querySelectorAll("[data-copy]"))el.textContent=t(el.dataset.copy);
    for(const el of d.querySelectorAll("[data-md]"))el.innerHTML=md(el.dataset.md);
    for(const el of d.querySelectorAll("[data-error-code]"))el.textContent=errorText(el.dataset.errorCode);
  };
  d.addEventListener("close",()=>{
    const target=lastOpener?.isConnected?lastOpener:document.getElementById("info-title");
    if(target){if(target.id==="info-title")target.setAttribute("tabindex","-1");target.focus();}
  });
  close.addEventListener("click",()=>closeDialog(d));
  d.addEventListener("click",e=>{if(e.target===d)closeDialog(d);});
  form.addEventListener("submit",async e=>{
    e.preventDefault(); if(document.body.classList.contains("edit-on")||new URLSearchParams(location.search).has("edit"))return;
    submit.disabled=true;submit.setAttribute("aria-busy","true");
    try {
      await call(group?"recruitment.group":"recruitment.submit",{name:name.input.value,email:email.input.value,message:message.input.value,
        organization:organization?.input.value || "",purpose:purpose?.value || "",subscribe:!group&&subscribe.checked,contactModes:!group&&subscribe.checked?[...choices].filter(([,input])=>input.checked&&!input.disabled).map(([mode])=>mode):[],captchaToken:token,commandId});
      form.replaceChildren(copy("p","panel.recruit.done",{class:"alert alert-success",role:"status",tabindex:"-1"}));
      form.firstChild.focus();
    } catch(err) {captcha.reset();errorPopup(errorTextRef(err));submit.disabled=false;}
    finally{submit.removeAttribute("aria-busy");}
  });
  dialogs.set(kind,d);document.body.appendChild(d);openDialog(d,opener);
}

/* Editors can open either form while its public switch is off; editor mode never submits it. */
export function recruitmentStates() {
  return [["question","panel.recruit.title"],["group","panel.recruit.groupTitle"]].map(([kind,labelKey])=>({
    id:`recruitment-${kind}`,labelKey,show:async()=>{
      const state=await fetch("/api/public/recruitment").then(r=>r.json()).catch(()=>({}));
      for(const [other,d]of dialogs)if(other!==kind&&d.open)closeDialog(d);
      requestDialog(kind,state.captchaSiteKey||"",document.getElementById("edit-state"),{...state,signupReady:true,contactConfig:{training:true,followup:true,summary:true}});
    },
  }));
}

export async function mountRecruitment(body,{training=null}={}) {
  const holder=h("div",{class:"recruit-options"});body.appendChild(holder);
  // A public-content redraw replaces the buttons while an open dialog and its unsent answers survive.
  for(const d of dialogs.values())d.setOpener(null);
  const params=new URLSearchParams(location.hash.slice(1)), token=params.get("unsubscribe");
  if(token&&!unsubscribePanel) {
    history.replaceState(null,"",location.pathname+location.search);
    const button=copy("button","panel.recruit.unsubscribe",{type:"button",class:"btn btn-secondary"});
    const result=h("div",{"aria-live":"polite"});
    const section=h("section",{class:"panel-callout"},copy("h2","panel.recruit.unsubscribeTitle"),button,result);
    unsubscribePanel=section;
    button.addEventListener("click",async()=>{
      button.disabled=true;button.setAttribute("aria-busy","true");
      try {await call("recruitment.unsubscribe",{token});result.replaceChildren(copy("p","panel.recruit.unsubscribed",{role:"status"}));}
      catch(err){button.disabled=false;result.replaceChildren(h("p",{role:"alert"},errorText(err.code)));}
      finally{button.removeAttribute("aria-busy");}
    });
  }
  if(unsubscribePanel)holder.appendChild(unsubscribePanel);
  let state;
  try {state=await fetch("/api/public/recruitment").then(r=>r.json());if(!state.ok)return;}
  catch{return;}
  if(!holder.isConnected)return;
  const paths=h("div",{class:"recruit-paths"});
  if(state.enabled) {
    const open=copy("button","panel.recruit.open",{type:"button",class:"btn btn-secondary","aria-haspopup":"dialog"});
    dialogs.get("question")?.update(state.captchaSiteKey,open,state);
    open.addEventListener("click",()=>requestDialog("question",state.captchaSiteKey,open,state));
    paths.appendChild(h("section",{class:"panel-callout"},copy("h2","panel.recruit.title"),copy("p","panel.recruit.intro"),open));
  }
  if(state.enabled && state.signupReady && CONTACT_MODES.some(mode=>state.contactConfig?.[mode]) && training) {
    training.then(loaded=>{
    if(loaded?.events.length===1 && loaded.list.isConnected && holder.isConnected) {
      const open=copy("button","panel.recruit.moreDatesOpen",{type:"button",class:"btn btn-quiet","aria-haspopup":"dialog"});
      open.addEventListener("click",()=>requestDialog("question",state.captchaSiteKey,open,state));
      loaded.list.appendChild(h("li",{class:"training-card training-more"},copy("h3","panel.recruit.moreDatesTitle"),copy("p","panel.recruit.moreDates"),open));
    }
    });
  }
  if(!holder.isConnected)return;
  if(state.groupsEnabled) {
    const open=copy("button","panel.recruit.groupOpen",{type:"button",class:"btn btn-secondary","aria-haspopup":"dialog"});
    dialogs.get("group")?.update(state.captchaSiteKey,open,state);
    open.addEventListener("click",()=>requestDialog("group",state.captchaSiteKey,open,state));
    paths.appendChild(h("section",{class:"panel-callout recruit-group"},copy("h2","panel.recruit.groupTitle"),h("div",{"data-md":"panel.recruit.groupIntro",html:md("panel.recruit.groupIntro")}),open));
  }
  if(paths.childElementCount) {
    paths.classList.toggle("has-pair",paths.childElementCount===2);
    holder.appendChild(paths);
  }
}
