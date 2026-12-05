/**
 * HARI MAGA | RIGHT PATH
 * Smart Notification & Alert Center Controller
 * File: scripts/pages/notifications.js
 */

import { bootPlatform } from "../core/app.js";
import { APP_CONFIG } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { PrefStorage } from "../utils/storage.js";
import { showToast } from "../components/notifications.js";

const CATEGORIES = [
    { id: "applications", label: "Application Updates" },
    { id: "payments", label: "Payment Notifications" },
    { id: "appointments", label: "Appointment Reminders" },
    { id: "expiry", label: "Document Expiry Alerts" },
    { id: "announcements", label: "Government Announcements" },
    { id: "security", label: "Security Alerts" },
    { id: "service-updates", label: "Government Service Updates" }
];

const CHANNELS = ["email", "sms", "push", "inApp"];

function defaultChannelPrefs() {
    const out = {};
    CATEGORIES.forEach((c) => {
        out[c.id] = { email: true, sms: false, push: true, inApp: true };
    });
    return out;
}

function loadChannelPrefs() {
    const saved = PrefStorage.get(APP_CONFIG.storageKeys.notificationPrefs, null);
    return saved && typeof saved === "object" ? saved : defaultChannelPrefs();
}

function renderPreferencesTable() {
    const tbody = document.getElementById("ncPrefsTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    const prefs = loadChannelPrefs();

    CATEGORIES.forEach((cat) => {
        const catPrefs = prefs[cat.id] || { email: true, sms: false, push: true, inApp: true };
        const row = createEl("tr", {}, [
            createEl("td", {}, [createEl("strong", {}, [cat.label])]),
            ...CHANNELS.map((ch) => {
                const sw = createEl("button", {
                    type: "button",
                    className: "a11y-switch",
                    role: "switch",
                    "aria-checked": String(Boolean(catPrefs[ch])),
                    "aria-label": `${cat.label} ${ch}`
                });
                sw.addEventListener("click", () => {
                    const next = sw.getAttribute("aria-checked") !== "true";
                    sw.setAttribute("aria-checked", String(next));
                    const updated = loadChannelPrefs();
                    updated[cat.id] = updated[cat.id] || {};
                    updated[cat.id][ch] = next;
                    PrefStorage.set(APP_CONFIG.storageKeys.notificationPrefs, updated);
                    showToast("UI notification preference updated.", "info", 1800);
                });
                return createEl("td", {}, [sw]);
            })
        ]);
        tbody.appendChild(row);
    });
}

function bindEvents() {
    document.querySelectorAll("[data-notif-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.notifTab;
            document.querySelectorAll("[data-notif-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
            ["inbox", "history", "preferences"].forEach((id) => {
                const panel = document.getElementById(`ncPanel-${id}`);
                if (panel) panel.hidden = id !== target;
            });
        });
    });

    document.querySelectorAll("#ncCategoryTabs [data-nc-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#ncCategoryTabs [data-nc-cat]").forEach((b) => {
                const active = b === btn;
                b.classList.toggle("is-active", active);
                b.setAttribute("aria-selected", String(active));
            });
            const heading = document.querySelector("#ncListContainer h3");
            if (heading) {
                heading.textContent = btn.dataset.ncCat === "all"
                    ? "No Notifications in Selected Category"
                    : `No ${btn.textContent.trim()} Recorded`;
            }
        });
    });

    document.getElementById("ncMarkAllBtn")?.addEventListener("click", () => {
        showToast("No notifications to mark as read.", "info");
    });

    document.getElementById("ncClearAllBtn")?.addEventListener("click", () => {
        showToast("No notifications to delete.", "info");
    });

    document.getElementById("ncResetPrefsBtn")?.addEventListener("click", () => {
        PrefStorage.set(APP_CONFIG.storageKeys.notificationPrefs, defaultChannelPrefs());
        renderPreferencesTable();
        showToast("Notification channel preferences reset to defaults.", "info");
    });
}

async function initNotificationsCenter() {
    await bootPlatform();
    renderPreferencesTable();
    bindEvents();
}

initNotificationsCenter();
