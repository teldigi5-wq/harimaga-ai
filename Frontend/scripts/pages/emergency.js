/**
 * HARI MAGA | RIGHT PATH
 * Emergency & Essential Public Services Controller
 * File: scripts/pages/emergency.js
 */

import { bootPlatform } from "../core/app.js";
import { createEl } from "../utils/dom.js";

const EMERGENCY_UNITS = [
    {
        id: "police",
        title: "Police Emergency",
        category: "police",
        authority: "Sri Lanka Police",
        icon: "fa-shield-halved",
        desc: "Law enforcement emergency dispatch, crime reporting, and traffic accident response."
    },
    {
        id: "ambulance",
        title: "Ambulance & Pre-Hospital Care",
        category: "ambulance",
        authority: "Ministry of Health / Emergency Medical Services",
        icon: "fa-truck-medical",
        desc: "Urgent medical dispatch, trauma transport, and hospital emergency coordination."
    },
    {
        id: "fire",
        title: "Fire & Rescue Services",
        category: "fire",
        authority: "Municipal & Regional Fire Service Departments",
        icon: "fa-fire-extinguisher",
        desc: "Firefighting response, structural rescue, and hazardous incident containment."
    },
    {
        id: "disaster",
        title: "Disaster Management",
        category: "disaster",
        authority: "Disaster Management Centre (DMC)",
        icon: "fa-house-flood-water",
        desc: "Floods, landslides, cyclone warnings, and district relief coordination."
    },
    {
        id: "helpline",
        title: "Public Helplines",
        category: "helpline",
        authority: "Authorized Citizen Support Agencies",
        icon: "fa-phone-volume",
        desc: "Child protection, women's support, mental health crisis, and consumer protection helplines."
    }
];

function renderCards() {
    const grid = document.getElementById("emergCategoryGrid");
    if (!grid) return;
    grid.innerHTML = "";

    EMERGENCY_UNITS.forEach((unit) => {
        grid.appendChild(
            createEl("article", { className: "surface-card flex flex-col gap-3" }, [
                createEl("div", { className: "flex items-center justify-between gap-2" }, [
                    createEl("span", { className: "badge badge-danger" }, [
                        createEl("i", { className: `fa-solid ${unit.icon}`, "aria-hidden": "true" }),
                        unit.title
                    ]),
                    createEl("span", { className: "unverified-pill" }, ["Feed Required"])
                ]),
                createEl("p", { className: "text-sm" }, [unit.desc]),
                createEl("div", { className: "text-xs text-muted mt-auto" }, [
                    createEl("strong", {}, ["Authority: "]),
                    unit.authority
                ]),
                createEl("div", { className: "text-xs text-muted" }, [
                    createEl("strong", {}, ["Verified Contact: "]),
                    "Pending official emergency directory feed"
                ])
            ])
        );
    });
}

function renderDirectory() {
    const tbody = document.getElementById("emergDirectoryBody");
    const q = (document.getElementById("emergSearchInput")?.value || "").trim().toLowerCase();
    const cat = document.getElementById("emergCategoryFilter")?.value || "all";
    if (!tbody) return;

    tbody.innerHTML = "";
    const filtered = EMERGENCY_UNITS.filter((u) => {
        const matchesCat = cat === "all" || u.category === cat;
        const matchesQ = !q || `${u.title} ${u.authority} ${u.desc}`.toLowerCase().includes(q);
        return matchesCat && matchesQ;
    });

    if (filtered.length === 0) {
        tbody.appendChild(
            createEl("tr", {}, [
                createEl("td", { colspan: "5", className: "text-center text-muted" }, ["No matching emergency categories."])
            ])
        );
        return;
    }

    filtered.forEach((u) => {
        tbody.appendChild(
            createEl("tr", {}, [
                createEl("td", {}, [createEl("strong", {}, [u.title])]),
                createEl("td", {}, [u.category.toUpperCase()]),
                createEl("td", {}, [u.authority]),
                createEl("td", { className: "text-muted" }, ["Pending verified feed"]),
                createEl("td", {}, [createEl("span", { className: "unverified-pill" }, ["Official Feed Required"])])
            ])
        );
    });
}

async function initEmergencyPage() {
    await bootPlatform();
    renderCards();
    renderDirectory();

    document.getElementById("emergSearchInput")?.addEventListener("input", renderDirectory);
    document.getElementById("emergCategoryFilter")?.addEventListener("change", renderDirectory);
}

initEmergencyPage();
