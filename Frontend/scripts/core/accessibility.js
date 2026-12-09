/**
 * HARI MAGA | RIGHT PATH
 * Accessibility Controls Controller (Text Size, High Contrast, Reduced Motion, Theme Modal)
 * File: scripts/core/accessibility.js
 */

import { APP_CONFIG } from "./config.js";
import { PrefStorage } from "../utils/storage.js";
import { setTheme } from "./theme.js";
import { trapFocus } from "../utils/dom.js";

let releaseFocusTrap = null;
let lastFocusedBeforeModal = null;

export function applyAccessibilityPrefs() {
    const textSize = PrefStorage.get(APP_CONFIG.storageKeys.textSize, "normal");
    const highContrast = Boolean(PrefStorage.get(APP_CONFIG.storageKeys.highContrast, false));
    const reducedMotion = Boolean(PrefStorage.get(APP_CONFIG.storageKeys.reducedMotion, false));

    document.documentElement.setAttribute("data-text-size", textSize);
    document.body.classList.toggle("large-text", textSize !== "normal");

    document.documentElement.setAttribute("data-contrast", highContrast ? "high" : "normal");
    document.documentElement.setAttribute("data-motion", reducedMotion ? "reduced" : "auto");

    syncAccessibilityUI({ textSize, highContrast, reducedMotion });
}

function syncAccessibilityUI({ textSize, highContrast, reducedMotion }) {
    document.querySelectorAll("[data-textsize-choice]").forEach((btn) => {
        const selected=btn.dataset.textsizeChoice === textSize;
        btn.classList.toggle("is-active", selected);
        btn.setAttribute("aria-pressed", String(selected));
    });

    const contrastSwitch = document.getElementById("hmContrastSwitch");
    if (contrastSwitch) {
        contrastSwitch.setAttribute("aria-checked", String(highContrast));
    }

    const motionSwitch = document.getElementById("hmMotionSwitch");
    if (motionSwitch) {
        motionSwitch.setAttribute("aria-checked", String(reducedMotion));
    }
}

export function openAccessibilityPanel() {
    const backdrop = document.getElementById("hmA11yBackdrop");
    const modal = document.getElementById("hmA11yModal");
    if (!backdrop || !modal || !backdrop.hidden) return;

    lastFocusedBeforeModal = document.activeElement;
    backdrop.hidden = false;
    applyAccessibilityPrefs();
    releaseFocusTrap = trapFocus(modal);
    const closeBtn = document.getElementById("hmA11yClose");
    closeBtn?.focus();
}

export function closeAccessibilityPanel() {
    const backdrop = document.getElementById("hmA11yBackdrop");
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    releaseFocusTrap?.();
    releaseFocusTrap = null;
    if (lastFocusedBeforeModal instanceof HTMLElement) {
        lastFocusedBeforeModal.focus();
    }
}

let a11yBound = false;

export function bindAccessibilityEvents() {
    const backdrop = document.getElementById("hmA11yBackdrop");
    if (a11yBound || backdrop?.dataset.hmA11yInit === "true") {
        applyAccessibilityPrefs();
        return;
    }
    a11yBound = true;
    if (backdrop) backdrop.dataset.hmA11yInit = "true";

    const closeBtn = document.getElementById("hmA11yClose");
    const doneBtn = document.getElementById("hmA11yDone");
    const resetBtn = document.getElementById("hmA11yReset");
    const contrastSwitch = document.getElementById("hmContrastSwitch");
    const motionSwitch = document.getElementById("hmMotionSwitch");

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
        btn.addEventListener("click", () => setTheme(btn.dataset.themeChoice));
    });

    document.querySelectorAll("[data-textsize-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
            PrefStorage.set(APP_CONFIG.storageKeys.textSize, btn.dataset.textsizeChoice);
            applyAccessibilityPrefs();
        });
    });

    contrastSwitch?.addEventListener("click", () => {
        const next = contrastSwitch.getAttribute("aria-checked") !== "true";
        PrefStorage.set(APP_CONFIG.storageKeys.highContrast, next);
        applyAccessibilityPrefs();
    });

    motionSwitch?.addEventListener("click", () => {
        const next = motionSwitch.getAttribute("aria-checked") !== "true";
        PrefStorage.set(APP_CONFIG.storageKeys.reducedMotion, next);
        applyAccessibilityPrefs();
    });

    resetBtn?.addEventListener("click", () => {
        setTheme("light");
        PrefStorage.set(APP_CONFIG.storageKeys.textSize, "normal");
        PrefStorage.set(APP_CONFIG.storageKeys.highContrast, false);
        PrefStorage.set(APP_CONFIG.storageKeys.reducedMotion, false);
        applyAccessibilityPrefs();
    });

    closeBtn?.addEventListener("click", closeAccessibilityPanel);
    doneBtn?.addEventListener("click", closeAccessibilityPanel);
    backdrop?.addEventListener("click", (e) => {
        if (e.target === backdrop) closeAccessibilityPanel();
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeAccessibilityPanel();
    });

    applyAccessibilityPrefs();
}
