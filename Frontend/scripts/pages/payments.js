import { bootPlatform } from "../core/app.js";
import { createEl } from "../utils/dom.js";
import { resolveRootUrl } from "../core/config.js";
import { sameSession, downloadDemoDocument } from "../../js/integration/role-navigation.mjs";

const localDemo=location.protocol==="http:"&&["127.0.0.1","localhost"].includes(location.hostname);
const bills=Object.freeze({"traffic-fines":["SAMPLE-FINE-001",2500],"assessment-tax":["SAMPLE-TAX-001",1500]});
const feeUnits=Object.freeze({"birth-certificate":200,"marriage-certificate":200,"death-certificate":200,"land-deed-copy":300,"police-clearance":1000,"vehicle-revenue-licence":1500});
const feeTitles={
 en:{"birth-certificate":"Birth certificate copy","marriage-certificate":"Marriage certificate copy","death-certificate":"Death certificate copy","land-deed-copy":"Land deed or extract","police-clearance":"Police clearance","vehicle-revenue-licence":"Vehicle revenue licence"},
 si:{"birth-certificate":"උප්පැන්න සහතික පිටපත","marriage-certificate":"විවාහ සහතික පිටපත","death-certificate":"මරණ සහතික පිටපත","land-deed-copy":"ඉඩම් ඔප්පු හෝ උද්ධෘතය","police-clearance":"පොලිස් නිෂ්කාශන සහතිකය","vehicle-revenue-licence":"වාහන ආදායම් බලපත්‍රය"},
 ta:{"birth-certificate":"பிறப்புச் சான்றிதழ் நகல்","marriage-certificate":"திருமணச் சான்றிதழ் நகல்","death-certificate":"இறப்புச் சான்றிதழ் நகல்","land-deed-copy":"காணி உறுதி அல்லது பதிவுச் சுருக்கம்","police-clearance":"பொலிஸ் தடையின்மைச் சான்றிதழ்","vehicle-revenue-licence":"வாகன வருமான அனுமதிப்பத்திரம்"}
};
const feePending={en:"A sample fee appears here after departmental review is complete. No payment is required before review.",si:"දෙපාර්තමේන්තු සමාලෝචනයෙන් පසු ආදර්ශ ගාස්තුව මෙහි දිස්වේ. සමාලෝචනයට පෙර ගෙවීමක් අවශ්‍ය නොවේ.",ta:"திணைக்களப் பரிசீலனை முடிந்த பின் மாதிரிக் கட்டணம் இங்கே தோன்றும். அதற்கு முன் கட்டணம் தேவையில்லை."};
const testCards=Object.freeze({"DEMO-CARD-APPROVE":"0001","DEMO-CARD-DECLINE":"0002"});
const gatewayWords={
 en:{gateway:"HARIMAGA payment gateway · SANDBOX",choose:"Choose a fictional test card",approve:"Approve · demo card 0001",decline:"Decline · demo card 0002",holder:"DEMO CITIZEN",card:"TEST CREDIT CARD · NOT VALID",authorization:"Sandbox authorization",declined:"Test bank declined this payment. No funds moved and no receipt was created. Choose the approving card to try again.",authorizing:"Authorizing sandbox payment…",none:"Select a test card"},
 si:{gateway:"HARIMAGA ආදර්ශ ගෙවීම් ද්වාරය",choose:"මනඃකල්පිත පරීක්ෂණ කාඩ්පත තෝරන්න",approve:"අනුමත කරන්න · 0001",decline:"ප්‍රතික්ෂේප කරන්න · 0002",holder:"ආදර්ශ පුරවැසියා",card:"පරීක්ෂණ කාඩ්පත · වලංගු නොවේ",authorization:"ආදර්ශ අනුමැතිය",declined:"ආදර්ශ බැංකුව ගෙවීම ප්‍රතික්ෂේප කළේය. මුදල් හුවමාරු නොවීය. ලදුපතක් නිකුත් නොවීය. අනුමත කාඩ්පත තෝරන්න.",authorizing:"ආදර්ශ ගෙවීම තහවුරු වෙමින්…",none:"කාඩ්පතක් තෝරන්න"},
 ta:{gateway:"HARIMAGA மாதிரிக் கட்டண நுழைவாயில்",choose:"கற்பனைச் சோதனை அட்டையைத் தேர்ந்தெடுக்கவும்",approve:"அங்கீகாரம் · 0001",decline:"நிராகரிப்பு · 0002",holder:"மாதிரிக் குடிமகன்",card:"சோதனைக் கடன் அட்டை · செல்லாது",authorization:"மாதிரி அங்கீகாரம்",declined:"மாதிரி வங்கி கட்டணத்தை நிராகரித்தது. பணம் பரிமாறப்படவில்லை; ரசீது உருவாக்கப்படவில்லை. அங்கீகார அட்டையைத் தேர்ந்தெடுக்கவும்.",authorizing:"மாதிரிக் கட்டணம் அங்கீகரிக்கப்படுகிறது…",none:"அட்டையைத் தேர்ந்தெடுக்கவும்"}
};
const words={
 en:{heading:"Pay inside HARIMAGA",notice:"Demonstration only. No money is transferred. Amounts and bills are fictional.",signIn:"Sign in to pay",loading:"Loading your sample bills…",ready:"Sample bills verified",error:"Payment status unavailable. Refresh to check before confirming again.",refresh:"Refresh status",fine:"Sample traffic fine",tax:"Sample council assessment tax",fineDetail:"Fictional speeding offence · Sample police division",taxDetail:"Fictional property assessment · Sample municipal council",unpaid:"Awaiting sample payment",paid:"Sample payment completed",ack:"I confirm this is a fictional payment. No real money will move.",pay:"Confirm sample payment",receipt:"DEMONSTRATION RECEIPT — NOT VALID FOR OFFICIAL USE",bill:"Bill reference",amount:"Amount",date:"Paid at",ref:"Receipt reference",print:"Print sample receipt"},
 si:{heading:"HARIMAGA තුළ ගෙවන්න",notice:"ආදර්ශයක් පමණි. මුදල් හුවමාරු නොවේ. මුදල් ප්‍රමාණ හා බිල්පත් මනඃකල්පිතය.",signIn:"ගෙවීමට පිවිසෙන්න",loading:"ආදර්ශ බිල්පත් පූරණය වේ…",ready:"ආදර්ශ බිල්පත් තහවුරු විය",error:"ගෙවීම් තත්ත්වය ලබාගත නොහැක. නැවත තහවුරු කිරීමට පෙර තත්ත්වය පරීක්ෂා කරන්න.",refresh:"තත්ත්වය පරීක්ෂා කරන්න",fine:"ආදර්ශ රථවාහන දඩය",tax:"ආදර්ශ සභා වරිපනම",fineDetail:"මනඃකල්පිත අධික වේග වරද · ආදර්ශ පොලිස් කොට්ඨාසය",taxDetail:"මනඃකල්පිත දේපළ වරිපනම · ආදර්ශ නගර සභාව",unpaid:"ආදර්ශ ගෙවීම බලාපොරොත්තුවෙන්",paid:"ආදර්ශ ගෙවීම සම්පූර්ණයි",ack:"මෙය මනඃකල්පිත ගෙවීමක් බව තහවුරු කරමි. සැබෑ මුදල් හුවමාරු නොවේ.",pay:"ආදර්ශ ගෙවීම තහවුරු කරන්න",receipt:"ආදර්ශ ලදුපත — නිල භාවිතයට වලංගු නොවේ",bill:"බිල්පත් යොමු අංකය",amount:"මුදල",date:"ගෙවූ වේලාව",ref:"ලදුපත් යොමු අංකය",print:"ආදර්ශ ලදුපත මුද්‍රණය කරන්න"},
 ta:{heading:"HARIMAGA இல் செலுத்தவும்",notice:"முன்மாதிரி மட்டும். பணம் பரிமாறப்படாது. தொகைகளும் கட்டணப் பட்டியல்களும் கற்பனையானவை.",signIn:"செலுத்த உள்நுழையவும்",loading:"மாதிரிக் கட்டணங்கள் ஏற்றப்படுகின்றன…",ready:"மாதிரிக் கட்டணங்கள் சரிபார்க்கப்பட்டன",error:"கட்டண நிலை கிடைக்கவில்லை. மீண்டும் உறுதிசெய்யும் முன் நிலையைப் புதுப்பிக்கவும்.",refresh:"நிலையைப் புதுப்பிக்கவும்",fine:"மாதிரிப் போக்குவரத்து அபராதம்",tax:"மாதிரிச் சபை ஆதன வரி",fineDetail:"கற்பனையான வேக மீறல் · மாதிரிப் பொலிஸ் பிரிவு",taxDetail:"கற்பனையான ஆதன வரி · மாதிரி மாநகர சபை",unpaid:"மாதிரிக் கட்டணம் நிலுவையில்",paid:"மாதிரிக் கட்டணம் நிறைவடைந்தது",ack:"இது கற்பனைக் கட்டணம் என உறுதிசெய்கிறேன். உண்மையான பணம் பரிமாறப்படாது.",pay:"மாதிரிக் கட்டணத்தை உறுதிசெய்யவும்",receipt:"மாதிரி ரசீது — அதிகாரப்பூர்வ பயன்பாட்டுக்குச் செல்லாது",bill:"கட்டணக் குறிப்பு",amount:"தொகை",date:"செலுத்திய நேரம்",ref:"ரசீதுக் குறிப்பு",print:"மாதிரி ரசீதை அச்சிடவும்"}
};
export function validateDemoPayments(result){
 if(result?.prototype!==true||Object.keys(result).length!==2||!Array.isArray(result.payments)||result.payments.length<2||result.payments.length>8||new Set(result.payments.map(v=>v?.service)).size!==result.payments.length||!Object.keys(bills).every(k=>result.payments.some(v=>v?.service===k)))throw Error("Invalid payment list");
 for(const v of result.payments){
  const bill=Object.hasOwn(bills,v?.service)?bills[v.service]:null;
  const fee=Object.hasOwn(feeUnits,v?.service)?feeUnits[v.service]:null;
  const expected=bill?v.bill===bill[0]&&v.amount===bill[1]:fee!==null&&typeof v.bill==="string"&&/^DEMO-[a-f0-9-]{36}$/.test(v.bill)&&([1,2,3].some(n=>v.amount===fee*n))&&(!["police-clearance","vehicle-revenue-licence"].includes(v.service)||v.amount===fee);
  if(!expected||Object.keys(v).length!==9||v.currency!=="LKR"||v.prototype!==true||!(v.status==="unpaid"&&v.receipt===null&&v.authorization===null&&v.paidAtMs===null||v.status==="demo_paid"&&typeof v.receipt==="string"&&/^DEMO-PAY-[a-f0-9-]{36}$/.test(v.receipt)&&typeof v.authorization==="string"&&/^DEMO-AUTH-[a-f0-9-]{36}$/.test(v.authorization)&&Number.isSafeInteger(v.paidAtMs)&&v.paidAtMs>0&&v.paidAtMs<=8640000000000000))throw Error("Invalid sample bill");
 }
 return result.payments;
}
export function mountDemoPayments(host,service=null,onRows=()=>{},connect=null){
 if(!localDemo||!host)return;
 let api,account,rows=[],busy=false,ready=false,disposed=false,state="loading";
 const selected=new Set(),cardChoices=new Map();
 const requestChanged=()=>{if(current())void load();};
 const lang=()=>words[document.documentElement.lang]||words.en;
 const current=()=>!disposed&&host.isConnected&&account?.role==="citizen"&&sameSession(account,api?.getSession());
 const node=(tag,attrs,children)=>createEl(tag,attrs,children);
 const p=(text)=>node("p",{className:"text-sm mb-2"},[text]);
 function render(){
  const w=lang(),g=gatewayWords[document.documentElement.lang]||gatewayWords.en;
  const status=node("p",{id:"demoPaymentStatus",role:"status","aria-live":"polite"},[g[state]||w[state]]);
  const children=[node("h2",{className:"detail-panel-title"},[w.heading]),p(w.notice),status];
  if(!current())children.push(node("a",{className:"btn btn-primary",href:resolveRootUrl("pages/authentication/signin.html")},[w.signIn]));
  if(current()){
   const refresh=node("button",{id:"demoPaymentRefresh",type:"button",className:"btn btn-outline",onClick:()=>void load()},[w.refresh]);refresh.disabled=busy;children.push(refresh);
   if(service&&Object.hasOwn(feeUnits,service)&&ready&&!rows.some(v=>v.service===service))children.push(p(feePending[document.documentElement.lang]||feePending.en));
   for(const v of rows.filter(x=>!service||x.service===service)){
    const suffix=v.service==="traffic-fines"?"Fine":v.service==="assessment-tax"?"Tax":v.service,paid=v.status==="demo_paid";
    const card=node("article",{className:"surface-card mt-3 hm-demo-payment-card",id:"demoPayment"+suffix},[node("h3",{},[v.service==="traffic-fines"?w.fine:v.service==="assessment-tax"?w.tax:(feeTitles[document.documentElement.lang]||feeTitles.en)[v.service]]),p(v.service==="traffic-fines"?w.fineDetail:v.service==="assessment-tax"?w.taxDetail:w.notice),p(w.bill+": "+v.bill),p(w.amount+": LKR "+v.amount.toLocaleString()),p(paid?w.paid:w.unpaid)]);
    if(paid){card.append(node("h4",{},[w.receipt]),p(w.ref+": "+v.receipt),p(g.authorization+": "+v.authorization),p(w.date+": "+new Date(v.paidAtMs).toLocaleString()),node("button",{id:"demoPaymentDownload"+suffix,type:"button",className:"btn btn-outline",onClick:()=>{if(!current()||!ready||busy||!rows.includes(v))return;downloadDemoDocument("HARIMAGA-DEMO-"+v.receipt+".html",[w.receipt,v.service,w.bill+": "+v.bill,w.amount+": LKR "+v.amount,w.ref+": "+v.receipt,g.authorization+": "+v.authorization,w.date+": "+new Date(v.paidAtMs).toISOString(),w.notice]);}},[({en:"Download printable sample receipt",si:"මුද්‍රණය කළ හැකි ආදර්ශ ලදුපත බාගන්න",ta:"அச்சிடக்கூடிய மாதிரி ரசீதைப் பதிவிறக்கவும்"})[document.documentElement.lang]||"Download sample receipt"]));}
    else{
     const chosen=cardChoices.get(v.service)||"";
     const picker=node("select",{id:"demoCard"+suffix,className:"form-select"},[
      node("option",{value:""},[g.none]),node("option",{value:"DEMO-CARD-APPROVE"},[g.approve]),node("option",{value:"DEMO-CARD-DECLINE"},[g.decline])]);
     picker.value=chosen;picker.disabled=busy||!ready;
     const number=node("strong",{className:"hm-sandbox-card-number"},["DEMO •••• "+(testCards[chosen]||"----")]);
     const visual=node("div",{className:"hm-sandbox-card"},[node("span",{},[g.card]),node("span",{className:"hm-sandbox-card-chip","aria-hidden":"true"}),number,node("span",{},[g.holder])]);
     const ack=node("input",{type:"checkbox",id:"demoPaymentAck"+suffix});ack.checked=selected.has(v.service);ack.disabled=busy||!ready||!Object.hasOwn(testCards,chosen);
     const button=node("button",{type:"button",id:"demoPaymentPay"+suffix,className:"btn btn-primary",onClick:()=>void confirm(v)},[w.pay]);button.disabled=busy||!ready||!ack.checked||!Object.hasOwn(testCards,chosen);
     const sync=()=>{const valid=Object.hasOwn(testCards,picker.value);ack.disabled=busy||!ready||!valid;button.disabled=busy||!ready||!valid||!ack.checked;};
     picker.addEventListener("change",()=>{if(Object.hasOwn(testCards,picker.value))cardChoices.set(v.service,picker.value);else cardChoices.delete(v.service);selected.delete(v.service);ack.checked=false;number.textContent="DEMO •••• "+(testCards[picker.value]||"----");sync();});
     ack.addEventListener("change",()=>{if(ack.checked)selected.add(v.service);else selected.delete(v.service);sync();});
     card.append(node("h4",{},[g.gateway]),visual,node("label",{className:"form-label",for:"demoCard"+suffix},[g.choose]),picker,node("label",{className:"form-label svc-guide-check"},[ack,node("span",{},[w.ack])]),button);
    }
    children.push(card);
   }
  }
  host.replaceChildren(...children);
 }
 async function load(){
  if(!current()||busy)return;busy=true;ready=false;state="loading";render();
  try{const result=await api.call("manageRemoteDemoRequest",{action:"payment_list"});if(!current())return;rows=validateDemoPayments(result);ready=true;state="ready";onRows(rows);}
  catch{if(current()){rows=[];state="error";onRows([]);}}
  finally{busy=false;render();}
 }
 async function confirm(v){
  const card=cardChoices.get(v.service);
  if(!current()||busy||!ready||!selected.has(v.service)||v.status!=="unpaid"||!Object.hasOwn(testCards,card))return;
  busy=true;ready=false;selected.clear();cardChoices.clear();state="authorizing";render();
  try{
   const result=await api.call("manageRemoteDemoRequest",{action:"payment_confirm",service:v.service,bill:v.bill,ack:true,card});
   if(!current())return;
   if(result?.prototype===true&&Object.keys(result).length===2&&result.declined===true){ready=true;state="declined";return;}
   if(result?.prototype!==true||Object.keys(result).length!==2||result.payment?.service!==v.service||result.payment?.status!=="demo_paid")throw Error();
   rows=validateDemoPayments({prototype:true,payments:rows.map(x=>x.service===v.service?result.payment:x)});
   ready=true;state="ready";onRows(rows);dispatchEvent(new Event("hm:sample-payment"));
  }catch{if(current()){rows=[];state="error";onRows([]);}}
  finally{busy=false;render();}
 }
 addEventListener("hm:languagechange",render);
 addEventListener("hm:sample-request",requestChanged);
 addEventListener("pagehide",()=>{disposed=true;account=null;rows=[];selected.clear();cardChoices.clear();removeEventListener("hm:languagechange",render);removeEventListener("hm:sample-request",requestChanged);host.replaceChildren();},{once:true});
 addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 render();
 void (async()=>{try{if(connect){const restored=await connect();api=restored.api;account=restored.account;}else{api=(await import("../../js/integration/page-bootstrap.mjs")).client;account=await api.restoreSession();}if(disposed)return;if(current())await load();else{state="signIn";render();}}catch{if(!disposed){state="error";render();}}})();
}
async function init(){
 await bootPlatform();
 const buttons=document.querySelectorAll("[data-pay-tab]");
 for(const b of buttons){b.setAttribute("aria-controls","payPanel-"+b.dataset.payTab);b.setAttribute("aria-pressed",String(b.classList.contains("is-active")));}
 for(const btn of buttons)btn.addEventListener("click",()=>{
  for(const b of buttons){b.classList.toggle("is-active",b===btn);b.setAttribute("aria-pressed",String(b===btn));}
  for(const id of ["overview","history","failed","reconciliation"]){const panel=document.getElementById("payPanel-"+id);if(panel)panel.hidden=id!==btn.dataset.payTab;}
 });
 if(!localDemo)return;
 const host=document.getElementById("payDemoHost");if(!host)return;
 document.getElementById("payDemoFallback").hidden=true;
 document.getElementById("payDemoUnavailableMetrics").hidden=true;
 document.getElementById("payDemoRefundMetric").hidden=true;
 document.getElementById("payDemoLegacyInfo").hidden=true;
 for(const tab of ["failed","reconciliation"])document.querySelector('[data-pay-tab="'+tab+'"]').hidden=true;
 document.querySelector(".dash-kpi-grid").classList.add("hm-demo-payment-metrics");
 document.getElementById("payDemoCountLabel").textContent="Completed sample payments";
 document.getElementById("payDemoOverviewTitle").textContent="Pay sample bills and download receipts";
 document.getElementById("payDemoHero").textContent="Sample payments";
 document.getElementById("payDemoIntro").textContent="Pay fictional bills and view demonstration receipts. No real money is transferred.";
 document.getElementById("payDemoAction").hidden=true;
 document.getElementById("payDemoBadge").textContent="HARIMAGA sandbox gateway";
 document.getElementById("payDemoSidebar").textContent="Sample payments available";
 document.getElementById("payDemoHistoryNote").textContent="These receipts represent fictional settlements only. View the receipt details in Payment Overview.";
 document.getElementById("payDemoReceiptTemplate").hidden=true;
 document.getElementById("payDemoFailureNote").textContent="A declined test card displays a rejection at checkout. No settlement or receipt is created; real refunds are not supported.";
 mountDemoPayments(host,null,rows=>{
  const paid=rows.filter(v=>v.status==="demo_paid");
  document.getElementById("payDemoCount").textContent=String(paid.length);
  document.getElementById("payDemoReceipts").textContent=String(paid.length);
  const body=document.querySelector("#payPanel-history tbody");
  body.replaceChildren(...(paid.length?paid.map(v=>createEl("tr",{},[v.receipt,v.service,new Date(v.paidAtMs).toLocaleString(),String(v.amount),"Demo paid","Not official"].map(x=>createEl("td",{},[x])))):[createEl("tr",{},[createEl("td",{colspan:"6"},["No sample payments recorded."])])]));
 });
}
if(document.body.dataset.page==="payments")void init();
