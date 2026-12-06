import { bootPlatform } from "../core/app.js";
import { mountCatalog } from "../../js/integration/service-catalog.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
let client,session,disposed=false,stop=()=>{},step=1;
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const requested=new URLSearchParams(location.search).get("id");
const aliases=Object.freeze({"passport":"passport_service","birth-certificate":"birth_certificate_service","national-id":"national_identity_card_service","driving-licence":"driving_licence_service","vehicle-revenue-licence":"vehicle_licence_service"});
const desired=Object.hasOwn(aliases,requested)?aliases[requested]:null;
function setStep(n){step=n;for(const el of document.querySelectorAll("[data-step-indicator]")){const current=Number(el.dataset.stepIndicator);el.classList.toggle("is-active",current===n);el.classList.toggle("is-done",current<n);}
 for(const [i,id] of ["wfStep1Form","wfStep2Panel","wfStep3Panel","wfStep4Panel"].entries())get(id).hidden=i+1!==n;}
function update(){
 const selected=get("catalogService").selectedOptions[0];
 if(selected?.value&&get("svcTitle").textContent!==selected.textContent){get("svcTitle").textContent=selected.textContent;get("svcBreadcrumbTitle").textContent=selected.textContent;}
 const category=get("catalogCategory").selectedOptions[0];
 if(category?.value)get("svcCategory").textContent=category.textContent;
 get("wfNextStep").disabled=!active()||get("catalogCategory").disabled||!category?.value||!get("catalogRequirements").children.length;
 get("wfGoTo3").disabled=!active()||!get("walletRecords").children.length||get("readinessCheck").disabled;
 if(get("submissionResult").textContent.startsWith("Submitted for internal review.")){get("wfReceiptState").textContent="Submitted for internal review";if(step!==4)setStep(4);}
}
async function init(){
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
