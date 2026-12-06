/**
 * HARI MAGA | RIGHT PATH
 * Smart Notification & Alert Center Controller
 * File: scripts/pages/notifications.js
 */

import { validatePage, validateDetail, validateNotices } from "../../js/integration/application-tracking.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";
import { bootPlatform } from "../core/app.js";
import { APP_CONFIG } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { PrefStorage } from "../utils/storage.js";
import { showToast } from "../components/notifications.js";

const CATEGORIES = [
    { id: "applications", label: "Application Updates" },
    { id: "payments", label: "Payment Notifications" },
    { id: "appointments", label: "Appointment Reminders" },
    { id: "expiry", label: "Document Expiry Alerts" },
    { id: "announcements", label: "Government Announcements" },
    { id: "security", label: "Security Alerts" },
    { id: "service-updates", label: "Government Service Updates" }
];

const CHANNELS = ["email", "sms", "push", "inApp"];

function defaultChannelPrefs() {
    const out = {};
    CATEGORIES.forEach((c) => {
        out[c.id] = { email: true, sms: false, push: true, inApp: true };
    });
    return out;
}

function loadChannelPrefs() {
    const saved = PrefStorage.get(APP_CONFIG.storageKeys.notificationPrefs, null);
    return saved && typeof saved === "object" ? saved : defaultChannelPrefs();
}

function renderPreferencesTable() {
    const tbody = document.getElementById("ncPrefsTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    const prefs = loadChannelPrefs();

    CATEGORIES.forEach((cat) => {
        const catPrefs = prefs[cat.id] || { email: true, sms: false, push: true, inApp: true };
        const row = createEl("tr", {}, [
            createEl("td", {}, [createEl("strong", {}, [cat.label])]),
            ...CHANNELS.map((ch) => {
                const sw = createEl("button", {
                    type: "button",
                    className: "a11y-switch",
                    role: "switch",
                    "aria-checked": String(Boolean(catPrefs[ch])),
                    "aria-label": `${cat.label} ${ch}`
                });
                sw.addEventListener("click", () => {
                    const next = sw.getAttribute("aria-checked") !== "true";
                    sw.setAttribute("aria-checked", String(next));
                    const updated = loadChannelPrefs();
                    updated[cat.id] = updated[cat.id] || {};
                    updated[cat.id][ch] = next;
                    PrefStorage.set(APP_CONFIG.storageKeys.notificationPrefs, updated);
                    showToast("UI notification preference updated.", "info", 1800);
                });
                return createEl("td", {}, [sw]);
            })
        ]);
        tbody.appendChild(row);
    });
}

function bindEvents() {
    document.querySelectorAll("[data-notif-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.notifTab;
            document.querySelectorAll("[data-notif-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
            ["inbox", "history", "preferences"].forEach((id) => {
                const panel = document.getElementById(`ncPanel-${id}`);
                if (panel) panel.hidden = id !== target;
            });
        });
    });

    document.querySelectorAll("#ncCategoryTabs [data-nc-cat]").forEach(btn=>btn.addEventListener("click",()=>{
        document.querySelectorAll("#ncCategoryTabs [data-nc-cat]").forEach(b=>{b.classList.toggle("is-active",b===btn);b.setAttribute("aria-selected",String(b===btn));});
        selectedCategory=btn.dataset.ncCat;renderInbox();
    }));
    document.getElementById("ncResetPrefsBtn")?.addEventListener("click", () => {
        PrefStorage.set(APP_CONFIG.storageKeys.notificationPrefs, defaultChannelPrefs());
        renderPreferencesTable();
        showToast("Notification channel preferences reset to defaults.", "info");
    });
}

let client,session,disposed=false,items=[],selectedCategory="all",message="Sign in to view application updates.";
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
function renderInbox(){
 const el=document.getElementById("ncListContainer");
 if(!el)return;
 el.replaceChildren();
 const visible=active()&&["all","applications"].includes(selectedCategory)?items:[];
 if(!visible.length)el.append(createEl("p",{},[active()&&!["all","applications"].includes(selectedCategory)?"This notification category is not connected.":message]));
 for(const n of visible)el.append(createEl("article",{className:"surface-card text-sm"},[createEl("strong",{},[n.title]),createEl("p",{},[n.message]),createEl("small",{className:"text-muted"},[new Date(n.occurredAtMs).toLocaleString()])]));
 document.getElementById("ncCountBadge").textContent=active()&&message==="Application updates loaded."?items.length+" loaded":"Not loaded";
}
async function loadInbox(){
 try{
  client=(await import("../../js/integration/page-bootstrap.mjs")).client;session=await client.restoreSession();if(!active())return;
  const page=validatePage(await client.call("listMyApplications",{limit:10,cursor:null}),null);
  const lang=["en","si","ta"].includes(document.documentElement.lang)?document.documentElement.lang:"en";
  const rows=[];
  for(const a of page.items){
   if(!active())return;
   const detail=validateDetail(await client.call("getMyApplicationStatus",{applicationId:a.applicationId}),a.applicationId);
   const result=validateNotices(await client.call("getMyApplicationNotifications",{applicationId:a.applicationId,language:lang}),detail,lang);
   rows.push(...result.items);
  }
  if(!active())return;
  items=rows.sort((a,b)=>b.occurredAtMs-a.occurredAtMs);message=page.nextCursor?"Updates from the first 10 applications loaded.":"Application updates loaded.";
 }catch{items=[];message="Application updates unavailable.";}finally{renderInbox();}
}
async function initNotificationsCenter() {
    await bootPlatform();
    renderPreferencesTable();
    bindEvents();renderInbox();
    addEventListener("pagehide",()=>{disposed=true;session=null;items=[];message="Session ended.";renderInbox();});
    addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
    void loadInbox();
}

initNotificationsCenter();
