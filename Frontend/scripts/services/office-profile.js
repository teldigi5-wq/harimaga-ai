/**
 * HARI MAGA | RIGHT PATH
 * Dedicated Government Office Profile Controller
 * File: scripts/services/office-profile.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl, escapeHtml } from "../utils/dom.js";
import { haversineKm } from "../utils/formatters.js";
import { showToast } from "../components/notifications.js";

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
    const office = offices.find((o) => o.id === officeId) || offices[0];
    if (!office) return;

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

    const mapEl = document.getElementById("opMap");
    if (mapEl && typeof window.L !== "undefined") {
        try {
            const map = window.L.map(mapEl, { scrollWheelZoom: false }).setView([office.lat, office.lng], 15);
            window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 18,
                attribution: "&copy; OpenStreetMap contributors"
            }).addTo(map);
            window.L.marker([office.lat, office.lng]).addTo(map).bindPopup(`<strong>${escapeHtml(office.name)}</strong>`).openPopup();
            window.setTimeout(() => map.invalidateSize(), 150);
        } catch {
            mapEl.textContent = "Map preview unavailable.";
        }
    } else if (mapEl) {
        mapEl.innerHTML = "";
        mapEl.appendChild(
            createEl("div", { className: "empty-state", style: "height:100%;border:none;" }, [
                createEl("i", { className: "fa-solid fa-map-location-dot fa-2x text-primary-brand", "aria-hidden": "true" }),
                createEl("p", { className: "text-xs text-muted" }, ["Interactive map unavailable offline. Use the OpenStreetMap or Google Maps direction buttons."])
            ])
        );
    }

    document.getElementById("opCalcDistanceBtn")?.addEventListener("click", () => {
        if (!navigator.geolocation) {
            showToast("Geolocation unavailable in this browser.", "warning");
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const km = haversineKm(pos.coords.latitude, pos.coords.longitude, office.lat, office.lng);
                document.getElementById("opDistance").textContent = `${km.toFixed(1)} km (straight-line)`;
            },
            () => showToast("Unable to access device location.", "warning")
        );
    });
}

initOfficeProfile();
