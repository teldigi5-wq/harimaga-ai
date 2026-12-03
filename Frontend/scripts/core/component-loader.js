/**
 * HARI MAGA | RIGHT PATH
 * Shared HTML Component Loader & Relative Link Rewriter
 * File: scripts/core/component-loader.js
 */

import { resolveRootUrl } from "./config.js";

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

async function fetchComponentHtml(componentPath) {
    const url = resolveRootUrl(componentPath);
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Unable to load component: ${componentPath}`);
    }
    return res.text();
}

export async function mountSharedComponents() {
    const headerMount = document.getElementById("site-header") || document.getElementById("header-container");
    const footerMount = document.getElementById("site-footer") || document.getElementById("footer-container");

    const tasks = [];

    if (headerMount) {
        tasks.push(
            fetchComponentHtml("components/header.html").then((html) => {
                headerMount.innerHTML = html;
                rewriteFragmentUrls(headerMount);
            })
        );
    }

    if (footerMount) {
        tasks.push(
            fetchComponentHtml("components/footer.html").then((html) => {
                footerMount.innerHTML = html;
                rewriteFragmentUrls(footerMount);
            })
        );
    }

    if (!document.getElementById("hmNotifDrawer")) {
        tasks.push(
            fetchComponentHtml("components/notification-panel.html").then((html) => {
                document.body.insertAdjacentHTML("beforeend", html);
            })
        );
    }

    if (!document.getElementById("hmA11yBackdrop")) {
        tasks.push(
            fetchComponentHtml("components/accessibility-panel.html").then((html) => {
                document.body.insertAdjacentHTML("beforeend", html);
            })
        );
    }

    await Promise.all(tasks);
}
