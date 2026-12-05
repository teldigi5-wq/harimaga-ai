/**
 * HARI MAGA | RIGHT PATH
 * Dynamic Multi-Step Online Application Workflow Controller
 * Features: Dynamic Service Fields, Session Auto-Save Draft, Validation, Attachments, Digital Signature Pad, Preview
 * File: scripts/services/online-service.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { formatFileSize } from "../utils/formatters.js";
import { isValidEmail, isValidSriLankanNic, isValidSriLankanPhone, setFieldError } from "../utils/validation.js";
import { showToast } from "../components/notifications.js";

const DYNAMIC_SCHEMA = {
    passport: [
        { id: "dynPassportType", label: "Passport Service Type", type: "select", options: ["First-Time Passport", "Passport Renewal", "Lost / Damaged Replacement"], required: true },
        { id: "dynDeliverySpeed", label: "Requested Processing Tier", type: "select", options: ["Normal Service", "One-Day Service"], required: true },
        { id: "dynPrevPassport", label: "Previous Passport Number (if renewal)", type: "text", placeholder: "Optional for first-time", required: false }
    ],
    "national-id": [
        { id: "dynNicReason", label: "NIC Application Reason", type: "select", options: ["First-Time (Age 15+)", "Renewal / Detail Amendment", "Lost Card Replacement"], required: true },
        { id: "dynGnDivision", label: "Grama Niladhari Division", type: "text", placeholder: "Enter GN division name / number", required: true }
    ],
    "birth-certificate": [
        { id: "dynBirthDistrict", label: "Birth Registration District", type: "text", placeholder: "District where birth was registered", required: true },
        { id: "dynCertRef", label: "Existing Certificate / Entry Number (if known)", type: "text", placeholder: "Optional", required: false }
    ],
    "driving-licence": [
        { id: "dynLicenceType", label: "Application Type", type: "select", options: ["New Learner / Licence", "Card Renewal", "Duplicate / Lost Card"], required: true },
        { id: "dynNtmiRef", label: "NTMI Medical Certificate Reference", type: "text", placeholder: "Enter medical certificate reference", required: true }
    ]
};

let currentService = null;
const workflowState = {
    step: 1,
    applicant: {},
    dynamicValues: {},
    files: [],
    hasSignature: false,
    signatureDataUrl: ""
};

function draftKey() {
    return `hm_session_draft_${currentService?.id || "service"}`;
}

function saveSessionDraft() {
    try {
        const payload = {
            fullName: document.getElementById("wfFullName")?.value || "",
            nic: document.getElementById("wfNic")?.value || "",
            email: document.getElementById("wfEmail")?.value || "",
            phone: document.getElementById("wfPhone")?.value || "",
            district: document.getElementById("wfDistrict")?.value || "",
            dynamicValues: collectDynamicValues()
        };
        window.sessionStorage.setItem(draftKey(), JSON.stringify(payload));
        const badge = document.getElementById("wfDraftBadge");
        if (badge) badge.textContent = "Draft Auto-Saved (Session)";
    } catch {
        // Ignore session storage unavailability
    }
}

function restoreSessionDraft() {
    try {
        const raw = window.sessionStorage.getItem(draftKey());
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed.fullName) document.getElementById("wfFullName").value = parsed.fullName;
        if (parsed.nic) document.getElementById("wfNic").value = parsed.nic;
        if (parsed.email) document.getElementById("wfEmail").value = parsed.email;
        if (parsed.phone) document.getElementById("wfPhone").value = parsed.phone;
        if (parsed.district) document.getElementById("wfDistrict").value = parsed.district;
        if (parsed.dynamicValues) {
            Object.entries(parsed.dynamicValues).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el && val) el.value = val;
            });
        }
        const badge = document.getElementById("wfDraftBadge");
        if (badge) badge.textContent = "Session Draft Restored";
    } catch {
        // Ignore malformed draft
    }
}

function clearSessionDraft() {
    try {
        window.sessionStorage.removeItem(draftKey());
    } catch {
        // Ignore
    }
    const badge = document.getElementById("wfDraftBadge");
    if (badge) badge.textContent = "Draft: Session Only";
}

function populateList(listEl, items = []) {
    if (!listEl) return;
    listEl.innerHTML = "";
    items.forEach((text) => {
        listEl.appendChild(
            createEl("li", {}, [
                createEl("i", { className: "fa-solid fa-circle-check", "aria-hidden": "true" }),
                createEl("span", {}, [text])
            ])
        );
    });
}

function renderDynamicFields(serviceId) {
    const container = document.getElementById("wfDynamicFields");
    if (!container) return;
    container.innerHTML = "";

    const fields = DYNAMIC_SCHEMA[serviceId] || [
        { id: "dynRequestType", label: "Service Request Type", type: "select", options: ["New Application", "Renewal / Amendment", "Certified Copy"], required: true },
        { id: "dynNotes", label: "Additional Application Details", type: "text", placeholder: "Optional notes or prior reference", required: false }
    ];

    fields.forEach((field) => {
        const group = createEl("div", { className: "form-group" }, [
            createEl("label", { for: field.id, className: field.required ? "form-label required" : "form-label" }, [field.label])
        ]);

        if (field.type === "select") {
            const sel = createEl("select", { id: field.id, className: "form-select", required: field.required ? true : null }, [
                createEl("option", { value: "" }, ["Select option"]),
                ...field.options.map((opt) => createEl("option", { value: opt }, [opt]))
            ]);
            sel.addEventListener("change", saveSessionDraft);
            group.appendChild(sel);
        } else {
            const inp = createEl("input", {
                id: field.id,
                type: "text",
                className: "form-input",
                placeholder: field.placeholder || "",
                required: field.required ? true : null
            });
            inp.addEventListener("input", saveSessionDraft);
            group.appendChild(inp);
        }

        container.appendChild(group);
    });
}

function collectDynamicValues() {
    const out = {};
    document.querySelectorAll("#wfDynamicFields input, #wfDynamicFields select").forEach((el) => {
        out[el.id] = el.value.trim();
    });
    return out;
}

function setActiveStep(step) {
    workflowState.step = step;
    document.querySelectorAll("[data-step-indicator]").forEach((el) => {
        const num = Number(el.dataset.stepIndicator);
        el.classList.toggle("is-active", num === step);
        el.classList.toggle("is-done", num < step);
    });

    document.getElementById("wfStep1Form").hidden = step !== 1;
    document.getElementById("wfStep2Panel").hidden = step !== 2;
    document.getElementById("wfStep3Panel").hidden = step !== 3;
    document.getElementById("wfStep4Panel").hidden = step !== 4;
}

function renderAttachedFiles() {
    const container = document.getElementById("wfFileList");
    if (!container) return;
    container.innerHTML = "";

    if (workflowState.files.length === 0) {
        container.appendChild(createEl("p", { className: "text-xs text-muted" }, ["No documents attached yet."]));
        return;
    }

    workflowState.files.forEach((file, idx) => {
        const chip = createEl("div", { className: "file-chip" }, [
            createEl("span", {}, [
                createEl("i", { className: "fa-regular fa-file-lines mr-2", "aria-hidden": "true" }),
                ` ${file.name} (${file.sizeLabel})`
            ]),
            createEl("button", {
                type: "button",
                className: "btn btn-sm btn-outline",
                onClick: () => {
                    workflowState.files.splice(idx, 1);
                    renderAttachedFiles();
                }
            }, ["Remove"])
        ]);
        container.appendChild(chip);
    });
}

function initSignaturePad() {
    const canvas = document.getElementById("wfSignatureCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#092B55";

    let drawing = false;

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: ((clientX - rect.left) / rect.width) * canvas.width,
            y: ((clientY - rect.top) / rect.height) * canvas.height
        };
    };

    const start = (e) => {
        drawing = true;
        const pos = getPos(e);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        workflowState.hasSignature = true;
    };

    const move = (e) => {
        if (!drawing) return;
        const pos = getPos(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
    };

    const end = () => {
        if (!drawing) return;
        drawing = false;
        workflowState.signatureDataUrl = canvas.toDataURL("image/png");
    };

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", (e) => { e.preventDefault(); start(e); }, { passive: false });
    canvas.addEventListener("touchmove", (e) => { e.preventDefault(); move(e); }, { passive: false });
    canvas.addEventListener("touchend", end);

    document.getElementById("wfClearSigBtn")?.addEventListener("click", () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        workflowState.hasSignature = false;
        workflowState.signatureDataUrl = "";
    });
}

function renderReviewSummary() {
    const summaryEl = document.getElementById("wfReviewSummary");
    if (!summaryEl || !currentService) return;
    summaryEl.innerHTML = "";

    const rows = [
        ["Service", currentService.title],
        ["Department", currentService.department],
        ["Applicant Name", workflowState.applicant.fullName],
        ["NIC Number", workflowState.applicant.nic],
        ["Email Address", workflowState.applicant.email],
        ["Mobile Number", workflowState.applicant.phone],
        ["District", workflowState.applicant.district],
        ["Attached Files", `${workflowState.files.length} file(s)`],
        ["Digital Signature", workflowState.hasSignature ? "Captured on pad (Local Preview)" : "Not drawn"]
    ];

    Object.entries(workflowState.dynamicValues).forEach(([key, val]) => {
        const label = document.querySelector(`label[for="${key}"]`)?.textContent || key;
        rows.push([label, val || "—"]);
    });

    rows.forEach(([label, val]) => {
        summaryEl.appendChild(
            createEl("div", { className: "receipt-row" }, [
                createEl("span", { className: "text-muted" }, [label]),
                createEl("strong", {}, [val || "—"])
            ])
        );
    });

    if (workflowState.hasSignature && workflowState.signatureDataUrl) {
        summaryEl.appendChild(
            createEl("div", { className: "mt-3" }, [
                createEl("small", { className: "text-xs text-muted block mb-1" }, ["Signature Preview:"]),
                createEl("img", { src: workflowState.signatureDataUrl, alt: "Applicant digital signature", style: "max-height:70px;border:1px solid var(--hm-border);border-radius:6px;background:#fff;padding:4px;" })
            ])
        );
    }
}

function bindWorkflowEvents() {
    const step1Form = document.getElementById("wfStep1Form");
    const fullName = document.getElementById("wfFullName");
    const nic = document.getElementById("wfNic");
    const email = document.getElementById("wfEmail");
    const phone = document.getElementById("wfPhone");
    const district = document.getElementById("wfDistrict");

    [fullName, nic, email, phone, district].forEach((el) => {
        el?.addEventListener("input", saveSessionDraft);
        el?.addEventListener("change", saveSessionDraft);
    });

    document.getElementById("wfClearDraftBtn")?.addEventListener("click", () => {
        step1Form?.reset();
        step1Form?.querySelectorAll("input, select").forEach((el) => setFieldError(el));
        clearSessionDraft();
        showToast("Session draft cleared.", "info");
    });

    step1Form?.addEventListener("submit", (e) => {
        e.preventDefault();
        let valid = true;

        if (!fullName.value.trim()) {
            setFieldError(fullName, "Please enter your legal full name.");
            valid = false;
        } else setFieldError(fullName);

        if (!isValidSriLankanNic(nic.value)) {
            setFieldError(nic, "Enter a valid 9-digit (with V/X) or 12-digit NIC.");
            valid = false;
        } else setFieldError(nic);

        if (!isValidEmail(email.value)) {
            setFieldError(email, "Enter a valid email address.");
            valid = false;
        } else setFieldError(email);

        if (!isValidSriLankanPhone(phone.value)) {
            setFieldError(phone, "Enter a valid Sri Lankan phone number (+94 or 0...).");
            valid = false;
        } else setFieldError(phone);

        if (!district.value) {
            setFieldError(district, "Please select a district.");
            valid = false;
        } else setFieldError(district);

        document.querySelectorAll("#wfDynamicFields [required]").forEach((fieldEl) => {
            if (!fieldEl.value.trim()) {
                setFieldError(fieldEl, "This field is required.");
                valid = false;
            } else {
                setFieldError(fieldEl);
            }
        });

        if (!valid) return;

        workflowState.applicant = {
            fullName: fullName.value.trim(),
            nic: nic.value.trim().toUpperCase(),
            email: email.value.trim(),
            phone: phone.value.trim(),
            district: district.value
        };
        workflowState.dynamicValues = collectDynamicValues();
        saveSessionDraft();

        renderAttachedFiles();
        setActiveStep(2);
    });

    document.getElementById("wfFileInput")?.addEventListener("change", (e) => {
        const picked = [...(e.target.files || [])];
        picked.forEach((f) => {
            const exists = workflowState.files.some((item) => item.name === f.name && item.size === f.size);
            if (!exists) {
                workflowState.files.push({ name: f.name, size: f.size, sizeLabel: formatFileSize(f.size) });
            }
        });
        e.target.value = "";
        renderAttachedFiles();
    });

    document.getElementById("wfBackTo1")?.addEventListener("click", () => setActiveStep(1));
    document.getElementById("wfGoTo3")?.addEventListener("click", () => {
        renderReviewSummary();
        setActiveStep(3);
    });
    document.getElementById("wfBackTo2")?.addEventListener("click", () => setActiveStep(2));
    document.getElementById("wfBackTo3")?.addEventListener("click", () => setActiveStep(3));
    document.getElementById("wfGoTo4Btn")?.addEventListener("click", () => setActiveStep(4));
    document.getElementById("wfPrintSummaryBtn")?.addEventListener("click", () => window.print());
}

async function initOnlineServiceDetail() {
    await bootPlatform();

    const params = new URLSearchParams(window.location.search);
    const serviceId = params.get("id") || "passport";

    try {
        const data = await fetchJson("data/services.json");
        const list = data.services || [];
        currentService = list.find((s) => s.id === serviceId) || list[0];
    } catch (err) {
        console.error("Could not load service detail:", err);
        return;
    }

    if (!currentService) return;

    document.title = `${currentService.title} — Application Form | Hari Maga`;
    document.getElementById("svcBreadcrumbTitle").textContent = currentService.title;
    document.getElementById("svcTitle").textContent = currentService.title;
    document.getElementById("svcSummary").textContent = currentService.summary;
    document.getElementById("svcDept").textContent = currentService.department;
    document.getElementById("svcCategory").textContent = currentService.categoryLabel;
    document.getElementById("svcFee").textContent = currentService.feeNote || "Official tariff applies";
    document.getElementById("svcTimeline").textContent = currentService.timelineNote || "Verify official schedule";

    populateList(document.getElementById("svcEligibilityList"), currentService.eligibility);
    populateList(document.getElementById("svcDocsList"), currentService.requiredDocuments);
    populateList(document.getElementById("svcStepsList"), currentService.onlineSteps);

    renderDynamicFields(currentService.id);
    restoreSessionDraft();
    initSignaturePad();

    const physicalSwitch = document.getElementById("svcPhysicalSwitchLink");
    if (physicalSwitch) {
        physicalSwitch.href = currentService.dedicatedPhysicalPage
            ? resolveRootUrl(currentService.dedicatedPhysicalPage)
            : resolveRootUrl(`pages/services/physical/detail.html?id=${encodeURIComponent(currentService.id)}`);
    }

    const aiHelp = document.getElementById("svcAiHelpLink");
    if (aiHelp) {
        aiHelp.href = resolveRootUrl(`pages/ai-assistance/index.html?q=${encodeURIComponent(currentService.title)}&context=${encodeURIComponent(currentService.id)}`);
    }

    bindWorkflowEvents();
    setActiveStep(1);
}

initOnlineServiceDetail();
