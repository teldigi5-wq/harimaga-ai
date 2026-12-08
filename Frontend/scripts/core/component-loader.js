/**
 * HARI MAGA | RIGHT PATH
 * Shared HTML Component Loader, Session Cache & Relative Link Rewriter
 * File: scripts/core/component-loader.js
 */

import { resolveRootUrl } from "./config.js";

const COMP_CACHE_PREFIX = "hm_comp_v3_";
const memoryCache = new Map();

/**
 * Rewrites [data-hm-href] and [data-hm-src] attributes inside injected fragments
 * so links and assets work reliably from any nested page path.
 */
function rewriteFragmentUrls(container) {
    container.querySelectorAll("[data-hm-href]").forEach((el) => {
        const target = el.getAttribute("data-hm-href");
        if (target) {
            el.setAttribute("href", resolveRootUrl(target));
        }
    });

    container.querySelectorAll("[data-hm-src]").forEach((el) => {
        const target = el.getAttribute("data-hm-src");
        if (target) {
            el.setAttribute("src", resolveRootUrl(target));
        }
    });

    const signInLink = container.querySelector("#hmSignInLink");
    if (signInLink) {
        signInLink.dataset.profileHref = resolveRootUrl("pages/digital-profile.html");
    }
}

function readCachedFragment(cacheKey) {
    if (memoryCache.has(cacheKey)) return memoryCache.get(cacheKey);
    try {
        const stored = window.sessionStorage.getItem(COMP_CACHE_PREFIX + cacheKey);
        if (stored) {
            memoryCache.set(cacheKey, stored);
            return stored;
        }
    } catch {
        // Ignore sessionStorage restrictions
    }
    return null;
}

function writeCachedFragment(cacheKey, html) {
    memoryCache.set(cacheKey, html);
    try {
        window.sessionStorage.setItem(COMP_CACHE_PREFIX + cacheKey, html);
    } catch {
        // Ignore storage quota restrictions
    }
}

async function fetchComponentHtml(componentPath, cacheKey) {
    const cached = readCachedFragment(cacheKey);
    if (cached) return cached;

    const url = resolveRootUrl(componentPath);
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Unable to load component: ${componentPath}`);
    }
    const html = await res.text();
    writeCachedFragment(cacheKey, html);
    return html;
}

export async function mountSharedComponents() {
    window.__HM_PREPAINT__?.disconnectObserver?.();

    const headerMount = document.getElementById("site-header") || document.getElementById("header-container");
    const footerMount = document.getElementById("site-footer") || document.getElementById("footer-container");

    const tasks = [];

    if (headerMount) {
        if (headerMount.dataset.hmPreMounted === "true" && headerMount.children.length > 0) {
            rewriteFragmentUrls(headerMount);
        } else {
            tasks.push(
                fetchComponentHtml("components/header.html", "header").then((html) => {
                    headerMount.innerHTML = html;
                    rewriteFragmentUrls(headerMount);
                })
            );
        }
    }

    if (footerMount) {
        if (footerMount.dataset.hmPreMounted === "true" && footerMount.children.length > 0) {
            rewriteFragmentUrls(footerMount);
        } else {
            tasks.push(
                fetchComponentHtml("components/footer.html", "footer").then((html) => {
                    footerMount.innerHTML = html;
                    rewriteFragmentUrls(footerMount);
                })
            );
        }
    }

    if (!document.getElementById("hmNotifDrawer")) {
        tasks.push(
            fetchComponentHtml("components/notification-panel.html", "notif").then((html) => {
                if (!document.getElementById("hmNotifDrawer")) {
                    document.body.insertAdjacentHTML("beforeend", html);
                    const drawer = document.getElementById("hmNotifDrawer");
                    if (drawer) rewriteFragmentUrls(drawer);
                }
            })
        );
    }

    if (!document.getElementById("hmA11yBackdrop")) {
        tasks.push(
            fetchComponentHtml("components/accessibility-panel.html", "a11y").then((html) => {
                if (!document.getElementById("hmA11yBackdrop")) {
                    document.body.insertAdjacentHTML("beforeend", html);
                }
            })
        );
    }

    await Promise.all(tasks);
}
