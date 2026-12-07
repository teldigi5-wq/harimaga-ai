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

        const get=id=>document.getElementById(id);
        if (!svc?.procedure) {
            get("physTitle").textContent="Service unavailable";
            get("physSummary").textContent="Choose a listed service. No office or appointment has been selected.";
            get("physOnlineSwitchLink").href="../index.html";
            get("physOnlineSwitchLink").textContent="Browse services";
            get("physAiHelpLink").hidden=true;
            get("physOfficialSource").hidden=true;
            mapController.setOffices([]);
            return;
        }
        const render=()=>{
            const lang=["si","ta"].includes(document.documentElement.lang)?document.documentElement.lang:"en";
            const detail=servicesData.procedureUi[lang],ui=servicesData.guideUi[lang];
            const title=svc.translations?.[lang]?.title||svc.title;
            document.title=title+" — Physical Office Guide | Hari Maga";
            get("physBreadcrumbTitle").textContent=title;
            get("physTitle").textContent=title;
            get("physSummary").textContent=svc.guidance.remoteRoute?ui.remoteSummary:svc.guidance.mode==="hybrid"?ui.hybridSummary:ui.directSummary;
            get("physDept").textContent=svc.department;
            get("physCategory").textContent=svc.categoryLabel;
            get("physFee").textContent=ui.source;
            get("physTimeline").textContent=ui.source;
            const procedure=lang==="en"?svc:svc.translations[lang];
            for(const [id,field,heading] of [["physEligibilityList","eligibility","eligibility"],["physDocsList","requiredDocuments","bring"],["physStepsList","physicalSteps","visit"]]){
                populateList(get(id),procedure[field]);get(id).lang=lang;get(id).previousElementSibling.lastChild.textContent=" "+detail[heading];get(id).previousElementSibling.lang=lang;
            }
            get("physProcedureReview").textContent=detail[svc.procedure.status==="source_reviewed"?"reviewed":svc.procedure.status==="partial"?"partial":"pending"]+" · "+svc.procedure.checkedOn+(lang==="en"?"":" · "+detail.translationNotice);
            get("physOfficeNotice").textContent=detail.notice;
            const source=get("physOfficialSource"),url=new URL(svc.procedure.source);
            if(url.protocol!=="https:"||url.username||url.password||url.port||!(/^(?:[a-z0-9-]+\.)*gov\.lk$/.test(url.hostname)||["govpay.lk","eservices.police.lk","www.police.lk"].includes(url.hostname)))throw Error("Invalid procedure source");
            source.href=url.href;source.textContent=detail.source;
            get("physOnlineSwitchLink").href=resolveRootUrl("pages/services/online/detail.html?id="+encodeURIComponent(svc.id));
            get("physOnlineSwitchLink").textContent=detail.online;
            get("physAiHelpLink").href=resolveRootUrl("pages/ai-assistance/index.html?q="+encodeURIComponent(svc.title));
        };
        render();
        addEventListener("hm:languagechange",render);
        addEventListener("pagehide",()=>removeEventListener("hm:languagechange",render),{once:true});
        mapController.setOffices(allOffices.filter(o=>(o.serviceIds||[]).includes(svc.id)));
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
