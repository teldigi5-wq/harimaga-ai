/**
 * HARI MAGA | RIGHT PATH
 * Persistent Light / Dark Theme Manager
 * File: scripts/core/theme.js
 */

import { APP_CONFIG } from "./config.js";
import { PrefStorage } from "../utils/storage.js";

export function getTheme() {
    return document.documentElement.getAttribute("data-theme") || APP_CONFIG.defaultTheme;
}

export function setTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    document.body.classList.toggle("dark-mode", next === "dark");
    document.body.classList.toggle("dark-theme", next === "dark");
    PrefStorage.set(APP_CONFIG.storageKeys.theme, next);

    const quickBtn = document.getElementById("hmThemeQuickBtn");
    if (quickBtn) {
        const icon = quickBtn.querySelector("i");
        if (icon) {
            icon.className = next === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
        }
        quickBtn.setAttribute("aria-pressed", String(next === "dark"));
        quickBtn.setAttribute("aria-label", next === "dark" ? "Switch to light mode" : "Switch to dark mode");
    }

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.themeChoice === next);
    });

    window.dispatchEvent(new CustomEvent("hm:themechange", { detail: { theme: next } }));
    return next;
}

export function toggleTheme() {
    return setTheme(getTheme() === "dark" ? "light" : "dark");
}

export function initTheme() {
    const saved = PrefStorage.get(APP_CONFIG.storageKeys.theme, APP_CONFIG.defaultTheme);
    setTheme(saved);
}
