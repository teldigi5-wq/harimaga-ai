/**
 * HARI MAGA | RIGHT PATH
 * Centralized Multilingual Translation System (en, si, ta)
 * File: scripts/core/i18n.js
 */

import { APP_CONFIG, fetchJson } from "./config.js";
import { PrefStorage } from "../utils/storage.js";

const LOCALE_CACHE_PREFIX = "hm_locale_v2_";
const localeCache = new Map();
let activeLanguage = APP_CONFIG.defaultLanguage;
let activeMessages = {};

/**
 * Looks up a dotted translation key such as "home.heroTitle".
 */
export function t(key, fallback = "") {
    if (!key) return fallback;
    const parts = key.split(".");
    let node = activeMessages;
    for (const part of parts) {
        if (node && typeof node === "object" && part in node) {
            node = node[part];
        } else {
            return fallback || key;
        }
    }
    return typeof node === "string" ? node : (fallback || key);
}

export function getCurrentLanguage() {
    return activeLanguage;
}

/**
 * Loads and caches a locale JSON file in memory and sessionStorage.
 */
async function loadLocale(lang) {
    const safeLang = APP_CONFIG.supportedLanguages.includes(lang) ? lang : APP_CONFIG.defaultLanguage;
    if (localeCache.has(safeLang)) {
        return localeCache.get(safeLang);
    }

    try {
        const cachedRaw = window.sessionStorage.getItem(LOCALE_CACHE_PREFIX + safeLang);
        if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            localeCache.set(safeLang, parsed);
            return parsed;
        }
    } catch {
        // Ignore sessionStorage restrictions
    }

    const messages = await fetchJson(`locales/${safeLang}.json`);
    localeCache.set(safeLang, messages);
    try {
        window.sessionStorage.setItem(LOCALE_CACHE_PREFIX + safeLang, JSON.stringify(messages));
    } catch {
        // Ignore quota restrictions
    }
    return messages;
}

/**
 * Applies translations to all [data-i18n], [data-i18n-placeholder], and [data-i18n-aria] elements.
 */
export function applyTranslations(root = document) {
    root.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        const translated = t(key);
        if (translated && translated !== key) {
            el.textContent = translated;
        }
    });

    root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        const translated = t(key);
        if (translated && translated !== key) {
            el.setAttribute("placeholder", translated);
        }
    });

    root.querySelectorAll("[data-i18n-aria]").forEach((el) => {
        const key = el.getAttribute("data-i18n-aria");
        const translated = t(key);
        if (translated && translated !== key) {
            el.setAttribute("aria-label", translated);
        }
    });
}

/**
 * Switches the active platform language and persists it cleanly.
 */
export async function setLanguage(lang) {
    const safeLang = APP_CONFIG.supportedLanguages.includes(lang) ? lang : APP_CONFIG.defaultLanguage;
    try {
        activeMessages = await loadLocale(safeLang);
    } catch (error) {
        console.warn("Could not load locale:", safeLang, error);
        if (safeLang !== "en") {
            activeMessages = await loadLocale("en").catch(() => ({}));
        }
    }

    activeLanguage = safeLang;
    document.documentElement.lang = safeLang;
    document.documentElement.dir = "ltr";
    PrefStorage.set(APP_CONFIG.storageKeys.language, safeLang);

    const langSelect = document.getElementById("hmLanguageSelect");
    if (langSelect && langSelect.value !== safeLang) {
        langSelect.value = safeLang;
    }

    applyTranslations(document);
    document.documentElement.classList.remove("hm-i18n-pending");
    window.dispatchEvent(new CustomEvent("hm:languagechange", { detail: { language: safeLang } }));
    return safeLang;
}

export async function initI18n() {
    const saved = PrefStorage.get(APP_CONFIG.storageKeys.language, APP_CONFIG.defaultLanguage);
    return setLanguage(saved);
}
