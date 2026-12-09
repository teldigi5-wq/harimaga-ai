/* ==========================================================
   HARI MAGA AI
   RESPONSE STATUS & SKELETON INDICATOR
   ========================================================== */

import { setState } from "../../core/state.js";
import { t } from "../../localization/language-manager.js";
import { $, createEl, createIcon } from "../../utils/dom.js";

const STATE_CONFIG = {
    idle: null,
    waiting: { icon: "fa-solid fa-hourglass-half", skeleton: true },
    thinking: { icon: "fa-solid fa-compass", skeleton: true },
    responding: { icon: "fa-solid fa-pen-nib", skeleton: false },
    completed: { icon: "fa-solid fa-circle-check", skeleton: false },
    error: { icon: "fa-solid fa-circle-exclamation", skeleton: false }
};

let hideTimer = null;

function updateHeaderStatus(state) {
    const pill = $("#connectionStatus");
    const label = $("#connectionStatusText");
    if (!pill || !label) return;

    pill.classList.toggle("is-busy", state === "waiting" || state === "thinking" || state === "responding");
    if (!navigator.onLine) {
        pill.classList.add("is-offline");
        label.textContent = t("statusOffline");
        return;
    }

    pill.classList.remove("is-offline");
    if (state === "thinking" || state === "waiting") {
        label.textContent = t("statusThinking");
    } else if (state === "responding") {
        label.textContent = t("statusResponding");
    } else {
        label.textContent = t("statusReady");
    }
}

export function setResponseState(state, customMessage = "") {
    const mount = $("#responseStatusMount");
    window.clearTimeout(hideTimer);
    setState({ responseStatus: state });
    updateHeaderStatus(state);

    if (!mount) return;
    mount.replaceChildren();

    const cfg = STATE_CONFIG[state];
    if (!cfg || state === "completed") {
        return;
    }

    const labelText =
        customMessage ||
        (state === "thinking" || state === "waiting"
            ? t("statusThinking")
            : state === "responding"
              ? t("statusResponding")
              : "Unable to complete response.");

    const statusBox = createEl("div", {
        className: `ai-response-status is-${state}`,
        attrs: { role: "status" }
    });

    const row = createEl("div", "ai-response-status__row", [
        createIcon(cfg.icon),
        createEl("span", { text: labelText })
    ]);

    if (state === "waiting" || state === "thinking" || state === "responding") {
        const dots = createEl("span", {
            className: "typing-dots",
            attrs: { "aria-hidden": "true" }
        }, [
            createEl("span", "typing-dot"),
            createEl("span", "typing-dot"),
            createEl("span", "typing-dot")
        ]);
        row.appendChild(dots);
    }

    statusBox.appendChild(row);

    if (cfg.skeleton) {
        statusBox.appendChild(
            createEl("div", { className: "skeleton-lines", attrs: { "aria-hidden": "true" } }, [
                createEl("div", "skeleton-line skeleton-line--mid"),
                createEl("div", "skeleton-line skeleton-line--short")
            ])
        );
    }

    mount.appendChild(statusBox);
}

export function resetResponseState() {
    setResponseState("idle");
}
