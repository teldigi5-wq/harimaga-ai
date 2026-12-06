import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { validatePage } from "../../js/integration/application-tracking.mjs";
import { validateBooking } from "../../js/integration/smart-access.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
const set=(id,value)=>{const n=get(id);if(n)n.textContent=value;};
let disposed=false,client,session;
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
function clear(){
  for(const id of ["dashApplicationsCount","dashWalletCount","dashAppointmentsCount","dashNotificationsCount","dashSessionCount"])set(id,"—");
  set("dashAccountState","Sign in required");set("dashProfileState","Not verified");set("dashProfileTitle","No citizen session");
  set("dashProfileMessage","Sign in with a dedicated project account.");
  set("dashApplicationSummary","Sign in to load your internal applications.");set("dashAppointmentSummary","Sign in to check your demo appointment.");
  get("dashServiceShortcuts")?.replaceChildren();get("dashSignOut").disabled=true;get("dashSignOut").hidden=true;get("dashSignIn").hidden=false;
}
async function init(){
  clear();void bootPlatform().catch(()=>{});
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
    const results=await Promise.allSettled([fetchJson("data/services.json"),client.call("listMyApplications",{limit:10,cursor:null}),client.call("getMyAppointment",{})]);
    if(!active())return;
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
    try{
      if(results[2].status!=="fulfilled")throw Error();
      const b=validateBooking(results[2].value);
      set("dashAppointmentsCount",b?.status==="reserved"?"1":"0");
      set("dashAppointmentSummary",b?.status==="reserved"?"Your demo appointment is reserved.":"No active demo appointment.");
    }catch{set("dashAppointmentSummary","Appointment status unavailable.");}
  }catch{if(!disposed){clear();set("dashSessionStatus","Account service unavailable. Reload or sign in again.");}}
}
void init();
