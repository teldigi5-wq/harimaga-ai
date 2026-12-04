/**
 * HARI MAGA | RIGHT PATH
 * Global Footer & Back-To-Top Controller
 * File: scripts/components/footer.js
 */

import { openAccessibilityPanel } from "../core/accessibility.js";

export function initFooter() {
    const yearEl = document.getElementById("hmCurrentYear");
    if (yearEl) {
        yearEl.textContent = String(new Date().getFullYear());
    }

    document.querySelectorAll('#siteFooter [data-hm-action="accessibility"]').forEach((btn) => {
        btn.addEventListener("click", () => openAccessibilityPanel());
    });

    const backToTopBtn = document.getElementById("hmBackToTop");
    if (backToTopBtn) {
        const updateVisibility = () => {
            backToTopBtn.classList.toggle("is-visible", window.scrollY > 360);
        };
        window.addEventListener("scroll", updateVisibility, { passive: true });
        backToTopBtn.addEventListener("click", () => {
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
        updateVisibility();
    }
}
