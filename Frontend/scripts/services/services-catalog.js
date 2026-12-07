/**
 * HARI MAGA | RIGHT PATH
 * All Services & Online Services Catalog Controller
 * File: scripts/services/services-catalog.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";

let allServices = [];
let allCategories = [];
let guideUi,remoteUi;
const language=()=>["si","ta"].includes(document.documentElement.lang)?document.documentElement.lang:"en";
const translatedTitle=svc=>svc.translations?.[language()]?.title||svc.title;

function getQueryFilters() {
    const params = new URLSearchParams(window.location.search);
    return {
        q: params.get("q") || params.get("search") || "",
        category: params.get("category") || "all",
        mode: params.get("mode") || document.body.dataset.catalogMode || "all"
    };
}

function renderCatalog() {
    const grid = document.getElementById("svcCatalogGrid");
    const countEl = document.getElementById("svcResultCount");
    const searchInput = document.getElementById("svcSearchInput");
    const catFilter = document.getElementById("svcCategoryFilter");
    const modeFilter = document.getElementById("svcModeFilter");

    if (!grid) return;

    const query = (searchInput?.value || "").trim().toLowerCase();
    const category = catFilter?.value || "all";
    const mode = modeFilter?.value || document.body.dataset.catalogMode || "all";

    const filtered = allServices.filter((svc) => {
        const matchesMode = mode === "remote" ? svc.guidance?.remoteRoute===true : mode === "all" || (svc.modes || []).includes(mode);
        const matchesCat = category === "all" || svc.category === category;
        const haystack = `${svc.title} ${translatedTitle(svc)} ${svc.translations?.si?.title||""} ${svc.translations?.ta?.title||""} ${svc.categoryLabel} ${svc.department} ${svc.summary} ${(svc.keywords || []).join(" ")}`.toLowerCase();
        const matchesQuery = !query || haystack.includes(query);
        return matchesMode && matchesCat && matchesQuery;
    });

    if (countEl) {
        countEl.setAttribute("role","status");countEl.setAttribute("aria-live","polite");countEl.setAttribute("aria-atomic","true");
        const ui=guideUi?.[language()];
        countEl.textContent = (ui?.count||"Showing {n} of {total} service guides").replace("{n}",String(filtered.length)).replace("{total}",String(allServices.length));
    }

    grid.innerHTML = "";

    if (filtered.length === 0) {
        grid.appendChild(
            createEl("div", { className: "empty-state", style: "grid-column: 1 / -1;" }, [
                createEl("div", { className: "empty-state-icon" }, [
                    createEl("i", { className: "fa-solid fa-magnifying-glass", "aria-hidden": "true" })
                ]),
                createEl("h3", {}, ["No matching government services"]),
                createEl("p", {}, ["Try clearing a filter or searching with broader keywords like Passport, NIC, Birth, or Driving."]),
                createEl("button", {
                    type: "button",
                    className: "btn btn-primary btn-sm",
                    onClick: () => {
                        if (searchInput) searchInput.value = "";
                        if (catFilter) catFilter.value = "all";
                        if (modeFilter && modeFilter.tagName === "SELECT") modeFilter.value = "all";
                        renderCatalog();
                    }
                }, ["Reset Filters"])
            ])
        );
        return;
    }

    filtered.forEach((svc) => {
        const ui=guideUi?.[language()]||guideUi?.en;
        const hybrid=svc.guidance?.mode==="hybrid";
        const remote=svc.guidance?.remoteRoute===true;
        const localRequest=location.protocol==="http:"&&["127.0.0.1","localhost"].includes(location.hostname)&&["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence"].includes(svc.id);
        const onlineHref = resolveRootUrl(`pages/services/online/detail.html?id=${encodeURIComponent(svc.id)}`);
        const physicalHref = svc.dedicatedPhysicalPage
            ? resolveRootUrl(svc.dedicatedPhysicalPage)
            : resolveRootUrl(`pages/services/physical/detail.html?id=${encodeURIComponent(svc.id)}`);

        const card = createEl("article", { className: "svc-card" }, [
            createEl("div", { className: "svc-card-img" }, [
                svc.image ? createEl("img", { src: resolveRootUrl(svc.image), alt: "", loading: "lazy", decoding: "async" }) : createEl("div",{className:"surface-card flex items-center justify-center","aria-hidden":"true"},[createEl("i",{className:"fa-solid fa-circle-info fa-2x"})])
            ]),
            createEl("div", { className: "svc-card-body" }, [
                createEl("div", { className: "svc-badge-row" }, [
                    createEl("span", { className: "svc-pill" }, [svc.categoryLabel]),
                    svc.popular ? createEl("span", { className: "svc-pill is-popular" }, ["Core Service"]) : null,
                    localRequest ? createEl("span",{className:"svc-pill"},[remoteUi?.[language()]?.available||"Sample request available"]) : null
                ]),
                createEl("h3", {}, [translatedTitle(svc)]),
                createEl("p", {}, [ui?(hybrid?ui.hybridSummary:remote?ui.remoteSummary:ui.directSummary):svc.summary]),
                createEl("div", { className: "svc-card-meta" }, [
                    createEl("span", {}, [svc.department]),
                    createEl("span", {}, [ui?(hybrid?ui.hybrid:remote?ui.remote:ui.direct):(hybrid?"Official verification required":remote?"Remote route available":"Official online guidance")])
                ]),
                createEl("div", { className: "svc-card-actions" }, [
                    createEl("a", { href: onlineHref, className: "btn btn-primary btn-sm", "aria-label": (ui?.prepare||"Prepare & view official service")+": "+translatedTitle(svc) }, [ui?.prepare||"Prepare & view official service"]),
                    svc.guidance?.mode==="hybrid" ? createEl("a", { href: physicalHref, className: "btn btn-outline btn-sm", "aria-label": (ui?.office||"Office Guide")+": "+translatedTitle(svc) }, [ui?.office||"Office Guide"]) : null
                ])
            ])
        ]);

        grid.appendChild(card);
    });
}

async function initCatalogPage() {
    await bootPlatform();

    try {
        const data = await fetchJson("data/services.json");
        allServices = data.services || [];
        allCategories = data.categories || [];
        guideUi = data.guideUi;remoteUi=data.remoteUi;
    } catch (error) {
        console.error("Failed to load services:", error);
    }

    const catFilter = document.getElementById("svcCategoryFilter");
    if (catFilter) {
        allCategories.forEach((cat) => {
            catFilter.appendChild(createEl("option", { value: cat.id }, [cat.name]));
        });
    }

    const initial = getQueryFilters();
    const searchInput = document.getElementById("svcSearchInput");
    const modeFilter = document.getElementById("svcModeFilter");

    if (searchInput && initial.q) searchInput.value = initial.q;
    if (catFilter && initial.category) catFilter.value = initial.category;
    if (modeFilter && modeFilter.tagName === "SELECT" && initial.mode) modeFilter.value = initial.mode;

    window.addEventListener("hm:languagechange",renderCatalog);
    searchInput?.addEventListener("input", renderCatalog);
    catFilter?.addEventListener("change", renderCatalog);
    modeFilter?.addEventListener("change", renderCatalog);

    document.getElementById("svcResetFilters")?.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        if (catFilter) catFilter.value = "all";
        if (modeFilter && modeFilter.tagName === "SELECT") modeFilter.value = "all";
        renderCatalog();
    });

    renderCatalog();
}

initCatalogPage();
