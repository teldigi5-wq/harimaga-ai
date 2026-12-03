/**
 * HARI MAGA | RIGHT PATH
 * Formatting & Currency/Date Helpers
 * File: scripts/utils/formatters.js
 */

export function formatLkr(amount) {
    const num = Number(amount) || 0;
    return `LKR ${num.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDateReadable(dateInput) {
    if (!dateInput) return "—";
    const parsed = new Date(dateInput);
    if (Number.isNaN(parsed.getTime())) return String(dateInput);
    return new Intl.DateTimeFormat("en-LK", {
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(parsed);
}

export function formatFileSize(bytes) {
    const num = Number(bytes) || 0;
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${Math.max(1, Math.round(num / 1024))} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
