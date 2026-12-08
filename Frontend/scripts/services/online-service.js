import { bootPlatform } from "../core/app.js";
import { fetchJson } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { mountCatalog } from "../../js/integration/service-catalog.mjs";
import { sameSession, sampleRecordChoices, sampleDeliveryChoices, validSampleRequestDetails, sampleEvidenceItems, downloadDemoDocument, hybridPreparationIds } from "../../js/integration/role-navigation.mjs";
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
const officialHosts=new Set(["www.immigration.gov.lk","drp.gov.lk","online.ebmd.rgd.gov.lk","dmtappointments.dmt.gov.lk","www.gov.lk","web.erl2.gov.lk","www.rgd.gov.lk","www.dmt.gov.lk","rgd.gov.lk","online.land.rgd.gov.lk","govpay.lk","sjgh.health.gov.lk","moj.gov.lk","eservices.police.lk","www.police.lk","www.ird.gov.lk","www.mfa.gov.lk","www.haputale.ds.gov.lk","tourism.cp.gov.lk","www.colombo.mc.gov.lk","nspd.gov.lk","www.presidentsfund.gov.lk","www.madulla.ps.gov.lk","kotte.mc.gov.lk","dmt.gov.lk"]);
function officialLink(value){
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&officialHosts.has(u.hostname)?u.href:null;}catch{return null;}
}
function list(id,items){get(id).replaceChildren(...items.map(text=>createEl("li",{},[text])));}
const feeServices=new Set(["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","vehicle-revenue-licence"]);
const remoteDemoIds=new Set(["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence","national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction","medical-appointments","civic-maintenance-report"]);
const remoteSingleKinds=Object.freeze({"police-clearance":["clearance","Sample clearance request"],"tin-registration":["tax_registration","Sample taxpayer registration"],"vehicle-revenue-licence":["revenue_renewal","Sample revenue licence renewal"],"income-certificate":["income_precheck","Income preparation review"],"trade-licence":["trade_precheck","Trade preparation review"],"national-id":["attendance_precheck","Preparation and authority follow-up"],"driving-licence":["attendance_precheck","Preparation and authority follow-up"],"birth-registration":["attendance_precheck","Preparation and authority follow-up"],"vehicle-transfer":["attendance_precheck","Preparation and authority follow-up"],"land-transfer":["attendance_precheck","Preparation and authority follow-up"],"statutory-declarations":["attendance_precheck","Preparation and authority follow-up"],"residence-certificate":["attendance_precheck","Preparation and authority follow-up"],"business-name-registration":["attendance_precheck","Preparation and authority follow-up"],"nic-endorsement":["attendance_precheck","Preparation and authority follow-up"],"street-building-line":["attendance_precheck","Preparation and authority follow-up"],"building-plan-approval":["attendance_precheck","Preparation and authority follow-up"],"certificate-of-conformity":["attendance_precheck","Preparation and authority follow-up"],"disability-assistance":["attendance_precheck","Preparation and authority follow-up"],"educational-assistance":["attendance_precheck","Preparation and authority follow-up"],"cemetery-permission":["attendance_precheck","Preparation and authority follow-up"],"lost-passport":["attendance_precheck","Preparation and authority follow-up"],"passport-amendment":["attendance_precheck","Preparation and authority follow-up"],"driving-licence-duplicate":["attendance_precheck","Preparation and authority follow-up"],"marriage-registration":["attendance_precheck","Preparation and authority follow-up"],"marriage-certificate-correction":["attendance_precheck","Preparation and authority follow-up"],"medical-appointments":["appointment_request","Sample appointment request"],"civic-maintenance-report":["maintenance_report","Sample maintenance report"]});
function mountRemoteDemo(panel,svc,remoteUi,connect,evidenceLabels){
 const words=()=>remoteUi[document.documentElement.lang]||remoteUi.en;
 const t=key=>words()[key];
 let statusKey="checking";
 const single=remoteSingleKinds[svc.id];
 const hybrid=hybridPreparationIds.includes(svc.id);
 const special=svc.id==="medical-appointments"?"medical":svc.id==="civic-maintenance-report"?"civic":null;
 const recordLabel=special==="medical"?"appointmentChoice":special==="civic"?"maintenanceChoice":"sampleRecord";
 const recordName=v=>special?t(special+(v.endsWith("-01")?"01":"02"))+" · "+v:v;
 const completionNote=hybrid?"hybridDone":special?special+"Done":"noOfficial";
 const preliminary=hybrid||!!special||["income-certificate","trade-licence"].includes(svc.id);
 const headingKey=special?single[0]:preliminary?"precheckHeading":single?"heading":"copyHeading";
 const section=createEl("section",{id:"remoteDemoPanel",className:"surface-card mt-4"});
 const heading=createEl("h3",{},[t(headingKey)]);
 const info=createEl("p",{className:"text-sm mb-3"},[t("privacy")]);
 const noticeKey=special?special+"Notice":hybrid?"hybridPrecheckInfo":"precheckInfo";
 const preliminaryInfo=createEl("p",{className:"text-sm mb-3",hidden:preliminary?null:""},[t(noticeKey)]);
 preliminaryInfo.hidden=!preliminary;
 const status=createEl("p",{id:"remoteDemoStatus",role:"status","aria-live":"polite",className:"text-sm mt-3"},[t("checking")]);
 const signIn=createEl("a",{href:"../../authentication/signin.html",className:"btn btn-outline"},[t("signin")]);
 const kind=createEl("select",{id:"remoteDemoKind",className:"form-select"},(svc.id==="land-deed-copy"?[["deed","Sample deed"],["extract","Sample extract"]]:single?[single]:[["certificate","Sample certificate"]]).map(([v])=>createEl("option",{value:v},[t(v)])));
 const copies=createEl("select",{id:"remoteDemoCopies",className:"form-select"},(single?[1]:[1,2,3]).map(n=>createEl("option",{value:String(n)},[String(n)])));
 const recordSelect=createEl("select",{id:"remoteDemoRecord",className:"form-select"},sampleRecordChoices(svc.id).map(v=>createEl("option",{value:v},[recordName(v)])));
 const delivery=createEl("select",{id:"remoteDemoDelivery",className:"form-select"},sampleDeliveryChoices(svc.id).map(v=>createEl("option",{value:v},[t(v)])));
 const evidence=createEl("div",{id:"remoteDemoEvidence",className:"text-sm mt-2"});
 const ack=createEl("input",{id:"remoteDemoAck",type:"checkbox"});
 const submit=createEl("button",{id:"remoteDemoSubmit",type:"button",className:"btn btn-primary"},[t("submit")]);
 const cancel=createEl("button",{id:"remoteDemoCancel",type:"button",className:"btn btn-outline"},[t("cancel")]);
 const refresh=createEl("button",{id:"remoteDemoRefresh",type:"button",className:"btn btn-outline"},[t("refresh")]);
 const receipt=createEl("div",{id:"remoteDemoReceipt",className:"surface-card mt-3",hidden:""});
 const form=createEl("div",{hidden:""},[createEl("label",{className:"form-label",for:"remoteDemoKind"},[t("kind")]),kind,createEl("label",{className:"form-label mt-3",for:"remoteDemoCopies"},[t(single?"requests":"copies")]),copies,createEl("label",{className:"form-label mt-3",for:"remoteDemoRecord"},[t(recordLabel)]),recordSelect,evidence,createEl("label",{className:"form-label mt-3",for:"remoteDemoDelivery"},[t("delivery")]),delivery,createEl("label",{className:"form-label svc-guide-check"},[ack,createEl("span",{},[t("ack")])]),createEl("div",{className:"svc-guide-actions"},[submit,cancel,refresh]),receipt]);
 section.append(heading,info,preliminaryInfo,signIn,form,status);document.getElementById('remoteDemoPanel')?.remove();panel.before(section);
 let api,account,busy=false,record=null,ready=false,disposed=false;
 const current=()=>!disposed&&section.isConnected&&account?.role==="citizen"&&sameSession(account,api?.getSession());
 const visitPanel=createEl("section",{id:"demoVisitPanel",className:"surface-card mt-3",hidden:""});
 if(hybrid)section.append(visitPanel);
 let visit=null,visitSlots=[],visitReady=false,visitBusy=false,visitEligible=false,visitError=false,visitChoice="",visitAck=false;
 const dateLabel=ms=>new Intl.DateTimeFormat(({en:"en-LK",si:"si-LK",ta:"ta-LK"})[document.documentElement.lang]||"en-LK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo"}).format(ms)+" (LK)";
 function renderVisit(){
  if(!hybrid)return;
  visitPanel.hidden=!current()||record?.status!=="demo_completed";
  visitPanel.replaceChildren();
  if(visitPanel.hidden)return;
  const scheduled=visit?.status==="scheduled"&&visit.startsAtMs>Date.now();
  const locked=!ready||busy||visitBusy||!visitReady||!visitEligible;
  const label=createEl("p",{id:"demoVisitStatus",role:"status"},[t(visitError?"visitError":!visitEligible?"visitUnavailable":visit?.status==="cancelled"?"visitCancelled":scheduled?"visitScheduled":visit?"visitExpired":"visitReady")]);
  const reload=createEl("button",{id:"demoVisitRefresh",type:"button",className:"btn btn-outline",onClick:()=>void runVisit("visit_status")},[t("visitRefresh")]);reload.disabled=busy||visitBusy;
  visitPanel.append(createEl("h4",{},[t("visitHeading")]),createEl("p",{className:"text-sm"},[t("visitNotice")]),label,reload);
  if(visit&&visitReady&&visitEligible){
   visitPanel.append(createEl("p",{},[visit.reference+" · "+dateLabel(visit.startsAtMs)]));
   if(scheduled){const snapshot=visit;const ticket=createEl("button",{id:"demoVisitTicket",type:"button",className:"btn btn-outline",onClick:()=>{if(!current()||!visitReady||visitBusy||visit!==snapshot||snapshot.status!=="scheduled"||snapshot.startsAtMs<=Date.now())return;downloadDemoDocument("HARIMAGA-DEMO-"+snapshot.reference+".html",[t("visitHeading"),svc.title,snapshot.reference,snapshot.requestReference,dateLabel(snapshot.startsAtMs),t("visitNotice")]);}},[t("visitTicket")]);ticket.disabled=locked;visitPanel.append(ticket);}
  }
  const picker=createEl("select",{id:"demoVisitSlots",className:"form-select"},[createEl("option",{value:""},[t("visitChoose")]),...visitSlots.map(ms=>createEl("option",{value:String(ms)},[dateLabel(ms)]))]);
  picker.value=visitChoice;picker.disabled=locked||scheduled;
  const consent=createEl("input",{id:"demoVisitAck",type:"checkbox"});consent.checked=visitAck;consent.disabled=locked;
  const button=createEl("button",{id:scheduled?"demoVisitCancel":"demoVisitSchedule",type:"button",className:"btn btn-primary",onClick:()=>void runVisit(scheduled?"visit_cancel":"visit_schedule")},[t(scheduled?"visitCancel":"visitSchedule")]);
  const update=()=>{button.disabled=locked||!visitAck||(!scheduled&&!visitSlots.includes(Number(visitChoice)));};update();
  picker.addEventListener("change",()=>{visitChoice=picker.value;visitAck=false;consent.checked=false;update();});
  consent.addEventListener("change",()=>{visitAck=consent.checked;update();});
  if(!scheduled)visitPanel.append(createEl("label",{for:"demoVisitSlots",className:"form-label"},[t("visitChoose")]),picker);
  visitPanel.append(createEl("label",{className:"form-label svc-guide-check"},[consent,createEl("span",{},[t("visitAck")])]),button);
 }
 async function runVisit(action){
  if(!hybrid||!current()||busy||visitBusy||record?.status!=="demo_completed"||(!visitReady&&action!=="visit_status"))return;
  if(action!=="visit_status"&&!visitAck)return;
  visitBusy=true;visitError=false;renderVisit();
  try{
   const payload={action,service:svc.id};
   if(action==="visit_schedule")Object.assign(payload,{startsAtMs:Number(visitChoice),requestReference:record.reference,ack:true});
   if(action==="visit_cancel")Object.assign(payload,{reference:visit.reference,ack:true});
   const result=await api.call("manageRemoteDemoRequest",payload);
   if(!current())return;
   const v=result?.visit,slots=result?.slots;
   if(result?.prototype!==true||Object.keys(result).length!==4||typeof result.eligible!=="boolean"||!Array.isArray(slots)||slots.length>6||new Set(slots).size!==slots.length||slots.some(ms=>!Number.isSafeInteger(ms)||ms<=0||ms>8640000000000000)||(!result.eligible&&(v!==null||slots.length))||!(v===null||(v?.prototype===true&&Object.keys(v).length===7&&v.service===svc.id&&v.requestReference===record.reference&&typeof v.reference==="string"&&/^DEMO-VISIT-[a-f0-9-]{36}$/.test(v.reference)&&Number.isSafeInteger(v.startsAtMs)&&v.startsAtMs>v.bookedAtMs&&v.startsAtMs<=8640000000000000&&Number.isSafeInteger(v.bookedAtMs)&&["scheduled","cancelled"].includes(v.status))))throw Error();
   visit=v;visitSlots=slots;visitEligible=result.eligible;visitReady=true;visitChoice="";visitAck=false;
  }catch{if(current()){visitReady=false;visitError=true;visitAck=false;visit=null;visitSlots=[];}}
  finally{visitBusy=false;renderVisit();}
 }
 const sync=()=>{
  const active=ready&&current()&&!busy;
  form.hidden=!current();signIn.hidden=!!current();
  const editable=!record||record.status==="correction_requested";
  const items=sampleEvidenceItems({service:svc.id,sampleRecord:recordSelect.value,delivery:delivery.value},evidenceLabels[document.documentElement.lang]||evidenceLabels.en);
  evidence.replaceChildren(createEl("p",{},[t("sampleEvidence")]),createEl("ul",{},items.map(e=>createEl("li",{},[e.name+" · "+e.id]))));
  kind.disabled=copies.disabled=recordSelect.disabled=delivery.disabled=ack.disabled=!active||!editable;
  submit.disabled=!active||!editable||!ack.checked;
  submit.textContent=t(record?.status==="correction_requested"?"resubmit":"submit");
  cancel.disabled=!active||!["received","in_review","correction_requested"].includes(record?.status);
  refresh.disabled=!current()||busy;
  receipt.hidden=!current()||!record;
  if(!current()){receipt.replaceChildren();} 
  if(current()&&record)receipt.replaceChildren(createEl("h4",{},[t("receipt")]),createEl("p",{},[t("reference")+record.reference]),createEl("p",{},[t(recordLabel)+": "+recordName(record.sampleRecord)]),createEl("p",{},[t("delivery")+": "+t(record.delivery)]),createEl("p",{},[t(single?"requests":"copies")+": "+record.copies]),createEl("p",{},[t("status")+t(record.status)]),createEl("p",{className:"text-sm"},[record.status==="awaiting_payment"?t("paymentHelp"):record.status==="correction_requested"?t("correctionHelp"):["received","in_review"].includes(record.status)?t("officerWaiting"):record.status==="demo_completed"?t(completionNote):t("noOfficial")]));
  if(active&&record?.status==="demo_completed"){
   const snapshot=record;
   receipt.append(createEl("button",{id:"remoteDemoDownload",type:"button",className:"btn btn-outline",onClick:()=>{
    if(!current()||!ready||busy||record!==snapshot||snapshot.status!=="demo_completed")return;
    const locale=document.documentElement.lang;
    const title=svc.translations?.[locale]?.title||svc.title;
    downloadDemoDocument("HARIMAGA-DEMO-"+snapshot.reference+".html",[t("completionTitle"),title,t("reference")+snapshot.reference,t(recordLabel)+": "+recordName(snapshot.sampleRecord),t("kind")+": "+t(snapshot.kind),t(single?"requests":"copies")+": "+snapshot.copies,t("delivery")+": "+t(snapshot.delivery),t("status")+t(snapshot.status),...((hybrid||special)?[t(completionNote)]:[]),...sampleEvidenceItems(snapshot,evidenceLabels[locale]||evidenceLabels.en).map(e=>e.name+" · "+e.id),t("noOfficial")]);
   }},[t("downloadCompletion")]));
  }
  renderVisit();
 };
 async function run(action){
  if(!current()||busy||(!ready&&action!=="status"))return;
  busy=true;sync();
  try{
   const payload={service:svc.id,action};
   if(action==="submit"||action==="resubmit"){if(!ack.checked)return;Object.assign(payload,{kind:kind.value,copies:Number(copies.value),sampleRecord:recordSelect.value,delivery:delivery.value,ack:true});if(action==="resubmit")payload.revision=record.revision;}
   const result=await api.call("manageRemoteDemoRequest",payload);
   if(!current())return;
   const v=result?.record;
   if(result?.prototype!==true||Object.keys(result).length!==2||!(v===null||(v?.prototype===true&&v.service===svc.id&&Object.keys(v).length===9&&validSampleRequestDetails(v)&&Number.isInteger(v.revision)&&v.revision>=0&&v.revision<=100&&(single?v.kind===single[0]&&v.copies===1:svc.id==="land-deed-copy"?["deed","extract"].includes(v.kind):v.kind==="certificate")&&typeof v.reference==="string"&&/^DEMO-[a-f0-9-]{36}$/.test(v.reference)&&[1,2,3].includes(v.copies)&&["received","in_review","correction_requested","awaiting_payment","demo_completed","cancelled"].includes(v.status))))throw Error();
   const changed=record?.revision!==v?.revision;
   if(changed)ack.checked=false;
   record=v;ready=true;if(record){kind.value=record.kind;copies.value=String(record.copies);recordSelect.value=record.sampleRecord;delivery.value=record.delivery;}
   statusKey=v?"loaded":"ready";status.textContent=t(statusKey);
   if(changed&&feeServices.has(svc.id))dispatchEvent(new Event("hm:sample-request"));
  }catch{if(current()){ready=false;statusKey="error";status.textContent=t(statusKey);}}
  finally{busy=false;sync();if(hybrid&&ready&&current()&&record?.status==="demo_completed")void runVisit("visit_status");}
 }
 const localize=()=>{
  heading.textContent=t(headingKey);info.textContent=t("privacy");preliminaryInfo.textContent=t(noticeKey);
  status.textContent=t(statusKey);signIn.textContent=t("signin");
  for(const option of kind.options)option.textContent=t(option.value);
  form.querySelector('label[for="remoteDemoKind"]').textContent=t("kind");
  form.querySelector('label[for="remoteDemoCopies"]').textContent=t(single?"requests":"copies");
  form.querySelector('label[for="remoteDemoRecord"]').textContent=t(recordLabel);
  for(const option of recordSelect.options)option.textContent=recordName(option.value);
  form.querySelector('label[for="remoteDemoDelivery"]').textContent=t("delivery");
  for(const option of delivery.options)option.textContent=t(option.value);
  ack.parentElement.querySelector("span").textContent=t("ack");
  submit.textContent=t("submit");cancel.textContent=t("cancel");refresh.textContent=t("refresh");
  sync();
 };
 addEventListener("hm:languagechange",localize);
 addEventListener("pagehide",()=>{removeEventListener("hm:languagechange",localize);disposed=true;account=null;record=null;ready=false;visit=null;visitReady=false;visitSlots=[];visitAck=false;receipt.replaceChildren();ack.checked=false;sync();},{once:true});
 addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 for(const field of [kind,copies,recordSelect,delivery])field.addEventListener("change",()=>{ack.checked=false;sync();});
 ack.addEventListener("change",sync);
 submit.addEventListener("click",()=>void run(record?.status==="correction_requested"?"resubmit":"submit"));
 cancel.addEventListener("click",()=>void run("cancel"));
 refresh.addEventListener("click",()=>void run("status"));
 addEventListener("hm:sample-payment",()=>{if(current())void run("status");});
 sync();
 void (async()=>{try{const restored=await connect();if(disposed)return;api=restored.api;account=restored.account;if(current())await run("status");else if(section.isConnected){statusKey="needSignin";status.textContent=t(statusKey);}}catch{if(section.isConnected){statusKey="unavailable";status.textContent=t(statusKey);}}})();
}
function mountWasteTimetable(panel,ui){
 const section=createEl("section",{id:"demoWastePanel",className:"surface-card mt-4"});
 let selected="A",shown=false;
 const words=()=>ui[document.documentElement.lang]||ui.en;
 const render=()=>{
  const w=words(),picker=createEl("select",{id:"demoWasteArea",className:"form-select"},["A","B"].map(v=>createEl("option",{value:v},[w["waste"+v]])));
  picker.value=selected;
  picker.addEventListener("change",()=>{selected=picker.value;shown=false;render();});
  section.replaceChildren(createEl("h3",{},[w.wasteHeading]),createEl("p",{className:"text-sm"},[w.wasteNotice]),createEl("label",{for:"demoWasteArea",className:"form-label"},[w.wasteChoose]),picker,createEl("button",{id:"demoWasteLookup",type:"button",className:"btn btn-primary mt-3",onClick:()=>{shown=true;render();}},[w.wasteLookup]),createEl("p",{id:"demoWasteResult",role:"status","aria-live":"polite",className:"mt-3"},[shown?w["waste"+selected+"Result"]:""]));
 };
 panel.before(section);render();addEventListener("hm:languagechange",render);
 addEventListener("pagehide",()=>removeEventListener("hm:languagechange",render),{once:true});
}
async function showGuide(){
 void bootPlatform().catch(()=>{});
 const panel=get("onlineWorkflowPanel");
 panel.replaceChildren(createEl("p",{role:"status"},["Loading public guidance…"]));panel.hidden=false;
 try{
  const data=await fetchJson("data/services.json"),svc=data.services.find(s=>s.id===requested);
  const link=officialLink(svc?.guidance?.officialUrl),reference=officialLink(svc?.procedure?.source);
  if(!svc||!link||!reference||!Array.isArray(svc.guidance.checklist))throw Error();
  const selections=svc.guidance.checklist.map(()=>false);
  const render=()=>{
   const lang=["si","ta"].includes(document.documentElement.lang)?document.documentElement.lang:"en";
   const ui=data.guideUi[lang],detail=data.procedureUi[lang],translation=svc.translations?.[lang];
   const title=translation?.title||svc.title,steps=translation?.checklist||svc.guidance.checklist;
   const hybrid=svc.guidance.mode==="hybrid";
   get("svcTitle").textContent=title;get("svcBreadcrumbTitle").textContent=title;get("svcSummary").textContent=hybrid?ui.hybridSummary:svc.guidance.remoteRoute?ui.remoteSummary:ui.directSummary;
   get("svcDept").textContent=svc.department;get("svcCategory").textContent=hybrid?ui.hybrid:svc.guidance.remoteRoute?ui.remote:ui.direct;
   get("svcFee").textContent=ui.source;get("svcTimeline").textContent=ui.source;
   const procedure=lang==="en"?svc:translation;
   for(const [id,field,heading] of [["svcEligibilityList","eligibility","eligibility"],["catalogRequirements","requiredDocuments","documents"],["svcStepsList","onlineSteps","steps"]]){
    list(id,procedure[field]);get(id).lang=lang;get(id).previousElementSibling.lastChild.textContent=" "+detail[heading];get(id).previousElementSibling.lang=lang;
   }
   const status=createEl("p",{id:"guideProgress",className:"text-sm mt-3",role:"status","aria-live":"polite","aria-atomic":"true"});
   const update=()=>{status.textContent=ui.progress.replace("{n}",String(selections.filter(Boolean).length)).replace("{total}",String(selections.length));};
   const checks=steps.map((item,i)=>{const box=createEl("input",{type:"checkbox"});box.checked=selections[i];box.addEventListener("change",()=>{selections[i]=box.checked;update();});return {box,label:createEl("label",{className:"form-label svc-guide-check"},[box,createEl("span",{},[item])])};});
   update();
   const actions=createEl("div",{className:"svc-guide-actions"},[createEl("a",{className:"btn btn-primary",href:link,target:"_blank",rel:"noopener noreferrer"},[ui.open]),createEl("button",{className:"btn btn-outline",type:"button",onClick:()=>{selections.fill(false);checks.forEach(x=>x.box.checked=false);update();}},[ui.clear])]);
   if(localDemo&&(remoteDemoIds.has(svc.id)||["traffic-fines","assessment-tax"].includes(svc.id)||svc.id==="passport"||svc.id==="waste-collection")){
    const labels={en:"Start inside HARIMAGA",si:"HARIMAGA තුළ ආරම්භ කරන්න",ta:"HARIMAGA இல் தொடங்கவும்"};
    const external=actions.firstElementChild;external.className="btn btn-outline";external.textContent=detail.source;
    actions.prepend(createEl("a",{className:"btn btn-primary",href:svc.id==="passport"?"detail.html?id=passport&mode=demo":remoteDemoIds.has(svc.id)?"#remoteDemoPanel":svc.id==="waste-collection"?"#demoWastePanel":"#demoPaymentPanel"},[labels[lang]]));
   }
   const review=detail[svc.procedure.status==="source_reviewed"?"reviewed":svc.procedure.status==="partial"?"partial":"pending"];
   const evidence=createEl("p",{id:"procedureReview",className:"text-sm mb-3"},[review," ",createEl("a",{href:reference,target:"_blank",rel:"noopener noreferrer"},[detail.source])," · "+svc.procedure.checkedOn]);
   panel.setAttribute("aria-labelledby","guideHeading");
   panel.replaceChildren(createEl("h2",{id:"guideHeading",className:"detail-panel-title",tabindex:"-1"},[ui.heading]),createEl("p",{className:"text-sm mb-4"},[ui.privacy]),evidence,...(lang==="en"?[]:[createEl("p",{className:"text-sm",lang},[detail.translationNotice])]),...checks.map(x=>x.label),status,actions);
   const jump=get("svcGuideJump");jump.hidden=false;jump.textContent=ui.start;
   get("svcPhysicalSwitchLink").href="../physical/detail.html?id="+encodeURIComponent(svc.id);get("svcPhysicalSwitchLink").removeAttribute("target");get("svcPhysicalSwitchLink").removeAttribute("rel");get("svcPhysicalSwitchLink").textContent=detail.office;
  };
  await bootPlatform();
  get("svcGuideJump").addEventListener("click",e=>{e.preventDefault();get("guideHeading")?.focus();});
  render();
  let connection;
  const connect=()=>connection??=(async()=>{const api=(await import("../../js/integration/page-bootstrap.mjs")).client;const account=await api.restoreSession();return {api,account};})();
  if(localDemo&&remoteDemoIds.has(svc.id))mountRemoteDemo(panel,svc,data.remoteUi,connect,data.remoteEvidence);
  if(localDemo&&svc.id==="waste-collection")mountWasteTimetable(panel,data.remoteUi);
  if(localDemo&&(["traffic-fines","assessment-tax"].includes(svc.id)||feeServices.has(svc.id))){
   const {mountDemoPayments}=await import("../pages/payments.js");
   const host=createEl("section",{id:"demoPaymentPanel",className:"surface-card mt-4"});panel.before(host);mountDemoPayments(host,svc.id,()=>{},connect);
  }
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
