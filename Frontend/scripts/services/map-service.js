/**
 * HARI MAGA | RIGHT PATH
 * Local government office directory; no embedded maps or location collection
 * File: scripts/services/map-service.js
 */

import { resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";

export class OfficeMapController {
    constructor({ listElId, detailElId, countElId }) {
        this.listEl = document.getElementById(listElId);
        this.detailEl = document.getElementById(detailElId);
        this.countEl = document.getElementById(countElId);
        this.selectedId = null;
        this.offices = [];
    }

    setOffices(offices = []) {
        this.offices = offices;
        if (!offices.some(office => office.id === this.selectedId)) {
            this.selectedId = offices[0]?.id ?? null;
        }
        if (this.countEl) {
            this.countEl.textContent = offices.length === 1
                ? "1 matching office" : offices.length + " matching offices";
        }
        this.renderOfficeList();
        this.renderSelectedDetail(offices.find(office => office.id === this.selectedId) ?? null);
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

        this.offices.forEach((office) => {
            const btn = createEl("button", {
                type: "button",
                className: `office-card${office.id === this.selectedId ? " is-selected" : ""}`,
                "aria-pressed": String(office.id === this.selectedId),
                "data-office-id": office.id,
                onClick: () => this.selectOffice(office.id)
            }, [
                createEl("div", { className: "flex justify-between items-center gap-2 w-full" }, [
                    createEl("span", { className: "svc-pill" }, [`${office.province} • ${office.district}`])
                ]),
                createEl("strong", {}, [office.name]),
                createEl("small", {}, [office.address]),
                createEl("small", {}, [`DS: ${office.dsDivision || "—"} • Postal: ${office.postalCode || "—"}`])
            ]);
            this.listEl.appendChild(btn);
        });
    }

    selectOffice(officeId) {
        const office = this.offices.find(item => item.id === officeId);
        if (!office) return;
        this.selectedId = office.id;
        for (const button of this.listEl?.querySelectorAll("[data-office-id]") ?? []) {
            const selected = button.dataset.officeId === office.id;
            button.classList.toggle("is-selected", selected);
            button.setAttribute("aria-pressed", String(selected));
        }
        this.renderSelectedDetail(office);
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

        this.detailEl.appendChild(createEl("div", { className: "flex justify-between items-center flex-wrap gap-2 mb-2" }, [
            createEl("h3", {}, [office.name]),
            createEl("span", { className: "svc-pill" }, [`${office.province} Province`])
        ]));
        this.detailEl.appendChild(createEl("p", { className: "text-sm mb-3" }, [office.notes]));

        const infoList = createEl("div", { className: "flex flex-col gap-2 text-sm mb-4" }, [
            createEl("div", {}, [createEl("strong", {}, ["Address: "]), office.address]),
            createEl("div", {}, [createEl("strong", {}, ["DS Division / City / Postal: "]), `${office.dsDivision || "—"} • ${office.city || "—"} • ${office.postalCode || "—"}`]),
            createEl("div", {}, [createEl("strong", {}, ["Opening Hours: "]), office.hours]),
            createEl("div", {}, [createEl("strong", {}, ["Contact: "]), office.phone])
        ]);
        this.detailEl.appendChild(infoList);
        this.detailEl.appendChild(createEl("p", { className: "text-sm text-muted mb-3" }, ["Directory details are not live. Confirm hours and location with the department before travelling. Direction links open an external map only when selected."]));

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
