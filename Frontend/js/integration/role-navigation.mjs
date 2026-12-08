// Local prototype navigation only. Server-side authorization remains authoritative.
import {pageMode} from "./page-environment.mjs";
import {mountHostedLifePath} from "./hosted-lifepath-ui.mjs";
import {mountCatalog} from "./service-catalog.mjs";
import {mountTracking} from "./application-tracking.mjs";
import {mountLifePath} from "./lifepath-ui.mjs";
import {mountOfficerReview} from "./officer-review.mjs";
import {mountSmartAccess} from "./smart-access.mjs";
import {mountOfficerQueue} from "./officer-queue.mjs";

const remoteRecordPrefixes=Object.freeze({"birth-certificate":"BIRTH","marriage-certificate":"MARRIAGE","death-certificate":"DEATH","land-deed-copy":"LAND","police-clearance":"POLICE","tin-registration":"TIN","vehicle-revenue-licence":"VEHICLE","income-certificate":"INCOME","trade-licence":"TRADE","national-id":"NIC","driving-licence":"DRIVING","birth-registration":"BIRTHREG","vehicle-transfer":"TRANSFER","land-transfer":"LANDTRANSFER","statutory-declarations":"DECLARATION","residence-certificate":"RESIDENCE","business-name-registration":"BUSINESS","nic-endorsement":"ENDORSEMENT","street-building-line":"STREETLINE","building-plan-approval":"BUILDINGPLAN","certificate-of-conformity":"CONFORMITY","disability-assistance":"DISABILITY","educational-assistance":"EDUCATION","cemetery-permission":"CEMETERY","lost-passport":"LOSTPASSPORT","passport-amendment":"PASSPORTCHANGE","driving-licence-duplicate":"DRIVINGDUP","marriage-registration":"MARRIAGEREG","marriage-certificate-correction":"MARRIAGEFIX","medical-appointments":"MEDICAL","civic-maintenance-report":"CIVIC"});
export function sampleRecordChoices(service){
 const prefix=Object.hasOwn(remoteRecordPrefixes,service)?remoteRecordPrefixes[service]:null;
 return prefix?["SAMPLE-"+prefix+"-01","SAMPLE-"+prefix+"-02"]:[];
}
export const hybridPreparationIds=Object.freeze(["national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction"]);
export function sampleDeliveryChoices(service){
 if(!Object.hasOwn(remoteRecordPrefixes,service))return [];
 if(hybridPreparationIds.includes(service))return ["authority_followup"];
 return ["birth-certificate","marriage-certificate","death-certificate","land-deed-copy"].includes(service)?["post","collect"]:["digital_followup"];
}
export function validSampleRequestDetails(record){
 return sampleRecordChoices(record?.service).includes(record?.sampleRecord)&&sampleDeliveryChoices(record?.service).includes(record?.delivery);
}

const evidenceNames=Object.freeze({"birth-certificate":["Birth register entry","Applicant identification"],"marriage-certificate":["Marriage register entry","Applicant identification"],"death-certificate":["Death register entry","Applicant identification"],"land-deed-copy":["Land registry index","Deed or extract record"],"police-clearance":["Applicant identity record","Residence history record"],"tin-registration":["Taxpayer identity record","Registration category record"],"vehicle-revenue-licence":["Vehicle registration record","Insurance and eligibility record"],"income-certificate":["Sample income evidence","Sample local review record"],"trade-licence":["Business premises record","Sample inspection preparation record"],"national-id":["Applicable DRP form, birth record and prescribed photograph acknowledgement.","Lost card: police complaint. Amendment: existing card and supporting evidence."],"driving-licence":["NIC or accepted identification and required birth record.","Current NTMI medical certificate within the prescribed validity period."],"birth-registration":["Birth evidence such as hospital record; other registrar-specified documents.","Delayed or corrected records may need additional evidence."],"vehicle-transfer":["MTA 6 and MTA 8, registration certificate and valid revenue licence.","Transferee NIC, required certified photograph and consent records; mortgage or lease release if applicable."],"land-transfer":["Existing deed or title records and supporting records requested by the notary.","Instrument prepared and attested by authorized notary."],"statutory-declarations":["Ask receiving authority which declaration and identity evidence are required.","Complete signature, oath or attestation through authorized person; HARIMAGA cannot attest."],"residence-certificate":["Confirm residence evidence accepted by GN and any required DS certification.","Request appropriate GN certification; arrange DS attestation if needed."],"business-name-registration":["Applicable business-name form and business particulars.","Confirm required local evidence and GN recommendation."],"nic-endorsement":["DRP form and originals for selected category.","Photo acknowledgement and category-specific evidence."],"street-building-line":["Survey plan and relevant property documents as specified.","Submit application and plans; arrange verification as directed."],"building-plan-approval":["Completed application, professional building plans, survey/property documents.","Applicable clearances specified by authority."],"certificate-of-conformity":["Approved plan or permit and completion confirmations.","Required supporting certificates and records."],"disability-assistance":["Relevant application and evidence requested by social services.","Medical evidence where required; never upload actual medical data here."],"educational-assistance":["Confirm education, income and programme-specific evidence.","Attend designated office only if required; follow official review instructions."],"cemetery-permission":["Ask council which permission and records are required.","Obtain required council permission before activity."],"lost-passport":["Loss complaint form and requested police or identity records.","Available lost passport information."],"passport-amendment":["Existing passport, alteration application, originals/copies of evidence for requested change.","Submit to Immigration; alterations are entered only if department accepts request."],"driving-licence-duplicate":["Confirm prescribed identification and lost/damaged licence evidence.","For name change, applicable birth, marriage, divorce or other evidence."],"marriage-registration":["Applicable notice and identity/civil-status documents specified by registrar.","Divorce, death or foreign civil-status evidence where applicable."],"marriage-certificate-correction":["Existing certificate and evidence for correction.","Court records where required."],"medical-appointments":["Fictional clinic session request","Sample appointment conditions"],"civic-maintenance-report":["Fictional council issue reference","Sample area record"]});
export function sampleEvidenceItems(record,labels=evidenceNames){
 if(!validSampleRequestDetails(record))return [];
 const names=labels[record.service];
 if(!Array.isArray(names)||names.length!==2||names.some(n=>typeof n!=="string"||!n.trim()))return [];
 return names.map((name,i)=>({id:record.sampleRecord+(i===0?"-A":"-B"),name}));
}
export function downloadDemoDocument(filename,lines){
 if(!/^HARIMAGA-DEMO-[a-zA-Z0-9-]+\.html$/.test(filename)||!Array.isArray(lines)||!lines.length||lines.length>32||lines.some(line=>typeof line!=="string"||line.length>4000))throw Error("Invalid sample download");
 const origin=globalThis.location;
 if(origin?.protocol!=="http:"||!["127.0.0.1","localhost"].includes(origin.hostname))return;
 const escape=value=>value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
 const lang=["en","si","ta"].includes(document.documentElement.lang)?document.documentElement.lang:"en";
 const hints={en:"Open in your browser and choose Print / Save as PDF.",si:"බ්‍රවුසරයෙන් විවෘත කර මුද්‍රණය හෝ PDF ලෙස සුරකින්න.",ta:"உலாவியில் திறந்து அச்சிடவும் அல்லது PDF ஆகச் சேமிக்கவும்."};
 const content='<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>HARIMAGA AI | Demonstration record</title><style>@page{size:A4;margin:17mm}*{box-sizing:border-box}body{margin:0;background:#edf1f7;color:#172b45;font:15px/1.65 system-ui,sans-serif}main{max-width:190mm;margin:24px auto;background:white;padding:22px 30px;border-top:6px solid #173c75}header{border-bottom:1px solid #b8c6d7;padding-bottom:16px}h1{font-size:25px;margin:0}h2{font-size:19px;overflow-wrap:anywhere}.notice{border:2px solid #98561b;padding:12px;color:#783b0c;font-weight:bold;margin:18px 0}.entry{border-bottom:1px solid #dbe3ed;padding:10px 0;overflow-wrap:anywhere;break-inside:avoid}footer{margin-top:24px;border-top:2px solid #173c75;padding-top:12px;font-size:12px;font-weight:bold}.hint{font-size:13px;color:#475569}@media print{body{background:white}main{padding:0;margin:0;max-width:none}.hint{display:none}}</style></head><body><main><header><h1>HARIMAGA AI</h1><p>Independent student prototype</p></header><p class="notice">DEMONSTRATION ONLY — NOT AN OFFICIAL GOVERNMENT DOCUMENT</p><h2>'+escape(lines[0])+'</h2>'+lines.slice(1).map(line=>'<div class="entry">'+escape(line)+'</div>').join("")+'<footer>NO REAL GOVERNMENT RECORD, PAYMENT OR LEGAL ENTITLEMENT.</footer><p class="hint">'+escape(hints[lang])+'</p></main></body></html>';
 const blob=new Blob([content],{type:"text/html;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 try{a.href=url;a.download=filename;document.body.append(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
export function portalPathFor(session) {
    if (session?.authenticated !== true || typeof session.uid !== "string" ||
        !session.uid.trim()) return null;
    if (session.role === "citizen") return "../portal/citizen.html";
    if (session.role === "officer" && typeof session.departmentId === "string" &&
        session.departmentId.trim()) return "../portal/officer.html";
    return null;
}

export function sameSession(candidate, current) {
    return Boolean(candidate && current && candidate.authenticated === true &&
        current.authenticated === true && typeof current.uid === "string" &&
        current.uid.trim() && candidate.uid === current.uid &&
        candidate.role === current.role &&
        candidate.departmentId === current.departmentId);
}

export async function mountPortal({
    doc = document,
    origin = location.origin,
    loadClient = async () => (await import("./page-bootstrap.mjs")).client,
    navigate = url => location.replace(url),
    reload = () => location.reload(),
    events = globalThis
} = {}) {
    const content = doc.getElementById("portalContent");
    const status = doc.getElementById("portalStatus");
    const logout = doc.getElementById("portalSignOut");
    const back = doc.getElementById("portalLogin");
    if (!content || !status || !logout || !back) return;
    const role = content.dataset.role;
    const guestLink=doc.getElementById("portalGuestLink");
    const accountLabel=doc.getElementById("portalVerifiedAccount");
    const accountDepartment=doc.getElementById("portalVerifiedDepartment");
    function renderAccount(verified){
        if(guestLink)guestLink.hidden=Boolean(verified);
        if(accountLabel)accountLabel.hidden=!verified;
        if(accountDepartment)accountDepartment.textContent=verified?verified.departmentId.replace(/^department_/,"").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase()):"";
        if(accountLabel)logout.hidden=!verified;
    }
    const mode = pageMode(origin);
    const hosted = mode === "hosted";
    let client;
    let session = null;
    let busy = true;
    let disposed = false;
    let stopCatalog = () => {};
    let stopTracking = () => {};
    let stopLifePath = () => {};
    let stopOfficerReview = () => {};
    let stopSmartAccess = () => {};
    let stopOfficerQueue = () => {};
    let stopRemoteReview = () => {};

    function lock(message) {
        stopCatalog();
        stopTracking();
        stopLifePath();
        stopOfficerReview();
        stopSmartAccess();
        stopOfficerQueue();
        stopRemoteReview();
        content.hidden = true;
        logout.disabled = true;
        renderAccount(null);
        back.hidden = false;
        status.textContent = message;
    }

    lock(hosted ? "Checking your hosted session..." : "Checking your local session...");
    events.addEventListener?.("pagehide", () => {
        disposed = true;
        session = null;
        lock("Session must be verified again.");
    });
    events.addEventListener?.("pageshow", event => {
        if (event.persisted) reload();
    });
    logout.addEventListener("click", async () => {
        if (busy || disposed || !session) return;
        busy = true;
        session = null;
        lock("Signing out...");
        back.hidden = true;
        try {
            await client.signOut();
            if (client.getSession()) throw new Error("Session remains");
            if (!disposed) navigate("../authentication/signin.html");
        } catch {
            if (!disposed) {
                lock("Sign-out could not be verified. Reload this page before continuing.");
                back.hidden = true;
            }
        }
    });

    try {
        if (!mode || !["citizen", "officer"].includes(role)) {
            throw new Error("Unsupported role route");
        }
        client = await loadClient();
        const restored = await client.restoreSession();
        if (disposed) return;
        const current = client.getSession();
        if (!restored && !current) {
            lock("Sign in to continue.");
            navigate("../authentication/signin.html");
            return;
        }
        if (!sameSession(restored, current)) throw new Error("Session mismatch");
        if (current.role !== role || !portalPathFor(current)) {
            lock("This account is not authorized for this portal.");
            navigate("../authentication/signin.html");
            return;
        }
        session = current;
        busy = false;
        status.textContent = (hosted ? "Verified hosted " : "Verified local ") + role + " session.";
        back.hidden = true;
        content.hidden = false;
        logout.disabled = false;
        renderAccount(role==="officer"?current:null);
        if (role === "citizen") {
            stopCatalog = mountCatalog({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopTracking = mountTracking({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopLifePath = (hosted ? mountHostedLifePath : mountLifePath)({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopSmartAccess = mountSmartAccess({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
        } else if (role === "officer") {
            const heading=doc.getElementById("officerDepartmentHeading");
            if(heading)heading.textContent=current.departmentId.replace(/^department_/,"").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase())+" review desk";
            const counter=doc.getElementById("officerCounterPanel");
            if(counter)counter.hidden=current.departmentId!=="department_immigration_emigration";
            if (!hosted) stopRemoteReview = mountRemoteReview({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopOfficerReview = mountOfficerReview({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopOfficerQueue = mountOfficerQueue({doc, client, isActive: () =>
                current.departmentId === "department_immigration_emigration" &&
                !disposed && !busy && sameSession(session, client.getSession())});
        }
    } catch {
        if (!disposed) lock(hosted ? "Hosted session verification failed. Reload or return to sign in." : "Local session verification failed. Reload or return to sign in.");
    }
}

if (typeof document !== "undefined" && document.getElementById("portalContent")) {
    void mountPortal();
}

function mountRemoteReview({doc,client,isActive}){
 const panel=doc.getElementById("remoteOfficerPanel");
 if(!panel)return ()=>{};
 const load=doc.getElementById("remoteOfficerLoad"),select=doc.getElementById("remoteOfficerSelect"),ack=doc.getElementById("remoteOfficerAck"),complete=doc.getElementById("remoteOfficerComplete"),status=doc.getElementById("remoteOfficerStatus");
 const services=Object.freeze({"department_registrar_general":["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","birth-registration","land-transfer","marriage-registration","marriage-certificate-correction"],"department_police":["police-clearance"],"department_inland_revenue":["tin-registration"],"department_provincial_revenue":["vehicle-revenue-licence"],"department_divisional_secretariat":["income-certificate","residence-certificate","business-name-registration","nic-endorsement","disability-assistance","educational-assistance"],"department_local_government":["trade-licence","street-building-line","building-plan-approval","certificate-of-conformity","cemetery-permission","civic-maintenance-report"],"department_registration_persons":["national-id"],"department_motor_traffic":["driving-licence","vehicle-transfer","driving-licence-duplicate"],"department_justice":["statutory-declarations"],"department_immigration_emigration":["lost-passport","passport-amendment"],"department_health":["medical-appointments"]});
 const assigned=services[client.getSession()?.departmentId];
 const detail=doc.getElementById("remoteOfficerDetails");
 const filter=doc.getElementById("remoteOfficerFilter"),inbox=doc.getElementById("remoteOfficerInbox");
 const metrics=["remoteOfficerTotal","remoteOfficerNew","remoteOfficerReviewing"].map(id=>doc.getElementById(id));
 let loaded=false;
 const kinds={"police-clearance":"clearance","tin-registration":"tax_registration","vehicle-revenue-licence":"revenue_renewal","income-certificate":"income_precheck","trade-licence":"trade_precheck","national-id":"attendance_precheck","driving-licence":"attendance_precheck","birth-registration":"attendance_precheck","vehicle-transfer":"attendance_precheck","land-transfer":"attendance_precheck","statutory-declarations":"attendance_precheck","residence-certificate":"attendance_precheck","business-name-registration":"attendance_precheck","nic-endorsement":"attendance_precheck","street-building-line":"attendance_precheck","building-plan-approval":"attendance_precheck","certificate-of-conformity":"attendance_precheck","disability-assistance":"attendance_precheck","educational-assistance":"attendance_precheck","cemetery-permission":"attendance_precheck","lost-passport":"attendance_precheck","passport-amendment":"attendance_precheck","driving-licence-duplicate":"attendance_precheck","marriage-registration":"attendance_precheck","marriage-certificate-correction":"attendance_precheck","medical-appointments":"appointment_request","civic-maintenance-report":"maintenance_report"};
 if(!Array.isArray(assigned))return ()=>{};
 const reviewChecks=Object.freeze({"birth-certificate":["Check fictional birth registration reference","Review sample copy count and payment instructions","Explain postal delivery or registrar collection"],"marriage-certificate":["Check fictional marriage registration reference","Review sample copy count and payment instructions","Explain postal delivery or registrar collection"],"death-certificate":["Check fictional death registration reference","Review sample copy count and payment instructions","Explain postal delivery or registrar collection"],"land-deed-copy":["Check fictional registry reference and deed or extract type","Review sample copy count and payment instructions","Explain speed post or land registry collection"],"police-clearance":["Check fictional clearance application category","Review sample police report verification requirements","Explain official payment and clearance tracking"],"tin-registration":["Check fictional taxpayer registration category","Review sample supporting evidence requirements","Explain IRD confirmation and official registration"],"vehicle-revenue-licence":["Check fictional vehicle and insurance requirements","Review emissions and fitness requirements where applicable","Explain provincial renewal and official fee instructions"],"income-certificate":["Confirm sample purpose and relevant divisional secretariat","Review possible evidence with local requirements unconfirmed","Explain mandatory authority review; no income certificate issued"],"trade-licence":["Confirm sample trade category and responsible council","Review supporting records and applicable inspections","Explain council review and official fees; no licence issued"],"national-id":["Check fictional NIC category","Review sample DRP form and identity evidence","Explain certifying officer and identity verification"],"driving-licence":["Check fictional driving licence category","Review sample identification and medical certificate","Explain official medical, written and practical requirements"],"birth-registration":["Check fictional birth registration category","Review sample birth evidence and delayed registration requirements","Explain registrar attendance and registration"],"vehicle-transfer":["Check fictional vehicle transfer category","Review sample MTA 6 and MTA 8 supporting records","Explain DMT submission and ownership verification"],"land-transfer":["Check fictional land registry procedure","Review sample title and notarial instrument preparation","Explain authorized notary and registry submission"],"statutory-declarations":["Check fictional declaration purpose","Review sample declaration and identity evidence","Explain authorized signature, oath or attestation"],"residence-certificate":["Check fictional residence certification purpose","Review sample residence evidence requirements","Explain GN certification and DS attestation if required"],"business-name-registration":["Check fictional business type and provincial route","Review sample business form and supporting records","Explain designated registration authority"],"nic-endorsement":["Check fictional NIC endorsement category","Review sample form, photograph and category evidence","Explain certifying officer and DS countersignature"],"street-building-line":["Check fictional street or building line request","Review sample survey and property evidence","Explain council verification and certificate process"],"building-plan-approval":["Check fictional planning jurisdiction","Review sample plans, property documents and clearances","Explain technical review, inspection and official permit"],"certificate-of-conformity":["Check fictional approved plan and completion category","Review sample completion confirmations and supporting records","Explain official conformity inspection"],"disability-assistance":["Check fictional assistance programme and routing","Review sample social services evidence requirements","Explain official assessment; no eligibility decision"],"educational-assistance":["Check fictional educational assistance programme","Review sample education and income evidence","Explain official assessment and attendance if required"],"cemetery-permission":["Check fictional council and cemetery permission category","Review sample permission record requirements","Explain council permission before activity"],"lost-passport":["Check fictional lost passport replacement category","Review sample loss report and identity evidence","Explain official loss reporting and identity verification"],"passport-amendment":["Check fictional passport amendment category","Review sample alteration and supporting evidence","Explain Immigration decision and submission"],"driving-licence-duplicate":["Check fictional duplicate driving licence category","Review sample identity and lost or damaged licence evidence","Explain DMT replacement verification"],"marriage-registration":["Check fictional marriage registration category","Review sample notice and civil status evidence","Explain official notice and authorized registrar"],"marriage-certificate-correction":["Check fictional marriage correction category","Review sample certificate, correction evidence and court requirements","Explain applicable court or registrar procedure"],"medical-appointments":["Check fictional preferred clinic session","Review sample appointment availability and attendance requirements","Acknowledge request only; no hospital booking or medical assessment"],"civic-maintenance-report":["Check fictional council area and issue category","Review sample maintenance incident reference","Acknowledge report review; no real dispatch or repair confirmed"]});
 const checklist=doc.createElement("fieldset");checklist.id="remoteOfficerChecks";checklist.hidden=true;
 const start=doc.createElement("button");start.id="remoteOfficerStart";start.type="button";start.className="btn btn-primary";start.textContent="Start sample review";
 const correct=doc.createElement("button");correct.id="remoteOfficerCorrect";correct.type="button";correct.className="btn btn-outline";correct.textContent="Request sample corrections";
 detail.after(start,checklist,correct);
 let selectedReference=null,boxes=[];
 let rows=[],busy=false,stopped=false;
 const active=()=>!stopped&&isActive();
 function visibleRows(){return rows.filter(r=>!filter||filter.value==="all"||filter.value===r.status);}
 function populate(preferred){
  select.replaceChildren();for(const r of visibleRows()){const o=doc.createElement("option");o.value=r.reference;o.textContent=r.service.replaceAll("-"," ")+" · "+r.reference;select.append(o);}
  if(visibleRows().some(r=>r.reference===preferred))select.value=preferred;
 }
 function sync(){
  load.disabled=!active()||busy;
  select.disabled=ack.disabled=!active()||busy||!visibleRows().length;
  if(filter)filter.disabled=!active()||busy||!loaded;
  metrics.forEach((m,i)=>{if(m)m.textContent=active()&&loaded?String([rows.length,rows.filter(r=>r.status==="received").length,rows.filter(r=>r.status==="in_review").length][i]):"—";});
  if(inbox){inbox.replaceChildren();if(active())for(const r of visibleRows()){const button=doc.createElement("button");button.type="button";button.className="hm-officer-inbox-item";button.disabled=busy;button.setAttribute("aria-pressed",String(r.reference===select.value));const name=doc.createElement("strong"),state=doc.createElement("span"),ref=doc.createElement("small");name.textContent=r.service.replaceAll("-"," ");state.textContent=r.status==="received"?"Awaiting review":"In review";ref.textContent=r.reference;button.append(name,state,ref);button.addEventListener("click",()=>{select.value=r.reference;sync();});inbox.append(button);}if(active()&&loaded&&!visibleRows().length)inbox.textContent="No matching requests in the loaded queue.";}
  const chosen=active()?rows.find(r=>r.reference===select.value):null;
  const key=chosen?chosen.reference+":"+chosen.revision:null;
  if(key!==selectedReference){
   selectedReference=key;ack.checked=false;boxes=[];checklist.replaceChildren();
   if(chosen?.status==="in_review"){
    const legend=doc.createElement("legend");legend.textContent="Confirm each fictional review checkpoint";checklist.append(legend);
    for(const text of reviewChecks[chosen.service]){
     const label=doc.createElement("label");label.className="form-label";label.style.display="block";
     const box=doc.createElement("input");box.type="checkbox";box.value=text;box.addEventListener("change",sync);boxes.push(box);
     label.append(box,doc.createTextNode(" "+text));checklist.append(label);
    }
   }
  }
  const reviewing=chosen?.status==="in_review";
  start.disabled=!active()||busy||chosen?.status!=="received"||!ack.checked;
  correct.disabled=!active()||busy||!reviewing||!ack.checked;
  checklist.hidden=!reviewing;checklist.disabled=!active()||busy;
  complete.disabled=!active()||busy||!ack.checked||!reviewing||boxes.length!==3||!boxes.every(box=>box.checked);
  detail.replaceChildren();
  if(chosen){
   const fields=[["Service",chosen.service.replaceAll("-"," ")],["Status",chosen.status.replaceAll("_"," ")],["Request reference",chosen.reference],["Sample type",chosen.kind.replaceAll("_"," ")],["Quantity",String(chosen.copies)],["Sample record",chosen.sampleRecord],["Delivery preference",chosen.delivery.replaceAll("_"," ")]];
   const dl=doc.createElement("dl");for(const [label,value] of fields){const dt=doc.createElement("dt"),dd=doc.createElement("dd");dt.textContent=label;dd.textContent=value;dl.append(dt,dd);}detail.append(dl);
   const title=doc.createElement("h5");title.textContent="Fictional supporting evidence";detail.append(title);const list=doc.createElement("ul");for(const e of sampleEvidenceItems(chosen)){const li=doc.createElement("li");li.textContent=e.name+" ("+e.id+")";list.append(li);}detail.append(list);
   if(chosen.service==="medical-appointments"||chosen.service==="civic-maintenance-report"){const p=doc.createElement("p");p.textContent=chosen.service==="medical-appointments"?(chosen.sampleRecord.endsWith("-01")?"Morning clinic request":"Afternoon clinic request"):(chosen.sampleRecord.endsWith("-01")?"Streetlight outage, Zone A":"Missed waste collection, Zone B");detail.append(p);}
  }else detail.textContent="Select a pending request to inspect its evidence and review checkpoints.";
 }
 function clear(){loaded=false;rows=[];select.replaceChildren();ack.checked=false;if(filter)filter.value="all";sync();}
 function valid(r){return r&&Object.keys(r).length===9&&validSampleRequestDetails(r)&&Number.isInteger(r.revision)&&r.revision>=0&&r.revision<=100&&r.prototype===true&&assigned.includes(r.service)&&typeof r.reference==="string"&&/^DEMO-[a-f0-9-]{36}$/.test(r.reference)&&["received","in_review"].includes(r.status)&&[1,2,3].includes(r.copies)&&(kinds[r.service]?r.kind===kinds[r.service]&&r.copies===1:r.service==="land-deed-copy"?["deed","extract"].includes(r.kind):r.kind==="certificate");}
 async function run(action){
  if(!active()||busy)return;
  const reference=select.value,chosen=rows.find(r=>r.reference===reference);
  if(action!=="officer_list"&&(!chosen||!ack.checked))return;
  if(action==="officer_start"&&chosen.status!=="received")return;
  if(action==="officer_correct"&&chosen.status!=="in_review")return;
  if(action==="officer_complete"&&(chosen.status!=="in_review"||boxes.length!==3||!boxes.every(box=>box.checked)))return;
  const checks=boxes.map(box=>box.value);
  busy=true;sync();
  try{
   const result=await client.call("manageRemoteDemoRequest",action==="officer_list"?{action}:{action,reference,ack:true,revision:chosen.revision,...(action==="officer_complete"?{checks}:{})});
   if(!active())return;
   if(result?.prototype!==true||Object.keys(result).length!==2)throw Error();
   if(action!=="officer_list"){
    const expected={officer_start:"in_review",officer_correct:"correction_requested",officer_complete:["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","vehicle-revenue-licence"].includes(chosen.service)?"awaiting_payment":"demo_completed"}[action];
    const record=result.record;
    if(record?.reference!==reference||record.service!==chosen.service||record.revision!==chosen.revision+1||record.status!==expected||!valid({...record,status:"received"}))throw Error();
    if(action==="officer_start"){rows=rows.map(r=>r.reference===reference?record:r);if(filter)filter.value="all";populate(reference);ack.checked=false;status.textContent="Sample review started.";}
    else{rows=rows.filter(r=>r.reference!==reference);populate();ack.checked=false;status.textContent=action==="officer_correct"?"Sample corrections requested. Refresh pending requests.":"Internal sample review completed. Refresh pending requests.";}
   }else{
    if(!Array.isArray(result.records)||result.records.length>25||!result.records.every(valid)||new Set(result.records.map(r=>r.reference)).size!==result.records.length)throw Error();
    clear();rows=result.records;loaded=true;populate();
    status.textContent=rows.length?rows.length+" pending sample requests.":"No pending sample requests.";
   }
  }catch{if(active()){clear();status.textContent="Department request operation unavailable or denied. Refresh to verify.";}}
  finally{busy=false;if(active())sync();else clear();}
 }
 load.addEventListener("click",()=>void run("officer_list"));
 start.addEventListener("click",()=>void run("officer_start"));
 correct.addEventListener("click",()=>void run("officer_correct"));
 complete.addEventListener("click",()=>void run("officer_complete"));
 if(filter)filter.addEventListener("change",()=>{const previous=select.value;populate(previous);ack.checked=false;sync();});
 select.addEventListener("change",()=>{ack.checked=false;sync();});
 ack.addEventListener("change",sync);
 panel.hidden=false;sync();
 return ()=>{stopped=true;clear();panel.hidden=true;status.textContent="Session ended.";};
}
