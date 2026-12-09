/**
 * HARI MAGA | RIGHT PATH
 * Synchronous Pre-Paint Bootstrapper (Anti-FOUC, Anti-White-Flash & Instant Shell Cache)
 * Loaded synchronously in <head> before stylesheets on every page.
 * File: scripts/core/prepaint.js
 */
(function () {
    "use strict";

    var scriptEl = document.currentScript;
    var rootUrl = scriptEl && scriptEl.src
        ? new URL("../../", scriptEl.src).href
        : new URL("./", window.location.href).href;

    function readPref(key, fallback) {
        try {
            var raw = window.localStorage.getItem(key);
            if (raw === null) return fallback;
            try {
                return JSON.parse(raw);
            } catch (_) {
                return raw;
            }
        } catch (_) {
            return fallback;
        }
    }

    function readSession(key) {
        try {
            return window.sessionStorage.getItem(key);
        } catch (_) {
            return null;
        }
    }

    var theme = readPref("hm_pref_theme", "light") === "dark" ? "dark" : "light";
    var lang = readPref("hm_pref_language", "en");
    if (lang !== "en" && lang !== "si" && lang !== "ta") lang = "en";

    var textSize = readPref("hm_pref_text_size", "normal");
    if (textSize !== "normal" && textSize !== "large" && textSize !== "xl") textSize = "normal";

    var highContrast = Boolean(readPref("hm_pref_high_contrast", false));
    var reducedMotion = Boolean(readPref("hm_pref_reduced_motion", false));

    var docEl = document.documentElement;
    docEl.setAttribute("data-theme", theme);
    docEl.lang = lang;
    docEl.dir = "ltr";
    docEl.setAttribute("data-text-size", textSize);
    docEl.setAttribute("data-contrast", highContrast ? "high" : "normal");
    docEl.setAttribute("data-motion", reducedMotion ? "reduced" : "auto");

    // Prevent white-screen flash in dark mode and ensure neutral canvas before CSS parses
    docEl.style.backgroundColor = theme === "dark" ? "#0A1424" : "#F8FAFC";
    docEl.style.colorScheme = theme;

    // Load cached locale if available so non-English UI renders without English flicker
    var cachedLocale = null;
    if (lang !== "en") {
        var rawLocale = readSession("hm_locale_v2_" + lang);
        if (rawLocale) {
            try {
                cachedLocale = JSON.parse(rawLocale);
            } catch (_) {
                cachedLocale = null;
            }
        }
        if (!cachedLocale) {
            docEl.classList.add("hm-i18n-pending");
            window.setTimeout(function () {
                docEl.classList.remove("hm-i18n-pending");
            }, 350);
        }
    }

    function resolveRoot(path) {
        var clean = String(path || "").replace(/^\/+/, "");
        return new URL(clean, rootUrl).href;
    }

    function lookupKey(dict, key) {
        if (!dict || !key) return null;
        var parts = key.split(".");
        var node = dict;
        for (var i = 0; i < parts.length; i += 1) {
            if (node && typeof node === "object" && parts[i] in node) {
                node = node[parts[i]];
            } else {
                return null;
            }
        }
        return typeof node === "string" ? node : null;
    }

    function applyCachedTranslations(root) {
        if (!cachedLocale || !root || !root.querySelectorAll) return;
        var nodes = root.querySelectorAll("[data-i18n]");
        for (var i = 0; i < nodes.length; i += 1) {
            var k = nodes[i].getAttribute("data-i18n");
            var val = lookupKey(cachedLocale, k);
            if (val) nodes[i].textContent = val;
        }
        var pNodes = root.querySelectorAll("[data-i18n-placeholder]");
        for (var j = 0; j < pNodes.length; j += 1) {
            var pk = pNodes[j].getAttribute("data-i18n-placeholder");
            var pVal = lookupKey(cachedLocale, pk);
            if (pVal) pNodes[j].setAttribute("placeholder", pVal);
        }
        var aNodes = root.querySelectorAll("[data-i18n-aria]");
        for (var m = 0; m < aNodes.length; m += 1) {
            var ak = aNodes[m].getAttribute("data-i18n-aria");
            var aVal = lookupKey(cachedLocale, ak);
            if (aVal) aNodes[m].setAttribute("aria-label", aVal);
        }
    }

    function rewriteUrls(container) {
        var hrefs = container.querySelectorAll("[data-hm-href]");
        for (var i = 0; i < hrefs.length; i += 1) {
            var target = hrefs[i].getAttribute("data-hm-href");
            if (target) hrefs[i].setAttribute("href", resolveRoot(target));
        }
        var srcs = container.querySelectorAll("[data-hm-src]");
        for (var j = 0; j < srcs.length; j += 1) {
            var srcTarget = srcs[j].getAttribute("data-hm-src");
            if (srcTarget) srcs[j].setAttribute("src", resolveRoot(srcTarget));
        }
    }

    function syncHeaderControlsImmediate(container) {
        var activePage = document.body ? (document.body.dataset.page || "home") : "home";
        var links = container.querySelectorAll("[data-nav-id]");
        for (var i = 0; i < links.length; i += 1) {
            var isCur = links[i].dataset.navId === activePage;
            links[i].classList.toggle("is-active", isCur);
            if (isCur) links[i].setAttribute("aria-current", "page");
        }
        var sel = container.querySelector("#hmLanguageSelect");
        if (sel) sel.value = lang;
        var quickBtn = container.querySelector("#hmThemeQuickBtn");
        if (quickBtn) {
            var icon = quickBtn.querySelector("i");
            if (icon) icon.className = theme === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
            quickBtn.setAttribute("aria-pressed", String(theme === "dark"));
        }
    }

    var cachedHeader = readSession("hm_comp_v3_header");
    var cachedFooter = readSession("hm_comp_v3_footer");
    var headerMountedSync = false;
    var footerMountedSync = false;

    function tryMountImmediate() {
        if (!headerMountedSync && cachedHeader) {
            var hMount = document.getElementById("site-header") || document.getElementById("header-container");
            if (hMount && hMount.children.length === 0) {
                hMount.innerHTML = cachedHeader;
                rewriteUrls(hMount);
                syncHeaderControlsImmediate(hMount);
                applyCachedTranslations(hMount);
                headerMountedSync = true;
                hMount.dataset.hmPreMounted = "true";
            }
        }
        if (!footerMountedSync && cachedFooter) {
            var fMount = document.getElementById("site-footer") || document.getElementById("footer-container");
            if (fMount && fMount.children.length === 0) {
                fMount.innerHTML = cachedFooter;
                rewriteUrls(fMount);
                applyCachedTranslations(fMount);
                footerMountedSync = true;
                fMount.dataset.hmPreMounted = "true";
            }
        }
    }

    var observer = null;
    if ((cachedHeader || cachedFooter) && typeof MutationObserver !== "undefined") {
        observer = new MutationObserver(function () {
            tryMountImmediate();
            if ((!cachedHeader || headerMountedSync) && (!cachedFooter || footerMountedSync)) {
                observer.disconnect();
                observer = null;
            }
        });
        observer.observe(docEl, { childList: true, subtree: true });
    }

    document.addEventListener("DOMContentLoaded", function () {
        if (document.body) {
            document.body.classList.toggle("dark-mode", theme === "dark");
            document.body.classList.toggle("dark-theme", theme === "dark");
            document.body.classList.toggle("large-text", textSize !== "normal");
        }
        tryMountImmediate();
        if (cachedLocale) {
            applyCachedTranslations(document);
        }
        if (observer) {
            observer.disconnect();
            observer = null;
        }
    }, { once: true });

    window.__HM_PREPAINT__ = {
        rootUrl: rootUrl,
        theme: theme,
        lang: lang,
        isHeaderPreMounted: function () { return headerMountedSync; },
        isFooterPreMounted: function () { return footerMountedSync; },
        disconnectObserver: function () {
            if (observer) {
                observer.disconnect();
                observer = null;
            }
        }
    };
})();
