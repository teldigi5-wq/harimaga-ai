/**
 * HARI MAGA | RIGHT PATH
 * Dedicated Government Office Profile Controller
 * File: scripts/services/office-profile.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";

async function initOfficeProfile() {
    await bootPlatform();

    const params = new URLSearchParams(window.location.search);
    const officeId = params.get("id");

    const [officesData, servicesData] = await Promise.all([
        fetchJson("data/offices.json").catch(() => ({ offices: [] })),
        fetchJson("data/services.json").catch(() => ({ services: [] }))
    ]);

    const offices = officesData.offices || [];
    const services = servicesData.services || [];
    const office = offices.find((o) => o.id === officeId);
    if (!office) {
        document.getElementById("opBreadcrumb").textContent = "Office unavailable";
        document.getElementById("opName").textContent = "Office unavailable";
        document.getElementById("opNotes").textContent = "Return to the directory to choose a listed office. No location has been selected.";
        return;
    }

    document.title = `${office.name} — Office Profile | Hari Maga`;
    document.getElementById("opBreadcrumb").textContent = office.name;
    document.getElementById("opName").textContent = office.name;
    document.getElementById("opNotes").textContent = office.notes;
    document.getElementById("opProvinceDistrict").textContent = `${office.province} / ${office.district}`;
    document.getElementById("opDsCity").textContent = `${office.dsDivision || "—"} / ${office.city || "—"}`;
    document.getElementById("opPostalCode").textContent = office.postalCode || "—";
    document.getElementById("opHolidayInfo").textContent = office.holidayStatus || "Official public holiday schedule requires live calendar feed.";

    const contactList = document.getElementById("opContactList");
    if (contactList) {
        contactList.innerHTML = "";
        [
            ["Department", office.department],
            ["Physical Address", office.address],
            ["Province / District", `${office.province} Province • ${office.district} District`],
            ["DS Division & City", `${office.dsDivision || "—"} • ${office.city || "—"}`],
            ["Postal Code", office.postalCode || "—"],
            ["Opening Hours", office.hours],
            ["Telephone", office.phone],
            ["Official Email", office.email || "Requires official directory feed"]
        ].forEach(([label, val]) => {
            contactList.appendChild(
                createEl("div", { className: "receipt-row" }, [
                    createEl("span", { className: "text-muted" }, [label]),
                    createEl("strong", {}, [val])
                ])
            );
        });
    }

    const dirWrap = document.getElementById("opDirectionsWrap");
    if (dirWrap) {
        const osmUrl = `https://www.openstreetmap.org/?mlat=${office.lat}&mlon=${office.lng}#map=16/${office.lat}/${office.lng}`;
        const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${office.lat},${office.lng}`;
        dirWrap.appendChild(createEl("a", { href: osmUrl, target: "_blank", rel: "noopener noreferrer", className: "btn btn-primary btn-sm" }, ["OpenStreetMap Directions"]));
        dirWrap.appendChild(createEl("a", { href: gmapsUrl, target: "_blank", rel: "noopener noreferrer", className: "btn btn-outline btn-sm" }, ["Google Maps Directions"]));
    }

    const svcGrid = document.getElementById("opServicesGrid");
    if (svcGrid) {
        svcGrid.innerHTML = "";
        const offered = services.filter((s) => (office.serviceIds || []).includes(s.id));
        offered.forEach((svc) => {
            svcGrid.appendChild(
                createEl("a", {
                    href: resolveRootUrl(`pages/services/physical/detail.html?id=${encodeURIComponent(svc.id)}`),
                    className: "surface-card flex flex-col gap-1"
                }, [
                    createEl("strong", {}, [svc.title]),
                    createEl("small", { className: "text-muted" }, [svc.categoryLabel])
                ])
            );
        });
    }

    const a11yList = document.getElementById("opAccessibilityList");
    if (a11yList) {
        a11yList.innerHTML = "";
        (office.accessibility || ["Accessibility survey pending official feed"]).forEach((item) => {
            a11yList.appendChild(
                createEl("li", {}, [
                    createEl("i", { className: "fa-solid fa-circle-check", "aria-hidden": "true" }),
                    createEl("span", {}, [item])
                ])
            );
        });
    }


}

initOfficeProfile();
