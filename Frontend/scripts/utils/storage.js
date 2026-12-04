// Only known UI preferences, never account or identity data.
const choices = { hm_pref_language: ["en", "si", "ta"], hm_pref_theme: ["light", "dark"], hm_pref_text_size: ["normal", "large", "xl"] };
const flags = new Set(["hm_pref_high_contrast", "hm_pref_reduced_motion"]);
const categories = new Set(["applications", "payments", "appointments", "expiry", "announcements", "security", "service-updates"]);
const channels = new Set(["email", "sms", "push", "inApp"]);
function valid(key, value) {
    if (Object.hasOwn(choices, key)) return choices[key].includes(value);
    if (flags.has(key)) return typeof value === "boolean";
    if (key !== "hm_pref_notification_channels" || !value || typeof value !== "object" || Array.isArray(value)) return false;
    return Object.entries(value).every(([cat, prefs]) => categories.has(cat) && prefs && typeof prefs === "object" && !Array.isArray(prefs) && Object.entries(prefs).every(([ch, v]) => channels.has(ch) && typeof v === "boolean"));
}
export const PrefStorage = {
    get(key, fallback = null) { try { const raw = window.localStorage.getItem(key); if (raw === null) return fallback; let v; try { v = JSON.parse(raw); } catch { v = raw; } return valid(key, v) ? v : fallback; } catch { return fallback; } },
    set(key, value) { if (!valid(key, value)) return false; try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
    remove(key) { if (!Object.hasOwn(choices, key) && !flags.has(key) && key !== "hm_pref_notification_channels") return; try { window.localStorage.removeItem(key); } catch {} }
};
