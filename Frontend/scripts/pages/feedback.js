/**
 * HARI MAGA | RIGHT PATH
 * Citizen feedback guidance navigation; no complaint collection or telemetry.
 */
import { bootPlatform } from "../core/app.js";

function bindTabs() {
    const btns = [...document.querySelectorAll("[data-fb-tab]")];
    const activate = (selected) => {
        for (const btn of btns) {
            const active = btn === selected;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
            const panel = document.getElementById("fbPanel-" + btn.dataset.fbTab);
            if (panel) panel.hidden = !active;
        }
    };
    for (const btn of btns) {
        btn.addEventListener("click", () => activate(btn));
    }
    const selected = btns.find(btn => btn.classList.contains("is-active")) || btns[0];
    if (selected) activate(selected);
}

async function initFeedbackPage() {
    await bootPlatform();
    bindTabs();
}

void initFeedbackPage();
