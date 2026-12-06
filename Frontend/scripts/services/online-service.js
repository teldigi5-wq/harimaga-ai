import { bootPlatform } from "../core/app.js";
import { fetchJson } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { mountCatalog } from "../../js/integration/service-catalog.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
let client,session,disposed=false,stop=()=>{},step=1;
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const requested=new URLSearchParams(location.search).get("id");
const localDemo=location.protocol==="http:"&&["127.0.0.1","localhost"].includes(location.hostname);
const aliases=Object.freeze({"passport":"passport_service","birth-certificate":"birth_certificate_service","national-id":"national_identity_card_service","driving-licence":"driving_licence_service","vehicle-revenue-licence":"vehicle_licence_service"});
const desired=Object.hasOwn(aliases,requested)?aliases[requested]:null;
function setStep(n){step=n;for(const el of document.querySelectorAll("[data-step-indicator]")){const current=Number(el.dataset.stepIndicator);el.classList.toggle("is-active",current===n);el.classList.toggle("is-done",current<n);if(current===n)el.setAttribute("aria-current","step");else el.removeAttribute("aria-current");}
 for(const [i,id] of ["wfStep1Form","wfStep2Panel","wfStep3Panel","wfStep4Panel"].entries()){const panel=get(id);panel.hidden=i+1!==n;if(i+1===n){panel.setAttribute("tabindex","-1");panel.focus();}}}
function update(){
 const selected=get("catalogService").selectedOptions[0];
 if(selected?.value&&get("svcTitle").textContent!==selected.textContent){get("svcTitle").textContent=selected.textContent;get("svcBreadcrumbTitle").textContent=selected.textContent;}
 const category=get("catalogCategory").selectedOptions[0];
 if(category?.value)get("svcCategory").textContent=category.textContent;
 get("wfNextStep").disabled=!active()||get("catalogCategory").disabled||!category?.value||!get("catalogRequirements").children.length;
 get("wfGoTo3").disabled=!active()||!get("walletRecords").children.length||get("readinessCheck").disabled;
 if(get("submissionResult").textContent.startsWith("Submitted for internal review.")){get("wfReceiptState").textContent="Submitted for internal review";if(step!==4)setStep(4);}
}
const officialHosts=new Set(["www.immigration.gov.lk","drp.gov.lk","online.ebmd.rgd.gov.lk","dmtappointments.dmt.gov.lk","www.gov.lk","web.erl2.gov.lk","www.rgd.gov.lk","www.dmt.gov.lk","rgd.gov.lk","online.land.rgd.gov.lk","govpay.lk","sjgh.health.gov.lk","moj.gov.lk","eservices.police.lk","www.ird.gov.lk"]);
function officialLink(value){
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&officialHosts.has(u.hostname)?u.href:null;}catch{return null;}
}
function list(id,items){get(id).replaceChildren(...items.map(text=>createEl("li",{},[text])));}
async function showGuide(){
 void bootPlatform().catch(()=>{});
 const panel=get("onlineWorkflowPanel");
 panel.replaceChildren(createEl("p",{role:"status"},["Loading public guidance…"]));panel.hidden=false;
 try{
  const data=await fetchJson("data/services.json"),svc=data.services.find(s=>s.id===requested);
  const link=officialLink(svc?.guidance?.officialUrl);
  if(!svc||!link||!Array.isArray(svc.guidance.checklist))throw Error();
  const selections=svc.guidance.checklist.map(()=>false);
  const render=()=>{
   const lang=["si","ta"].includes(document.documentElement.lang)?document.documentElement.lang:"en";
   const ui=data.guideUi[lang],translation=svc.translations?.[lang];
   const title=translation?.title||svc.title,steps=translation?.checklist||svc.guidance.checklist;
   const hybrid=svc.guidance.mode==="hybrid";
   get("svcTitle").textContent=title;get("svcBreadcrumbTitle").textContent=title;get("svcSummary").textContent=hybrid?ui.hybridSummary:svc.guidance.remoteRoute?ui.remoteSummary:ui.directSummary;
   get("svcDept").textContent=svc.department;get("svcCategory").textContent=hybrid?ui.hybrid:svc.guidance.remoteRoute?ui.remote:ui.direct;
   get("svcFee").textContent=ui.source;get("svcTimeline").textContent=ui.source;
   list("svcEligibilityList",[ui.eligibility]);list("catalogRequirements",[ui.documents]);list("svcStepsList",steps);
   const status=createEl("p",{id:"guideProgress",className:"text-sm mt-3",role:"status","aria-live":"polite","aria-atomic":"true"});
   const update=()=>{status.textContent=ui.progress.replace("{n}",String(selections.filter(Boolean).length)).replace("{total}",String(selections.length));};
   const checks=steps.map((item,i)=>{const box=createEl("input",{type:"checkbox"});box.checked=selections[i];box.addEventListener("change",()=>{selections[i]=box.checked;update();});return {box,label:createEl("label",{className:"form-label svc-guide-check"},[box,createEl("span",{},[item])])};});
   update();
   const actions=createEl("div",{className:"svc-guide-actions"},[createEl("a",{className:"btn btn-primary",href:link,target:"_blank",rel:"noopener noreferrer"},[ui.open]),createEl("button",{className:"btn btn-outline",type:"button",onClick:()=>{selections.fill(false);checks.forEach(x=>x.box.checked=false);update();}},[ui.clear])]);
   if(svc.id==="passport"&&localDemo)actions.append(createEl("a",{className:"btn btn-outline",href:"detail.html?id=passport&mode=demo"},[ui.demo]));
   panel.setAttribute("aria-labelledby","guideHeading");
   panel.replaceChildren(createEl("h2",{id:"guideHeading",className:"detail-panel-title",tabindex:"-1"},[ui.heading]),createEl("p",{className:"text-sm mb-4"},[ui.privacy]),...checks.map(x=>x.label),status,actions);
   const jump=get("svcGuideJump");jump.hidden=false;jump.textContent=ui.start;
   get("svcPhysicalSwitchLink").href=link;get("svcPhysicalSwitchLink").target="_blank";get("svcPhysicalSwitchLink").rel="noopener noreferrer";get("svcPhysicalSwitchLink").textContent=ui.department;
  };
  await bootPlatform();
  get("svcGuideJump").addEventListener("click",e=>{e.preventDefault();get("guideHeading")?.focus();});
  render();
  addEventListener("hm:languagechange",render);
  addEventListener("pagehide",()=>removeEventListener("hm:languagechange",render),{once:true});
 }catch{get("svcTitle").textContent="Service unavailable";get("svcSummary").textContent="Choose a listed service. No application has been opened.";panel.replaceChildren(createEl("p",{role:"status"},["Service guidance unavailable."]),createEl("a",{className:"btn btn-outline",href:"../index.html"},["Browse services"]));}
}
async function init(){
 const params=new URLSearchParams(location.search);
 if(!localDemo||(requested!==null&&!(requested==="passport"&&params.get("mode")==="demo")))return showGuide();
 get("onlineWorkflowPanel").hidden=false;
 get("svcTitle").textContent="Prepare your application";get("svcBreadcrumbTitle").textContent="Application";
 get("svcSummary").textContent="Project guidance and internal review. No official transactions.";
 get("svcDept").textContent="Project service";get("svcFee").textContent="Not connected";get("svcTimeline").textContent="Not verified";
 get("svcEligibilityList").textContent="Requirements are guidance only; confirm with the relevant authority.";
 get("svcStepsList").textContent="Choose a service, prepare sample documents, review and submit internally.";
 get("wfStep1Form").addEventListener("submit",e=>{e.preventDefault();if(active()&&!get("wfNextStep").disabled)setStep(2);});
 for(const [id,n] of [["wfBackTo1",1],["wfGoTo3",3],["wfBackTo2",2],["wfBackTo3",3]])get(id).addEventListener("click",()=>{if(active()&&!get(id).disabled)setStep(n);});
 let chosen=false;
 const observer=new MutationObserver(()=>{
   const sel=get("catalogService");if(!chosen&&active()&&!sel.disabled&&desired&&[...sel.options].some(o=>o.value===desired)){chosen=true;sel.value=desired;sel.dispatchEvent(new Event("change",{bubbles:true}));}
   update();
 });
 for(const id of ["catalogService","catalogCategory","catalogRequirements","walletRecords","readinessCheck","submissionResult"])observer.observe(get(id),{childList:true,subtree:true,attributes:true,attributeFilter:["disabled"]});
 get("catalogService").addEventListener("change",update);get("catalogCategory").addEventListener("change",update);
 addEventListener("pagehide",()=>{disposed=true;session=null;stop();observer.disconnect();});
 addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 void bootPlatform().catch(()=>{});
 try{
  client=(await import("../../js/integration/page-bootstrap.mjs")).client;session=await client.restoreSession();if(!active())return;
  stop=mountCatalog({doc:document,client,isActive:active});get("catalogLoad").click();
 }catch{if(!disposed)get("catalogStatus").textContent="Service unavailable. Sign in and try again.";}
 finally{update();}
}
void init();
