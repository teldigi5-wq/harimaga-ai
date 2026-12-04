/**
 * HARI MAGA | RIGHT PATH
 * Central Frontend Configuration & Path Resolution
 * File: scripts/core/config.js
 */

export const APP_CONFIG = Object.freeze({
    appName: "Hari Maga | Right Path",
    tagline: "Independent public-service guidance",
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
    if (typeof relativePath !== "string" || /[\\\u0000-\u0020]/.test(relativePath) || /^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(relativePath)) throw new Error("Invalid local path");
    const rawPath = relativePath.split(/[?#]/, 1)[0];
    for (const part of rawPath.split("/")) {
        const decoded = decodeURIComponent(part);
        if (decoded === "." || decoded === ".." || /[\\/:\u0000-\u001f%]/.test(decoded)) throw new Error("Invalid path segment");
    }
    const rootUrl = new URL("../../", import.meta.url);
    const result = new URL(relativePath, rootUrl);
    if (result.origin !== rootUrl.origin || !result.pathname.startsWith(rootUrl.pathname) || result.username || result.password) throw new Error("Path outside frontend root");
    return result.href;
}

/**
 * Fetches local static JSON configuration from a root-relative path.
 * @param {string} relativePath
 * @returns {Promise<any>}
 */
export async function fetchJson(relativePath) {
    const url = resolveRootUrl(relativePath);
    const response = await fetch(url, { credentials: "omit", redirect: "error" });
    if (!response.ok) {
        throw new Error(`Failed to load ${relativePath} (${response.status})`);
    }
    return response.json();
}
