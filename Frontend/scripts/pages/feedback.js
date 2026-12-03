/**
 * HARI MAGA | RIGHT PATH
 * Citizen Feedback & Complaint Management UI Controller
 * File: scripts/pages/feedback.js
 */

import { bootPlatform } from "../core/app.js";
import { createEl } from "../utils/dom.js";
import { formatFileSize } from "../utils/formatters.js";
import { setFieldError } from "../utils/validation.js";

const ratings = { overall: 0, quality: 0, time: 0, staff: 0 };
let attachedFiles = [];

function bindTabs() {
    const btns = document.querySelectorAll("[data-fb-tab]");
    btns.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.fbTab;
            btns.forEach((b) => b.classList.toggle("is-active", b === btn));
            ["submit", "track", "satisfaction", "analytics"].forEach((id) => {
                const panel = document.getElementById(`fbPanel-${id}`);
                if (panel) panel.hidden = id !== target;
            });
        });
    });
}

function renderStarGroups() {
    document.querySelectorAll("[data-rating-group]").forEach((group) => {
        const key = group.dataset.ratingGroup;
        group.innerHTML = "";
        for (let i = 1; i <= 5; i += 1) {
            const active = i <= (ratings[key] || 0);
            const btn = createEl("button", {
                type: "button",
                className: `star-rating-btn${active ? " is-selected" : ""}`,
                role: "radio",
                "aria-checked": String(active),
                "aria-label": `${i} out of 5 stars`,
                onClick: () => {
                    ratings[key] = i;
                    renderStarGroups();
                }
            }, [
                createEl("i", { className: `${active ? "fa-solid" : "fa-regular"} fa-star`, "aria-hidden": "true" })
            ]);
            group.appendChild(btn);
        }
    });
}

function renderAttachments() {
    const list = document.getElementById("fbFileList");
    if (!list) return;
    list.innerHTML = "";
    attachedFiles.forEach((file, idx) => {
        list.appendChild(
            createEl("div", { className: "file-chip" }, [
                createEl("span", {}, [`${file.name} (${file.sizeLabel})`]),
                createEl("button", {
                    type: "button",
                    className: "btn btn-sm btn-outline",
                    onClick: () => {
                        attachedFiles.splice(idx, 1);
                        renderAttachments();
                    }
                }, ["Remove"])
            ])
        );
    });
}

function bindForms() {
    document.getElementById("fbFiles")?.addEventListener("change", (e) => {
        [...(e.target.files || [])].forEach((f) => {
            attachedFiles.push({ name: f.name, sizeLabel: formatFileSize(f.size) });
        });
        renderAttachments();
    });

    document.getElementById("fbSubmitForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const type = document.getElementById("fbType");
        const dept = document.getElementById("fbDept");
        const subj = document.getElementById("fbSubject");
        const details = document.getElementById("fbDetails");
        const status = document.getElementById("fbSubmitStatus");
        let ok = true;

        [type, dept, subj, details].forEach((el) => {
            if (!el.value.trim()) {
                setFieldError(el, "This field is required.");
                ok = false;
            } else setFieldError(el);
        });

        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "Submission Validated Locally — Grievance Management Backend Not Connected. No complaint reference was issued.";
        }
    });

    document.getElementById("fbTrackForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const ref = document.getElementById("fbRefInput");
        const status = document.getElementById("fbTrackStatus");
        if (!ref.value.trim()) {
            setFieldError(ref, "Enter a complaint reference number.");
            return;
        }
        setFieldError(ref);
        if (status) {
            status.hidden = false;
            status.textContent = "Complaint Lookup Unavailable: Grievance tracking API is not connected.";
        }
    });

    document.getElementById("fbEscalateForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const ref = document.getElementById("fbEscalateRef");
        const reason = document.getElementById("fbEscalateReason");
        const status = document.getElementById("fbEscalateStatus");
        let ok = true;
        if (!ref.value.trim()) { setFieldError(ref, "Reference required."); ok = false; } else setFieldError(ref);
        if (!reason.value.trim()) { setFieldError(reason, "Justification required."); ok = false; } else setFieldError(reason);
        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "Escalation Unavailable: Grievance escalation service is not connected.";
        }
    });

    document.getElementById("fbRatingForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const status = document.getElementById("fbRatingStatus");
        if (ratings.overall === 0) {
            if (status) {
                status.hidden = false;
                status.textContent = "Please select at least an Overall Satisfaction star rating.";
            }
            return;
        }
        if (status) {
            status.hidden = false;
            status.textContent = "Satisfaction Ratings Validated — Feedback Telemetry Service Not Connected.";
        }
    });
}

async function initFeedbackPage() {
    await bootPlatform();
    bindTabs();
    renderStarGroups();
    bindForms();
}

initFeedbackPage();
