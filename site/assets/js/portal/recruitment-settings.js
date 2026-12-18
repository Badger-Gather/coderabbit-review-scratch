/* Recruitment configuration has one Operations home. Wizards keep drafts in their dialog only;
 * management never grants approval, and a reviewed version is checked again in the server transaction. */
import { CONTACT_MODES, SUMMARY_INTERVAL_MAX, validateContactConfig } from "/shared/recruitment.mjs";
import { call } from "../lib/api.js";
import { errorText } from "../lib/content.js";
import { h, t, section, field, showError, closeDialog, openDialog, landOnSetting } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { openWizard, changeTable } from "./wizard.js";
import { emailsView } from "./mail-preview.js";

const yes = value => t(value ? "ops.wiz.on" : "ops.wiz.off");
const versions = r => Object.fromEntries(["recruitment.automation_approval","recruitment.contact_config","recruitment.enabled","recruitment.groups_enabled"]
  .map(key=>[key,Number(r.settings.find(x=>x.key===key)?.version || 0)]));
/* One option's explanation, on the Operations health pattern (ops.js): an info icon beside the
 * value opens a small dialog that says what the option means, in the editor's own words. */
const infoButton = (labelKey, infoKey) => {
  const button = h("button", { type: "button", class: "icon-btn recruit-info", "aria-label": t("ops.recruit.info", { name: t(labelKey) }), html: iconSvg("info", { size: 20 }) });
  button.addEventListener("click", () => {
    const close = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.close"));
    const titleId = `recruit-${infoKey.replace(/[^a-z0-9]+/gi, "-")}`;
    const dialog = h("dialog", { class: "dialog", "aria-labelledby": titleId },
      h("div", { class: "dialog-head" }, h("h2", { id: titleId }, t(labelKey))),
      h("div", { class: "dialog-body stack" }, h("p", {}, t(infoKey)), h("div", { class: "btn-row btn-row-end" }, close)));
    close.addEventListener("click", () => closeDialog(dialog));
    dialog.addEventListener("close", () => dialog.remove());
    document.body.appendChild(dialog); openDialog(dialog, button);
  });
  return button;
};
/* The saved values carry their state in colour, one meaning each across the list: green is on or
 * approved, the muted badge is off, blue is a set number, and the pink badge is the one state
 * waiting on a person (automatic emails not approved). */
const stateBadge = on => h("span", { class: `badge ${on ? "badge-ok" : "badge-off"}` }, yes(on));
const row = (labelKey, value, infoKey) => [h("dt", {}, t(labelKey)),
  h("dd", {}, h("span", { class: "recruit-value" }, value, infoButton(labelKey, infoKey)))];
const current = r => h("dl",{class:"profile-list"},
  ...row("member.recruit.signup", stateBadge(r.enabled), "ops.recruit.info.signup"),
  ...row("member.recruit.groups", stateBadge(r.groupsEnabled), "ops.recruit.info.groups"),
  ...CONTACT_MODES.flatMap(mode => row(`panel.recruit.mode.${mode}`, stateBadge(r.contactConfig[mode]), `ops.recruit.info.mode.${mode}`)),
  ...row("member.recruit.summaryDays", h("span", { class: "badge badge-primary" }, String(r.contactConfig.summaryDays)), "ops.recruit.info.summaryDays"),
  ...row("ops.recruit.approvalState", h("span", { class: `badge ${r.automation.approved ? "badge-ok" : "badge-accent-soft"}` },
    t(r.automation.approved ? "member.recruit.approved" : "member.recruit.notApproved")), "ops.recruit.info.approval"));
const contactDiff = (before,after) => [...CONTACT_MODES.map(mode=>({label:t(`panel.recruit.mode.${mode}`),before:yes(before[mode]),after:yes(after[mode])})),
  {label:t("member.recruit.summaryDays"),before:String(before.summaryDays),after:String(after.summaryDays)}];
const availabilityDiff = (before,after) => [{label:t("member.recruit.signup"),before:yes(before.enabled),after:yes(after.enabled)},
  {label:t("member.recruit.groups"),before:yes(before.groupsEnabled),after:yes(after.groupsEnabled)}];
const changed = rows => rows.some(x=>x.before!==x.after);

export async function recruitmentSettings(ctx, params = new URLSearchParams()) {
  const r=await call("ops.recruitment"),out=h("div",{"aria-live":"polite"});
  const done=()=>ctx.navigate(`/ops/recruitment?r=${Date.now()}`);
  const more = (error, reopen, dialog) => {
    if(error?.code!=="version.conflict" && error?.body?.field!=="summaryDays")return null;
    const retry=h("button",{type:"button",class:"btn btn-secondary"},t("ops.recruit.reviewLatest"));
    const recoveryError=h("div",{"aria-live":"polite"});
    retry.addEventListener("click",async()=>{
      retry.disabled=true;recoveryError.replaceChildren();
      try{
        const latest=await call("ops.recruitment");
        if(!dialog?.isConnected||!dialog.open)return;
        closeDialog(dialog);reopen(latest);
      }catch(e){if(dialog?.isConnected&&dialog.open)showError(e,recoveryError);}
      finally{if(retry.isConnected&&dialog?.open)retry.disabled=false;}
    });
    return h("div",{},h("p",{},t("ops.recruit.conflictHelp")),retry,recoveryError);
  };
  function contactWizard(base,draft=base.contactConfig) {
    let dialog,inputs,days,problem;
    const clear=()=>{problem.hidden=true;problem.replaceChildren();days.removeAttribute("aria-invalid");days.removeAttribute("aria-describedby");};
    dialog=openWizard({title:() => t("member.recruit.contactConfig"),saveLabel:() => t("member.recruit.saveConfig"),done,
      steps:[
        {label:() => t("ops.recruit.chooseModes"),build:()=>{
          inputs=new Map(CONTACT_MODES.map(mode=>[mode,h("input",{type:"checkbox",checked:draft[mode]})]));
          return [h("h3",{},t("ops.recruit.chooseModes")),
            ...CONTACT_MODES.map(mode=>h("label",{class:"check"},inputs.get(mode),h("span",{},t(`panel.recruit.mode.${mode}`))))];
        },read:s=>{s.value={...draft,...Object.fromEntries([...inputs].map(([mode,input])=>[mode,input.checked]))};}},
        {label:() => t("ops.recruit.cadence"),build:s=>{
          days=h("input",{type:"number",id:"recruit-summary-days",min:0,max:SUMMARY_INTERVAL_MAX,step:1,inputmode:"numeric",value:s.value.summaryDays});
          problem=h("p",{id:"recruit-summary-days-err",class:"field-error",role:"alert",hidden:true});
          days.addEventListener("input",()=>{if(!validateContactConfig({...s.value,summaryDays:days.value===""?0:Number(days.value)}))clear();});
          return [h("h3",{},t("ops.recruit.cadence")),field(days.id,t("member.recruit.summaryDays"),days),problem,
            h("p",{class:"help"},t("member.recruit.summaryRule"))];
        },read:async s=>{
          clear();s.value.summaryDays=days.validity.badInput?NaN:days.value===""?0:Number(days.value);
          const bad=validateContactConfig(s.value);
          if(bad){problem.textContent=errorText(bad.code);problem.setAttribute("data-copy",`errors.${bad.code}`);problem.hidden=false;
            days.setAttribute("aria-invalid","true");days.setAttribute("aria-describedby",problem.id);return errorText(bad.code);}
          s.review=await call("ops.recruitment");
        }},
        {label:() => t("ops.recruit.review"),fresh:true,build:s=>[h("h3",{},t("ops.recruit.review")),
          changeTable(contactDiff(s.review.contactConfig,s.value)),h("p",{},t("ops.recruit.contactConsequences"))],
          read:s=>changed(contactDiff(s.review.contactConfig,s.value))?null:t("portal.wizard.noChange")},
      ],save:(s)=>call("ops.recruitment.save",{kind:"contact",value:s.value,versions:versions(s.review)}),
      explain:e=>more(e,latest=>contactWizard(latest,{...Object.fromEntries([...inputs].map(([mode,input])=>[mode,input.checked])),summaryDays:Number(days.value)}),dialog)});
  }
  function availabilityWizard(base,draft={enabled:base.enabled,groupsEnabled:base.groupsEnabled}) {
    let dialog,signup,groups;
    dialog=openWizard({title:() => t("ops.recruit.availability"),saveLabel:() => t("ops.recruit.saveAvailability"),done,
      steps:[
        {label:() => t("ops.wiz.step.choose"),build:()=>{
          signup=h("input",{type:"checkbox",checked:draft.enabled});groups=h("input",{type:"checkbox",checked:draft.groupsEnabled});
          return [h("h3",{},t("ops.recruit.availability")),h("label",{class:"check"},signup,h("span",{},t("member.recruit.signup"))),
            h("label",{class:"check"},groups,h("span",{},t("member.recruit.groups")))];
        },read:async s=>{
          s.value={enabled:signup.checked,groupsEnabled:groups.checked};s.review=await call("ops.recruitment");
          if(s.value.enabled&&!s.review.enabled&&!s.review.automation.approved)return errorText("recruitment.approval");
        }},
        {label:() => t("ops.recruit.review"),fresh:true,build:s=>[h("h3",{},t("ops.recruit.review")),changeTable(availabilityDiff(s.review,s.value)),
          h("p",{},t("member.recruit.pauseHelp")),h("p",{},t("ops.recruit.noSending"))],
          read:s=>changed(availabilityDiff(s.review,s.value))?null:t("portal.wizard.noChange")},
      ],save:(s)=>call("ops.recruitment.save",{kind:"availability",value:s.value,versions:versions(s.review)}),
      explain:e=>more(e,latest=>availabilityWizard(latest,{enabled:signup.checked,groupsEnabled:groups.checked}),dialog)});
  }
  function approvalWizard(base) {
    let dialog;
    dialog=openWizard({title:() => t("member.recruit.review"),intro:() => t("ops.recruit.approvalHelp"),saveLabel:() => t("member.recruit.approve"),done,
      steps:[
        {label:() => t("member.recruit.review"),fresh:true,build:s=>{s.review=base;return [h("h3",{},t("member.recruit.review")),
          h("dl",{class:"profile-list"}, ...CONTACT_MODES.flatMap(mode=>[h("dt",{},t(`panel.recruit.mode.${mode}`)),h("dd",{},yes(base.contactConfig[mode]))]),
            h("dt",{},t("member.recruit.summaryDays")),h("dd",{},String(base.contactConfig.summaryDays))),
          h("p",{},t("ops.recruit.audiences")),h("p",{},t("member.recruit.summaryRule")),
          h("p",{},t("member.recruit.pauseHelp")),...emailsView(s.review.automation.previews,{templates:true})];}},
        {label:() => t("ops.recruit.review"),fresh:true,build:s=>[h("h3",{},t("ops.recruit.review")),changeTable([
          {label:() => t("ops.recruit.approvalState"),before:t(s.review.automation.approved?"member.recruit.approved":"member.recruit.notApproved"),after:t("member.recruit.approved")}]),
          h("p",{},t("ops.recruit.approvalConsequences")),h("p",{},t("ops.recruit.noSending"))]},
      ],save:(s)=>call("ops.recruitment.approve",{fingerprint:s.review.automation.fingerprint,versions:versions(s.review)}),
      explain:e=>more(e,approvalWizard,dialog)});
  }
  const button=(key,flow)=>{
    const b=h("button",{type:"button",class:"btn btn-secondary"},t(key));
    b.addEventListener("click",async()=>{b.disabled=true;try{
      const latest=await call("ops.recruitment");
      // The dialog records its return target when it opens, so restore its enabled opener first.
      b.disabled=false;b.focus();flow(latest);
    }catch(e){showError(e,out);}finally{b.disabled=false;}});return b;
  };
  const contactBtn = ctx.can("recruitment.manage") ? button("member.recruit.contactConfig", contactWizard) : null;
  const availBtn = ctx.can("recruitment.manage") ? button("ops.recruit.availability", availabilityWizard) : null;
  const approveBtn = ctx.can("recruitment.approve") ? button("member.recruit.review", approvalWizard) : null;
  // A search result named one of these settings (?set=, from portal.search): the shared landing
  // (ui.js › landOnSetting) brings the button that changes it into view and focuses it; the change
  // itself stays behind the button, as everywhere here. Each button carries its setting's address —
  // the availability button answers for both of its settings.
  if (contactBtn) contactBtn.dataset.setting = "recruitment.contact_config";
  if (availBtn) availBtn.dataset.setting = "recruitment.enabled recruitment.groups_enabled";
  if (approveBtn) approveBtn.dataset.setting = "recruitment.automation_approval";
  landOnSetting(params.get("set"));
  return [section(t("member.recruit.settings"),h("div",{class:"recruit-current"},h("h3",{},t("ops.recruit.current")),current(r)),out,
    h("div",{class:"btn-row"},contactBtn ? [contactBtn, availBtn] : null, approveBtn),
    ctx.can("membership.read")&&ctx.can("recruitment.manage")?h("p",{},h("a",{class:"btn btn-secondary",href:"#/membership?tab=recruitment"},t("ops.recruit.records"))):null)];
}
