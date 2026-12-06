/**
 * HARI MAGA | RIGHT PATH
 * Homepage Controller
 * File: scripts/pages/home.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";

let servicesCatalog = [];
let categoryCatalog = [];

function initHeroSlideshow() {
    const slides = [...document.querySelectorAll(".hero-slide")];
    if (slides.length <= 1) return;

    let current = 0;
    window.setInterval(() => {
        const reducedMotion =
            document.documentElement.getAttribute("data-motion") === "reduced" ||
            window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        if (reducedMotion) return;
        slides[current].classList.remove("active");
        current = (current + 1) % slides.length;
        slides[current].classList.add("active");
    }, 6500);
}

function renderCategories() {
    const container = document.getElementById("hmHomeCategories");
    if (!container) return;
    container.innerHTML = "";

    categoryCatalog.forEach((cat) => {
        const card = createEl("a", {
            className: "hm-category-card",
            href: resolveRootUrl(`pages/services/index.html?category=${encodeURIComponent(cat.id)}`)
        }, [
            createEl("div", { className: "hm-category-icon" }, [
                createEl("i", { className: `fa-solid ${cat.icon}`, "aria-hidden": "true" })
            ]),
            createEl("h3", {}, [cat.name]),
            createEl("p", {}, [cat.description]),
            createEl("span", { className: "hm-category-cta" }, [
                "Explore category ",
                createEl("i", { className: "fa-solid fa-arrow-right", "aria-hidden": "true" })
            ])
        ]);
        container.appendChild(card);
    });
}

function renderPopularServices() {
    const container = document.getElementById("hmPopularServices");
    if (!container) return;
    container.innerHTML = "";

    const popular = servicesCatalog.filter((svc) => svc.popular).slice(0, 4);

    popular.forEach((svc) => {
        const physicalHref = svc.dedicatedPhysicalPage
            ? resolveRootUrl(svc.dedicatedPhysicalPage)
            : resolveRootUrl(`pages/services/physical/detail.html?id=${encodeURIComponent(svc.id)}`);

        const onlineHref = resolveRootUrl(`pages/services/online/detail.html?id=${encodeURIComponent(svc.id)}`);

        const card = createEl("article", { className: "hm-service-card" }, [
            createEl("div", { className: "hm-service-media" }, [
                createEl("img", {
                    src: resolveRootUrl(svc.image),
                    alt: svc.title,
                    loading: "lazy"
                })
            ]),
            createEl("div", { className: "hm-service-body" }, [
                createEl("span", { className: "hm-service-dept" }, [svc.categoryLabel]),
                createEl("h3", {}, [svc.title]),
                createEl("p", {}, [svc.summary]),
                createEl("div", { className: "hm-service-actions" }, [
                    createEl("a", { href: onlineHref, className: "btn btn-primary btn-sm" }, ["Service Guide"]),
                    createEl("a", { href: physicalHref, className: "btn btn-outline btn-sm" }, ["Office Guide"])
                ])
            ])
        ]);
        container.appendChild(card);
    });
}

function initNaturalLanguageSearch() {
    const form = document.getElementById("hmHeroSearchForm");
    const input = document.getElementById("hmHeroSearchInput");
    const suggestionsEl = document.getElementById("hmHeroSearchSuggestions");
    if (!form || !input || !suggestionsEl) return;

    const matchServices = (rawQuery) => {
        const q = rawQuery.trim().toLowerCase();
        if (!q) return [];
        const tokens = q.split(/\s+/).filter((w) => w.length > 1);

        return servicesCatalog
            .map((svc) => {
                const haystack = `${svc.title} ${svc.translations?.si?.title||""} ${svc.translations?.ta?.title||""} ${svc.categoryLabel} ${svc.summary} ${(svc.keywords || []).join(" ")}`.toLowerCase();
                let score = 0;
                if (haystack.includes(q)) score += 5;
                tokens.forEach((tok) => {
                    if (haystack.includes(tok)) score += 2;
                });
                return { svc, score };
            })
            .filter((entry) => entry.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, 5)
            .map((entry) => entry.svc);
    };

    const renderSuggestions = (query) => {
        suggestionsEl.innerHTML = "";
        if (!query.trim()) {
            suggestionsEl.hidden = true;
            return;
        }

        const matches = matchServices(query);
        matches.forEach((svc) => {
            const item = createEl("a", {
                className: "hm-search-suggestion-item",
                href: resolveRootUrl(`pages/services/online/detail.html?id=${encodeURIComponent(svc.id)}`)
            }, [
                createEl("div", {}, [
                    createEl("span", { className: "hm-search-suggestion-title" }, [svc.title]),
                    createEl("span", { className: "hm-search-suggestion-meta" }, [`${svc.categoryLabel} • Online & Physical`])
                ]),
                createEl("i", { className: "fa-solid fa-arrow-right text-primary-brand", "aria-hidden": "true" })
            ]);
            suggestionsEl.appendChild(item);
        });

        const aiOption = createEl("a", {
            className: "hm-search-suggestion-item",
            href: resolveRootUrl(`pages/ai-assistance/index.html?q=${encodeURIComponent(query.trim())}`)
        }, [
            createEl("div", {}, [
                createEl("span", { className: "hm-search-suggestion-title" }, [`Search in Hari AI: "${query.trim()}"`]),
                createEl("span", { className: "hm-search-suggestion-meta" }, ["Open Hari AI Government Assistant workspace"])
            ]),
            createEl("i", { className: "fa-solid fa-robot text-primary-brand", "aria-hidden": "true" })
        ]);
        suggestionsEl.appendChild(aiOption);
        suggestionsEl.hidden = false;
    };

    input.addEventListener("input", () => renderSuggestions(input.value));
    input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            suggestionsEl.hidden = true;
        }
    });

    document.addEventListener("click", (e) => {
        if (!form.contains(e.target)) {
            suggestionsEl.hidden = true;
        }
    });

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        const q = input.value.trim();
        if (!q) {
            input.focus();
            return;
        }
        window.location.href = resolveRootUrl(`pages/services/index.html?q=${encodeURIComponent(q)}`);
    });

    document.querySelectorAll("[data-popular-query]").forEach((btn) => {
        btn.addEventListener("click", () => {
            input.value = btn.dataset.popularQuery || "";
            renderSuggestions(input.value);
            input.focus();
        });
    });
}

function initAiRobotLoader() {
    const triggerBtn = document.getElementById("hmLoad3dRobotBtn");
    const fallback = document.getElementById("hmRobotFallback");
    const loadingText = document.getElementById("robotLoading");
    if (!triggerBtn) return;

    triggerBtn.addEventListener("click", async () => {
        triggerBtn.disabled = true;
        if (loadingText) {
            loadingText.textContent = "Loading 3D Companion...";
            loadingText.hidden = false;
        }
        try {
            await import(resolveRootUrl("scripts/modules/ai-assistance/robot-3d.js"));
            if (fallback) fallback.hidden = true;
        } catch (err) {
            console.warn("3D robot preview unavailable:", err);
            if (loadingText) {
                loadingText.textContent = "3D preview unavailable in this environment. Open Hari AI Assistant instead.";
            }
            triggerBtn.disabled = false;
        }
    });
}

async function initHomePage() {
    await bootPlatform();
    initHeroSlideshow();
    initAiRobotLoader();

    try {
        const data = await fetchJson("data/services.json");
        servicesCatalog = data.services || [];
        categoryCatalog = data.categories || [];
    } catch (err) {
        console.error("Failed to load services catalog:", err);
    }

    renderCategories();
    renderPopularServices();
    initNaturalLanguageSearch();
}

initHomePage();
