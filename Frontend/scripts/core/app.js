/**
 * HARI MAGA | RIGHT PATH
 * Global Application Bootstrapper
 * File: scripts/core/app.js
 */

import { mountSharedComponents } from "./component-loader.js";
import { initTheme } from "./theme.js";
import { initI18n } from "./i18n.js";
import { bindAccessibilityEvents } from "./accessibility.js";
import { initHeader } from "../components/header.js";
import { initFooter } from "../components/footer.js";
import { initNotifications } from "../components/notifications.js";

let bootPromise = null;

function waitForDomReady() {
    if (document.readyState !== "loading") {
        return Promise.resolve();
    }
    return new Promise((resolve) => {
        document.addEventListener("DOMContentLoaded", resolve, { once: true });
    });
}

/**
 * Initializes shared design system state, injected header/footer/panels,
 * theme, accessibility, notifications, and multilingual translations.
 * Returns when shared shell is ready.
 */
export function bootPlatform() {
    if (bootPromise) return bootPromise;

    bootPromise = (async () => {
        await waitForDomReady();
        initTheme();

        try {
            await mountSharedComponents();
        } catch (error) {
            console.error("Failed to mount shared components:", error);
        }

        const activePage = document.body.dataset.page || "home";
        initHeader(activePage);
        initFooter();
        bindAccessibilityEvents();

        await Promise.all([
            initI18n(),
            initNotifications()
        ]);
    })();

    return bootPromise;
}

bootPlatform();
