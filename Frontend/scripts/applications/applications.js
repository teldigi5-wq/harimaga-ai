/**
 * HARI MAGA | RIGHT PATH
 * Digital Government Applications & Document Centre Controller
 * File: scripts/applications/applications.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { setFieldError } from "../utils/validation.js";

const APPLICATION_STATUSES = [
    { status: "Application Submitted", icon: "fa-paper-plane", desc: "Initial electronic submission received by departmental intake." },
    { status: "Payment Confirmed", icon: "fa-credit-card", desc: "Applicable government fee reconciled with treasury gateway." },
    { status: "Documents Under Review", icon: "fa-magnifying-glass", desc: "Reviewing officer checks supporting attachments and identity records." },
    { status: "Application Processing", icon: "fa-gears", desc: "Substantive departmental processing and background verification." },
    { status: "Approved", icon: "fa-circle-check", desc: "Application approved by authorized departmental officer." },
    { status: "Ready for Collection", icon: "fa-box-open", desc: "Document or certificate ready for pickup or dispatch." },
    { status: "Additional Documents Required", icon: "fa-file-circle-plus", desc: "Officer requested supplementary evidence from applicant." },
    { status: "Documents Resubmitted", icon: "fa-file-arrow-up", desc: "Applicant uploaded requested documents for re-examination." },
    { status: "Application Rejected", icon: "fa-circle-xmark", desc: "Application declined with official reasons and appeal guidance." },
    { status: "Application Cancelled", icon: "fa-ban", desc: "Application withdrawn upon citizen request or expiry." },
    { status: "Payment Failed", icon: "fa-triangle-exclamation", desc: "Fee settlement unsuccessful; retry or reconciliation required." }
];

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

function renderTimelineMatrix() {
    const container = document.getElementById("appTimelineMatrix");
    if (!container) return;
    container.innerHTML = "";

    APPLICATION_STATUSES.forEach((item) => {
        container.appendChild(
            createEl("article", { className: "hm-timeline-item" }, [
                createEl("div", { className: "hm-timeline-dot" }, [
                    createEl("i", { className: `fa-solid ${item.icon}`, "aria-hidden": "true" })
                ]),
                createEl("div", { className: "hm-timeline-card" }, [
                    createEl("div", { className: "flex justify-between items-center flex-wrap gap-2" }, [
                        createEl("strong", {}, [item.status]),
                        createEl("span", { className: "unverified-pill" }, ["Pending Backend Data"])
                    ]),
                    createEl("p", { className: "text-xs text-muted mt-1" }, [item.desc]),
                    createEl("div", { className: "hm-timeline-meta-grid" }, [
                        createEl("div", {}, [createEl("small", { className: "text-muted block" }, ["Date & Time"]), createEl("strong", {}, ["—"])]),
                        createEl("div", {}, [createEl("small", { className: "text-muted block" }, ["Responsible Department"]), createEl("strong", {}, ["—"])]),
                        createEl("div", {}, [createEl("small", { className: "text-muted block" }, ["Expected Processing Time"]), createEl("strong", {}, ["—"])]),
                        createEl("div", {}, [createEl("small", { className: "text-muted block" }, ["Officer Remarks"]), createEl("strong", {}, ["—"])]),
                        createEl("div", {}, [createEl("small", { className: "text-muted block" }, ["Next Step"]), createEl("strong", {}, ["—"])]),
                        createEl("div", {}, [createEl("small", { className: "text-muted block" }, ["Current Status"]), createEl("strong", {}, [item.status])])
                    ])
                ])
            ])
        );
    });
}

function bindAppForms() {
    document.getElementById("appSearchForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const ref = document.getElementById("appRefSearch");
        const statusEl = document.getElementById("appSearchStatus");
        if (!ref.value.trim()) {
            setFieldError(ref, "Enter an application reference number to search.");
            return;
        }
        setFieldError(ref);
        if (statusEl) {
            statusEl.hidden = false;
            statusEl.textContent = "Application Lookup Unavailable: Departmental application tracking API is not connected.";
        }
    });

    const wireActionForm = (formId, refId, secondId, statusId, msg) => {
        document.getElementById(formId)?.addEventListener("submit", (e) => {
            e.preventDefault();
            const refEl = document.getElementById(refId);
            const secondEl = document.getElementById(secondId);
            const statusEl = document.getElementById(statusId);
            let ok = true;
            if (!refEl.value.trim()) {
                setFieldError(refEl, "Application reference is required.");
                ok = false;
            } else setFieldError(refEl);

            if (!secondEl.value) {
                setFieldError(secondEl, "This field is required.");
                ok = false;
            } else setFieldError(secondEl);

            if (!ok) return;
            if (statusEl) {
                statusEl.hidden = false;
                statusEl.textContent = msg;
            }
        });
    };

    wireActionForm("appResubmitForm", "resubmitRef", "resubmitFile", "resubmitStatus", "Resubmission Unavailable: Departmental document upload service is not connected.");
    wireActionForm("appCancelForm", "cancelRef", "cancelReason", "cancelStatus", "Cancellation Unavailable: Application gateway connection required.");
    wireActionForm("appAppealForm", "appealRef", "appealBasis", "appealStatus", "Appeal Submission Unavailable: Departmental review service is not connected.");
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
    bindAppForms();
    renderTimelineMatrix();

    document.getElementById("docSearchInput")?.addEventListener("input", renderDocList);

    renderCategories();
    if (docItems.length > 0) {
        selectDocument(docItems[0]);
    } else {
        renderDocList();
    }
}

initApplicationsPage();
