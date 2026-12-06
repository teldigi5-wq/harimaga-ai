/**
 * HARI MAGA | RIGHT PATH
 * Global Header, Navigation, More Menu & Mobile Drawer Controller
 * File: scripts/components/header.js
 */

import { setLanguage, getCurrentLanguage } from "../core/i18n.js";
import { toggleTheme } from "../core/theme.js";
import { openAccessibilityPanel } from "../core/accessibility.js";
import { toggleNotifications, showToast } from "./notifications.js";
import { trapFocus } from "../utils/dom.js";

function setActiveNav(activePage) {
    if (!activePage) return;
    document.querySelectorAll("[data-nav-id]").forEach((link) => {
        const isCurrent = link.dataset.navId === activePage;
        link.classList.toggle("is-active", isCurrent);
        if (isCurrent) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

export function initHeader(activePage = "home") {
    const header = document.getElementById("siteHeader");
    const langSelect = document.getElementById("hmLanguageSelect");
    const themeBtn = document.getElementById("hmThemeQuickBtn");
    const moreBtn = document.getElementById("hmMoreMenuBtn");
    const moreDropdown = document.getElementById("hmMoreMenuDropdown");
    const mobileBtn = document.getElementById("hmMobileDrawerBtn");
    const mobileDrawer = document.getElementById("hmMobileDrawer");
    const mobileBackdrop = document.getElementById("hmMobileDrawerBackdrop");
    const mobileClose = document.getElementById("hmMobileDrawerClose");

    setActiveNav(activePage);
    const current = window.location.pathname.replace(/\/+$/, "");
    document.querySelectorAll("#hmMoreMenuDropdown a[href]").forEach(link => {
        const target = new URL(link.href, window.location.href);
        const exact = target.origin === window.location.origin && target.pathname.replace(/\/+$/, "") === current;
        link.classList.toggle("is-active", exact);
        if (exact) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    if (!header || header.dataset.hmHeaderInit === "true") return;
    header.dataset.hmHeaderInit = "true";

    if (langSelect) {
        langSelect.value = getCurrentLanguage();
        langSelect.addEventListener("change", (e) => {
            setLanguage(e.target.value);
        });
    }

    themeBtn?.addEventListener("click", () => {
        const next = toggleTheme();
        showToast(`Switched to ${next === "dark" ? "Dark" : "Light"} mode.`, "info", 2000);
    });

    if (header) {
        const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 12);
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }

    const closeMoreMenu = () => {
        if (!moreDropdown || moreDropdown.hidden) return;
        moreDropdown.hidden = true;
        moreBtn?.setAttribute("aria-expanded", "false");
    };

    moreBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextOpen = moreDropdown.hidden;
        moreDropdown.hidden = !nextOpen;
        moreBtn.setAttribute("aria-expanded", String(nextOpen));
    });

    moreDropdown?.addEventListener("click", (e) => {
        const actionBtn = e.target.closest("[data-hm-action]");
        if (!actionBtn) return;
        const action = actionBtn.dataset.hmAction;
        closeMoreMenu();

        if (action === "notifications") {
            toggleNotifications(true);
        } else if (action === "accessibility" || action === "theme") {
            openAccessibilityPanel();
        }
    });

    document.addEventListener("click", (e) => {
        if (moreDropdown && !moreDropdown.hidden && !moreDropdown.contains(e.target) && !moreBtn?.contains(e.target)) {
            closeMoreMenu();
        }
    });

    let releaseDrawerFocus = null;
    const setDrawerOpen = (open) => {
        if (!mobileDrawer || !mobileBackdrop || mobileDrawer.hidden === !open) return;
        if (open) closeMoreMenu();
        mobileDrawer.hidden = !open;
        mobileBackdrop.hidden = !open;
        mobileBtn?.setAttribute("aria-expanded", String(open));
        document.body.style.overflow = open ? "hidden" : "";
        if (open) {
            releaseDrawerFocus = trapFocus(mobileDrawer);
            mobileClose?.focus();
        } else {
            releaseDrawerFocus?.();
            releaseDrawerFocus = null;
            mobileBtn?.focus();
        }
    };

    mobileBtn?.addEventListener("click", () => setDrawerOpen(true));
    mobileClose?.addEventListener("click", () => setDrawerOpen(false));
    mobileBackdrop?.addEventListener("click", () => setDrawerOpen(false));

    mobileDrawer?.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => setDrawerOpen(false));
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeMoreMenu();
            if (mobileDrawer && !mobileDrawer.hidden) {
                setDrawerOpen(false);
            }
        }
    });
}
