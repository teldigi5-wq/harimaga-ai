/* ==========================================================
   HARI MAGA AI
   LANGUAGE MANAGER (English / Sinhala / Tamil)
   ========================================================== */

import { CONFIG } from "../core/config.js";
import { getState, updatePreferences } from "../core/state.js";
import { storageService } from "../services/storage-service.js";
import { TRANSLATIONS } from "./translations.js";

function resolvePath(obj, path) {
    return path.split(".").reduce((acc, part) => acc?.[part], obj);
}

/**
 * Translate a dot-separated key using active language, falling back to English.
 */
export function t(key, langOverride = null) {
    const lang = langOverride || getState().preferences.language || CONFIG.DEFAULT_LANGUAGE;
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    const value = resolvePath(dict, key);
    if (value !== undefined) return value;
    return resolvePath(TRANSLATIONS.en, key) ?? key;
}

export function getLanguage() {
    return getState().preferences.language || CONFIG.DEFAULT_LANGUAGE;
}

export function setLanguage(lang) {
    const safeLang = CONFIG.SUPPORTED_LANGUAGES.includes(lang)
        ? lang
        : CONFIG.DEFAULT_LANGUAGE;

    document.documentElement.lang = safeLang;
    document.body.dataset.lang = safeLang;

    updatePreferences({ language: safeLang });
    storageService.write("preferences", getState().preferences);
    applyStaticTranslations(safeLang);
    document.dispatchEvent(
        new CustomEvent("language:changed", { detail: { language: safeLang } })
    );
}

/**
 * Update all declarative [data-i18n] and [data-i18n-attr] elements in the DOM.
 */
export function applyStaticTranslations(lang = getLanguage()) {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        const translated = t(key, lang);
        if (typeof translated === "string") {
            el.textContent = translated;
        }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        const translated = t(key, lang);
        if (typeof translated === "string") {
            el.setAttribute("placeholder", translated);
        }
    });

    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
        const key = el.getAttribute("data-i18n-aria");
        const translated = t(key, lang);
        if (typeof translated === "string") {
            el.setAttribute("aria-label", translated);
        }
    });

    document.querySelectorAll("[data-lang-option]").forEach((btn) => {
        const isCurrent = btn.getAttribute("data-lang-option") === lang;
        btn.classList.toggle("is-active", isCurrent);
        btn.setAttribute("aria-pressed", String(isCurrent));
    });
}
