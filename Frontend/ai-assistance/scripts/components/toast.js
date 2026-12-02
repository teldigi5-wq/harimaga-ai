/* ==========================================================
   HARI MAGA AI
   TOAST NOTIFICATION COMPONENT
   ========================================================== */

import { createEl, createIcon } from "../utils/dom.js";

const ICON_MAP = {
    info: "fa-solid fa-circle-info",
    success: "fa-solid fa-circle-check",
    warning: "fa-solid fa-triangle-exclamation",
    error: "fa-solid fa-circle-exclamation"
};

export function showToast(message, type = "info", duration = 3200) {
    const region = document.getElementById("toastRegion");
    if (!region || !message) return;

    // Limit stacked toasts to 4
    while (region.children.length >= 4) {
        region.firstElementChild?.remove();
    }

    const toast = createEl(
        "div",
        {
            className: `toast toast--${type}`,
            attrs: { role: type === "error" ? "alert" : "status" }
        },
        [
            createIcon(ICON_MAP[type] || ICON_MAP.info, "toast__icon"),
            createEl("span", { className: "toast__message", text: message }),
            createEl(
                "button",
                {
                    className: "toast__close",
                    type: "button",
                    attrs: { "aria-label": "Dismiss notification" }
                },
                createIcon("fa-solid fa-xmark")
            )
        ]
    );

    const dismiss = () => {
        toast.classList.add("is-leaving");
        window.setTimeout(() => toast.remove(), 180);
    };

    toast.querySelector(".toast__close")?.addEventListener("click", dismiss);
    region.appendChild(toast);

    if (duration > 0) {
        window.setTimeout(dismiss, duration);
    }
}
