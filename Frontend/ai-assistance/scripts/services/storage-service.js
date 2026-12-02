/* ==========================================================
   HARI MAGA AI
   LOCAL STORAGE SERVICE (Non-sensitive demo persistence only)
   ========================================================== */

import { CONFIG } from "../core/config.js";

function buildKey(name) {
    return `${CONFIG.STORAGE_PREFIX}.${name}`;
}

export const storageService = {
    read(name, fallback = null) {
        try {
            const raw = window.localStorage.getItem(buildKey(name));
            if (raw === null) return fallback;
            return JSON.parse(raw);
        } catch (error) {
            console.warn(`Storage read failed for "${name}":`, error);
            return fallback;
        }
    },

    write(name, value) {
        try {
            window.localStorage.setItem(buildKey(name), JSON.stringify(value));
            return { ok: true };
        } catch (error) {
            console.warn(`Storage write failed for "${name}":`, error);
            return {
                ok: false,
                error: error?.name === "QuotaExceededError"
                    ? "quota"
                    : "unavailable"
            };
        }
    },

    remove(name) {
        try {
            window.localStorage.removeItem(buildKey(name));
            return true;
        } catch {
            return false;
        }
    },

    clearAllAppData() {
        try {
            const prefix = `${CONFIG.STORAGE_PREFIX}.`;
            const keysToRemove = [];
            for (let i = 0; i < window.localStorage.length; i += 1) {
                const key = window.localStorage.key(i);
                if (key && key.startsWith(prefix)) {
                    keysToRemove.push(key);
                }
            }
            keysToRemove.forEach((key) => window.localStorage.removeItem(key));
            return true;
        } catch {
            return false;
        }
    }
};
