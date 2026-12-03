/**
 * HARI MAGA | RIGHT PATH
 * Digital Government Wallet Controller (Strict Officially Issued vs User-Uploaded Separation)
 * File: scripts/pages/digital-wallet.js
 */

import { bootPlatform } from "../core/app.js";
import { createEl } from "../utils/dom.js";
import { formatFileSize } from "../utils/formatters.js";
import { setFieldError } from "../utils/validation.js";
import { showToast } from "../components/notifications.js";

const sessionWallet = {
    view: "official",
    officialCat: "all",
    search: "",
    userDocuments: [],
    activities: []
};

function switchView(viewName) {
    sessionWallet.view = viewName;
    document.querySelectorAll("[data-wallet-view]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.walletView === viewName);
    });
    ["official", "uploaded", "verify", "sharing", "reminders"].forEach((id) => {
        const panel = document.getElementById(`walletPanel-${id}`);
        if (panel) panel.hidden = id !== viewName;
    });
}

function updateCounts() {
    const count = sessionWallet.userDocuments.length;
    document.getElementById("walletUploadCountBadge").textContent = String(count);
    document.getElementById("kpiUploadedDocs").textContent = String(count);
}

function openPreviewModal(doc) {
    const backdrop = document.getElementById("walletPreviewBackdrop");
    const titleEl = document.getElementById("walletPreviewTitle");
    const bodyEl = document.getElementById("walletPreviewBody");
    const dlLink = document.getElementById("walletPreviewDownload");
    if (!backdrop || !titleEl || !bodyEl) return;

    titleEl.textContent = doc.title;
    bodyEl.innerHTML = "";

    if (doc.objectUrl && doc.mimeType?.startsWith("image/")) {
        bodyEl.appendChild(createEl("img", { src: doc.objectUrl, alt: doc.title, className: "wallet-preview-media mb-3" }));
    } else if (doc.objectUrl && doc.mimeType === "application/pdf") {
        bodyEl.appendChild(createEl("iframe", { src: doc.objectUrl, className: "wallet-preview-media mb-3", style: "height:340px;" }));
    }

    bodyEl.appendChild(
        createEl("div", { className: "surface-card flex flex-col gap-2 text-sm" }, [
            createEl("div", {}, [createEl("strong", {}, ["Origin: "]), "User-Uploaded (Not Officially Verified)"]),
            createEl("div", {}, [createEl("strong", {}, ["Category: "]), doc.category]),
            createEl("div", {}, [createEl("strong", {}, ["File Name: "]), doc.fileName]),
            createEl("div", {}, [createEl("strong", {}, ["Size: "]), doc.sizeLabel]),
            createEl("div", {}, [createEl("strong", {}, ["Expiry Date: "]), doc.expiryDate || "Not Set"])
        ])
    );

    if (dlLink && doc.objectUrl) {
        dlLink.href = doc.objectUrl;
        dlLink.download = doc.fileName;
        dlLink.hidden = false;
    }

    backdrop.hidden = false;
}

function renderUploadedDocs() {
    const grid = document.getElementById("walletUploadedGrid");
    if (!grid) return;
    grid.innerHTML = "";

    const q = sessionWallet.search.toLowerCase();
    const filtered = sessionWallet.userDocuments.filter((doc) =>
        !q || `${doc.title} ${doc.category} ${doc.fileName}`.toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
        grid.appendChild(
            createEl("div", { className: "empty-state", style: "grid-column: 1 / -1;" }, [
                createEl("div", { className: "empty-state-icon" }, [
                    createEl("i", { className: "fa-solid fa-cloud-arrow-up", "aria-hidden": "true" })
                ]),
                createEl("h3", {}, ["No User-Uploaded Documents in Session"]),
                createEl("p", {}, ["Use 'Add User-Uploaded Document' to stage and preview local PDF or image files in session memory."])
            ])
        );
        return;
    }

    filtered.forEach((doc) => {
        const card = createEl("article", { className: "wallet-doc-card" }, [
            createEl("div", { className: "wallet-doc-top" }, [
                createEl("div", { className: "flex items-center gap-3" }, [
                    createEl("div", { className: "wallet-doc-icon" }, [
                        createEl("i", { className: "fa-solid fa-file-lines", "aria-hidden": "true" })
                    ]),
                    createEl("div", {}, [
                        createEl("strong", {}, [doc.title]),
                        createEl("div", { className: "text-xs text-muted" }, [doc.category])
                    ])
                ]),
                createEl("span", { className: "user-provided-pill" }, ["User-Uploaded"])
            ]),
            createEl("div", { className: "wallet-doc-meta" }, [
                createEl("div", {}, [createEl("small", {}, ["File"]), createEl("strong", {}, [doc.fileName])]),
                createEl("div", {}, [createEl("small", {}, ["Expiry"]), createEl("strong", {}, [doc.expiryDate || "Not Set"])])
            ]),
            createEl("div", { className: "flex flex-wrap gap-2" }, [
                createEl("button", {
                    type: "button",
                    className: "btn btn-primary btn-sm",
                    onClick: () => openPreviewModal(doc)
                }, ["Preview & Download"]),
                createEl("button", {
                    type: "button",
                    className: "btn btn-outline btn-sm",
                    onClick: () => {
                        if (doc.objectUrl) URL.revokeObjectURL(doc.objectUrl);
                        sessionWallet.userDocuments = sessionWallet.userDocuments.filter((d) => d.id !== doc.id);
                        sessionWallet.activities.unshift({ title: `Removed session upload: ${doc.title}`, time: "Just now" });
                        renderAll();
                        showToast("Document removed from session.", "info");
                    }
                }, ["Remove"])
            ])
        ]);
        grid.appendChild(card);
    });
}

function renderActivities() {
    const el = document.getElementById("walletSessionActivity");
    if (!el) return;
    el.innerHTML = "";

    if (sessionWallet.activities.length === 0) {
        el.appendChild(createEl("p", { className: "text-sm text-muted" }, ["No session document actions recorded yet."]));
        return;
    }

    sessionWallet.activities.forEach((act) => {
        el.appendChild(
            createEl("div", { className: "wallet-activity-item" }, [
                createEl("span", {}, [act.title]),
                createEl("small", { className: "text-muted" }, [act.time])
            ])
        );
    });
}

function renderAll() {
    updateCounts();
    renderUploadedDocs();
    renderActivities();
}

function bindEvents() {
    document.querySelectorAll("[data-wallet-view]").forEach((btn) => {
        btn.addEventListener("click", () => switchView(btn.dataset.walletView));
    });

    document.querySelectorAll("#walletOfficialCats [data-official-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            sessionWallet.officialCat = btn.dataset.officialCat;
            document.querySelectorAll("#walletOfficialCats [data-official-cat]").forEach((b) => b.classList.toggle("is-active", b === btn));
        });
    });

    document.getElementById("walletDocSearch")?.addEventListener("input", (e) => {
        sessionWallet.search = e.target.value;
        renderUploadedDocs();
    });

    const uploadBackdrop = document.getElementById("walletUploadBackdrop");
    const closeUpload = () => { if (uploadBackdrop) uploadBackdrop.hidden = true; };
    document.getElementById("walletOpenUploadBtn")?.addEventListener("click", () => { if (uploadBackdrop) uploadBackdrop.hidden = false; });
    document.getElementById("walletUploadClose")?.addEventListener("click", closeUpload);
    document.getElementById("walletUploadCancel")?.addEventListener("click", closeUpload);

    document.getElementById("walletUploadForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const title = document.getElementById("upDocTitle").value.trim();
        const category = document.getElementById("upDocCat").value;
        const expiryDate = document.getElementById("upDocExpiry").value;
        const file = document.getElementById("upDocFile").files?.[0];
        if (!title || !file) return;

        const objectUrl = URL.createObjectURL(file);
        sessionWallet.userDocuments.unshift({
            id: `up-${Date.now()}`,
            title,
            category,
            fileName: file.name,
            sizeLabel: formatFileSize(file.size),
            expiryDate,
            objectUrl,
            mimeType: file.type
        });
        sessionWallet.activities.unshift({ title: `Staged user upload in session: ${title}`, time: "Just now" });
        e.target.reset();
        closeUpload();
        switchView("uploaded");
        renderAll();
        showToast("Document added to browser session.", "success");
    });

    document.getElementById("walletVerifyRefForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const docType = document.getElementById("verifyDocType");
        const docRef = document.getElementById("verifyDocRef");
        const statusBox = document.getElementById("walletVerifyStatus");
        let ok = true;

        if (!docType.value) {
            setFieldError(docType, "Select a document category.");
            ok = false;
        } else setFieldError(docType);

        if (!docRef.value.trim()) {
            setFieldError(docRef, "Enter a verification or certificate code.");
            ok = false;
        } else setFieldError(docRef);

        if (!ok) return;
        if (statusBox) {
            statusBox.hidden = false;
            statusBox.textContent = "Verification Unavailable: Official government document verification API is not connected.";
        }
    });

    const previewBackdrop = document.getElementById("walletPreviewBackdrop");
    const closePreview = () => { if (previewBackdrop) previewBackdrop.hidden = true; };
    document.getElementById("walletPreviewClose")?.addEventListener("click", closePreview);
    document.getElementById("walletPreviewDone")?.addEventListener("click", closePreview);
    previewBackdrop?.addEventListener("click", (e) => { if (e.target === previewBackdrop) closePreview(); });
}

async function initWalletPage() {
    await bootPlatform();
    bindEvents();
    renderAll();
}

initWalletPage();
