/* ==========================================================
   HARI MAGA AI
   GENERAL HELPER FUNCTIONS
   ========================================================== */

export function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatTime(timestamp, locale = "en") {
    const date = new Date(timestamp || Date.now());
    if (Number.isNaN(date.getTime())) return "";
    const intlLocale =
        locale === "si" ? "si-LK" : locale === "ta" ? "ta-LK" : "en-US";
    try {
        return new Intl.DateTimeFormat(intlLocale, {
            hour: "2-digit",
            minute: "2-digit"
        }).format(date);
    } catch {
        return date.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        });
    }
}

export function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function debounce(fn, delay = 180) {
    let timer = null;
    return (...args) => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => fn(...args), delay);
    };
}

export function truncateText(value, maxLength = 42) {
    const str = String(value || "").trim().replace(/\s+/g, " ");
    if (str.length <= maxLength) return str;
    return `${str.slice(0, maxLength - 1)}…`;
}

export function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(new DOMException("Aborted", "AbortError"));
            return;
        }
        const timer = window.setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, ms);

        function onAbort() {
            window.clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
        }

        signal?.addEventListener("abort", onAbort, { once: true });
    });
}
