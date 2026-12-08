import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { validatePage } from "../../js/integration/application-tracking.mjs";
import { validateBooking } from "../../js/integration/smart-access.mjs";
import { sameSession, validSampleRequestDetails } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
const set=(id,value)=>{const n=get(id);if(n)n.textContent=value;};
let disposed=false,client,session,remoteWords,remoteRows=null,remoteCatalog=null,remoteState="dashSignin";
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const remoteIds=["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence","national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction","medical-appointments","civic-maintenance-report"];
const localDemo=location.protocol==="http:"&&["127.0.0.1","localhost"].includes(location.hostname);
function clear(){
  remoteRows=null;remoteCatalog=null;remoteState="dashSignin";renderRemote();set("dashPaymentSummary","Sign in to view sample payments.");
  if(get("dashRemotePanel"))get("dashRemotePanel").hidden=!localDemo;
  for(const id of ["dashApplicationsCount","dashWalletCount","dashAppointmentsCount","dashNotificationsCount","dashSessionCount"])set(id,"—");
  set("dashAccountState","Sign in required");set("dashProfileState","Not verified");set("dashProfileTitle","No citizen session");
  set("dashProfileMessage","Sign in with a dedicated project account.");
  set("dashApplicationSummary","Sign in to load your internal applications.");set("dashAppointmentSummary","Sign in to check your demo appointment.");
  get("dashServiceShortcuts")?.replaceChildren();get("dashSignOut").disabled=true;get("dashSignOut").hidden=true;get("dashSignIn").hidden=false;
}
function renderRemote(){
 const lang=document.documentElement.lang,t=remoteWords?.[lang]||remoteWords?.en;
 if(!t){get("dashRemoteRequests")?.replaceChildren();set("dashRemoteStatus","Sign in to see sample requests.");return;}
 set("dashRemoteHeadingText",t.dashHeading);set("dashRemoteLink",t.dashLink);set("dashRemoteDisclaimer",t.dashDisclaimer);
 const rows=active()&&remoteRows?remoteRows:[];
 const cards=rows.map(r=>{
  const svc=remoteCatalog.find(s=>s.id===r.service);
  return createEl("article",{className:"surface-card flex flex-col gap-2",dataset:{remoteService:r.service}},[createEl("strong",{},[svc.translations?.[lang]?.title||svc.title]),createEl("span",{className:"svc-pill"},[t[r.status]]),createEl("small",{className:"text-muted"},[r.reference]),createEl("small",{},[r.sampleRecord+" · "+t[r.delivery]]),createEl("a",{className:"btn btn-outline btn-sm",href:resolveRootUrl("pages/services/online/detail.html?id="+encodeURIComponent(r.service))},[t.dashView])]);
 });
 get("dashRemoteRequests").replaceChildren(...cards);
 set("dashRemoteStatus",rows.length?t.dashCount.replace("{n}",String(rows.length)).replace("{pending}",String(rows.filter(r=>["received","in_review","correction_requested","awaiting_payment"].includes(r.status)).length)):t[active()?remoteState:"dashSignin"]);
}
async function init(){
  clear();void bootPlatform().catch(()=>{});
  addEventListener("hm:languagechange",renderRemote);
  // Public static data: share one request between localization and authenticated dashboard rendering.
  const catalogue=fetchJson("data/services.json");
  void catalogue.catch(()=>{});
  if(localDemo)void catalogue.then(d=>{if(!disposed){remoteWords=d.remoteUi;renderRemote();}}).catch(()=>{});
  addEventListener("pagehide",()=>{disposed=true;session=null;clear();});
  addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
  try{
    client=(await import("../../js/integration/page-bootstrap.mjs")).client;
    session=await client.restoreSession();
    if(!active()){clear();set("dashSessionStatus","Sign in with a citizen project account to continue.");return;}
    set("dashAccountState","Citizen account connected");set("dashProfileState","Project account verified");set("dashProfileTitle","Signed in");
    set("dashProfileMessage","Your project account is verified. Government identity records are not connected.");
    set("dashSessionCount","1 current session");set("dashSessionStatus","Signed in. Independent student prototype — fictional records only.");
    get("dashSignIn").hidden=true;get("dashSignOut").hidden=false;get("dashSignOut").disabled=false;
    get("dashSignOut").addEventListener("click",async()=>{
      if(!active())return;session=null;clear();
      try{await client.signOut();if(!client.getSession())location.replace("../authentication/signin.html");else throw Error();}catch{set("dashSessionStatus","Sign-out not confirmed. Reload before continuing.");}
    });
    const results=await Promise.allSettled([catalogue,client.call("listMyApplications",{limit:10,cursor:null}),client.call("getMyAppointment",{}),localDemo?client.call("manageRemoteDemoRequest",{action:"list"}):Promise.resolve(null),localDemo?client.call("manageRemoteDemoRequest",{action:"payment_list"}):Promise.resolve(null)]);
    if(!active())return;
    if(localDemo){try{
      if(results[4].status!=="fulfilled")throw Error();
      const {validateDemoPayments}=await import("./payments.js");
      if(!active())return;
      const paid=validateDemoPayments(results[4].value).filter(v=>v.status==="demo_paid");
      set("dashPaymentSummary",paid.length+" sample payments completed. View demonstration receipts in Payments.");
    }catch{if(active())set("dashPaymentSummary","Sample payment status unavailable.");}}
    try{
      if(results[0].status!=="fulfilled")throw Error();
      const rows=results[0].value.services.filter(s=>s.popular&&s.guidance);
      get("dashServiceShortcuts").replaceChildren(...rows.slice(0,4).map(s=>createEl("a",{href:resolveRootUrl("pages/services/online/detail.html?id="+encodeURIComponent(s.id)),className:"surface-card flex flex-col gap-2"},[createEl("span",{className:"svc-pill"},[s.guidance.mode==="hybrid"?"Official verification required":"Official online guidance"]),createEl("strong",{},[s.title]),createEl("small",{className:"text-muted"},[s.summary])])));
    }catch{set("dashServiceShortcuts","Service list unavailable.");}
    try{
      if(results[1].status!=="fulfilled")throw Error();
      const page=validatePage(results[1].value,null);
      const count=page.items.filter(x=>x.status==="submitted_for_review"||x.status==="under_review").length;
      set("dashApplicationsCount",page.nextCursor===null?String(count):count+"+");
      const documents=new Set(page.items.flatMap(a=>a.documents.map(d=>d.documentId+":"+d.version)));
      set("dashWalletCount",String(documents.size)+(page.nextCursor===null?"":"+"));
      set("dashApplicationSummary",page.items.length?"Your applications are available in the tracker.":"No internal applications recorded.");
    }catch{set("dashApplicationSummary","Application status unavailable.");}
    if(localDemo){
      try{
        if(results[3].status!=="fulfilled"||results[0].status!=="fulfilled")throw Error();
        const result=results[3].value,rows=result?.records;
        if(result?.prototype!==true||Object.keys(result).length!==2||!Array.isArray(rows)||rows.length>remoteIds.length||new Set(rows.map(r=>r?.service)).size!==rows.length)throw Error();
        const kinds={"police-clearance":"clearance","tin-registration":"tax_registration","vehicle-revenue-licence":"revenue_renewal","income-certificate":"income_precheck","trade-licence":"trade_precheck","national-id":"attendance_precheck","driving-licence":"attendance_precheck","birth-registration":"attendance_precheck","vehicle-transfer":"attendance_precheck","land-transfer":"attendance_precheck","statutory-declarations":"attendance_precheck","residence-certificate":"attendance_precheck","business-name-registration":"attendance_precheck","nic-endorsement":"attendance_precheck","street-building-line":"attendance_precheck","building-plan-approval":"attendance_precheck","certificate-of-conformity":"attendance_precheck","disability-assistance":"attendance_precheck","educational-assistance":"attendance_precheck","cemetery-permission":"attendance_precheck","lost-passport":"attendance_precheck","passport-amendment":"attendance_precheck","driving-licence-duplicate":"attendance_precheck","marriage-registration":"attendance_precheck","marriage-certificate-correction":"attendance_precheck","medical-appointments":"appointment_request","civic-maintenance-report":"maintenance_report"};
        const catalog=results[0].value.services;
        for(const r of rows){
          const single=kinds[r?.service];
          if(!r||Object.keys(r).length!==9||!validSampleRequestDetails(r)||!Number.isInteger(r.revision)||r.revision<0||r.revision>100||r.prototype!==true||!remoteIds.includes(r.service)||!/^DEMO-[a-f0-9-]{36}$/.test(r.reference)||![1,2,3].includes(r.copies)||!(single?r.kind===single&&r.copies===1:r.service==="land-deed-copy"?["deed","extract"].includes(r.kind):r.kind==="certificate")||!["received","in_review","correction_requested","awaiting_payment","demo_completed","cancelled"].includes(r.status))throw Error();
          const svc=catalog.find(s=>s.id===r.service);if(!svc)throw Error();
        }
        remoteWords=results[0].value.remoteUi;remoteRows=rows;remoteCatalog=catalog;remoteState="dashEmpty";renderRemote();
      }catch{remoteRows=null;remoteCatalog=null;remoteState="dashError";renderRemote();}
    }
    try{
      if(results[2].status!=="fulfilled")throw Error();
      const b=validateBooking(results[2].value);
      set("dashAppointmentsCount",b?.status==="reserved"?"1":"0");
      set("dashAppointmentSummary",b?.status==="reserved"?"Your demo appointment is reserved.":"No active demo appointment.");
    }catch{set("dashAppointmentSummary","Appointment status unavailable.");}
  }catch{if(!disposed){clear();set("dashSessionStatus","Account service unavailable. Reload or sign in again.");}}
}
void init();
