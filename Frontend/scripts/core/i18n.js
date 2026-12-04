/**
 * HARI MAGA | RIGHT PATH
 * Centralized Multilingual Translation System (en, si, ta)
 * File: scripts/core/i18n.js
 */

import { APP_CONFIG, fetchJson } from "./config.js";
import { PrefStorage } from "../utils/storage.js";

const localeCache = new Map();
let activeLanguage = APP_CONFIG.defaultLanguage;
let activeMessages = {};
let languageRequest = 0;

/**
 * Looks up a dotted translation key such as "home.heroTitle".
 */
export function t(key, fallback = "") {
    if (!key) return fallback;
    const parts = key.split(".");
    let node = activeMessages;
    for (const part of parts) {
        if (node && typeof node === "object" && Object.hasOwn(node, part)) {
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
 * Loads and caches a locale JSON file.
 */
async function loadLocale(lang) {
    const safeLang = APP_CONFIG.supportedLanguages.includes(lang) ? lang : APP_CONFIG.defaultLanguage;
    if (localeCache.has(safeLang)) {
        return localeCache.get(safeLang);
    }
    const messages = await fetchJson(`locales/${safeLang}.json`);
    localeCache.set(safeLang, messages);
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
    const request = ++languageRequest;
    let messages, actual = safeLang;
    try { messages = await loadLocale(safeLang); }
    catch { actual = "en"; messages = await loadLocale("en").catch(() => ({})); }
    if (request !== languageRequest) return activeLanguage;
    activeMessages = messages;
    activeLanguage = actual;
    document.documentElement.lang = actual;
    document.documentElement.dir = "ltr";
    PrefStorage.set(APP_CONFIG.storageKeys.language, actual);

    const langSelect = document.getElementById("hmLanguageSelect");
    if (langSelect && langSelect.value !== actual) {
        langSelect.value = actual;
    }

    applyTranslations(document);
    window.dispatchEvent(new CustomEvent("hm:languagechange", { detail: { language: actual } }));
    return actual;
}

export async function initI18n() {
    const saved = PrefStorage.get(APP_CONFIG.storageKeys.language, APP_CONFIG.defaultLanguage);
    return setLanguage(saved);
}
