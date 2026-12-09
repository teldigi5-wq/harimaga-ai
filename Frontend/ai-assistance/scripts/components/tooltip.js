/* ==========================================================
   HARI MAGA AI
   LIGHTWEIGHT ACCESSIBLE TOOLTIP HELPER
   ========================================================== */

export function applyTooltip(element, text) {
    if (!element || !text) return;
    element.setAttribute("data-tooltip", text);
    if (!element.getAttribute("aria-label")) {
        element.setAttribute("aria-label", text);
    }
}
