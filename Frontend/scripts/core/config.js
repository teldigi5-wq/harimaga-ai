/**
 * HARI MAGA | RIGHT PATH
 * Central Frontend Configuration & Path Resolution
 * File: scripts/core/config.js
 */

export const APP_CONFIG = Object.freeze({
    appName: "Hari Maga | Right Path",
    tagline: "Your Government. One Digital Path.",
    defaultLanguage: "en",
    supportedLanguages: ["en", "si", "ta"],
    defaultTheme: "light",
    storageKeys: Object.freeze({
        language: "hm_pref_language",
        theme: "hm_pref_theme",
        textSize: "hm_pref_text_size",
        highContrast: "hm_pref_high_contrast",
        reducedMotion: "hm_pref_reduced_motion",
        notificationPrefs: "hm_pref_notification_channels"
    })
});

/**
 * Resolves a project-root-relative path (e.g. "pages/services/index.html" or "data/services.json")
 * cleanly from any HTML depth using ES Module URL resolution.
 * @param {string} relativePath
 * @returns {string}
 */
export function resolveRootUrl(relativePath = "") {
    const clean = String(relativePath).replace(/^\/+/, "");
    const rootUrl = new URL("../../", import.meta.url);
    return new URL(clean, rootUrl).href;
}

/**
 * Fetches local static JSON configuration from a root-relative path.
 * @param {string} relativePath
 * @returns {Promise<any>}
 */
export async function fetchJson(relativePath) {
    const url = resolveRootUrl(relativePath);
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load ${relativePath} (${response.status})`);
    }
    return response.json();
}
