/* ==========================================================
   HARI MAGA AI
   UI STATE MANAGER (Sidebar & Smart Access Layout/Drawers)
   ========================================================== */

import { getState, updatePreferences } from "../../core/state.js";
import { storageService } from "../../services/storage-service.js";
import { $ } from "../../utils/dom.js";

const SIDEBAR_MOBILE_BP = 1024;
const CONTEXT_MOBILE_BP = 1200;

let lastSidebarTrigger = null;
let lastContextTrigger = null;

function isSidebarMobile() {
    return window.innerWidth <= SIDEBAR_MOBILE_BP;
}

function isContextMobile() {
    return window.innerWidth <= CONTEXT_MOBILE_BP;
}

function updateScrollLock() {
    const locked =
        (isSidebarMobile() && document.body.classList.contains("sidebar-open")) ||
        (isContextMobile() && document.body.classList.contains("context-open"));
    document.body.classList.toggle("ui-scroll-locked", locked);
}

export function openSidebar() {
    if (isSidebarMobile()) {
        lastSidebarTrigger = document.activeElement;
        document.body.classList.add("sidebar-open");
        $("#sidebarToggle")?.setAttribute("aria-expanded", "true");
        $("#sidebarClose")?.focus();
        updateScrollLock();
    } else {
        document.body.classList.remove("sidebar-collapsed");
        updatePreferences({ sidebarCollapsed: false });
        storageService.write("preferences", getState().preferences);
    }
}

export function closeSidebar() {
    if (isSidebarMobile()) {
        document.body.classList.remove("sidebar-open");
        $("#sidebarToggle")?.setAttribute("aria-expanded", "false");
        updateScrollLock();
        if (lastSidebarTrigger && document.contains(lastSidebarTrigger)) {
            lastSidebarTrigger.focus();
            lastSidebarTrigger = null;
        }
    } else {
        document.body.classList.add("sidebar-collapsed");
        updatePreferences({ sidebarCollapsed: true });
        storageService.write("preferences", getState().preferences);
    }
}

export function toggleSidebar() {
    if (isSidebarMobile()) {
        if (document.body.classList.contains("sidebar-open")) closeSidebar();
        else openSidebar();
    } else if (document.body.classList.contains("sidebar-collapsed")) {
        openSidebar();
    } else {
        closeSidebar();
    }
}

export function openContextPanel() {
    if (isContextMobile()) {
        lastContextTrigger = document.activeElement;
        document.body.classList.add("context-open");
        $("#contextToggle")?.setAttribute("aria-expanded", "true");
        $("#contextClose")?.focus();
        updateScrollLock();
    } else {
        document.body.classList.remove("context-collapsed");
        $("#contextToggle")?.setAttribute("aria-expanded", "true");
        updatePreferences({ smartAccessOpen: true });
        storageService.write("preferences", getState().preferences);
    }
}

export function closeContextPanel() {
    if (isContextMobile()) {
        document.body.classList.remove("context-open");
        $("#contextToggle")?.setAttribute("aria-expanded", "false");
        updateScrollLock();
        if (lastContextTrigger && document.contains(lastContextTrigger)) {
            lastContextTrigger.focus();
            lastContextTrigger = null;
        }
    } else {
        document.body.classList.add("context-collapsed");
        $("#contextToggle")?.setAttribute("aria-expanded", "false");
        updatePreferences({ smartAccessOpen: false });
        storageService.write("preferences", getState().preferences);
    }
}

export function toggleContextPanel() {
    if (isContextMobile()) {
        if (document.body.classList.contains("context-open")) closeContextPanel();
        else openContextPanel();
    } else if (document.body.classList.contains("context-collapsed")) {
        openContextPanel();
    } else {
        closeContextPanel();
    }
}

export function initializeUIState() {
    const prefs = getState().preferences;

    if (!isSidebarMobile() && prefs.sidebarCollapsed) {
        document.body.classList.add("sidebar-collapsed");
    }
    if (!isContextMobile() && prefs.smartAccessOpen === false) {
        document.body.classList.add("context-collapsed");
        $("#contextToggle")?.setAttribute("aria-expanded", "false");
    }

    $("#sidebarToggle")?.addEventListener("click", toggleSidebar);
    $("#sidebarCollapseBtn")?.addEventListener("click", closeSidebar);
    $("#sidebarExpandBtn")?.addEventListener("click", openSidebar);
    $("#sidebarClose")?.addEventListener("click", closeSidebar);
    $("#sidebarOverlay")?.addEventListener("click", closeSidebar);

    $("#contextToggle")?.addEventListener("click", toggleContextPanel);
    $("#contextClose")?.addEventListener("click", closeContextPanel);

    document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (document.body.classList.contains("modal-open")) return;
        if (document.body.classList.contains("sidebar-open")) closeSidebar();
        if (document.body.classList.contains("context-open")) closeContextPanel();
    });

    window.addEventListener("resize", () => {
        if (!isSidebarMobile() && document.body.classList.contains("sidebar-open")) {
            document.body.classList.remove("sidebar-open");
        }
        if (!isContextMobile() && document.body.classList.contains("context-open")) {
            document.body.classList.remove("context-open");
        }
        updateScrollLock();
    });
}
