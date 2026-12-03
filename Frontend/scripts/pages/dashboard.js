/**
 * HARI MAGA | RIGHT PATH
 * Citizen Portal Dashboard Controller
 * File: scripts/pages/dashboard.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";

async function initDashboard() {
    await bootPlatform();

    const shortcutsEl = document.getElementById("dashServiceShortcuts");
    if (!shortcutsEl) return;

    try {
        const data = await fetchJson("data/services.json");
        const services = (data.services || []).slice(0, 4);
        shortcutsEl.innerHTML = "";

        services.forEach((svc) => {
            shortcutsEl.appendChild(
                createEl("a", {
                    href: resolveRootUrl(`pages/services/online/detail.html?id=${encodeURIComponent(svc.id)}`),
                    className: "surface-card flex flex-col gap-2"
                }, [
                    createEl("span", { className: "svc-pill" }, [svc.categoryLabel]),
                    createEl("strong", {}, [svc.title]),
                    createEl("small", { className: "text-muted" }, [svc.department])
                ])
            );
        });
    } catch {
        shortcutsEl.innerHTML = "";
        shortcutsEl.appendChild(
            createEl("p", { className: "text-sm text-muted" }, ["Unable to load service shortcuts."])
        );
    }
}

initDashboard();
