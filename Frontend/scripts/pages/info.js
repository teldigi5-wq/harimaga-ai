/**
 * HARI MAGA | RIGHT PATH
 * Government Information & Transparency Portal Controller
 * File: scripts/pages/info.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { isValidEmail, setFieldError } from "../utils/validation.js";

const CATEGORY_META = {
    announcements: "Government Announcements",
    news: "Government News",
    circulars: "Official Circulars",
    gazette: "Government Gazette",
    notices: "Public Notices",
    policies: "Government Policies",
    regulations: "Service Regulations",
    guidelines: "Public Service Guidelines"
};

const FAQ_ITEMS = [
    {
        q: "How do I check which documents are required before visiting an office?",
        a: "Open All Services or Offices & Map, select the relevant government service, and review the Eligibility Requirements and Required Documents checklists."
    },
    {
        q: "Why do some submission, payment, and verification buttons show 'Backend Required'?",
        a: "This build is the complete frontend UI/UX layer only. Official identity checks, application submissions, payment processing, and live feeds require connection to authorized Sri Lankan government APIs."
    },
    {
        q: "Does Hari Maga store my NIC, passport number, or uploaded documents permanently?",
        a: "No. Sensitive personal details and uploaded files stay only in temporary session memory. Only non-sensitive UI preferences such as language, dark mode, and text size are saved locally."
    },
    {
        q: "How do I switch between English, Sinhala, and Tamil?",
        a: "Use the language selector in the top header bar at any time to switch between English, සිංහල, and தமிழ்."
    }
];

let departmentsList = [];

function selectCategory(catKey) {
    const safeKey = CATEGORY_META[catKey] ? catKey : "announcements";
    document.querySelectorAll("[data-info-cat]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.infoCat === safeKey);
    });
    const heading = document.getElementById("infoFeedHeading");
    const emptyTitle = document.getElementById("infoFeedEmptyTitle");
    if (heading) heading.textContent = CATEGORY_META[safeKey];
    if (emptyTitle) emptyTitle.textContent = `No Live ${CATEGORY_META[safeKey]} Loaded`;
}

function renderDepartments(filterText = "") {
    const grid = document.getElementById("infoDeptGrid");
    if (!grid) return;
    grid.innerHTML = "";

    const q = filterText.trim().toLowerCase();
    const filtered = departmentsList.filter((d) =>
        !q || `${d.department} ${d.serviceTitle}`.toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
        grid.appendChild(createEl("p", { className: "text-sm text-muted" }, ["No matching departments found."]));
        return;
    }

    filtered.forEach((d) => {
        grid.appendChild(
            createEl("a", {
                href: resolveRootUrl(`pages/services/physical/detail.html?id=${encodeURIComponent(d.serviceId)}`),
                className: "status-matrix-card"
            }, [
                createEl("strong", {}, [d.department]),
                createEl("small", { className: "text-muted" }, [`Related Service: ${d.serviceTitle}`])
            ])
        );
    });
}

function renderFaqs(filterText = "") {
    const container = document.getElementById("infoFaqList");
    if (!container) return;
    container.innerHTML = "";

    const q = filterText.trim().toLowerCase();
    const filtered = FAQ_ITEMS.filter((f) => !q || `${f.q} ${f.a}`.toLowerCase().includes(q));

    if (filtered.length === 0) {
        container.appendChild(createEl("p", { className: "text-sm text-muted" }, ["No matching FAQ entries."]));
        return;
    }

    filtered.forEach((item, idx) => {
        const panelId = `faq-panel-${idx}`;
        const accItem = createEl("div", { className: "accordion-item" });

        const btn = createEl("button", {
            type: "button",
            className: "accordion-header",
            "aria-expanded": "false",
            "aria-controls": panelId
        }, [
            createEl("span", { className: "accordion-title" }, [item.q]),
            createEl("span", { className: "accordion-icon", "aria-hidden": "true" }, [
                createEl("i", { className: "fa-solid fa-chevron-down" })
            ])
        ]);

        const body = createEl("div", { id: panelId, className: "accordion-content", role: "region" }, [
            createEl("div", { className: "accordion-content-inner" }, [
                createEl("p", {}, [item.a])
            ])
        ]);

        btn.addEventListener("click", () => {
            const expanded = btn.getAttribute("aria-expanded") === "true";
            btn.setAttribute("aria-expanded", String(!expanded));
            accItem.classList.toggle("is-active", !expanded);
        });

        accItem.appendChild(btn);
        accItem.appendChild(body);
        container.appendChild(accItem);
    });
}

function bindEvents() {
    document.querySelectorAll("[data-info-cat]").forEach((btn) => {
        btn.addEventListener("click", () => selectCategory(btn.dataset.infoCat));
    });

    const catSelect = document.getElementById("infoCategorySelect");
    catSelect?.addEventListener("change", () => {
        if (catSelect.value !== "all") {
            selectCategory(catSelect.value);
        }
    });

    const searchInput = document.getElementById("infoSearchInput");
    searchInput?.addEventListener("input", () => {
        renderDepartments(searchInput.value);
        renderFaqs(searchInput.value);
    });

    document.getElementById("infoClearFilterBtn")?.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        if (catSelect) catSelect.value = "all";
        renderDepartments("");
        renderFaqs("");
    });

    document.getElementById("infoRtiForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const dept = document.getElementById("rtiDept");
        const email = document.getElementById("rtiEmail");
        const details = document.getElementById("rtiDetails");
        const status = document.getElementById("rtiStatus");
        let ok = true;

        if (!dept.value.trim()) { setFieldError(dept, "Department name required."); ok = false; } else setFieldError(dept);
        if (!isValidEmail(email.value)) { setFieldError(email, "Valid email required."); ok = false; } else setFieldError(email);
        if (!details.value.trim()) { setFieldError(details, "Please describe the requested information."); ok = false; } else setFieldError(details);

        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "RTI Request Validated Locally — Public Information Gateway Not Connected.";
        }
    });

    document.getElementById("infoContactForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const name = document.getElementById("contactName");
        const email = document.getElementById("contactEmail");
        const msg = document.getElementById("contactMsg");
        const status = document.getElementById("contactStatus");
        let ok = true;

        if (!name.value.trim()) { setFieldError(name, "Name is required."); ok = false; } else setFieldError(name);
        if (!isValidEmail(email.value)) { setFieldError(email, "Valid email is required."); ok = false; } else setFieldError(email);
        if (!msg.value.trim()) { setFieldError(msg, "Message is required."); ok = false; } else setFieldError(msg);

        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "Inquiry Validated Locally — Support Messaging Server Not Connected.";
        }
    });
}

async function initInfoPage() {
    await bootPlatform();

    try {
        const svcData = await fetchJson("data/services.json");
        const seen = new Set();
        departmentsList = (svcData.services || [])
            .filter((s) => {
                if (seen.has(s.department)) return false;
                seen.add(s.department);
                return true;
            })
            .map((s) => ({ department: s.department, serviceId: s.id, serviceTitle: s.title }));
    } catch {
        departmentsList = [];
    }

    renderDepartments();
    renderFaqs();
    bindEvents();

    const hash = window.location.hash.replace("#", "");
    if (CATEGORY_META[hash]) {
        selectCategory(hash);
    }
}

initInfoPage();
