/**
 * HARI MAGA | RIGHT PATH
 * Notification Drawer & Toast Manager
 * File: scripts/components/notifications.js
 */

import { createEl } from "../utils/dom.js";
import { t } from "../core/i18n.js";

const sessionNotifications = [];

function ensureToastStack() {
    let stack = document.getElementById("hmToastStack");
    if (!stack) {
        stack = createEl("div", { id: "hmToastStack", className: "hm-toast-stack", "aria-live": "polite" });
        document.body.appendChild(stack);
    }
    return stack;
}

export function showToast(message, variant = "info", durationMs = 3400) {
    const stack = ensureToastStack();
    const iconMap = {
        success: "fa-circle-check",
        warning: "fa-triangle-exclamation",
        error: "fa-circle-exclamation",
        info: "fa-circle-info"
    };
    const toast = createEl("div", { className: `hm-toast is-${variant}`, role: "status" }, [
        createEl("i", { className: `fa-solid ${iconMap[variant] || iconMap.info}`, "aria-hidden": "true" }),
        createEl("span", {}, [message]),
        createEl("button", {
            type: "button",
            className: "hm-toast-close",
            "aria-label": "Dismiss notification",
            onClick: () => toast.remove()
        }, [createEl("i", { className: "fa-solid fa-xmark", "aria-hidden": "true" })])
    ]);
    stack.appendChild(toast);
    window.setTimeout(() => {
        if (toast.isConnected) toast.remove();
    }, durationMs);
}

export function getSessionNotifications() {
    return sessionNotifications;
}

function updateBadge() {
    const dot = document.getElementById("hmNotifDot");
    if (!dot) return;
    const hasUnread = sessionNotifications.some((item) => !item.read);
    dot.hidden = !hasUnread;
}

function renderNotifications() {
    const list = document.getElementById("hmNotifList");
    if (!list) return;
    list.innerHTML = "";

    if (sessionNotifications.length === 0) {
        list.appendChild(
            createEl("div", { className: "empty-state" }, [
                createEl("div", { className: "empty-state-icon" }, [
                    createEl("i", { className: "fa-regular fa-bell-slash", "aria-hidden": "true" })
                ]),
                createEl("p", {}, [t("notifications.empty", "No notifications available. Connect an official citizen notification feed to receive real-time alerts.")])
            ])
        );
        updateBadge();
        return;
    }

    sessionNotifications.forEach((item) => {
        const card = createEl("article", { className: `notification-item${item.read ? "" : " is-unread"}` }, [
            createEl("div", { className: "notification-icon" }, [
                createEl("i", { className: `fa-solid ${item.icon || "fa-bell"}`, "aria-hidden": "true" })
            ]),
            createEl("div", { className: "notification-body" }, [
                createEl("strong", {}, [item.title]),
                createEl("p", {}, [item.message]),
                createEl("div", { className: "notification-meta" }, [
                    createEl("span", {}, [item.time]),
                    createEl("span", {}, [item.read ? "Read" : "New"])
                ])
            ])
        ]);

        card.addEventListener("click", () => {
            item.read = true;
            renderNotifications();
        });

        list.appendChild(card);
    });

    updateBadge();
}

export function toggleNotifications(forceOpen = null) {
    const drawer = document.getElementById("hmNotifDrawer");
    const btn = document.getElementById("hmNotifBtn");
    if (!drawer) return;

    const shouldOpen = forceOpen !== null ? forceOpen : drawer.hidden;
    drawer.hidden = !shouldOpen;
    btn?.setAttribute("aria-expanded", String(shouldOpen));
    if (shouldOpen) {
        renderNotifications();
    }
}

let notificationsBound = false;

export async function initNotifications() {
    updateBadge();

    if (notificationsBound) return;
    notificationsBound = true;

    document.getElementById("hmNotifBtn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleNotifications();
    });

    document.getElementById("hmNotifClose")?.addEventListener("click", () => toggleNotifications(false));
    document.getElementById("hmNotifMarkRead")?.addEventListener("click", () => {
        if (sessionNotifications.length === 0) {
            showToast("No notifications to mark as read.", "info");
            return;
        }
        sessionNotifications.forEach((item) => { item.read = true; });
        renderNotifications();
        showToast("All notifications marked as read.", "success");
    });

    document.addEventListener("click", (e) => {
        const drawer = document.getElementById("hmNotifDrawer");
        const btn = document.getElementById("hmNotifBtn");
        if (drawer && !drawer.hidden && !drawer.contains(e.target) && !btn?.contains(e.target)) {
            toggleNotifications(false);
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") toggleNotifications(false);
    });
}
