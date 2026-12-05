/**
 * HARI MAGA | RIGHT PATH
 * Reusable Leaflet.js + OpenStreetMap Government Office Locator
 * File: scripts/services/map-service.js
 */

import { resolveRootUrl } from "../core/config.js";
import { createEl, escapeHtml } from "../utils/dom.js";
import { haversineKm } from "../utils/formatters.js";

export class OfficeMapController {
    constructor({ mapElId, listElId, detailElId }) {
        this.mapEl = document.getElementById(mapElId);
        this.listEl = document.getElementById(listElId);
        this.detailEl = document.getElementById(detailElId);
        this.map = null;
        this.markers = new Map();
        this.selectedId = null;
        this.offices = [];
        this.userLocation = null;
    }

    setUserLocation(coords) {
        this.userLocation = coords;
        this.renderOfficeList();
        const current = this.offices.find((o) => o.id === this.selectedId);
        if (current) this.renderSelectedDetail(current);
    }

    initMap() {
        if (!this.mapEl) return;
        if (typeof window.L === "undefined") {
            this.renderOfflineFallback("Interactive map tiles unavailable right now. Browse the office directory and map links below.");
            return;
        }

        try {
            this.map = window.L.map(this.mapEl, { scrollWheelZoom: false }).setView([7.8731, 80.7718], 7);
            const tileLayer = window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 18,
                attribution: "&copy; OpenStreetMap contributors"
            });

            tileLayer.on("tileerror", () => {
                this.mapEl.dataset.tileStatus = "offline-fallback";
            });

            tileLayer.addTo(this.map);
        } catch (err) {
            console.warn("Leaflet init fallback:", err);
            this.renderOfflineFallback("Interactive map could not initialize. Office directory details remain available.");
        }
    }

    renderOfflineFallback(message) {
        if (!this.mapEl) return;
        this.mapEl.innerHTML = "";
        this.mapEl.appendChild(
            createEl("div", { className: "empty-state", style: "height:100%;border:none;" }, [
                createEl("div", { className: "empty-state-icon" }, [
                    createEl("i", { className: "fa-solid fa-map-location-dot", "aria-hidden": "true" })
                ]),
                createEl("h3", {}, ["Map Fallback View"]),
                createEl("p", {}, [message])
            ])
        );
    }

    setOffices(offices = []) {
        this.offices = offices;
        this.markers.forEach((m) => m.remove());
        this.markers.clear();

        if (this.map && typeof window.L !== "undefined") {
            const bounds = [];
            offices.forEach((office) => {
                const marker = window.L.marker([office.lat, office.lng]).addTo(this.map);
                marker.bindPopup(
                    `<strong>${escapeHtml(office.name)}</strong><br>${escapeHtml(office.address)}<br><small>${escapeHtml(office.district)} • ${escapeHtml(office.postalCode || "")}</small>`
                );
                marker.on("click", () => this.selectOffice(office.id, false));
                this.markers.set(office.id, marker);
                bounds.push([office.lat, office.lng]);
            });

            if (bounds.length > 0) {
                this.map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13 });
            }
            window.setTimeout(() => this.map?.invalidateSize?.(), 150);
        }

        this.renderOfficeList();
        if (offices.length > 0) {
            this.selectOffice(offices[0].id, false);
        } else {
            this.renderSelectedDetail(null);
        }
    }

    formatDistance(office) {
        if (!this.userLocation) return null;
        const km = haversineKm(this.userLocation.lat, this.userLocation.lng, office.lat, office.lng);
        return `${km.toFixed(1)} km away`;
    }

    renderOfficeList() {
        if (!this.listEl) return;
        this.listEl.innerHTML = "";

        if (this.offices.length === 0) {
            this.listEl.appendChild(
                createEl("div", { className: "empty-state" }, [
                    createEl("h3", {}, ["No matching offices"]),
                    createEl("p", {}, ["Try clearing filters or broadening your search."])
                ])
            );
            return;
        }

        const list = [...this.offices];
        if (this.userLocation) {
            list.sort((a, b) =>
                haversineKm(this.userLocation.lat, this.userLocation.lng, a.lat, a.lng) -
                haversineKm(this.userLocation.lat, this.userLocation.lng, b.lat, b.lng)
            );
        }

        list.forEach((office) => {
            const dist = this.formatDistance(office);
            const btn = createEl("button", {
                type: "button",
                className: `office-card${office.id === this.selectedId ? " is-selected" : ""}`,
                role: "option",
                "aria-selected": String(office.id === this.selectedId),
                onClick: () => this.selectOffice(office.id, true)
            }, [
                createEl("div", { className: "flex justify-between items-center gap-2 w-full" }, [
                    createEl("span", { className: "svc-pill" }, [`${office.province} • ${office.district}`]),
                    dist ? createEl("span", { className: "text-xs text-primary-brand font-semibold" }, [dist]) : null
                ]),
                createEl("strong", {}, [office.name]),
                createEl("small", {}, [office.address]),
                createEl("small", {}, [`DS: ${office.dsDivision || "—"} • Postal: ${office.postalCode || "—"}`])
            ]);
            this.listEl.appendChild(btn);
        });
    }

    selectOffice(officeId, panMap = true) {
        this.selectedId = officeId;
        const office = this.offices.find((o) => o.id === officeId) || null;
        this.renderOfficeList();
        this.renderSelectedDetail(office);

        if (office && this.map && panMap) {
            this.map.setView([office.lat, office.lng], 14, { animate: true });
            this.markers.get(office.id)?.openPopup();
        }
    }

    renderSelectedDetail(office) {
        if (!this.detailEl) return;
        this.detailEl.innerHTML = "";

        if (!office) {
            this.detailEl.appendChild(createEl("p", { className: "text-sm text-muted" }, ["Select an office to view details, profile, and directions."]));
            return;
        }

        const osmUrl = `https://www.openstreetmap.org/?mlat=${office.lat}&mlon=${office.lng}#map=16/${office.lat}/${office.lng}`;
        const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${office.lat},${office.lng}`;
        const profileUrl = resolveRootUrl(`pages/services/physical/office-profile.html?id=${encodeURIComponent(office.id)}`);
        const dist = this.formatDistance(office);

        this.detailEl.appendChild(createEl("div", { className: "flex justify-between items-center flex-wrap gap-2 mb-2" }, [
            createEl("h3", {}, [office.name]),
            createEl("span", { className: "svc-pill" }, [`${office.province} Province`])
        ]));
        this.detailEl.appendChild(createEl("p", { className: "text-sm mb-3" }, [office.notes]));

        const infoList = createEl("div", { className: "flex flex-col gap-2 text-sm mb-4" }, [
            createEl("div", {}, [createEl("strong", {}, ["Address: "]), office.address]),
            createEl("div", {}, [createEl("strong", {}, ["DS Division / City / Postal: "]), `${office.dsDivision || "—"} • ${office.city || "—"} • ${office.postalCode || "—"}`]),
            createEl("div", {}, [createEl("strong", {}, ["Opening Hours: "]), office.hours]),
            createEl("div", {}, [createEl("strong", {}, ["Contact: "]), office.phone]),
            dist ? createEl("div", {}, [createEl("strong", {}, ["Distance: "]), dist]) : null
        ]);
        this.detailEl.appendChild(infoList);

        this.detailEl.appendChild(createEl("div", { className: "flex flex-wrap gap-2" }, [
            createEl("a", { href: profileUrl, className: "btn btn-primary btn-sm" }, [
                createEl("i", { className: "fa-solid fa-building-columns", "aria-hidden": "true" }),
                " View Office Profile"
            ]),
            createEl("a", { href: osmUrl, target: "_blank", rel: "noopener noreferrer", className: "btn btn-outline btn-sm" }, [
                createEl("i", { className: "fa-solid fa-diamond-turn-right", "aria-hidden": "true" }),
                " OpenStreetMap"
            ]),
            createEl("a", { href: gmapsUrl, target: "_blank", rel: "noopener noreferrer", className: "btn btn-outline btn-sm" }, [
                createEl("i", { className: "fa-solid fa-location-arrow", "aria-hidden": "true" }),
                " Directions"
            ])
        ]));
    }
}
