import {bootPlatform} from "../core/app.js";
import {createEl,trapFocus} from "../utils/dom.js";
import {resolveRootUrl} from "../core/config.js";
import {validatePage} from "../../js/integration/application-tracking.mjs";
import {sameSession} from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
let client,session,disposed=false,records=[],loaded=false,more=false,url=null,previewGeneration=0,release=null,trigger=null,status="Sign in to view application-linked documents.";
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
function closePreview(){previewGeneration++;release?.();release=null;get("walletPreviewBackdrop").hidden=true;get("walletPreviewBody").replaceChildren();const link=get("walletPreviewDownload");if(link){link.hidden=true;link.removeAttribute("href");}if(url)URL.revokeObjectURL(url);url=null;trigger?.focus();trigger=null;}
async function preview(record){
 if(!active())return;
 closePreview();const generation=previewGeneration;trigger=document.activeElement;
 const body=get("walletPreviewBody");get("walletPreviewTitle").textContent=record.title;body.textContent="Loading document…";get("walletPreviewBackdrop").hidden=false;
 const modal=get("walletPreviewBackdrop").querySelector(".a11y-modal");if(modal)release=trapFocus(modal);get("walletPreviewClose")?.focus();
 try{
  const d=await client.call("getDocument",{documentId:record.documentId,version:record.version});
  if(!active()||generation!==previewGeneration)return;
  const m=d?.metadata,b=d?.contentBase64;
  if(!m||m.documentId!==record.documentId||m.version!==record.version||m.documentTypeId!==record.documentTypeId||m.declaredDocumentType!==record.documentTypeId||m.serviceId!==record.serviceId||m.categoryId!==record.categoryId||m.configurationVersion!==record.configurationVersion||m.mimeType!=="image/jpeg"||m.manualVerificationRequired!==true||!Number.isSafeInteger(m.sizeBytes)||m.sizeBytes<4||m.sizeBytes>5*1024*1024||!Number.isSafeInteger(m.width)||!Number.isSafeInteger(m.height)||m.width<=0||m.height<=0||!Number.isSafeInteger(m.readyAtMs)||!Number.isSafeInteger(m.expiresAtMs)||m.readyAtMs>=m.expiresAtMs||m.expiresAtMs<=Date.now()||typeof b!=="string"||b.length!==Math.ceil(m.sizeBytes/3)*4)throw Error();
  const raw=atob(b);if(raw.length!==m.sizeBytes||btoa(raw)!==b||raw.charCodeAt(0)!==255||raw.charCodeAt(1)!==216||raw.charCodeAt(raw.length-2)!==255||raw.charCodeAt(raw.length-1)!==217)throw Error();
  const objectUrl=URL.createObjectURL(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:"image/jpeg"}));
  const img=new Image();img.src=objectUrl;
  try{await img.decode();if(!active()||generation!==previewGeneration||img.naturalWidth!==m.width||img.naturalHeight!==m.height)throw Error();}catch(e){URL.revokeObjectURL(objectUrl);throw e;}
  url=objectUrl;img.className="wallet-preview-media mb-3";img.alt=record.title;body.replaceChildren(img,createEl("p",{className:"text-sm"},["Sample document — not officially verified."]));
  const link=get("walletPreviewDownload");if(link){link.href=url;link.download="sample-document.jpg";link.hidden=false;}
 }catch{if(active()&&generation===previewGeneration)body.textContent="Document unavailable or expired.";}
}
function render(){
 const grid=get("walletUploadedGrid");grid.replaceChildren();
 const q=get("walletDocSearch").value.trim().toLowerCase();
 const rows=active()?records.filter(d=>d.title.toLowerCase().includes(q)):[];
 if(!rows.length)grid.append(createEl("div",{className:"empty-state"},[createEl("p",{},[status])]));
 for(const d of rows)grid.append(createEl("article",{className:"wallet-doc-card"},[createEl("div",{className:"wallet-doc-top"},[createEl("strong",{},[d.title]),createEl("span",{className:"user-provided-pill"},["Sample document"])]),createEl("p",{className:"text-sm"},["Application-linked version "+d.version]),createEl("button",{type:"button",className:"btn btn-primary btn-sm",onClick:()=>void preview(d)},["Preview document"])]));
 const count=active()&&loaded?String(records.length)+(more?"+":""):"—";
 get("walletUploadCountBadge").textContent=count;get("kpiUploadedDocs").textContent=count;
}
async function init(){
 await bootPlatform();
 document.querySelectorAll("[data-wallet-view]").forEach(btn=>btn.addEventListener("click",()=>{
 const view=btn.dataset.walletView;
 document.querySelectorAll("[data-wallet-view]").forEach(b=>b.classList.toggle("is-active",b===btn));
 for(const key of ["official","uploaded","verify","sharing","reminders"])get("walletPanel-"+key).hidden=key!==view;
 }));
 get("walletDocSearch").addEventListener("input",render);
 for(const id of ["walletPreviewClose","walletPreviewDone"])get(id)?.addEventListener("click",closePreview);
 get("walletPreviewBackdrop").addEventListener("click",e=>{if(e.target===get("walletPreviewBackdrop"))closePreview();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closePreview();});
 for(const id of ["walletUploadForm","walletVerifyRefForm"])get(id)?.addEventListener("submit",e=>{e.preventDefault();});
 get("walletOpenUploadBtn").addEventListener("click",()=>{if(active())location.href=resolveRootUrl("pages/services/index.html");});
 addEventListener("pagehide",()=>{disposed=true;session=null;records=[];closePreview();render();});addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 try{
 client=(await import("../../js/integration/page-bootstrap.mjs")).client;session=await client.restoreSession();if(!active())return;
 get("walletOpenUploadBtn").disabled=false;
 const page=validatePage(await client.call("listMyApplications",{limit:10,cursor:null}),null);
 if(!active())return;
 records=[...new Map(page.items.flatMap(a=>a.documents.map(d=>({...d,serviceId:a.serviceId,categoryId:a.categoryId,configurationVersion:a.configurationVersion,title:d.documentTypeId==="national_identity_card"?"Sample identity card":"Sample birth certificate"}))).map(d=>[d.documentId+":"+d.version,d])).values()];
 loaded=true;more=page.nextCursor!==null;status=more?"No matching documents in the first 10 applications.":"No matching application-linked sample documents.";
 }catch{records=[];status="Document list unavailable.";}finally{render();}
}
void init();
