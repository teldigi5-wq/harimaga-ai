/**
 * HARI MAGA | RIGHT PATH
 * Physical Services Landing & Reusable Physical Service Detail Controller
 * File: scripts/services/physical-service.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { showToast } from "../components/notifications.js";
import { OfficeMapController } from "./map-service.js";

let allServices = [];
let allOffices = [];
let mapController = null;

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

function renderPhysicalCards() {
    const grid = document.getElementById("physicalServicesGrid");
    if (!grid) return;
    grid.innerHTML = "";

    allServices.filter(svc=>svc.modes.includes("physical")).forEach((svc) => {
        const href = svc.dedicatedPhysicalPage
            ? resolveRootUrl(svc.dedicatedPhysicalPage)
            : resolveRootUrl(`pages/services/physical/detail.html?id=${encodeURIComponent(svc.id)}`);

        const card = createEl("article", { className: "svc-card" }, [
            createEl("div", { className: "svc-card-img" }, [
                svc.image ? createEl("img", { src: resolveRootUrl(svc.image), alt: svc.title, loading: "lazy" }) : createEl("div",{className:"surface-card","aria-hidden":"true"},[createEl("i",{className:"fa-solid fa-circle-info fa-2x"})])
            ]),
            createEl("div", { className: "svc-card-body" }, [
                createEl("span", { className: "svc-pill" }, [svc.categoryLabel]),
                createEl("h3", {}, [svc.title]),
                createEl("p", {}, [svc.summary]),
                createEl("a", { href, className: "btn btn-primary btn-sm mt-2" }, ["Open Physical Office Guide"])
            ])
        ]);
        grid.appendChild(card);
    });
}

function filterOffices() {
    const search = (document.getElementById("officeSearchInput")?.value || "").trim().toLowerCase();
    const province = document.getElementById("officeProvinceFilter")?.value || "all";
    const district = document.getElementById("officeDistrictFilter")?.value || "all";
    const dsDivision = document.getElementById("officeDsFilter")?.value || "all";
    const serviceId = document.getElementById("officeServiceFilter")?.value || "all";

    const filtered = allOffices.filter((office) => {
        const matchesProv = province === "all" || office.province === province;
        const matchesDist = district === "all" || office.district === district;
        const matchesDs = dsDivision === "all" || office.dsDivision === dsDivision;
        const matchesService = serviceId === "all" || (office.serviceIds || []).includes(serviceId);
        const hay = `${office.name} ${office.province} ${office.district} ${office.dsDivision} ${office.city} ${office.postalCode} ${office.address} ${office.notes}`.toLowerCase();
        const matchesQuery = !search || hay.includes(search);
        return matchesProv && matchesDist && matchesDs && matchesService && matchesQuery;
    });

    mapController?.setOffices(filtered);
}

function bindGeolocationButton() {
    const btn = document.getElementById("officeLocateMeBtn");
    const banner = document.getElementById("officeDistanceBanner");
    if (!btn) return;

    btn.addEventListener("click", () => {
        if (!navigator.geolocation) {
            showToast("Geolocation is not supported by your browser.", "warning");
            return;
        }
        btn.disabled = true;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                btn.disabled = false;
                const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                mapController?.setUserLocation(coords);
                if (banner) {
                    banner.hidden = false;
                    banner.textContent = "Sorted offices by straight-line distance from your browser location.";
                }
                showToast("Offices sorted by proximity.", "success");
            },
            () => {
                btn.disabled = false;
                showToast("Location permission unavailable. Use Province, District, or Postal Code filters.", "warning");
            }
        );
    });
}

async function initPhysicalPages() {
    await bootPlatform();

    const [servicesData, officesData] = await Promise.all([
        fetchJson("data/services.json").catch(() => ({ services: [] })),
        fetchJson("data/offices.json").catch(() => ({ offices: [] }))
    ]);

    allServices = servicesData.services || [];
    allOffices = officesData.offices || [];

    const noticeEl = document.getElementById("officeDirectoryNotice");
    if (noticeEl && officesData.directoryNotice) {
        noticeEl.textContent = officesData.directoryNotice;
    }

    mapController = new OfficeMapController({
        mapElId: "hmOfficeMap",
        listElId: "officeListPanel",
        detailElId: "selectedOfficeBox"
    });
    mapController.initMap();

    const isDetailPage = document.body.dataset.physicalDetail === "true";

    if (isDetailPage) {
        const params = new URLSearchParams(window.location.search);
        const id = params.get("id") || "national-id";
        const svc = allServices.find((s) => s.id === id);

        if (svc) {
            document.title = `${svc.title} — Physical Office Guide | Hari Maga`;
            document.getElementById("physBreadcrumbTitle").textContent = svc.title;
            document.getElementById("physTitle").textContent = svc.title;
            document.getElementById("physSummary").textContent = svc.summary;
            document.getElementById("physDept").textContent = svc.department;
            document.getElementById("physCategory").textContent = svc.categoryLabel;
            document.getElementById("physFee").textContent = svc.feeNote || "Official tariff applies";
            document.getElementById("physTimeline").textContent = svc.timelineNote || "Verify schedule";

            populateList(document.getElementById("physEligibilityList"), svc.eligibility);
            populateList(document.getElementById("physDocsList"), svc.requiredDocuments);
            populateList(document.getElementById("physStepsList"), svc.physicalSteps);

            document.getElementById("physOnlineSwitchLink").href =
                resolveRootUrl(`pages/services/online/detail.html?id=${encodeURIComponent(svc.id)}`);
            document.getElementById("physAiHelpLink").href =
                resolveRootUrl(`pages/ai-assistance/index.html?q=${encodeURIComponent(svc.title)}&context=${encodeURIComponent(svc.id)}`);

            const matchingOffices = allOffices.filter((o) => (o.serviceIds || []).includes(svc.id));
            mapController.setOffices(matchingOffices);
        }
        return;
    }

    renderPhysicalCards();
    bindGeolocationButton();

    const provSel = document.getElementById("officeProvinceFilter");
    const distSel = document.getElementById("officeDistrictFilter");
    const dsSel = document.getElementById("officeDsFilter");
    const svcSel = document.getElementById("officeServiceFilter");

    const populateSelect = (sel, values) => {
        if (!sel) return;
        [...new Set(values.filter(Boolean))].sort().forEach((val) => {
            sel.appendChild(createEl("option", { value: val }, [val]));
        });
    };

    populateSelect(provSel, allOffices.map((o) => o.province));
    populateSelect(distSel, allOffices.map((o) => o.district));
    populateSelect(dsSel, allOffices.map((o) => o.dsDivision));

    if (svcSel) {
        allServices.forEach((svc) => {
            svcSel.appendChild(createEl("option", { value: svc.id }, [svc.title]));
        });
    }

    document.getElementById("officeSearchInput")?.addEventListener("input", filterOffices);
    provSel?.addEventListener("change", filterOffices);
    distSel?.addEventListener("change", filterOffices);
    dsSel?.addEventListener("change", filterOffices);
    svcSel?.addEventListener("change", filterOffices);

    document.getElementById("officeResetBtn")?.addEventListener("click", () => {
        const searchEl = document.getElementById("officeSearchInput");
        if (searchEl) searchEl.value = "";
        [provSel, distSel, dsSel, svcSel].forEach((sel) => {
            if (sel) sel.value = "all";
        });
        filterOffices();
    });

    mapController.setOffices(allOffices);
}

initPhysicalPages();
