/**
 * HARI MAGA | RIGHT PATH
 * Safe Preference-Only Storage Utility
 * File: scripts/utils/storage.js
 *
 * SECURITY POLICY:
 * Only non-sensitive UI preferences (theme, language, accessibility settings)
 * may be persisted in localStorage. Sensitive identity documents, NICs, passwords,
 * or payment credentials are strictly rejected from persistent browser storage.
 */

const BLOCKED_PATTERNS = /password|pin|secret|token|card|cvv|nic|passport|document|credential/i;

export const PrefStorage = {
    get(key, fallback = null) {
        try {
            const raw = window.localStorage.getItem(key);
            if (raw === null) return fallback;
            try {
                return JSON.parse(raw);
            } catch {
                return raw;
            }
        } catch {
            return fallback;
        }
    },

    set(key, value) {
        if (BLOCKED_PATTERNS.test(key)) {
            console.warn(`Security policy blocked storing "${key}" in localStorage.`);
            return false;
        }
        try {
            const serialized = typeof value === "string" ? value : JSON.stringify(value);
            window.localStorage.setItem(key, serialized);
            return true;
        } catch {
            return false;
        }
    },

    remove(key) {
        try {
            window.localStorage.removeItem(key);
        } catch {
            // Ignore storage restrictions
        }
    }
};
