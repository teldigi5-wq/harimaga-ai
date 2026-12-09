/**
 * HARI MAGA | RIGHT PATH
 * Digital Government Applications & Document Centre Controller
 * File: scripts/applications/applications.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { validatePage, validateDetail } from "../../js/integration/application-tracking.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";

const labels=Object.freeze({submitted_for_review:"Submitted for internal review",under_review:"Under internal review",review_completed:"Internal review completed",correction_requested:"Correction requested"});
const get=id=>document.getElementById(id);
let client,session,disposed=false,busy=false,cursor=null,rows=[];
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const tell=message=>{get("appSearchStatus").textContent=message;};
function sync(){const locked=!active()||busy;for(const id of ["appRefSearch","appStatusFilter","appSearchSubmit"])get(id).disabled=locked;get("appNextPage").hidden=cursor===null;get("appNextPage").disabled=locked||cursor===null;}
function clearHistory(){rows=[];cursor=null;get("appHistoryRows").replaceChildren();get("appTimelineMatrix").replaceChildren();get("appRefSearch").value="";sync();}
function date(ms){return new Intl.DateTimeFormat("en-LK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo"}).format(ms);}
function renderRows(){
 const target=get("appHistoryRows"),filter=get("appStatusFilter").value;target.replaceChildren();
 for(const r of rows.filter(x=>filter==="all"||x.status===filter)){
  const card=createEl("article",{className:"surface-card flex flex-col gap-2"},[createEl("strong",{},[labels[r.status]]),createEl("small",{className:"text-muted"},[r.applicationId+" · "+date(r.updatedAtMs)]),createEl("button",{type:"button",className:"btn btn-outline btn-sm",onClick:()=>void detail(r.applicationId)},["View progress"])]);
  target.append(card);
 }
 get("appHistoryMessage").textContent=target.childElementCount?"Internal project records only.":"No matching applications on this page.";
}
async function list(boundary=null){
 if(!active()||busy)return;busy=true;sync();tell("Loading applications…");
 try{const p=validatePage(await client.call("listMyApplications",{limit:10,cursor:boundary}),boundary);if(!active())return;rows=p.items;cursor=p.nextCursor;renderRows();tell("Application history loaded.");}
 catch{if(active()){rows=[];cursor=null;renderRows();tell("Application history unavailable.");}}
 finally{busy=false;sync();}
}
async function detail(reference){
 if(!active()||busy)return;busy=true;sync();get("appTimelineMatrix").replaceChildren();
 try{
  const d=validateDetail(await client.call("getMyApplicationStatus",{applicationId:reference}),reference);if(!active())return;
  for(const m of d.milestones)get("appTimelineMatrix").append(createEl("article",{className:"hm-timeline-item"},[createEl("div",{className:"hm-timeline-dot"},[createEl("i",{className:"fa-solid fa-circle-check","aria-hidden":"true"})]),createEl("div",{className:"hm-timeline-card"},[createEl("strong",{},[labels[m.status]]),createEl("p",{className:"text-xs text-muted"},[date(m.occurredAtMs)])])]));
  document.querySelector('[data-app-tab="timeline"]').click();tell("Application progress loaded. Not an official decision.");
 }catch{if(active())tell("Application unavailable or access not permitted.");}
 finally{busy=false;sync();}
}
async function connectTracking(){
 sync();tell("Sign in to view your project applications.");
 get("appSearchForm").addEventListener("submit",e=>{e.preventDefault();if(!active()||busy)return;const ref=get("appRefSearch").value.trim();if(!ref){void list();return;}if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ref)){tell("Enter a valid application reference.");return;}void detail(ref);});
 get("appStatusFilter").addEventListener("change",()=>{if(active())renderRows();});
 get("appNextPage").addEventListener("click",()=>{if(cursor!==null)void list(cursor);});
 for(const id of ["appResubmitForm","appCancelForm","appAppealForm"])get(id)?.addEventListener("submit",e=>e.preventDefault());
 addEventListener("pagehide",()=>{disposed=true;session=null;clearHistory();});
 addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 try{client=(await import("../../js/integration/page-bootstrap.mjs")).client;session=await client.restoreSession();if(active())await list();}
 catch{if(!disposed)tell("Account or application service unavailable.");}
 finally{sync();}
}

let docCategories = [];
let docItems = [];
let selectedCategory = "all";
let selectedDocId = null;

function bindAppTabs() {
    const btns = document.querySelectorAll("[data-app-tab]");
    btns.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.appTab;
            btns.forEach((b) => {
                const active = b === btn;
                b.classList.toggle("is-active", active);
                b.setAttribute("aria-selected", String(active));
            });
            ["tracker", "timeline", "actions", "outputs"].forEach((id) => {
                const panel = document.getElementById(`appTab-${id}`);
                if (panel) panel.hidden = id !== target;
            });
        });
    });
}

function renderCategories() {
    const el = document.getElementById("docCategoryList");
    if (!el) return;
    el.innerHTML = "";

    const items = [{ id: "all", name: "All Forms", description: "Every available PDF form" }, ...docCategories];
    items.forEach((cat) => {
        const btn = createEl("button", {
            type: "button",
            className: `doc-item-btn${selectedCategory === cat.id ? " is-active" : ""}`,
            onClick: () => {
                selectedCategory = cat.id;
                renderCategories();
                renderDocList();
            }
        }, [
            createEl("strong", {}, [cat.name]),
            createEl("small", {}, [cat.description])
        ]);
        el.appendChild(btn);
    });
}

function selectDocument(doc) {
    selectedDocId = doc.id;
    renderDocList();

    const titleEl = document.getElementById("docPreviewTitle");
    const metaEl = document.getElementById("docPreviewMeta");
    const frameEl = document.getElementById("docPreviewFrame");
    const dlLink = document.getElementById("docDownloadLink");
    const openLink = document.getElementById("docOpenTabLink");

    const resolvedPdf = resolveRootUrl(doc.pdfUrl);
    if (titleEl) titleEl.textContent = doc.title;
    if (metaEl) metaEl.textContent = `${doc.issuer} • ${doc.size} • ${doc.updated}`;
    if (frameEl) frameEl.src = resolvedPdf;
    if (dlLink) {
        dlLink.href = resolvedPdf;
        dlLink.hidden = false;
    }
    if (openLink) {
        openLink.href = resolvedPdf;
        openLink.hidden = false;
    }
}

function renderDocList() {
    const listEl = document.getElementById("docList");
    const query = (document.getElementById("docSearchInput")?.value || "").trim().toLowerCase();
    if (!listEl) return;

    const filtered = docItems.filter((doc) => {
        const matchesCat = selectedCategory === "all" || doc.category === selectedCategory;
        const matchesQ = !query || `${doc.title} ${doc.issuer} ${doc.description}`.toLowerCase().includes(query);
        return matchesCat && matchesQ;
    });

    listEl.innerHTML = "";
    if (filtered.length === 0) {
        listEl.appendChild(createEl("p", { className: "text-xs text-muted" }, ["No matching PDF forms found."]));
        return;
    }

    filtered.forEach((doc) => {
        const btn = createEl("button", {
            type: "button",
            className: `doc-item-btn${doc.id === selectedDocId ? " is-active" : ""}`,
            onClick: () => selectDocument(doc)
        }, [
            createEl("strong", {}, [doc.title]),
            createEl("small", {}, [`${doc.issuer} • ${doc.size}`])
        ]);
        listEl.appendChild(btn);
    });
}

async function initApplicationsPage() {
    await bootPlatform();

    const docsData = await fetchJson("data/documents.json").catch(() => ({ categories: [], documents: [] }));
    docCategories = docsData.categories || [];
    docItems = docsData.documents || [];

    bindAppTabs();
    void connectTracking();

    document.getElementById("docSearchInput")?.addEventListener("input", renderDocList);

    renderCategories();
    if (docItems.length > 0) {
        selectDocument(docItems[0]);
    } else {
        renderDocList();
    }
}

initApplicationsPage();
